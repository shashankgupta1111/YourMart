# YourMart — Phase 0 Initial Repository Audit

> **Audit Date:** 2026-12-11  
> **Auditor:** Agent 1 (Repository Auditor)  
> **Repository:** `yourmart-monorepo` (`v1.0.0`)  
> **Target Architecture Reference:** `AGENTS.md`, `project.md`, and YourMart Production Engineering Plan v1.0 (Unified React Native mobile app + separate Next.js admin portal + existing NestJS modular monolith).

---

## 1. Executive Summary

YourMart is a **pnpm monorepo** containing a NestJS 10 modular-monolith REST API (`apps/api`), a Next.js 14 App Router admin console (`apps/admin-panel`), three React Native 0.74.1 mobile applications (`apps/customer-app`, `apps/vendor-app`, `apps/delivery-app`), and six shared TypeScript packages (`packages/*`).

The backend API has broad domain coverage (**87 REST endpoints across 21 controllers in 14 domain modules** and **33 Prisma models / 9 enums**) with solid foundational patterns (standardized response/error envelopes, global `ValidationPipe`, atomic stock reservation SQL, rotating refresh tokens with reuse detection, and RBAC guards). However, the repository is **not yet production-ready**:

1. **Mobile Apps Are UI Prototypes:** All three React Native apps run on static/mock Zustand state with **zero** live HTTP calls, no OTP authentication flow, and no usage of `@yourmart/api-client`.
2. **External Integrations Are Stubbed or Absent:** Razorpay order creation generates local random IDs; SMS OTP only logs to console and retains a hardcoded bypass (`9999999999` / `123456`); Socket.IO gateway, BullMQ workers (15-min stock reservation expiry), Firebase Admin SDK (FCM), and S3/MinIO presigned uploads are not implemented.
3. **Database & Spatial Readiness Gaps:** No Prisma migration history (`apps/api/prisma/migrations/` is missing); `CustomerService.findNearbyShops()` performs in-memory Haversine filtering instead of PostGIS `ST_DWithin` spatial queries; `InventoryService.commitStockBatch()` is never called on payment completion.
4. **Security & Account Model Gaps:** `User.phone` is globally unique with a single `UserRole`, which must be evolved to support separate Customer, Vendor, and Delivery Partner account identities per the Production Plan; CORS is `origin: '*'`; Admin panel lacks `/login` and reads JWTs from `localStorage`.
5. **CI & Quality Gate Gaps:** Backend Jest suite has **2 failing unit tests** (91 passed, 2 failed in `payments.service.spec.ts`); `pnpm typecheck` is a silent no-op across all workspaces; pnpm version drifts between `package.json` (`9.0.0`) and Docker/CI (`8.9.0`); Dockerfiles have build/runtime defects (`Dockerfile.admin` copies non-existent `public/`, `Dockerfile.api` omits generated Prisma client in runner stage).

---

## 2. Complete Workspace Inventory

Managed via `pnpm-workspace.yaml` (`apps/*`, `packages/*`).

### 2.1 Applications (`apps/`)

| Workspace | Package Name | Stack & Versions | Source Scope | Runtime Status |
|---|---|---|---|---|
| `apps/api` | `@yourmart/api` | NestJS 10.3.8, Prisma 5.14, PostgreSQL 15 + PostGIS, Redis (`ioredis` 5.4), Swagger 7.3, Helmet 7.1, Jest 29.7 | 14 domain modules, 6 core infra providers, 21 controllers (87 endpoints), 13 Jest spec files (93 tests) | Core REST logic implemented; external integrations stubbed/absent; 2 unit tests failing |
| `apps/admin-panel` | `@yourmart/admin-panel` | Next.js 14.2.3 (App Router, `standalone`), React 18.3, Tailwind CSS 3.4, TanStack Query 5.40, Lucide React, Playwright | 9 pages (`/`, `/vendors`, `/shops`, `/orders`, `/users`, `/subscriptions`, `/delivery`, `/coupons`, `/audit-logs`), 1 sidebar component, `src/lib/api.ts`, 4 Playwright specs | Calls API via raw `fetchWithAuth` + `localStorage` token; falls back to demo data; no `/login`, no `/payments` page |
| `apps/customer-app` | `@yourmart/customer-app` | React Native 0.74.1, React 18.2, React Navigation 6, Zustand 4.5, TanStack Query 5.40, AsyncStorage, Detox | 7 screens (`Home`, `Shop`, `Cart`, `Checkout`, `OrderTracking`, `OrdersHistory`, `Profile`), 2 stores (`authStore`, `cartStore`), 3 UI components (`Icon`, `Shimmer`, `SplashScreen`), 1 Detox E2E spec | Mocked UI prototype; zero HTTP calls; hardcoded authenticated user (`Priya Sharma`); Android `.aab` built |
| `apps/vendor-app` | `@yourmart/vendor-app` | React Native 0.74.1, React 18.2, React Navigation 6, Zustand 4.5, TanStack Query 5.40, AsyncStorage | 5 screens (`Dashboard`, `LiveOrders`, `Catalogue`, `Subscription`, `ShopSettings`), 1 store (`vendorStore`), 3 UI components (`Icon`, `Shimmer`, `SplashScreen`) | Mocked UI prototype; zero HTTP calls; hardcoded vendor (`Royal Fruits & Veggies LLP`); Android `.aab` built |
| `apps/delivery-app` | `@yourmart/delivery-app` | React Native 0.74.1, React 18.2, React Navigation 6, Zustand 4.5, TanStack Query 5.40, AsyncStorage | 4 screens (`JobsFeed`, `ActiveTrip`, `Earnings`, `DriverProfile`), 1 store (`driverStore`), 3 UI components (`Icon`, `Shimmer`, `SplashScreen`) | Mocked UI prototype; zero HTTP calls; hardcoded driver (`Karthik Raja`); Android `.aab` built |

### 2.2 Shared Packages (`packages/`)

| Package | Path | Exports & Purpose | Current Adoption |
|---|---|---|---|
| `@yourmart/shared-types` | `packages/shared-types` | 9 domain enums (`UserRole`, `AdminSubRole`, `OrderStatus`, `DeliveryMode`, `DeliveryStatus`, `PaymentMethod`, `PaymentStatus`, `VerificationStatus`, `SubscriptionPlanTier`, `SubscriptionStatus`), API envelope interfaces (`api.ts`), domain models (`models.ts`) | Used in `apps/api`; listed as dependency in all apps |
| `@yourmart/shared-constants` | `packages/shared-constants` | App identity, pagination (`20`/`100`), OTP rules (`300s` TTL, `60s` cooldown, `5` attempts), reservation TTL (`15m`), delivery radius (`5km`/`20km`), INR constants, file upload limits, API prefix | Used in `apps/api/src/modules/auth/otp.service.ts` |
| `@yourmart/shared-utils` | `packages/shared-utils` | `rupeesToPaise`, `paiseToRupees`, `formatCurrency`, `calculateHaversineDistanceKm`, `normalizePhoneNumber`, `generateOrderNumber` | Used in `apps/api` (`customer.service.ts`, `orders.service.ts`, etc.) |
| `@yourmart/validation` | `packages/validation` | 6 Zod schemas (`sendOtpSchema`, `verifyOtpSchema`, `addressSchema`, `addItemToCartSchema`, `updateCartItemSchema`, `createShopSchema`) + inferred types | Declared in all `apps/*`, minimally consumed so far |
| `@yourmart/ui-tokens` | `packages/ui-tokens` | Brand palette (Emerald `#10b981`), accent/neutral/status colors, spacing scale, radii, typography (`Inter`, `JetBrains Mono`) | Declared in admin + mobile apps; ready for unified `apps/mobile-app` |
| `@yourmart/api-client` | `packages/api-client` | `YourMartApiClient` / `createApiClient` Axios wrapper with bearer token interceptor and `401` callback | **Unused in all 4 client apps** (mobile apps make no HTTP calls; admin uses raw `fetch`) |

### 2.3 Supporting Directories & Tooling

- **`docs/` (5 files, 293 lines total):** High-level overview docs (`architecture.md`, `api-contracts.md`, `database-schema.md`, `development-guide.md`, `pilot-launch-guide.md`). No `docs/audit/`, `docs/security/`, or `docs/architecture/` subdirectories exist yet.
- **`infrastructure/`:**
  - `infrastructure/docker/Dockerfile.api` & `Dockerfile.admin` (multi-stage builds, non-root users, pinned to `pnpm@8.9.0`).
  - `infrastructure/nginx/nginx.conf` (port `80`, security headers, `auth_limit` 5 req/s, `api_limit` 30 req/s, routes `/api/*`, `/realtime/*`, `/*`).
  - `infrastructure/scripts/backup-restore.sh` (gzipped `pg_dump` / interactive `psql` restore for `yourmart-postgres`).
- **`docker-compose.yml`:** Defines `postgres` (`postgis/postgis:15-3.3`), `redis` (`redis:7-alpine`), `minio` (`minio/minio`), `api`, `admin`, `nginx`.
- **`.github/workflows/ci.yml`:** 3 jobs (`lint-and-typecheck`, `unit-and-integration-tests` with PostGIS + Redis services, `docker-build`).
- **`scripts/generate-app-icons.py`:** Pure-Python PNG generator for iOS `AppIcon.appiconset` and Android `mipmap-*`.
- **`releases/android/`:** 3 signed `.aab` bundles (`YourMart-Customer-v1.0.0.aab`, `YourMart-Vendor-v1.0.0.aab`, `YourMart-Partner-v1.0.0.aab`).

---

## 3. Current Architecture Findings

### 3.1 Backend Modular Monolith (`apps/api`)
- **Clean Module Separation:** 14 domain modules (`auth`, `categories`, `vendors`, `shops`, `products`, `inventory`, `customer`, `cart`, `checkout`, `orders`, `payments`, `subscriptions`, `delivery`, `admin`) plus 6 core providers (`DatabaseModule`, `RedisModule`, `HealthModule`, `TransformInterceptor`, `AllExceptionsFilter`, `AppLogger`).
- **Response & Validation Consistency:** Global prefix `/api/v1`, Swagger at `/api/docs`, global `ValidationPipe` (`whitelist: true`, `forbidNonWhitelisted: true`, `transform: true`), `TransformInterceptor`, and `AllExceptionsFilter` align with `AGENTS.md`.
- **Database Schema (`apps/api/prisma/schema.prisma`):** 33 models and 9 enums using UUIDv4 PKs (`@db.Uuid`), UTC `Timestamptz`, and `Decimal(12,2)` for currency. However:
  - `postgis` extension is declared in Prisma, but `Shop` and `Address` only store `latitude`/`longitude` as `Decimal` — **no PostGIS `geometry(Point, 4326)` column or GIST spatial index exists**.
  - `apps/api/prisma/migrations/` has never been generated.
  - `User.phone` has `@unique` and `User.role` is a single enum (`UserRole`), meaning a single phone number cannot hold independent Customer, Vendor, and Delivery Partner account identities without schema/auth evolution in Phase 1.
- **Inventory Double-Subtraction & Uncommitted Reservations:**
  - `InventoryService.reserveStockBatch()` atomically decrements `quantity` and increments `reserved_quantity`.
  - However, `getStock()`, `updateStock()`, `getLowStockItems()`, and `getShopInventory()` compute `effectiveStock = inv.quantity - inv.reservedQuantity`, which **double-subtracts** `reservedQuantity` because `quantity` was already decremented during reservation.
  - Furthermore, `InventoryService.commitStockBatch()` is never invoked by `PaymentsService` upon payment completion, leaving `reserved_quantity` permanently inflated.

### 3.2 Frontend & Mobile Architecture
- **Admin Panel (`apps/admin-panel`):** Clean Next.js 14 App Router structure with 9 operational views, but `src/lib/api.ts` bypasses `@yourmart/api-client`, reads tokens from `localStorage` (`ym_admin_token`), and types responses directly as `T` rather than unwrapping `ApiResponseEnvelope<T>`. No `/login` route or route-protection middleware exists.
- **Mobile Apps (`apps/*-app`):** All three apps share identical dependency versions (`react-native@0.74.1`, `@react-navigation/*`, `zustand`, `@tanstack/react-query`) and follow the same folder layout, making consolidation into `apps/mobile-app` straightforward. Each app contains slightly diverged copies of `Icon.tsx`, `Shimmer.tsx`, and `SplashScreen.tsx` (distinct MD5 hashes across all 3 apps) as well as template `ios/HelloWorld.xcodeproj` projects.

---

## 4. Reusable Code, Packages & Components Inventory

To accelerate the Production Engineering Plan (especially Phases 1–3) and avoid rewriting working logic, the following assets should be preserved and reused:

### 4.1 Shared Packages (Directly Reusable)
- **`@yourmart/shared-types`**: Reuse all domain enums and API envelope types; extend with account-context / workspace-switching types in Phase 1.
- **`@yourmart/shared-constants`**: Reuse OTP, pagination, currency, radius, and file-upload constants across backend, admin, and unified mobile app.
- **`@yourmart/shared-utils`**: Reuse `rupeesToPaise`, `paiseToRupees`, `formatCurrency`, `normalizePhoneNumber`, `generateOrderNumber`, and `calculateHaversineDistanceKm` (keep Haversine as client-side display helper while moving backend filtering to PostGIS).
- **`@yourmart/ui-tokens`**: Reuse brand emerald palette, spacing, radii, and typography tokens directly in `apps/mobile-app` and `apps/admin-panel`.
- **`@yourmart/validation`**: Reuse existing 6 Zod schemas and expand for vendor, delivery, checkout, and profile forms.
- **`@yourmart/api-client`**: Reuse `YourMartApiClient` as the centralized HTTP layer for `apps/mobile-app` and `apps/admin-panel`, extending it with automatic refresh-token retry (`401` interceptor) and account-scoped token providers.

### 4.2 Backend Assets (Preservable Core)
- **Guards & Decorators (`apps/api/src/modules/auth/`)**: `JwtAuthGuard`, `RolesGuard`, `PermissionsGuard`, `ResourceOwnershipGuard`, `@Public()`, `@Roles()`, `@Permissions()`, `@CurrentUser()`.
- **Token Rotation (`TokenService`)**: RFC-7519 HMAC-SHA256 JWT creation/verification and SHA-256 hashed rotating refresh tokens with reuse detection (harden secret handling and add account-context claims).
- **Order State Machine (`OrdersService`)**: Validated transition map (`PENDING -> ACCEPTED -> PREPARING -> READY_FOR_PICKUP -> ASSIGNED -> PICKED_UP -> OUT_FOR_DELIVERY -> DELIVERED`, plus `REJECTED`/`CANCELLED` with automatic stock release).
- **Checkout Fee Engine (`CheckoutService`)**: Deterministic subtotal, distance-based delivery fee, free-delivery threshold, packaging fee, 5% GST, coupon validation, and paise conversion.
- **Webhook HMAC & Idempotency Pattern (`RazorpayService` + `PaymentsService`)**: Timing-safe HMAC verification and `payment_webhook_events` deduplication pattern (wire live Razorpay SDK + stock commit).
- **PII-Redacted Delivery Job Feed (`DeliveryService`)**: Transactional `UNASSIGNED -> ASSIGNED` job claiming and 6-digit handover OTP verification.

### 4.3 Mobile Components & Patterns (Migrate & Deduplicate into `apps/mobile-app`)
- **UI Primitives:** Consolidate the 3 diverged copies of `Icon.tsx`, `Shimmer.tsx`, and `SplashScreen.tsx` into `apps/mobile-app/src/components/`.
- **Single-Shop Cart Logic (`apps/customer-app/src/stores/cartStore.ts`):** Clean single-shop conflict detection (`{ conflict: boolean }`), quantity updates, and subtotal selectors — reusable as the client-side optimistic layer synced with `/api/v1/cart`.
- **Metro & Native Configuration:** Custom pnpm monorepo `metro.config.js`, `shims/masked-view.js`, and `scripts/generate-app-icons.py` can be reused when bootstrapping `apps/mobile-app`.
- **Screen Layouts:** Existing 16 screens across the 3 apps provide ready-made visual layouts and navigation structures to migrate into `apps/mobile-app/src/features/{customer,vendor,delivery}/` while replacing hardcoded arrays with TanStack Query hooks.

---

## 5. Security & Integration Gaps Summary

| Category | Finding | Evidence / Location | Severity |
|---|---|---|---|
| **Authentication** | Hardcoded OTP bypass (`9999999999` / `123456`) active in all environments including production | `apps/api/src/modules/auth/otp.service.ts:68-70` | **Critical** |
| **Secrets** | Hardcoded fallback JWT & Razorpay secrets in source code; CI env var mismatch (`JWT_SECRET` vs `JWT_ACCESS_SECRET`) | `token.service.ts:18`, `razorpay.service.ts:16-18`, `.github/workflows/ci.yml:93` | **Critical** |
| **CORS** | `enableCors({ origin: '*', credentials: true })` allows any origin with credentials | `apps/api/src/main.ts:19-23` | **Critical** |
| **Admin Auth** | No `/login` page, no server-side auth middleware, JWT read from `localStorage` (`ym_admin_token`) instead of `httpOnly` secure cookies | `apps/admin-panel/src/lib/api.ts:19`, `apps/admin-panel/src/app/` | **Critical** |
| **Account Isolation** | Single `User` per unique `phone` with one `UserRole` enum — cannot isolate separate Customer, Vendor, and Delivery Partner identities for the same phone number | `apps/api/prisma/schema.prisma:96-103`, `auth.service.ts:43-92` | **High** |
| **Payments** | `RazorpayService.createOrder()` generates local random IDs; `issueRefund()` marks DB refunded without calling Razorpay API; `commitStockBatch()` never called | `razorpay.service.ts:27-43`, `payments.service.ts:258-333` | **Critical** |
| **SMS / OTP** | `OtpService.sendOtp()` only logs OTPs; no MSG91/Twilio gateway integration | `apps/api/src/modules/auth/otp.service.ts:55` | **High** |
| **Realtime & Jobs** | No Socket.IO gateway (`/realtime/` proxied in Nginx but unimplemented in NestJS); no BullMQ workers for 15-min stock reservation TTL expiry | `apps/api/src/app.module.ts`, `apps/api/package.json` | **High** |
| **Push & Storage** | No Firebase Admin SDK (FCM) dispatch service; no S3/MinIO presigned upload service (KYC docs & product images accept arbitrary URL strings) | `apps/api/package.json`, `vendors.controller.ts` | **High** |
| **Type Safety** | 24 `any` usages in `apps/api/src` (excl. tests) violating Zero-Any rule; `pnpm typecheck` is a no-op | `auth.service.ts:181`, `customer.service.ts:28,48`, `payments.service.ts:177` | **Medium** |
