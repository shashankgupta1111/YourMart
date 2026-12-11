# YourMart — Phase 1–8 Technical Architecture & Implementation Plan

> **Status:** Phase 0 Architecture Blueprint (Gate 0 Deliverable)  
> **Canonical Reference:** [PRODUCTION_PLAN.md](./PRODUCTION_PLAN.md) · [AGENTS.md](../../AGENTS.md) · [project.md](../../project.md)  
> **Target Stack:** pnpm Monorepo · NestJS Modular Monolith (`apps/api`) · PostgreSQL 15 + PostGIS + Prisma 5 · Redis 7 + BullMQ · Socket.IO · Next.js 14 (`apps/admin-panel`) · Unified React Native 0.74.1 (`apps/mobile-app`)

---

## 1. Executive Summary & Gate 0 Alignment

This document translates the canonical [PRODUCTION_PLAN.md](./PRODUCTION_PLAN.md) into an actionable, codebase-verified engineering specification for Phases 1–8. Every design decision below preserves working modular-monolith and shared-package code while closing the production gaps identified in the Phase 0 codebase audit:

1. **Multi-Account Identity Isolation:** Evolve `User.phone @unique` in `apps/api/prisma/schema.prisma` to composite `(phone, role)` identity so one phone number can independently hold separate `CUSTOMER`, `VENDOR`, and `DELIVERY_PARTNER` accounts with isolated sessions, JWT contexts, refresh tokens, and FCM device registrations.
2. **Unified Mobile App Consolidation:** Stand up `apps/mobile-app` (React Native 0.74.1) with an explicit Account/Workspace Selector and isolated per-account Keychain storage, Zustand stores, and TanStack Query caches, gradually migrating screens from `apps/customer-app`, `apps/vendor-app`, and `apps/delivery-app` while replacing static mock stores with live `@yourmart/api-client` calls.
3. **Transaction & Payment Integrity:** Wire real Razorpay Order & Refund REST APIs, enforce single-execution `InventoryService.commitStockBatch()` via an atomic `inventory_committed_at` guard across client verification and webhook settlement, and implement BullMQ 15-minute stock reservation expiry.
4. **Realtime, Push, Spatial & Admin Security:** Implement the `/realtime` Socket.IO gateway (matching `infrastructure/nginx/nginx.conf`), FCM push + notification persistence, PostGIS `ST_DWithin` spatial queries in `CustomerService.findNearbyShops()`, and `httpOnly` secure cookie authentication for `apps/admin-panel` with restricted CORS.

---

## 2. Codebase Grounding: Reusable Assets & Critical Defects

### 2.1 Verified Reusable Assets (Preserve & Extend)

| Asset / Module | Location | Verified Behavior to Reuse |
|---|---|---|
| **Global API Envelopes & Validation** | `apps/api/src/main.ts`, `src/core/interceptors/transform.interceptor.ts`, `src/core/filters/all-exceptions.filter.ts` | `TransformInterceptor` (`{ success, data, message, meta }`), `AllExceptionsFilter` (`{ success: false, error }`), global `ValidationPipe` (`whitelist`, `forbidNonWhitelisted`, `transform`). |
| **Token & Auth Primitives** | `apps/api/src/modules/auth/token.service.ts`, `guards/*.ts` | RFC-7519 HMAC-SHA256 JWT (`15m`), SHA-256 hashed rotating `RefreshToken` (`7d`) with revoked-token reuse detection (`revokeAllUserTokens`), `JwtAuthGuard`, `RolesGuard`, `PermissionsGuard`. |
| **Atomic Inventory Concurrency** | `apps/api/src/modules/inventory/inventory.service.ts` | Single-statement conditional SQL updates `reserveStockBatch()` (`WHERE quantity >= $qty`), `releaseStockBatch()`, and `commitStockBatch()`. |
| **Deterministic Checkout & Order SM** | `apps/api/src/modules/checkout/checkout.service.ts`, `apps/api/src/modules/orders/orders.service.ts` | Server-side subtotal/delivery/packaging (₹10)/5% GST/coupon computation in paise, strict `ALLOWED_TRANSITIONS` state machine, automatic `releaseStockBatch()` on `REJECTED` / `CANCELLED`. |
| **PII-Sanitized Dispatch** | `apps/api/src/modules/delivery/delivery.service.ts` | `getAvailableJobs()` strips customer street/phone before acceptance; atomic `UNASSIGNED -> ASSIGNED` claim + 6-digit handover OTP. |
| **Shared Monorepo Packages** | `packages/shared-types`, `shared-constants`, `shared-utils`, `validation`, `ui-tokens`, `api-client` | Shared enums (`UserRole`, `OrderStatus`, `PaymentStatus`, etc.), `rupeesToPaise`, `formatCurrency`, `normalizePhoneNumber`, Zod schemas, Emerald `#10b981` tokens, and `YourMartApiClient`. |
| **Mobile UI Primitives** | `apps/customer-app`, `vendor-app`, `delivery-app` under `src/components/` | `SplashScreen.tsx`, `Shimmer.tsx`, `Icon.tsx`, monorepo `metro.config.js`, and generated launcher icons (`scripts/generate-app-icons.py`). |
| **Container & Proxy Topology** | `docker-compose.yml`, `infrastructure/docker/*`, `infrastructure/nginx/nginx.conf` | PostGIS 15 + Redis 7 + MinIO stack, multi-stage non-root Dockerfiles, Nginx `/api/v1/auth/` (`5r/s`) & `/api/` (`30r/s`) rate limits and `/realtime/` WebSocket proxy. |

### 2.2 Critical Defects & Architectural Gaps Identified

| ID | Area | Current Codebase Defect | Target Fix Phase |
|---|---|---|---|
| **DEF-01** | **Account Model** | `User.phone` is `@unique` (`apps/api/prisma/schema.prisma:98`), blocking separate Customer, Vendor, and Delivery accounts on the same phone number. `DeviceToken.deviceToken` is `@unique` (`:179`), causing cross-account push token overwrites. | Phase 1 |
| **DEF-02** | **Vendor Order Authz Bug** | `VendorOrdersController` (`apps/api/src/modules/orders/vendor-orders.controller.ts:34,55,65,81,98,114`) injects `@CurrentUser('sub')` (User ID) as `vendorId`, and `OrdersService.updateStatus` / `getOrderById` compares `order.shop.vendorId !== actorId` (`Shop.vendorId` is `Vendor.id`, not `User.id`), breaking vendor order actions when `Vendor.id !== User.id`. | Phase 1 |
| **DEF-03** | **Inventory Math & Commit** | `InventoryService.commitStockBatch()` is never called in `PaymentsService` (`payments.service.ts`), leaving `reserved_quantity` stuck forever. Additionally, `reserveStockBatch()` decrements `quantity` while `getStock()`, `getShopInventory()`, and `checkout.service.ts:110` compute `quantity - reservedQuantity`, double-subtracting reserved units. | Phase 1 & 4 |
| **DEF-04** | **Stubbed Razorpay** | `RazorpayService.createOrder()` (`razorpay.service.ts:27`) generates random `order_<hex>` IDs instead of calling Razorpay Orders API; `issueRefund()` (`payments.service.ts:258`) never calls Razorpay Refunds API. | Phase 4 |
| **DEF-05** | **Dev OTP & Log-Only SMS** | `OtpService.sendOtp()` (`otp.service.ts:30`) logs codes instead of SMS provider dispatch; test bypass `9999999999` / `123456` runs unconditionally (`:31,68`) without `NODE_ENV` / feature-flag guard. | Phase 1 |
| **DEF-06** | **No Prisma Migrations** | `apps/api/prisma/migrations/` does not exist; schema changes are not reproducible across environments. | Phase 1 |
| **DEF-07** | **In-Memory Geo Filter** | `CustomerService.findNearbyShops()` (`customer.service.ts:42`) loads all open, verified shops and runs JS Haversine filtering rather than PostGIS `ST_DWithin` over a `GIST` index. | Phase 1 |
| **DEF-08** | **Insecure CORS & Admin Auth** | `apps/api/src/main.ts:19` sets `enableCors({ origin: '*', credentials: true })`. `apps/admin-panel/src/lib/api.ts:19` uses `localStorage.getItem('ym_admin_token')`, lacks `/login`, and falls back to demo data. | Phase 1 & 6 |
| **DEF-09** | **Mocked Mobile Apps** | `apps/customer-app`, `vendor-app`, and `delivery-app` render local Zustand demo data (`useAuthStore`, `useVendorStore`, `useDriverStore`) with no `@yourmart/api-client` calls or OTP screens. | Phase 2 & 3 |
| **DEF-10** | **Missing Realtime/Queues/FCM/S3** | Socket.IO gateway (`/realtime`), BullMQ workers (15m `STOCK_RESERVATION_TTL_MINUTES` expiry), Firebase Admin FCM sender, `Notification` table, and S3/MinIO presigned upload service are unimplemented. | Phase 1 & 5 |
| **DEF-11** | **CI, Docker, Backup & Test Drift** | `pnpm typecheck` is a silent no-op (0/11 workspaces define it); `pnpm lint` fails (`eslint` missing); `ci.yml` sets `JWT_SECRET` instead of `JWT_ACCESS_SECRET` and runs `setup-node` before `pnpm/action-setup`; `pnpm@9.0.0` drifts from `8.9.0`; `payments.service.spec.ts` fails 2/93 tests (`mockPrisma.refund.create` returns `undefined`); `Dockerfile.api` drops Prisma client/`packages/*`, `Dockerfile.admin` copies missing `public/`; `backup-restore.sh` uses `docker exec -t` (corrupting `.sql.gz`); `delivery-app` bundle IDs mismatch (`com.yourmart.partner` vs `com.yourmart.delivery`) and iOS uses `HelloWorld.xcodeproj`. | Phase 1 & 2 |

---

## 3. Separate Customer / Vendor / Delivery Account Identity Design

### 3.1 Schema Evolution Strategy (Zero Data Loss)

Rather than splitting `users` into three separate tables (which would break foreign keys on `orders`, `carts`, `addresses`, `refresh_tokens`, `device_tokens`, and `audit_logs`), we evolve `User` to represent a **scoped account identity** keyed by `(phone, role)` while keeping every existing UUID primary key intact:

```prisma
// apps/api/prisma/schema.prisma (Target Phase 1 Evolution)
model User {
  id              String         @id @default(uuid()) @db.Uuid
  phone           String         @db.VarChar(15)
  email           String?        @db.VarChar(255)
  passwordHash    String?        @map("password_hash") @db.VarChar(255)
  name            String?        @db.VarChar(255)
  role            UserRole       @default(CUSTOMER)
  isActive        Boolean        @default(true) @map("is_active")
  createdAt       DateTime       @default(now()) @map("created_at") @db.Timestamptz
  updatedAt       DateTime       @updatedAt @map("updated_at") @db.Timestamptz
  ...
  @@unique([phone, role], map: "users_phone_role_key")
  @@unique([email, role], map: "users_email_role_key")
  @@index([phone])
  @@map("users")
}
```

**Why this preserves existing data safely:**
- Every existing row in `users` already has a distinct `id` (`UUID`) and `role` (`CUSTOMER`, `VENDOR`, `DELIVERY_PARTNER`, `ADMIN`).
- The Prisma migration executes `DROP INDEX "users_phone_key"`, `DROP INDEX "users_email_key"`, and creates `UNIQUE ("phone", "role")` and `UNIQUE ("email", "role")` — **zero row rewrites and zero broken foreign keys** in `seed.ts` or existing databases.
- One phone number (`9876543210`) can now own three completely isolated `users` rows:
  - `id: uuid-cust, phone: "9876543210", role: CUSTOMER` -> owns `Address[]`, `Cart[]`, customer `Order[]`, `Review[]`.
  - `id: uuid-vend, phone: "9876543210", role: VENDOR` -> owns `Vendor` -> `Shop[]`, `Subscription[]`.
  - `id: uuid-dlv,  phone: "9876543210", role: DELIVERY_PARTNER` -> owns `DeliveryPartner` -> `DeliveryAssignment[]`.

**Supporting Token & Push Isolation Updates:**
- **`RefreshToken`**: Add `accountType UserRole` (backfilled from `users.role`) and `deviceId String? @db.VarChar(128)` so revoking or rotating a Vendor refresh token on a device never revokes the Customer refresh token on the same device.
- **`DeviceToken`**: Change `@unique` on `deviceToken` to `@@unique([userId, deviceToken])` and add `accountType UserRole` (backfilled from `users.role`). Previously, `AuthService.registerDevice()` did `upsert({ where: { deviceToken } })`, which overwrote `userId` whenever the user logged into another role on the same handset.

### 3.2 Explicit Account Context in OTP, JWT & Refresh Flow

```mermaid
sequenceDiagram
    participant App as Mobile App (Account Selector)
    participant API as AuthController / AuthService
    participant Redis as Redis OTP Store
    participant DB as PostgreSQL (users / refresh_tokens)

    App->>API: POST /api/v1/auth/send-otp { phone, accountType }
    Note over API,Redis: Key: auth:otp:{accountType}:{phone} (TTL 300s)
    API->>Redis: Store 6-digit OTP + cooldown + attempts scoped by accountType
    API-->>App: 200 OK { cooldownSeconds }

    App->>API: POST /api/v1/auth/verify-otp { phone, otp, accountType, deviceToken?, platform? }
    API->>Redis: Verify & delete auth:otp:{accountType}:{phone}
    API->>DB: Find or create User by unique (phone, role=accountType)
    Note over API,DB: Never auto-elevates CUSTOMER to ADMIN.<br/>VENDOR / DELIVERY_PARTNER creates User + PENDING onboarding state.
    API->>DB: Create RefreshToken (userId, accountType, tokenHash)
    API-->>App: 200 OK { accessToken (15m, scoped), refreshToken (7d, scoped), user }
```

**API & Token Contract Rules:**
1. **`SendOtpDto` & `VerifyOtpDto` (`apps/api/src/modules/auth/dto/`)**:
   - Add `accountType: UserRole` restricted via `@IsIn([UserRole.CUSTOMER, UserRole.VENDOR, UserRole.DELIVERY_PARTNER])` (rejects `ADMIN` on mobile OTP endpoints).
   - Sync Zod schemas in `packages/validation/src/index.ts`.
2. **JWT Payload (`AuthenticatedUser`)**:
   - Include `sub` (`user.id`), `phone`, `role` (`UserRole`), `accountType` (`UserRole`), `sessionId` (`refreshToken.id`), `vendorId?`, `partnerId?`, `subRoles?`, `permissions?`.
   - `TokenService` must fail startup in `NODE_ENV=production` if `JWT_ACCESS_SECRET` or `JWT_REFRESH_SECRET` is missing or matches dev defaults.
3. **Refresh Rotation (`POST /api/v1/auth/refresh`)**:
   - Returns `{ accessToken, refreshToken, accountType }` and enforces `record.user.role === record.accountType`.
4. **Backend Ownership Guards (`ResourceOwnershipGuard` & Services)**:
   - Fix `VendorOrdersController` (DEF-02): introduce `@CurrentUser('vendorId')` + a `VendorGuard` (or check in `ResourceOwnershipGuard`) verifying `user.vendorId` exists and matches `shop.vendorId`. Never pass `user.sub` as `vendorId`.
   - Enforce `ResourceOwnershipGuard` consistently across `/vendor/shops/:shopId/*`, `/vendor/orders/*`, `/customer/addresses/*`, `/orders/*`, and `/delivery/*`.
5. **Production OTP Hardening (DEF-05)**:
   - Remove unconditional `9999999999` / `123456` bypass; gate test OTP strictly behind `NODE_ENV === 'test'` or explicit `ALLOW_TEST_OTP=true` (blocked when `NODE_ENV === 'production'`).
   - Abstract `SmsProvider` (MSG91/Twilio HTTP adapter with circuit-breaker logging in dev).

---

## 4. Unified Mobile Application (`apps/mobile-app`) & Gradual Migration Plan

### 4.1 Workspace Architecture & Navigation Trees

`apps/mobile-app` (`@yourmart/mobile-app`, React Native 0.74.1, TypeScript strict) consolidates Customer, Vendor, and Delivery Partner experiences under one Android (`com.yourmart.app`) and iOS (`com.yourmart.app`) binary while keeping `apps/customer-app`, `apps/vendor-app`, and `apps/delivery-app` untouched as reference sources until Phase 8 retirement.

```text
RootNavigator
├── SplashGate (reusable animated SplashScreen + Keychain session hydration)
├── AccountSelectorNavigator (Workspace cards: Customer | Vendor | Delivery Partner)
│   └── AccountSwitcherScreen (shows signed-in badge per role, triggers session switch or Auth)
├── AuthNavigator (parameterized by target accountType)
│   ├── PhoneEntryScreen (accountType banner + Send OTP)
│   └── OtpVerifyScreen (6-digit input + resend timer + deviceToken registration)
├── CustomerNavigator (activeAccountType === CUSTOMER)
│   ├── CustomerTabs: HomeScreen | OrdersHistoryScreen | NotificationsScreen | ProfileScreen
│   └── CustomerStack: ShopScreen | ProductDetailScreen | CartScreen | CheckoutScreen | OrderTrackingScreen | AddressBookScreen | ReviewScreen
├── VendorNavigator (activeAccountType === VENDOR)
│   ├── VendorOnboardingStack (when !vendorId or KYC PENDING/REJECTED): VendorKycScreen | KycStatusScreen
│   ├── VendorTabs: DashboardScreen | LiveOrdersScreen | CatalogueScreen | SubscriptionScreen | ShopSettingsScreen
│   └── VendorStack: OrderDetailScreen | InventoryScreen | MultiShopScreen | DeliveryConfigScreen | SalesReportScreen
└── DeliveryNavigator (activeAccountType === DELIVERY_PARTNER)
    ├── DeliveryOnboardingStack (when !partnerId or !isVerified): PartnerKycScreen | KycStatusScreen
    ├── DeliveryTabs: JobsFeedScreen | ActiveTripScreen | EarningsScreen | DriverProfileScreen
    └── DeliveryStack: JobDetailScreen | DeliveryHistoryScreen | NotificationsScreen
```

### 4.2 Strict Session & State Isolation Architecture

To guarantee zero cross-account data leakage when switching between Customer, Vendor, and Delivery Partner workspaces:

1. **Keychain/Keystore Namespacing (`react-native-keychain`)**:
   - Store credentials under role-scoped service keys: `ym.session.CUSTOMER`, `ym.session.VENDOR`, `ym.session.DELIVERY_PARTNER`.
   - `useSessionRegistryStore` holds metadata `{ activeAccountType, sessions: Record<AccountType, SessionSlot> }` in memory; switching to a role with a valid refresh/access token swaps the active session immediately, while switching to an unauthenticated role routes to `AuthNavigator` with `{ accountType }`.
2. **Request-Bound API Client (`services/apiClientFactory.ts`)**:
   - Wrap `@yourmart/api-client` with per-account instances (or an interceptor that captures `accountType` at request initiation, refreshes tokens atomically per `accountType` with a mutex promise, and aborts/ignores responses if `activeAccountType` changed mid-flight).
3. **Isolated TanStack Query Clients**:
   - Maintain a `Map<AccountType, QueryClient>` in `QueryProvider` (or clear + namespace all query keys with `[accountType, userId, ...]`). Separate `QueryClient` instances per `AccountType` guarantee Customer cached shops/carts can never bleed into Vendor or Delivery queries, and `logout(accountType)` calls `queryClients[accountType].clear()` without disturbing other signed-in workspaces.
4. **Independent Role-Scoped Zustand Stores**:
   - `stores/customer/cartStore.ts`, `stores/customer/addressStore.ts`
   - `stores/vendor/vendorWorkspaceStore.ts`
   - `stores/delivery/driverSessionStore.ts`
   - Each store exposes `reset()` invoked on `logout(accountType)` or `userId` change.
5. **Deep Links & Push Notification Routing**:
   - Scheme `yourmart://customer/orders/:id`, `yourmart://vendor/orders/:id`, `yourmart://delivery/jobs/:id`.
   - Incoming FCM payload includes `{ targetAccountType, route, entityId }`. If `targetAccountType !== activeAccountType`, prompt/switch (only if a valid session exists for `targetAccountType`) before navigating; otherwise queue the route until the user authenticates into `targetAccountType`.

### 4.3 Gradual Migration Matrix (Phases 2–8)

| Phase | Source Workspace(s) | Target in `apps/mobile-app` | Migration Actions & Parity Gate |
|---|---|---|---|
| **Phase 2** | `src/components/{Icon,Shimmer,SplashScreen}.tsx`, `packages/ui-tokens`, `packages/api-client` | `src/components/`, `src/app/`, `src/navigation/`, `src/features/authentication/`, `src/features/account-selector/` | Scaffold RN 0.74.1 Android/iOS project (`com.yourmart.app`), wire Keychain + isolated QueryClients + Account Selector + OTP login, pass Gate 2 isolation tests & builds. |
| **Phase 3A** | `apps/customer-app` (`HomeScreen`, `ShopScreen`, `CartScreen`, `CheckoutScreen`, `OrderTrackingScreen`, `OrdersHistoryScreen`, `ProfileScreen`) | `src/features/customer/` | Replace `useAuthStore` / `useCartStore` mock arrays with live `/customer/home`, `/customer/shops/nearby`, `/shops/:id/products`, `/cart`, `/checkout/preview`, `/checkout/create-order`, `/orders`, `/customer/addresses` APIs. Add loading/error/empty states & review flow. |
| **Phase 3B** | `apps/vendor-app` (`DashboardScreen`, `LiveOrdersScreen`, `CatalogueScreen`, `SubscriptionScreen`, `ShopSettingsScreen`) | `src/features/vendor/` | Replace `useVendorStore` mock data with live `/vendor/*`, `/vendor/shops/*`, `/vendor/orders/*`, `/vendor/shops/:id/inventory`, `/subscriptions/*` APIs. Add KYC onboarding & S3 presigned document/product image upload. |
| **Phase 3C** | `apps/delivery-app` (`JobsFeedScreen`, `ActiveTripScreen`, `EarningsScreen`, `DriverProfileScreen`) | `src/features/delivery/` | Replace `useDriverStore` mock data with live `/delivery/register`, `/delivery/availability`, `/delivery/jobs`, `/delivery/jobs/:id/accept|picked-up|delivered|location`, `/delivery/earnings`. Fix bundle IDs under unified `com.yourmart.app`. |
| **Phase 4–5** | N/A (new integrations) | `src/services/{razorpay,realtime,notifications}.ts` | Wire `react-native-razorpay` SDK, `socket.io-client` (`/realtime`), and `@react-native-firebase/messaging` FCM handlers into unified mobile shell. |
| **Phase 8** | `apps/customer-app`, `apps/vendor-app`, `apps/delivery-app` | **Retired** | Only after Gate 7 full verification + production pilot parity sign-off, remove the 3 legacy app directories from `pnpm-workspace.yaml` and archive/delete them. |

---

## 5. Payment & Atomic Inventory Settlement Architecture

### 5.1 End-to-End Checkout, Reservation, Settlement & Expiry Flow

```mermaid
sequenceDiagram
    participant C as Customer (Mobile)
    participant API as Orders / Payments API
    participant DB as PostgreSQL (Prisma Tx)
    participant Q as BullMQ (Redis)
    participant RZP as Razorpay API
    participant RT as Socket.IO + FCM

    C->>API: POST /checkout/create-order { addressId, paymentMethod, couponCode? }
    API->>DB: $transaction: reserveStockBatch() [qty -= n, reserved += n WHERE qty >= n]
    API->>DB: Create Order (PENDING, reservationExpiresAt=+15m), OrderItem[], Payment (PENDING), clear Cart
    API->>Q: Enqueue stock-reservation-expiry (delay=15m, jobId=expire-order-{orderId})
    API-->>C: 201 Created { order }

    alt paymentMethod === ONLINE_RAZORPAY
        C->>API: POST /payments/razorpay/order { orderId }
        API->>RZP: POST /v1/orders { amount: totalPaise, currency: "INR", receipt: orderNumber }
        RZP-->>API: { id: rzpOrderId }
        API->>DB: Update Payment.razorpayOrderId
        API-->>C: { razorpayOrderId, amountPaise, keyId }
        C->>RZP: Native Razorpay Checkout SDK
        RZP-->>C: { razorpay_payment_id, razorpay_signature }

        par Client Verification
            C->>API: POST /payments/razorpay/verify
            API->>API: Verify HMAC-SHA256 signature
        and Async Webhook (Authoritative)
            RZP->>API: POST /payments/razorpay/webhook (order.paid / payment.captured)
            API->>API: Verify Webhook HMAC-SHA256 signature
        end

        API->>DB: $transaction: Idempotent Settlement
        Note over DB: 1. Check PaymentWebhookEvent.eventId unique (for webhooks)<br/>2. UPDATE orders SET inventory_committed_at = NOW()<br/>   WHERE id = $orderId AND inventory_committed_at IS NULL<br/>3. If row updated -> commitStockBatch() [reserved -= n]<br/>4. Mark Payment & Order paymentStatus = COMPLETED
        API->>Q: Remove job expire-order-{orderId}
        API->>RT: Emit order.paid / new_order to shop:{shopId} & user:{userId}
    else Reservation Expired (15m) or Payment Cancelled
        Q->>API: Process stock-reservation-expiry(orderId)
        API->>DB: $transaction: If status===PENDING && paymentStatus!==COMPLETED && inventoryCommittedAt===NULL
        API->>DB: releaseStockBatch() [qty += n, reserved -= n] & Order -> CANCELLED
        API->>RT: Notify customer of reservation expiry
    end
```

### 5.2 Concurrency & Idempotency Invariants

1. **At-Most-Once Inventory Commit (`inventory_committed_at`)**:
   - Add `inventoryCommittedAt DateTime? @map("inventory_committed_at") @db.Timestamptz` and `reservationExpiresAt DateTime? @map("reservation_expires_at") @db.Timestamptz` to `Order` in `schema.prisma`.
   - Both `verifyOrderPayment()` and `processWebhook()` execute a conditional update `UPDATE orders SET inventory_committed_at = NOW() WHERE id = $orderId::uuid AND inventory_committed_at IS NULL`. Only the winning transaction calls `InventoryService.commitStockBatch()`; concurrent or duplicate calls see `0` rows affected and skip stock mutation safely.
2. **Cancellation / Rejection Stock Restoration Symmetry**:
   - Update `OrdersService.updateStatus()` (`REJECTED` / `CANCELLED`):
     - If `order.inventoryCommittedAt === null` (stock is still in `reservedQuantity`), call `releaseStockBatch()` (`quantity += n`, `reserved_quantity -= n`).
     - If `order.inventoryCommittedAt !== null` (stock was already committed, e.g. vendor rejects/cancels after payment), restore shelf stock (`quantity += n` ONLY, without touching `reserved_quantity`) via a dedicated `InventoryService.restockCommittedBatch()` method! This prevents corrupting `reserved_quantity` for other concurrent orders.
3. **COD Order Lifecycle**:
   - For `CASH_ON_DELIVERY`, stock remains reserved during `PENDING` and is committed atomically (`commitStockBatch()` + set `inventoryCommittedAt`) when the vendor transitions `PENDING -> ACCEPTED` (or auto-released if `PENDING` expires after `ORDER_AUTO_CANCEL_TIMEOUT_MINUTES`).
4. **Razorpay SDK & Refunds**:
   - Replace stubbed `RazorpayService.createOrder()` with real Razorpay REST/SDK calls (using `razorpay` npm package or typed `fetch` with HTTP timeout + retry on 5xx, never retrying non-idempotent failures blindly).
   - Add `razorpayRefundId` to `Refund` model; `PaymentsService.issueRefund()` calls Razorpay Refunds API inside an outbox/reconciliation-safe flow and reconciles `refund.processed` / `refund.failed` webhooks.

---

## 6. Realtime, Push Notifications, Admin Auth & PostGIS Design

### 6.1 Socket.IO Realtime Gateway (`apps/api/src/modules/realtime/`)

- **Endpoint & Adapter:** `@WebSocketGateway({ namespace: '/realtime', path: '/realtime/socket.io', cors: { origin: allowedOrigins, credentials: true } })` — matches `infrastructure/nginx/nginx.conf` (`location /realtime/`). Backed by `@socket.io/redis-adapter` using `REDIS_URL`.
- **Handshake Authentication:** Validates Bearer JWT on `client.handshake.auth.token`, attaches `{ sub, role, accountType, vendorId, partnerId }`, and auto-joins authorized rooms:
  - `user:{sub}` (Customer/Vendor/Driver personal updates)
  - `shop:{shopId}` (verified `shop.vendorId === user.vendorId`)
  - `order:{orderId}` (verified customer owner, shop vendor owner, or assigned driver)
  - `delivery:{deliveryId}` / `fleet:city:{city}` (verified `isVerified` delivery partner)
  - `admin:ops` (verified `ADMIN`)
- **Core Events:** `order:created`, `order:status_changed`, `payment:status_changed`, `delivery:job_available`, `delivery:assigned`, `delivery:location_updated`, `inventory:low_stock`.
- **Resilience:** Mobile client reconnects with exponential backoff, re-authenticates room subscriptions, and triggers TanStack Query invalidation on reconnect so missed events while offline are reconciled from REST state.

### 6.2 BullMQ Workers & FCM Push Notifications (`apps/api/src/modules/notifications/`)

- **BullMQ Queues (`@nestjs/bullmq` on Redis 7):**
  1. `stock-reservations`: Delayed 15-minute expiry jobs (`STOCK_RESERVATION_TTL_MINUTES`).
  2. `notifications`: Async FCM push fan-out + retry with exponential backoff + invalid token deactivation (`DeviceToken.isActive = false` on `messaging/registration-token-not-registered`).
  3. `order-timeouts`: Auto-cancel unaccepted orders past `ORDER_AUTO_CANCEL_TIMEOUT_MINUTES` (10m).
- **Notification Persistence:** Add `Notification` model (`id, userId, accountType, title, body, type, data Json?, isRead, readAt?, createdAt`) with REST endpoints `GET /notifications`, `GET /notifications/unread-count`, `PATCH /notifications/:id/read`, `PATCH /notifications/read-all`.

### 6.3 Admin `httpOnly` Cookie Auth, CORS & Upload Security

- **API CORS Hardening (`apps/api/src/main.ts`)**: Replace `origin: '*'` with comma-separated `CORS_ORIGINS` allowlist (`process.env.CORS_ORIGINS?.split(',')`).
- **Admin Authentication (`/api/v1/admin/auth/*` + `apps/admin-panel`)**:
  - Add `POST /admin/auth/login` (email + password verified via `bcrypt.compare(password, user.passwordHash)` + `UserRole.ADMIN` check), `POST /admin/auth/refresh`, `POST /admin/auth/logout`, `GET /admin/auth/me`.
  - Issue `httpOnly`, `Secure` (in production), `SameSite=Lax` cookies (`ym_admin_access` 15m, `ym_admin_refresh` 7d) + update `JwtAuthGuard` to extract JWT from either `Authorization: Bearer` header (mobile) or `ym_admin_access` cookie (admin web) with Origin/Referer CSRF verification on state-changing admin requests.
  - Update `apps/admin-panel/src/lib/api.ts` to use `credentials: 'include'`, remove `localStorage.getItem('ym_admin_token')`, add `/login` page + Next.js `middleware.ts` auth redirect, and strip silent demo fallbacks when `NODE_ENV === 'production'`.
- **Object Storage (`apps/api/src/modules/storage/`)**: Implement S3/MinIO presigned upload URLs (`@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner`) enforcing `FILE_UPLOAD_LIMITS` from `@yourmart/shared-constants` (10 MB KYC PDF/images, 5 MB product images, strict MIME allowlist).

### 6.4 PostGIS `ST_DWithin` Spatial Optimization

- **Schema & Migration (`Agent 3`):** Add `location geography(Point, 4326)` generated/trigger-maintained column on `shops` (and `delivery_partners`) with `CREATE INDEX shops_location_gix ON shops USING GIST (location);`.
- **Query Rewrite (`CustomerService.findNearbyShops()`):** Replace full-table `prisma.shop.findMany` + JS Haversine loop with a parameterized `$queryRaw` query using `ST_DWithin(s.location, ST_SetSRID(ST_MakePoint($lng, $lat), 4326)::geography, LEAST($searchRadiusM, s.delivery_radius_km * 1000))` and `ORDER BY ST_Distance(...) ASC` with `LIMIT`/`OFFSET` pagination.

---

## 7. Phase 1–8 Execution Plan, Dependencies, Effort & Risk Register

### 7.1 Agent Dependency Graph

```mermaid
flowchart TD
    G0["Phase 0: Audit & Architecture<br/>(Agents 0, 1, 12)"] --> G1_DB["Phase 1: Prisma Migrations & PostGIS<br/>(Agent 3)"]
    G0 --> G1_SEC["Phase 1: Auth, Account Isolation & CORS<br/>(Agent 4)"]
    G0 --> G1_CI["Phase 1: CI, Typecheck & Spec Fixes<br/>(Agent 12)"]

    G1_DB --> G1_API["Phase 1: Backend Contracts & Ownership Fixes<br/>(Agent 2)"]
    G1_SEC --> G1_API
    G1_CI --> G1_API

    G1_API --> P2["Phase 2: Unified Mobile Foundation & Selector<br/>(Agent 5 + Agent 4 Review)"]
    G1_API --> P4["Phase 4: Razorpay & Atomic Settlement<br/>(Agent 9 + Agents 2, 3)"]
    G1_API --> P5["Phase 5: Socket.IO, BullMQ & FCM<br/>(Agent 10 + Agent 2)"]
    G1_API --> P6["Phase 6: Admin Cookie Auth & Portal<br/>(Agent 11 + Agents 2, 4)"]

    P2 --> P3C["Phase 3: Customer Migration<br/>(Agent 6)"]
    P2 --> P3V["Phase 3: Vendor Migration<br/>(Agent 7)"]
    P2 --> P3D["Phase 3: Delivery Migration<br/>(Agent 8)"]

    P3C --> P4_INT["Phase 4/5 Mobile Wiring<br/>(Agents 5, 6, 7, 8, 9, 10)"]
    P3V --> P4_INT
    P3D --> P4_INT
    P4 --> P4_INT
    P5 --> P4_INT

    P4_INT --> P7["Phase 7: Full System E2E & Security Verification<br/>(Agent 12 + All Agents)"]
    P6 --> P7
    P7 --> P8["Phase 8: Staging, Pilot & Legacy App Retirement<br/>(Agents 0, 12 + All)"]
```

### 7.2 Phase Milestones & Estimated Effort

| Phase | Target Window | Lead / Participating Agents | Estimated Effort (Engineering Days) | Exit Gate Criteria |
|---|---|---|---|---|
| **Phase 0** | Week 1 | Agents 0, 1, 12 | 3–4 days | Audit docs, baseline test/CI report, architecture & ownership plans approved (**Gate 0**). |
| **Phase 1** | Weeks 2–3 | Agents 2, 3, 4, 12 | 8–10 days | Composite `(phone, role)` migration + PostGIS `GIST`, OTP/JWT/ownership fixes, S3 presign, CI `typecheck` & green tests (**Gate 1**). |
| **Phase 2** | Weeks 3–4 | Agents 5, 4, 12 | 6–8 days | `apps/mobile-app` Android/iOS builds, Account Selector, isolated Keychain/QueryClients/Zustand verified (**Gate 2**). |
| **Phase 3** | Weeks 4–6 | Agents 6, 7, 8, 5, 2 | 12–15 days | Customer, Vendor, and Delivery workflows migrated with zero mock data and full loading/error/empty states (**Gate 3**). |
| **Phase 4** | Weeks 6–7 | Agents 9, 2, 3, 12 | 5–7 days | Real Razorpay orders/refunds, idempotent webhook + `inventoryCommittedAt` settlement, retry/expiry tests green (**Gate 4**). |
| **Phase 5** | Weeks 7–8 | Agents 10, 2, 5, 6–8 | 6–8 days | Socket.IO `/realtime`, BullMQ 15m TTL expiry, FCM push, `Notification` inbox & mobile reconnect verified (**Gate 5**). |
| **Phase 6** | Week 8 | Agents 11, 2, 3, 4 | 5–6 days | Admin `/login` (`httpOnly` cookies), real API wiring across all 9 admin pages, RBAC & Playwright E2E green (**Gate 6**). |
| **Phase 7** | Weeks 9–10 | Agent 12 + All | 6–8 days | All 13 Section 5 verification scenarios, security review, backup/restore drill, Android/iOS release builds green (**Gate 7**). |
| **Phase 8** | Weeks 10–12 | Agents 0, 12 + Support | 5–7 days | Staging soak, Razorpay live smoke, pilot cluster rollout, legacy 3 mobile apps retired (**Gate 8**). |

### 7.3 Production Risk Register

| Risk ID | Risk Description | Severity | Likelihood | Mitigation Strategy | Owner |
|---|---|---|---|---|---|
| **RISK-01** | Cross-account session or TanStack Query cache leakage when switching between Customer/Vendor/Delivery in `apps/mobile-app` | Critical | Medium | Separate Keychain slots per `accountType`, separate `QueryClient` instances, request-capture abort on switch, automated isolation tests. | Agents 4 & 5 |
| **RISK-02** | Double stock commit or leaked `reserved_quantity` from concurrent Razorpay verify + webhook + 15m BullMQ expiry | Critical | Medium | Atomic `inventory_committed_at IS NULL` SQL guard inside Serializable/Read-Committed transaction + `PaymentWebhookEvent.eventId` unique key + `restockCommittedBatch()` on post-commit cancel. | Agents 3 & 9 |
| **RISK-03** | Vendor order authorization failure or cross-vendor order mutation due to `User.id` vs `Vendor.id` mismatch | High | High (active bug) | Fix `VendorOrdersController` to inject `vendorId` from verified `Vendor` lookup; enforce `ResourceOwnershipGuard` + integration tests. | Agents 2 & 4 |
| **RISK-04** | FCM device token hijacking/overwriting across accounts sharing a physical phone | High | High | Change `DeviceToken` unique key to `@@unique([userId, deviceToken])` with `accountType`; unregister token on account logout. | Agents 3 & 10 |
| **RISK-05** | Production deployment with dev OTP bypass (`9999999999`/`123456`) or fallback JWT secrets | Critical | Medium | Fail-fast env validation in `main.ts` / `TokenService` when `NODE_ENV=production`; forbid test OTP outside `NODE_ENV=test`. | Agent 4 |
| **RISK-06** | Unbounded shop discovery latency as shop count grows due to JS Haversine loop | Medium | High | PostGIS `geography(Point, 4326)` + `GIST` index + `ST_DWithin` SQL pagination in Phase 1. | Agent 3 |
| **RISK-07** | Mobile iOS/Android native build breakage (`HelloWorld.xcodeproj`, bundle ID mismatch, native Razorpay/FCM/Keychain linking) | High | Medium | Fresh clean `apps/mobile-app` RN 0.74.1 native project with canonical `com.yourmart.app` IDs verified on CI/macOS before Phase 3 feature work. | Agents 5 & 12 |
| **RISK-08** | Premature deletion of legacy mobile apps before parity verification | Medium | Low | Policy lock: `apps/customer-app`, `vendor-app`, `delivery-app` stay read-only/maintained until Phase 8 sign-off. | Agent 0 |
