# YourMart — Project Technical Overview & Codebase Analysis

> **Tagline:** *Your Neighbourhood. Your Shops. YourMart.*  
> **Repository:** `yourmart-monorepo` (v1.0.0)  
> **Architecture:** pnpm Monorepo · NestJS Modular Monolith · PostgreSQL 15 (PostGIS) + Prisma · Redis 7 · Next.js 14 Admin Console · 3 React Native CLI Mobile Apps (Android & iOS)

---

## 1. Executive Summary

**YourMart** is a hyperlocal multi-vendor e-commerce marketplace connecting neighborhood retail shops with nearby customers, supported by dual-mode delivery fulfillment (**Vendor-Managed** and **YourMart-Managed Fleet**), subscription-based merchant SaaS monetization (**Starter / Growth / Business**), and a centralized operations & KYC governance console.

This document captures an up-to-date, codebase-verified technical map of the entire repository: architecture, workspace packages, backend modules and API surface, database schema, web and mobile clients, infrastructure, testing status, and current production-readiness gaps.

---

## 2. System Architecture

```mermaid
graph TD
    CustomerApp["Customer App<br/>React Native 0.74<br/>com.yourmart.customer"] -->|HTTPS / REST| Nginx["Nginx Reverse Proxy (:80)"]
    VendorApp["Vendor App<br/>React Native 0.74<br/>com.yourmart.vendor"] -->|HTTPS / REST| Nginx
    DeliveryApp["Delivery Partner App<br/>React Native 0.74<br/>com.yourmart.partner"] -->|HTTPS / REST| Nginx
    AdminBrowser["Admin Portal<br/>Next.js 14 App Router"] -->|HTTPS| Nginx

    Nginx -->|/api/*| API["NestJS Modular Monolith (:4000)<br/>Global Prefix: /api/v1<br/>Swagger: /api/docs"]
    Nginx -->|/realtime/*| API
    Nginx -->|/*| Admin["Next.js Standalone Server (:3000)"]

    API --> Postgres[("PostgreSQL 15 + PostGIS (:5432)<br/>Prisma ORM (33 Models)")]
    API --> Redis[("Redis 7 (:6379)<br/>OTP State, Cooldowns, Rate Limits")]
    API -.->|Configured / Planned| MinIO[("MinIO / S3 (:9000/:9001)")]
    API -.->|HMAC Verified / Order Stubbed| Razorpay["Razorpay Payments"]
```

### Core Architectural Patterns
- **Modular Monolith (`apps/api`)**: 14 domain modules and 6 core infrastructure providers share one NestJS runtime, communicating through DI services and Prisma transactions.
- **Standardized Envelopes**:
  - Responses are wrapped globally by `TransformInterceptor` (`{ success: true, data, message?, meta? }`).
  - Errors are normalized globally by `AllExceptionsFilter` (`{ success: false, error: { code, message, details } }`).
- **Strict Input Validation**: Global `ValidationPipe` (`whitelist: true`, `forbidNonWhitelisted: true`, `transform: true`) backed by `class-validator` DTOs on the API and shared Zod schemas in `@yourmart/validation`.
- **Single-Shop Cart Isolation**: A customer cart is strictly scoped to one shop (`@@unique([userId, shopId])` in Postgres and guarded in `useCartStore` on mobile).
- **Atomic Concurrency Control**:
  - Stock reservations execute single-statement conditional SQL updates (`WHERE shop_product_id = $id::uuid AND quantity >= $qty`) inside Prisma transactions.
  - Delivery job acceptance transitions `UNASSIGNED -> ASSIGNED` inside a transaction and generates a 6-digit handover OTP.
- **Security & RBAC**:
  - Custom RFC-7519 HMAC-SHA256 JWT access tokens (`15m`) paired with SHA-256 hashed rotating refresh tokens (`7d`) featuring revoked-token reuse detection (revokes all user sessions on replay).
  - Four primary roles (`CUSTOMER`, `VENDOR`, `DELIVERY_PARTNER`, `ADMIN`) plus seven granular admin sub-roles (`SUPER_ADMIN`, `OPERATIONS_ADMIN`, `VENDOR_MANAGER`, `DELIVERY_MANAGER`, `FINANCE_ADMIN`, `SUPPORT_ADMIN`, `CONTENT_ADMIN`).
  - Guards: `JwtAuthGuard`, `RolesGuard`, `PermissionsGuard`, `ResourceOwnershipGuard`.

---

## 3. Monorepo Structure

Managed with **pnpm workspaces** (`pnpm-workspace.yaml`: `apps/*`, `packages/*`).

### 3.1 Applications (`apps/`)

| Workspace | Package Name | Stack | Purpose |
|---|---|---|---|
| `apps/api` | `@yourmart/api` | NestJS 10, Prisma 5, PostgreSQL 15, Redis (`ioredis`), Swagger, Helmet | Core backend REST API (87 endpoints across 21 controllers) |
| `apps/admin-panel` | `@yourmart/admin-panel` | Next.js 14 (App Router), React 18, Tailwind CSS 3, Lucide, TanStack Query | Platform governance, KYC approvals, orders, fleet, subscriptions, coupons, audit logs |
| `apps/customer-app` | `@yourmart/customer-app` | React Native 0.74.1, React Navigation 6, Zustand 4, TanStack Query 5 | Shop discovery, store catalogues, single-shop basket, checkout, live order tracking |
| `apps/vendor-app` | `@yourmart/vendor-app` | React Native 0.74.1, React Navigation 6, Zustand 4, TanStack Query 5 | Store dashboard, live order actions, inventory/catalogue, subscription billing, settings |
| `apps/delivery-app` | `@yourmart/delivery-app` | React Native 0.74.1, React Navigation 6, Zustand 4, TanStack Query 5 | Online toggle, job feed (PII-sanitized), active trip with OTP verification, earnings, profile |

### 3.2 Shared Packages (`packages/`)

| Package | Path | Contents |
|---|---|---|
| `@yourmart/shared-types` | `packages/shared-types` | Domain enums (`UserRole`, `AdminSubRole`, `OrderStatus`, `DeliveryMode`, `DeliveryStatus`, `PaymentMethod`, `PaymentStatus`, `VerificationStatus`, `SubscriptionPlanTier`, `SubscriptionStatus`), API envelope types, and model interfaces |
| `@yourmart/shared-constants` | `packages/shared-constants` | App identity, pagination defaults (`20`/`100`), OTP TTL (`300s`), cooldown (`60s`), max attempts (`5`), reservation TTL (`15m`), delivery radius limits (`5km`/`20km`), INR currency constants, file upload limits |
| `@yourmart/shared-utils` | `packages/shared-utils` | `rupeesToPaise`, `paiseToRupees`, `formatCurrency` (INR), `calculateHaversineDistanceKm`, `normalizePhoneNumber` (Indian 10-digit), `generateOrderNumber` (`YM-YYYYMMDD-XXXX`) |
| `@yourmart/validation` | `packages/validation` | Shared Zod schemas (`sendOtpSchema`, `verifyOtpSchema`, `addressSchema`, `addItemToCartSchema`, `updateCartItemSchema`, `createShopSchema`) |
| `@yourmart/ui-tokens` | `packages/ui-tokens` | Unified brand design tokens (Primary Emerald `#10b981`, accent/neutral/status palettes, spacing scale, border radii, Inter & JetBrains Mono typography) |
| `@yourmart/api-client` | `packages/api-client` | Typed Axios wrapper (`YourMartApiClient`) with automatic bearer token injection and `401` unauthorized callback |

### 3.3 Supporting Directories

- `docs/`: Supplementary documentation (`architecture.md`, `api-contracts.md`, `database-schema.md`, `development-guide.md`, `pilot-launch-guide.md`).
- `infrastructure/`: Multi-stage `Dockerfile.api`, `Dockerfile.admin`, rate-limited `nginx.conf`, and `scripts/backup-restore.sh` (gzipped `pg_dump` / `psql` restore).
- `scripts/generate-app-icons.py`: Pure-Python procedural PNG generator producing full iOS `AppIcon.appiconset` and Android `mipmap-*` launcher suites for all three mobile apps.
- `releases/android/`: Signed Play Store App Bundles (`YourMart-Customer-v1.0.0.aab`, `YourMart-Vendor-v1.0.0.aab`, `YourMart-Partner-v1.0.0.aab`, ~21 MB each).
- `.github/workflows/ci.yml`: GitHub Actions CI pipeline (lint/typecheck, Jest tests with PostGIS + Redis service containers, Docker image build validation).

---

## 4. Backend API (`apps/api`)

- **Runtime:** Port `4000`, global prefix `/api/v1`, Swagger UI at `/api/docs`.
- **Core Infrastructure (`src/core/`):**
  - `database/`: `PrismaService` & global `DatabaseModule`
  - `redis/`: `RedisService` (`ioredis`) & `RedisModule`
  - `health/`: `GET /api/v1/health` and `GET /api/v1/health/ready` (`@nestjs/terminus`)
  - `interceptors/`: `TransformInterceptor`
  - `filters/`: `AllExceptionsFilter`
  - `logger/`: `AppLogger`

### 4.1 Domain Modules & Route Inventory

| Module | Base Route(s) | Key Responsibilities & Endpoints |
|---|---|---|
| **Auth** | `/auth` | `POST /send-otp`, `POST /verify-otp`, `POST /refresh`, `POST /logout`, `GET /me`, `POST /device-token`. Redis-backed OTP with in-memory fallback, timing-safe comparison, rotating refresh tokens, audit logging. |
| **Categories** | `/categories` | `GET /`, `GET /:id`, `POST /`, `PUT /:id`, `POST /:id/attributes`, `DELETE /attributes/:attributeId`. Dynamic vendor category taxonomy and custom attributes. |
| **Vendors** | `/vendor`, `/admin/vendors` | Vendor self-onboarding (`POST /register`), profile CRUD, KYC document upload metadata (`POST /documents`), vendor delivery staff (`POST/GET /staff`), and Admin KYC approval/rejection (`GET /`, `GET /:id`, `POST /:id/approve`, `POST /:id/reject`). |
| **Shops** | `/vendor/shops`, `/admin/shops` | Multi-shop management (`POST/GET/PUT`), weekly operating hours (`PUT /:id/hours`), delivery pricing settings (`PUT /:id/delivery-settings`), open/closed toggle (`PUT /:id/toggle-open`), and Admin shop verification (`GET /`, `POST /:id/verify`). |
| **Products** | `/product-categories`, `/shops/:shopId/products`, `/products/:id`, `/catalogue/search`, `/vendor/shops/:shopId/products`, `/admin/catalogue` | Master product catalogue, shop-specific pricing/MRP, JSON variants, bulk import (`POST /bulk`), and public catalogue search. |
| **Inventory** | `/vendor/shops/:shopId/inventory` | Real-time stock listing (`GET /`), low-stock alerts (`GET /low-stock`, threshold ≤ 5), shelf quantity updates (`PUT /:shopProductId`), plus internal transactional `reserveStockBatch`, `releaseStockBatch`, and `commitStockBatch`. |
| **Customer** | `/customer` | Home discovery feed (`GET /home`), nearby open & verified shop lookup filtered by Haversine distance (`GET /shops/nearby`), saved address CRUD (`GET/POST/PUT/DELETE /addresses`). |
| **Cart** | `/cart` | Isolated single-shop cart management (`GET /`, `POST /items`, `PUT /items/:id`, `DELETE /items/:id`, `DELETE /`). |
| **Checkout** | `/checkout` | Deterministic fee breakdown (`POST /preview`: subtotal, distance-based delivery fee with free-delivery threshold, flat ₹10 packaging fee, 5% GST, coupon validation, paise conversion) and order creation (`POST /create-order`). |
| **Orders** | `/orders`, `/vendor/orders` | Customer order history/detail/cancel (`GET /`, `GET /:id`, `POST /:id/cancel`) and Vendor order lifecycle (`GET /`, `GET /:id`, `POST /:id/accept`, `reject`, `preparing`, `ready`) with strict state machine enforcement and automatic stock release on reject/cancel. |
| **Payments** | `/payments`, `/admin/payments` | Razorpay order creation (`POST /razorpay/order`), client signature verification (`POST /razorpay/verify`), idempotent webhook processor (`POST /razorpay/webhook`), and Admin partial/full refunds with audit trail (`POST /refund`, `GET /:id`). |
| **Subscriptions** | `/subscriptions`, `/admin/subscriptions` | Plan listing with auto-seeding (`STARTER` ₹299/mo, `GROWTH` ₹599/mo, `BUSINESS` ₹999/mo), vendor entitlements check (`maxShops`, `maxProductsPerShop`), checkout/verify/cancel, invoice listing, and Admin plan CRUD + complimentary grants. |
| **Delivery** | `/delivery`, `/admin/delivery` | Partner onboarding (`POST /register`), availability & GPS updates (`POST /availability`), PII-redacted nearby job feed (`GET /jobs`), atomic job claim (`POST /jobs/:id/accept`), pickup (`picked-up`), OTP-verified delivery completion & COD capture (`delivered`), GPS telemetry (`location`), active trip, earnings summary, and Admin KYC approval. |
| **Admin** | `/admin` | Executive dashboard KPIs (`GET /dashboard`: GMV, orders, users, shops, subscription revenue, online drivers), cross-platform orders (`GET /orders`), user directory & activate/suspend (`GET /users`, `PUT /users/:id/status`), immutable audit trail (`GET /audit-logs`), coupon management (`GET/POST /coupons`). |

### 4.2 Order State Machine (`OrdersService`)

```mermaid
stateDiagram-v2
    [*] --> PENDING : Customer Places Order (Atomic Stock Reserve)
    PENDING --> ACCEPTED : Vendor Accepts
    PENDING --> REJECTED : Vendor Rejects (Stock Released)
    PENDING --> CANCELLED : Cancelled (Stock Released)

    ACCEPTED --> PREPARING : Vendor Prepares
    ACCEPTED --> CANCELLED : Cancelled (Stock Released)

    PREPARING --> READY_FOR_PICKUP : Vendor Marks Ready
    PREPARING --> CANCELLED : Cancelled (Stock Released)

    READY_FOR_PICKUP --> ASSIGNED : Driver Accepts Job
    READY_FOR_PICKUP --> PICKED_UP : Direct Pickup
    READY_FOR_PICKUP --> CANCELLED : Cancelled (Stock Released)

    ASSIGNED --> PICKED_UP : Driver Picks Up
    ASSIGNED --> CANCELLED : Cancelled (Stock Released)

    PICKED_UP --> OUT_FOR_DELIVERY : In Transit
    OUT_FOR_DELIVERY --> DELIVERED : 6-Digit OTP Verified (COD Settled)

    DELIVERED --> [*]
    CANCELLED --> [*]
    REJECTED --> [*]
```

---

## 5. Database Schema (`apps/api/prisma/schema.prisma`)

- **Database:** PostgreSQL 15 with `postgis` extension enabled in Prisma (`previewFeatures = ["postgresqlExtensions"]`).
- **Conventions:** UUIDv4 primary keys (`@db.Uuid`), UTC `Timestamptz` timestamps, `DECIMAL(12,2)` for all monetary fields, `DECIMAL(10,8)` / `DECIMAL(11,8)` for coordinates.
- **33 Models across 10 Domains:**
  1. **Identity & RBAC (7):** `User`, `Role`, `Permission`, `UserRoleMapping`, `RolePermission`, `RefreshToken`, `DeviceToken`
  2. **Locations (2):** `Address`, `ServiceArea`
  3. **Vendors & Taxonomy (4):** `Vendor`, `VendorDocument`, `VendorCategory`, `CategoryAttribute`
  4. **Shops (3):** `Shop`, `ShopHour`, `ShopDeliverySetting`
  5. **Catalogue & Stock (5):** `ProductCategory`, `Product`, `ShopProduct`, `ProductVariant`, `Inventory`
  6. **Cart & Orders (5):** `Cart`, `CartItem`, `Order`, `OrderItem`, `OrderStatusHistory`
  7. **Payments (3):** `Payment`, `Refund`, `PaymentWebhookEvent`
  8. **Delivery Fleet (5):** `DeliveryPartner`, `VendorDeliveryStaff`, `Delivery`, `DeliveryAssignment`, `DeliveryTrackingEvent`
  9. **Subscriptions (4):** `SubscriptionPlan`, `Subscription`, `SubscriptionPayment`, `SubscriptionInvoice`
  10. **Governance & Marketing (3):** `Coupon`, `Review`, `AuditLog`
  *(Total: 33 Prisma models and 9 enums)*

- **Seed Script (`apps/api/prisma/seed.ts`):** Seeds `SUPER_ADMIN` (`+919999999999`), 3 subscription plans, Bangalore pilot cluster (*Indiranagar & Koramangala*), pilot vendor (*Royal Fruits & Veggies LLP* / *Fresh Greens Superstore*) with 5 stocked products, pilot customer (*Priya Sharma*), verified driver (*Karthik Raja*), and coupons (`WELCOME50`, `FREESHIP`).

---

## 6. Frontend & Mobile Applications

### 6.1 Admin Panel (`apps/admin-panel`)
- **Framework:** Next.js 14.2 (App Router), standalone output configured for Docker.
- **Pages (9 routes):**
  - `/` — Executive Platform Operations Console (GMV, orders, shops, subscription revenue KPIs, live order stream, audit trail)
  - `/vendors` — Vendor Onboarding & KYC Reviews
  - `/shops` — Shop Directory & Verification
  - `/orders` — Platform-wide Order Monitoring
  - `/users` — User Management & Account Status Toggles
  - `/subscriptions` — Subscription Plans & Complimentary Grants
  - `/delivery` — Delivery Fleet & Partner KYC Approvals
  - `/coupons` — Promotional Discount Coupons
  - `/audit-logs` — Immutable Platform Audit Trail
- **API Integration:** Uses `fetchWithAuth` (`src/lib/api.ts`) targeting `NEXT_PUBLIC_API_URL` with `localStorage` bearer token (`ym_admin_token`) and built-in demo fallback data when the API is unreachable.

### 6.2 Mobile Applications (`apps/*-app`)
All three apps run **React Native 0.74.1** with custom pnpm monorepo Metro resolvers (`metro.config.js`), branded animated splash screens (`SplashScreen.tsx`), 60fps shimmer loading skeletons (`Shimmer.tsx`), native vector icons (`Icon.tsx`), safe-area handling, and generated Android/iOS launcher icons.

| App | Android `applicationId` | iOS Bundle ID | Screens / Tabs | State Stores |
|---|---|---|---|---|
| **Customer App** (`apps/customer-app`) | `com.yourmart.customer` | `com.yourmart.customer` | Tabs: `HomeScreen`, `OrdersHistoryScreen`, `ProfileScreen` · Stack: `ShopScreen`, `CartScreen`, `CheckoutScreen`, `OrderTrackingScreen` | `authStore.ts`, `cartStore.ts` |
| **Vendor App** (`apps/vendor-app`) | `com.yourmart.vendor` | `com.yourmart.vendor` | Tabs: `DashboardScreen`, `LiveOrdersScreen`, `CatalogueScreen`, `SubscriptionScreen`, `ShopSettingsScreen` | `vendorStore.ts` |
| **Delivery App** (`apps/delivery-app`) | `com.yourmart.partner` | `com.yourmart.delivery` | Tabs: `JobsFeedScreen`, `ActiveTripScreen`, `EarningsScreen`, `DriverProfileScreen` | `driverStore.ts` |

- **Android Release Artifacts:** Signed release keystores configured; v1.0.0 `.aab` bundles built in `releases/android/`.

---

## 7. Infrastructure, DevOps & CI/CD

### 7.1 Local & Containerized Stack (`docker-compose.yml`)
- `postgres`: `postgis/postgis:15-3.3` (`:5432`) with persistent `postgres_data` volume & healthcheck.
- `redis`: `redis:7-alpine` (`:6379`) with AOF persistence & healthcheck.
- `minio`: `minio/minio` (`:9000` API, `:9001` Console) for local S3-compatible object storage.
- `api`: Built from `infrastructure/docker/Dockerfile.api` (multi-stage non-root `nestjs` user, `:4000`).
- `admin`: Built from `infrastructure/docker/Dockerfile.admin` (multi-stage Next.js standalone non-root `nextjs` user, `:3000`).
- `nginx`: `nginx:1.25-alpine` (`:80`) with security headers and rate-limiting zones (`auth_limit` 5 req/s burst 10; `api_limit` 30 req/s burst 50), routing `/api/*` and `/realtime/*` to `api:4000` and `/*` to `admin:3000`.

### 7.2 Backup & CI Pipeline
- **Backups:** `infrastructure/scripts/backup-restore.sh` supports `backup`, interactive `restore`, and `list` against `yourmart-postgres`.
- **GitHub Actions (`.github/workflows/ci.yml`):** Triggers on `push` (`main`, `develop`) and PRs to `main` with 3 jobs:
  1. `lint-and-typecheck`
  2. `unit-and-integration-tests` (with PostGIS 15 + Redis 7 service containers)
  3. `docker-build` (validates both `Dockerfile.api` and `Dockerfile.admin` builds)

---

## 8. Testing & Verification Status

| Suite | Tooling | Location | Current Status (Verified) |
|---|---|---|---|
| **Backend Unit Tests** | Jest 29 + `ts-jest` | `apps/api/src/modules/**/__tests__/*.spec.ts` (13 suites, 93 tests) | **91 passed, 2 failed** — `payments.service.spec.ts` has 2 failing `issueRefund` mock assertions (`mockTx.refund.create` returns `undefined`, causing `refund.id` `TypeError`). |
| **Admin Web E2E** | Playwright | `apps/admin-panel/e2e/` (`dashboard`, `vendors-kyc`, `subscriptions`, `delivery-fleet`) | 4 spec files configured (`playwright.config.ts`). |
| **Mobile E2E** | Detox | `apps/customer-app/e2e/customer-journey.test.ts` | Customer discovery -> cart -> checkout -> PIN tracking flow authored. |
| **Monorepo Typecheck** | `pnpm typecheck` | Root `package.json` | **No-op**: invokes `pnpm --recursive run typecheck`, but no workspace package defines a `typecheck` script yet. |

---

## 9. Known Gaps & Production-Readiness Roadmap

Codebase analysis identified the following gaps between current implementation and full production launch:

1. **Mobile Apps Live API Integration:** `customer-app`, `vendor-app`, and `delivery-app` screens currently render local Zustand/static demo data and have no active HTTP calls via `@yourmart/api-client` or OTP login flow screens yet.
2. **External Service Integrations (Currently Stubbed/Unwired):**
   - **Razorpay Order Creation:** `RazorpayService.createOrder()` generates local random `order_*` IDs rather than calling the live Razorpay REST API/SDK (HMAC verification & webhook idempotency are implemented).
   - **SMS OTP Delivery:** `OtpService.sendOtp()` logs codes instead of dispatching via MSG91/Twilio (and retains test bypass `9999999999` / `123456`).
   - **Realtime, Queues, Push, Storage:** Socket.IO gateway, BullMQ 15-minute stock reservation TTL expiration workers, Firebase Admin SDK (FCM push), and S3/MinIO presigned file upload service are configured in `.env.example` / Nginx / architecture docs, but not yet implemented in `apps/api`.
3. **Inventory Commit Hook:** `InventoryService.commitStockBatch()` is implemented, but `PaymentsService` does not yet call it upon payment completion to decrement `reservedQuantity`.
4. **Spatial Indexing & Migrations:**
   - `apps/api/prisma/migrations/` has not been generated yet (only `schema.prisma` and `seed.ts` exist).
   - `CustomerService.findNearbyShops()` currently loads open/verified shops and filters in-memory via Haversine rather than PostGIS `ST_DWithin` SQL spatial index queries.
5. **Admin Authentication & Hardening:**
   - Admin panel lacks a `/login` flow and reads JWTs from `localStorage` (`ym_admin_token`) instead of `httpOnly` secure cookies.
   - `apps/api/src/main.ts` currently sets `enableCors({ origin: '*', credentials: true })` (should be restricted to trusted origins in production).
6. **Tooling & Naming Alignment:**
   - Fix the 2 failing refund tests in `apps/api/src/modules/payments/__tests__/payments.service.spec.ts`.
   - Add `"typecheck": "tsc --noEmit"` scripts to workspace packages so `pnpm typecheck` enforces type safety in CI.
   - Align pnpm version across `package.json` (`9.0.0`) vs. Dockerfiles & CI (`8.9.0`).
   - Align `delivery-app` bundle ID (`com.yourmart.partner` on Android vs. `com.yourmart.delivery` on iOS) and rename template iOS `HelloWorld.xcodeproj` directories if desired for App Store release.

---

## 10. Quickstart Commands

```bash
# 1. Environment & local infrastructure (PostgreSQL+PostGIS, Redis, MinIO)
cp .env.example .env
pnpm docker:up

# 2. Install dependencies & prepare Prisma
pnpm install
pnpm --filter @yourmart/api prisma:generate
pnpm --filter @yourmart/api prisma:migrate
pnpm --filter @yourmart/api prisma:seed

# 3. Run services locally
pnpm --filter @yourmart/api dev          # REST API (:4000) & Swagger (/api/docs)
pnpm --filter @yourmart/admin-panel dev  # Admin Console (:3000)

# 4. Run backend tests
pnpm --filter @yourmart/api test -- --runInBand --watchman=false

# 5. Run mobile apps (from respective app workspace)
pnpm --filter @yourmart/customer-app ios # or android
pnpm --filter @yourmart/vendor-app ios   # or android
pnpm --filter @yourmart/delivery-app ios # or android
```

---

## 11. Related Documentation

- [AGENTS.md](./AGENTS.md) — Engineering team constitution, architecture rules, and quality gates
- [docs/architecture.md](./docs/architecture.md) — High-level architecture topology
- [docs/database-schema.md](./docs/database-schema.md) — Database entity overview
- [docs/api-contracts.md](./docs/api-contracts.md) — API contract notes
- [docs/development-guide.md](./docs/development-guide.md) — Local development runbook
- [docs/pilot-launch-guide.md](./docs/pilot-launch-guide.md) — Pilot rollout & onboarding checklist
