# YourMart — Full-Stack Codebase Audit & Improvement Roadmap

**Audit Date:** 2026-12-20  
**Scope:** `apps/api`, `apps/admin-panel`, `apps/mobile-app`, `packages/*`, `infrastructure/`, `.github/workflows/`, root configs.

---

## Executive Summary

YourMart already has a strong engineering baseline:
- **Strict TypeScript compliance**: Zero `: any`, `as any`, `@ts-ignore`, or `@ts-expect-error` across `apps/api/src`, `apps/admin-panel/src`, and `apps/mobile-app/src`.
- **Spatial indexing**: PostGIS `ST_DWithin` / `ST_Distance` queries with GIST indexes and coordinate sync triggers are properly implemented for shop discovery and delivery dispatch.
- **Multi-role mobile isolation**: Customer, Vendor, and Delivery Partner sessions and TanStack Query caches are cleanly separated.

However, the audit identified **critical security vulnerabilities, concurrency/data-integrity bugs, broken core flows, stubbed native mobile integrations, and DevOps/CI gaps** that must be resolved prior to production launch.

---

## P0 — Critical Security & Auth Fixes

### 1. IDOR / RBAC Bypass: Delivery Partners Can Read Any Customer's Order & PII
- **Files:** `apps/api/src/modules/orders/orders.controller.ts:18-53`, `apps/api/src/modules/orders/orders.service.ts:297-325`
- **Problem:** `OrdersController` uses `@UseGuards(JwtAuthGuard, ResourceOwnershipGuard)` without `RolesGuard` or `@Roles(UserRole.CUSTOMER)`. `OrdersService.getOrderById` only checks ownership for `CUSTOMER` and `VENDOR`, leaving `DELIVERY_PARTNER` unchecked. Any driver can query `GET /api/v1/orders/:id` for any `orderId` and read unassigned customer names, phone numbers, and street addresses.
- **Fix:** Enforce `@Roles(UserRole.CUSTOMER, UserRole.VENDOR, UserRole.ADMIN)` on `OrdersController` (or verify `delivery.assignments` for `DELIVERY_PARTNER` with `status: ACCEPTED` and never expose unassigned orders).

### 2. Delivery Verification OTP Leaked to the Driver
- **Files:** `apps/api/src/modules/delivery/delivery.service.ts:387-400, 605-626, 354, 672`
- **Problem:** `acceptJob()` and `getActiveDelivery()` return the full `Delivery` Prisma model including `otp`, completely defeating customer-verified delivery handoff. Additionally, OTPs are generated with `Math.random()` instead of `crypto.randomInt`, and `markDelivered` has no brute-force attempt limit.
- **Fix:** Explicitly omit `otp` from all driver-facing `select` projections, generate OTPs via `crypto.randomInt(100000, 1000000)`, and add a Redis/DB retry cap (e.g., max 5 failed attempts).

### 3. Payment Order-Swapping & Subscription Replay Vulnerabilities
- **Files:** `apps/api/src/modules/payments/payments.service.ts:173-253, 582-665`, `apps/api/src/modules/subscriptions/subscriptions.service.ts:195-302`
- **Problem:**
  - `verifyOrderPayment` creates a brand-new `COMPLETED` `Payment` row if no row matches `{ orderId, razorpayOrderId }`. Retrying `createOrderPayment` on a ₹10 order orphans the first `rzpOrderId`, which can then be paid for ₹10 and replayed against a ₹10,000 order.
  - Neither `verifyOrderPayment` nor `processWebhook` checks whether `order.status` is already `CANCELLED`/`REJECTED`, corrupting `reserved_quantity` if payment completes after the 15-minute reservation expiry.
  - `processWebhook` (`order.paid` / `payment.captured`) does not verify `paymentEntity.amount` (paise) or `currency === 'INR'`.
  - `checkoutSubscription` never persists `rzpOrder.id`, allowing any valid Razorpay signature to activate any subscription tier; `verifySubscription` lacks an idempotency/state guard, allowing repeated replays to extend `endAt` and duplicate invoices.
- **Fix:** Reject `verifyOrderPayment` if no matching `PENDING` payment exists for `{ orderId, razorpayOrderId }`; verify amount and currency in webhooks; guard against cancelled orders (triggering automatic refund if payment arrives post-expiry); persist `razorpayOrderId` on pending `SubscriptionPayment` records and enforce idempotent state transitions inside `$transaction`.

### 4. Admin Privilege Escalation (`PermissionsGuard` Unused) & Session Leakage
- **Files:** `apps/api/src/modules/admin/admin.controller.ts:31-34, 137`, `apps/api/src/modules/payments/admin-payments.controller.ts:20-21`, `apps/api/src/modules/admin/admin.service.ts:199-227`
- **Problem:** `PermissionsGuard` and `@Permissions(...)` exist in `AuthModule` but are never applied to any controller. Any low-privilege admin (`CONTENT_ADMIN`, `SUPPORT_ADMIN`) can grant themselves `SUPER_ADMIN` via `PUT /admin/users/:id/roles`, issue Razorpay refunds, or change feature flags. Additionally, `toggleUserStatus` returns `passwordHash` in the response and does not revoke active refresh tokens when suspending a user.
- **Fix:** Apply `PermissionsGuard` and granular `@Permissions(...)` to all admin routes; strip `passwordHash` via explicit `select`; call `tokenService.revokeAllUserTokens(userId)` on suspension.

### 5. WebSocket CSWSH, CSRF Gaps & Unhandled 500 Information Leakage
- **Files:**
  - `apps/api/src/modules/realtime/realtime.gateway.ts:176-259, 418-430, 584-595`
  - `apps/api/src/modules/auth/guards/jwt-auth.guard.ts:166-168`
  - `apps/api/src/modules/admin/admin-auth.controller.ts:70-98`
  - `apps/api/src/core/filters/all-exceptions.filter.ts:44-47`
  - `apps/api/src/core/guards/rate-limit.guard.ts:95-120`
- **Problem:**
  - Cookie-authenticated WebSocket upgrades (`ym_admin_access`) perform no `Origin` header check (Cross-Site WebSocket Hijacking), unauthenticated Engine.IO sockets stay in `activeSockets` forever, `state.buffer` grows unbounded, and `isActive` is not checked.
  - `verifyCsrfOrigin` allows requests when both `Origin` and `Referer` are absent; `@Public()` cookie endpoints `/admin/auth/refresh` and `/admin/auth/logout` skip CSRF origin validation.
  - `AllExceptionsFilter` returns raw `exception.message` on 500 errors (leaking Prisma/DB errors); `PrismaClientKnownRequestError` codes (`P2002`, `P2025`, `P2003`) are not mapped to 409/404/400.
  - `RateLimitGuard` unconditionally trusts `X-Forwarded-For` without Express `trust proxy` and runs non-atomic `INCR` + `EXPIRE` (risking permanent IP lockout if Redis fails between commands).
- **Fix:** Validate `Origin` on WS upgrades and cookie auth endpoints, enforce WS auth timeouts and buffer caps, sanitize 500 error responses, map Prisma error codes, configure `trust proxy`, and use an atomic Lua script for Redis rate limiting.

### 6. Mobile Plaintext Token Storage, Query-String WS Tokens & Admin Middleware
- **Files:**
  - `apps/mobile-app/src/services/sessionStorage.ts:1, 20-34, 189`
  - `apps/mobile-app/src/services/realtime.ts:137, 369, 421-432`
  - `apps/admin-panel/src/middleware.ts:20-35`
  - `apps/admin-panel/src/app/vendors/page.tsx:252-261`
- **Problem:**
  - Mobile stores all 3 role JWTs in unencrypted `AsyncStorage` instead of Keychain/Keystore (`react-native-keychain` is not installed).
  - Mobile appends `?token=<jwt>` to the WebSocket URL (leaking tokens in proxy logs) and reconnects infinitely with stale tokens after 15m expiry.
  - Admin `middleware.ts` only checks cookie presence (no JWT verification).
  - Admin KYC document links render `<a href={d.fileUrl}>` without validating `http:`/`https:` scheme (`javascript:` XSS risk).
- **Fix:** Migrate mobile token persistence to `react-native-keychain`, pass WS tokens via auth handshake payload/headers and refresh before reconnect, verify JWT signature/expiry in Next.js middleware (using `jose`), and validate URL protocols before rendering links.

---

## P1 — Broken Core Flows, Concurrency & Data Integrity

### 7. Vendor Subscriptions Broken (`User.id` Passed as `Vendor.id`)
- **Files:** `apps/api/src/modules/subscriptions/subscriptions.controller.ts:37-88`, `apps/api/src/modules/subscriptions/subscriptions.service.ts:113-125, 174-182`
- **Problem:** Every vendor subscription endpoint injects `@CurrentUser('sub')` (`User.id`) as `vendorId`, causing `404 Vendor not found` for real vendors.
- **Fix:** Resolve `vendor.id` from `user.id` (matching `VendorOrdersController.resolveVendorId`) instead of passing `sub`.

### 8. Delivery Jobs Never Created & Driver Claim / Telemetry Race Conditions
- **Files:** `apps/api/src/modules/delivery/delivery.service.ts:336-410, 476-597, 706-722`, `apps/api/src/modules/orders/orders.service.ts`
- **Problem:**
  - `DeliveryService.createDeliveryForOrder()` is never called anywhere in `OrdersService`, so no `YOURMART_MANAGED` delivery jobs are ever created.
  - `acceptJob()` reads `UNASSIGNED` and updates without an atomic conditional `updateMany({ where: { id, status: 'UNASSIGNED' } })`, allowing two drivers to claim the same job simultaneously.
  - `recordLocation()` never checks whether the driver is assigned to `deliveryId` (IDOR GPS spoofing).
  - `markDelivered()` doesn't enforce `status === PICKED_UP` and creates a duplicate COD `Payment` row instead of updating the existing `PENDING` COD payment.
- **Fix:** Wire `createDeliveryForOrder()` into the order confirmation/ready flow, make `acceptJob()` atomic via `updateMany` + count check, enforce assignment ownership in `recordLocation()`, and guard state transitions + update existing COD payment in `markDelivered()`.

### 9. Non-Atomic Order Transitions, Unpaid Online Acceptance & Inventory Deadlocks
- **Files:**
  - `apps/api/src/modules/orders/orders.service.ts:169-282, 443-450, 496-508`
  - `apps/api/src/modules/inventory/inventory.service.ts:88-179`
  - `apps/api/src/modules/payments/payments.service.ts:336-380`
  - `apps/api/src/modules/auth/token.service.ts:231-311`
  - `packages/shared-utils/src/index.ts:62-66`
- **Problem:**
  - `OrdersService.updateStatus()` reads `order` outside `$transaction` without atomic compare-and-swap — concurrent cancel/reject requests double-release stock, inflating inventory.
  - Vendors can transition unpaid `ONLINE_RAZORPAY` orders to `ACCEPTED`, which cancels the 15-minute expiry job without committing stock.
  - Customers can cancel orders in `PREPARING`, `READY_FOR_PICKUP`, or `ASSIGNED` states despite the comment intending `PENDING`/`ACCEPTED` only.
  - COD orders are enqueued for 15-minute payment expiry and auto-cancelled with a payment-timeout message.
  - `InventoryService` batch operations don't sort by `shopProductId`, risking PostgreSQL deadlocks.
  - `issueRefund` checks refunded totals outside a lock/transaction (concurrent double-refund risk).
  - `rotateRefreshToken` reads `isRevoked` outside `$transaction` (TOCTOU race bypassing reuse detection).
  - `generateOrderNumber()` uses 4-digit `Math.random()` (>50% collision probability at ~112 orders/day).
- **Fix:** Perform atomic conditional `updateMany` inside `$transaction` for order transitions, refunds, and refresh token rotation; block vendor acceptance of unpaid online orders; restrict customer cancellation to `PENDING`/`ACCEPTED`; sort inventory batch items by `shopProductId`; replace `generateOrderNumber()` with a cryptographic/monotonic generator.

### 10. Production Integrations Stubbed or Missing (SMS, Mobile Native SDKs, Onboarding)
- **Files:**
  - `apps/api/src/modules/auth/otp.service.ts:52-77, 158-164`
  - `apps/mobile-app/src/services/apiClientFactory.ts:17-31`
  - `apps/mobile-app/src/services/razorpay.ts:74-84` & `CheckoutScreen.tsx:264-292` & `SubscriptionScreen.tsx:130-156`
  - `apps/mobile-app/src/features/vendor/screens/VendorKycScreen.tsx:97-118` & `CatalogueScreen.tsx:62-82`
  - `apps/mobile-app/src/services/notifications.ts:218-241`
  - `apps/mobile-app/src/features/delivery/screens/JobsFeedScreen.tsx:42-45` & `ActiveTripScreen.tsx:134-158`
  - `apps/mobile-app/src/features/vendor/screens/DashboardScreen.tsx:102-111` & `ShopSettingsScreen.tsx:202-209`
  - `apps/mobile-app/src/features/authentication/PhoneEntryScreen.tsx:69-79`
  - `apps/mobile-app/src/stores/customer/cartStore.ts:158-161`
- **Problem:**
  - Backend SMS OTP only has `DevLoggerSmsProvider` (silently returns `200 OK` without sending SMS in production).
  - Mobile API base URL is hardcoded to `10.0.2.2:4000` / `localhost:4000` (`setApiBaseUrl` is never called).
  - `react-native-razorpay` is not installed; checkout and subscription screens expose raw manual `Razorpay Payment ID` / `Signature` text inputs.
  - `VendorKycScreen` and `CatalogueScreen` upload literal dummy strings instead of real files (no document/image picker installed).
  - FCM messaging and native geolocation libraries are not installed; driver online toggle and GPS pings send hardcoded Bengaluru coordinates (`12.9716, 77.5946`).
  - Newly approved vendors with 0 shops hit a dead-end in `ShopSettingsScreen` (no "Create Shop" form).
  - Native Google Sign-In is unimplemented for production builds.
  - `cartStore.ts` stock cap formula `Math.min(q, Math.max(stock, q))` is a mathematical no-op (never caps at `availableStock`).
- **Fix:** Integrate a real SMS provider (MSG91/Twilio/SNS) with failure propagation; inject environment-based mobile API URLs (`react-native-config`); install and link `react-native-razorpay`, image/document pickers, `@react-native-firebase/messaging`, `@react-native-community/geolocation`, and Google Sign-In; remove debug signature inputs from production builds; build the Vendor "Create Shop" screen; fix the cart cap to `Math.min(existing.quantity + safeQty, item.availableStock)`.

### 11. Other Backend Validation & Business-Logic Gaps
- **Files:**
  - `apps/api/src/modules/checkout/checkout.service.ts:66-185` (floating-point `Number` currency math violates AGENTS.md; missing `coupon.validFrom`, `shop.isVerified`, and `shopProduct.isActive` checks)
  - `apps/api/src/modules/products/products.service.ts:229-290` (public product endpoints expose inactive products and unverified shops)
  - `apps/api/src/modules/cart/cart.controller.ts:21` & `checkout.controller.ts:20` (missing `@Roles(UserRole.CUSTOMER)`)
  - `apps/api/src/modules/auth/auth.controller.ts:91-95` (`POST /auth/logout` inline body type breaks with `forbidNonWhitelisted`; `revokeRefreshToken` not scoped to `userId`)
  - `apps/api/src/modules/categories/categories.controller.ts:55` (`Partial<CreateCategoryDto>` erases to `Object`, bypassing DTO validation)
  - `apps/api/src/modules/storage/storage.service.ts:110-165` (presigned PUT URLs omit `content-length`, allowing arbitrary upload sizes; no role guard on `StorageController`)
  - `apps/api/src/modules/shops/shops.service.ts:31-35` & `subscriptions.service.ts:310-330` (expired subscriptions never checked against `endAt >= now`; cancelling revokes access immediately)
  - `apps/api/src/core/queues/queue.service.ts:276-298` (`zrem` before execution risks job loss on crash; no DB reconciliation sweep for expired reservations)

---

## P2 — Infrastructure, DevOps & CI/CD Hardening

### 12. Docker & Nginx Production Security
- **Files:** `infrastructure/nginx/nginx.conf`, `docker-compose.yml`, `infrastructure/docker/Dockerfile.api`, `infrastructure/docker/Dockerfile.admin`, `.dockerignore`, `.env.example`, `infrastructure/scripts/backup-restore.sh`
- **Issues:**
  - **No TLS/HTTPS**: Nginx only listens on port `80` with no `443`, HSTS, CSP, or `Permissions-Policy`. Missing `/assets/` proxy to API and no connection/rate limits on `/realtime/socket.io`.
  - **Exposed internal services & unauthenticated Redis**: Redis has no `--requirepass`, and Postgres (`5432`), Redis (`6379`), MinIO (`9000`/`9001`), API (`4000`), and Admin (`3000`) bind `0.0.0.0`, bypassing Nginx rate limits. Weak default passwords (`yourmart_dev_pwd`, `minioadmin`).
  - **`NODE_ENV` override & CORS mismatch**: `env_file: .env` in `docker-compose.yml` overrides `ENV NODE_ENV=production` in Dockerfiles; `.env.example` `CORS_ORIGINS` omits `http://localhost` (Nginx origin).
  - **Bloated API image & missing migrations**: `Dockerfile.api` copies full `node_modules` (all devDependencies), omits `apps/api/public`, and never runs `prisma migrate deploy`.
  - **Readiness probe**: `apps/api/src/core/health/health.controller.ts:26-56` returns HTTP `200` even when `status: 'degraded'` (should return `503`).
  - **Backups & `.dockerignore`**: `backup-restore.sh` writes unencrypted local dumps with default `umask` and no retention/offsite sync; `.dockerignore` does not exclude `.env.*`.
- **Fix:** Add TLS termination + security headers + `/assets/` routing + WS limits to Nginx; require Redis password and bind internal services to internal Docker network / `127.0.0.1`; split dev vs prod compose files; prune prod `node_modules` (`pnpm deploy --prod`), copy `public/`, and add a migration init step; return `503` on degraded `/health/ready`; encrypt/restrict backups (`umask 077`).

### 13. ESLint Uninstalled & CI Pipeline Coverage Gaps
- **Files:** `package.json:14`, `.eslintrc.js`, `.github/workflows/ci.yml`, `apps/admin-panel/next.config.js:20-22`
- **Issues:**
  - `eslint`, `@typescript-eslint/*`, and `eslint-config-prettier` are not installed anywhere — `pnpm lint` and CI silently fall back to `tsc --noEmit`, and `next.config.js` sets `eslint.ignoreDuringBuilds: true`.
  - CI does not run `@yourmart/mobile-app` Jest tests, API E2E tests, Admin Playwright tests, `prisma migrate deploy`, or `pnpm audit` / container scanning. Missing `permissions: { contents: read }`, `concurrency` cancellation, and SHA-pinned actions.
  - `apps/admin-panel` has zero unit tests and only 4 Playwright specs; `apps/mobile-app` has zero Detox E2E tests.
- **Fix:** Install ESLint + TypeScript/Prettier plugins at the workspace root, remove `ignoreDuringBuilds: true`, expand CI to run migrations + mobile/API/Playwright suites + `pnpm audit`, and harden GitHub Actions workflow permissions.

---

## P3 — Performance, Database Schema, UX & Code Hygiene

### 14. Database Indexes & Query Performance
- **Files:** `apps/api/src/modules/admin/admin.service.ts:48-84`, `apps/api/prisma/schema.prisma`, `apps/api/src/modules/auth/guards/jwt-auth.guard.ts:138-149`
- **Issues:**
  - `AdminService.getDashboardMetrics()` loads every `Order` and `SubscriptionPayment` into memory via `findMany` instead of `prisma.*.aggregate({ _sum })` (OOM risk at scale).
  - Missing Prisma indexes on `RefreshToken.tokenHash`, `DeliveryAssignment(deliveryId, partnerId)`, `Delivery.status`, and `Order.reservationExpiresAt`.
  - `JwtAuthGuard` hits PostgreSQL on every authenticated request without short-TTL Redis caching for `isActive`/role checks.
  - `ProductVariant` exists in schema, but `CartItem`/`OrderItem` lack `variantId`; `Review` and `ServiceArea` models have no backend modules.

### 15. Admin Panel UX & Completeness
- **Files:** `apps/admin-panel/src/app/*/page.tsx`, `apps/admin-panel/src/components/sidebar.tsx`
- **Issues:**
  - All data tables (`vendors`, `shops`, `orders`, `payments`, `users`, `audit-logs`) fetch page 1 only and discard pagination metadata.
  - Sidebar and destructive actions ignore `subRoles` / `permissions`.
  - `users/page.tsx` fires un-debounced search requests on every keystroke without `AbortController`.
  - `coupons/page.tsx` uses 4 chained `window.prompt()` calls and lacks edit/deactivate; `delivery/page.tsx` has no driver rejection/KYC review; `orders/page.tsx` has no detail drawer or admin actions.
  - `settings/page.tsx:147` is missing `p-8 max-w-7xl mx-auto w-full` container padding.

### 16. Mobile & Shared Packages Hygiene
- **Files:** `packages/api-client/src/index.ts:69-71`, `apps/mobile-app/src/features/customer/screens/OrderTrackingScreen.tsx`, `apps/mobile-app/src/services/geocoding.ts`, `apps/admin-panel/tailwind.config.ts`
- **Issues:**
  - `YourMartApiClient` caches `accessTokenOverride` after a 401 refresh and prefers it over `getAccessToken()`, risking stale token reuse on logout/account switch.
  - `OrderTrackingScreen` has no live driver map; Customer `Review` screen is still a placeholder; `DeliveryJobDetail` ignores `route.params.jobId`.
  - `geocoding.ts` calls public `nominatim.openstreetmap.org` directly from client devices (violates Nominatim's 1 req/s commercial usage policy — proxy through backend or use Google Maps/Mapbox).
  - `CURRENT_APP_VERSION = '1.0.0'` is hardcoded in JS instead of reading native binary version; `HomeScreen.tsx:183` hardcodes `"DELIVERY IN 15 MINS"`.
  - `apps/admin-panel` declares and transpiles all 6 `@yourmart/*` packages without importing any, duplicating `packages/ui-tokens` colors in `tailwind.config.ts`.

---

## Suggested Execution Order

- [ ] **Sprint 1 — Security & Payment Integrity (P0):** Fix IDORs (`OrdersService`, `DeliveryService`), hide delivery OTP, harden Razorpay order/subscription verification & webhooks, enforce `PermissionsGuard`, fix WS CSWSH & 500 error leakage, migrate mobile tokens to Keychain.
- [ ] **Sprint 2 — Concurrency & Core Order/Delivery Flow (P1):** Fix `SubscriptionsController` `vendorId`, wire `createDeliveryForOrder`, make order/delivery/refund/refresh-token transitions atomic, sort inventory batch locks, fix floating-point currency math, replace `generateOrderNumber()`.
- [ ] **Sprint 3 — Production Native Integrations (P1):** Wire real SMS OTP provider, env-configured mobile API URL, native Razorpay/file-picker/FCM/GPS/Google Sign-In, Vendor "Create Shop" flow, and cart stock cap fix.
- [ ] **Sprint 4 — DevOps, CI & Polish (P2–P3):** Harden Nginx (TLS, headers, WS limits) & Docker Compose (Redis auth, internal networking, prod pruning, migrations), install ESLint & expand CI tests, add missing DB indexes, replace `findMany` metrics with `aggregate`, and add Admin pagination/modals.
