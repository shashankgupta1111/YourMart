# YourMart — Prioritized Technical Debt & Critical Defects Register

> **Audit Date:** 2026-12-11  
> **Auditor:** Agent 1 (Repository Auditor)  
> **Severity Levels:**  
> - **P0 (Critical / Launch Blocker):** Security vulnerabilities, broken transactions/payments, failing CI/builds, or architectural blockers.  
> - **P1 (High):** Core production capabilities missing, performance bottlenecks at scale, or major spec violations.  
> - **P2 (Medium):** Tooling drift, code quality/rule violations, UX/naming mismatches, or duplication.

---

## Summary Count

| Priority | Count | Primary Domains |
|---|---|---|
| **P0 — Critical** | 9 | Security (OTP bypass, CORS, secrets, admin auth), Payments/Inventory integrity, Failing tests, Missing migrations, Broken Docker builds |
| **P1 — High** | 9 | Account isolation model, Mobile mock data, Unwired integrations (Razorpay/SMS/Socket.IO/BullMQ/FCM/S3), PostGIS spatial queries, Inventory double-subtraction bug |
| **P2 — Medium** | 8 | No-op `typecheck`, pnpm version drift, Zero-Any violations, Admin API envelope mismatch, iOS `HelloWorld.xcodeproj` & bundle ID mismatch, Mobile component duplication, Missing `Review` & `Admin` UI surfaces |

---

## P0 — Critical Defects & Launch Blockers

| ID | Issue | Location / Evidence | Impact | Recommended Owner & Phase |
|---|---|---|---|---|
| **TD-001** | **Hardcoded OTP Authentication Bypass Active in Production** | `apps/api/src/modules/auth/otp.service.ts:31,68-70` (`if (phone === '9999999999' && inputOtp === '123456') return true`) | Anyone can authenticate as the seeded `SUPER_ADMIN` (`9999999999`) in production with OTP `123456`. | Agent 4 (Security) — Phase 1 |
| **TD-002** | **Permissive CORS with Credentials Enabled** | `apps/api/src/main.ts:19-23` (`origin: '*', credentials: true`) | Violates browser CORS spec and exposes authenticated endpoints to cross-origin abuse. Must restrict to allowlisted origins via environment variable. | Agent 4 (Security) — Phase 1 |
| **TD-003** | **Hardcoded Fallback Secrets & CI Env Var Mismatch** | `apps/api/src/modules/auth/token.service.ts:18` (`JWT_ACCESS_SECRET` fallback), `apps/api/src/modules/payments/razorpay.service.ts:16-18` (Razorpay fallbacks), `.github/workflows/ci.yml:93` (sets `JWT_SECRET` instead of `JWT_ACCESS_SECRET`) | Production could silently sign JWTs or verify Razorpay HMACs with publicly known repo defaults if env vars are misconfigured. Fail fast on startup when secrets are missing in production. | Agent 4 (Security) & Agent 12 (DevOps) — Phase 1 |
| **TD-004** | **Unauthenticated Admin Panel & `localStorage` Token Storage** | `apps/admin-panel/src/lib/api.ts:19` (`localStorage.getItem('ym_admin_token')`), `apps/admin-panel/src/app/` (no `/login` route or auth middleware) | Admin pages are publicly renderable without authentication (falling back to demo data), and `localStorage` tokens are vulnerable to XSS (violates `AGENTS.md` §5 requirement for `httpOnly` secure cookies). | Agent 4 (Security) & Agent 11 (Admin) — Phase 1 / Phase 6 |
| **TD-005** | **Uncalled `InventoryService.commitStockBatch()` & Missing Reservation Expiry** | `apps/api/src/modules/inventory/inventory.service.ts:161` (zero production callers); `apps/api/src/modules/payments/payments.service.ts:92-253`; no BullMQ worker | Paid orders never decrement `reserved_quantity`, and abandoned checkouts lock inventory indefinitely beyond the 15-minute TTL. | Agent 9 (Payments), Agent 2 (Backend), Agent 10 (Realtime) — Phase 4 / Phase 5 |
| **TD-006** | **Stubbed Razorpay Order Creation & Refunds** | `apps/api/src/modules/payments/razorpay.service.ts:27-43` (generates random `order_<hex>`); `payments.service.ts:258-333` (marks refund `COMPLETED` in DB without calling Razorpay API) | No real money can be collected or refunded; client SDK cannot open Razorpay checkout with locally fabricated order IDs. | Agent 9 (Payments) — Phase 4 |
| **TD-007** | **2 Failing Backend Unit Tests in `payments.service.spec.ts`** | `apps/api/src/modules/payments/__tests__/payments.service.spec.ts:220-271` (verified via Jest: 91 passed, 2 failed) | `mockPrisma.refund.create` returns `undefined`, causing `TypeError: Cannot read properties of undefined (reading 'id')` at `payments.service.ts:323`. Blocks green CI pipeline. | Agent 12 (QA) / Agent 9 (Payments) — Phase 1 |
| **TD-008** | **Missing Prisma Migration History (`prisma/migrations/`)** | `apps/api/prisma/migrations/` does not exist (only `schema.prisma` and `seed.ts`) | Schema cannot be reproducibly migrated in CI, staging, or production via `prisma migrate deploy` (violates `AGENTS.md` §4). | Agent 3 (Database) — Phase 1 |
| **TD-009** | **Broken Production Dockerfiles (`Dockerfile.api` & `Dockerfile.admin`)** | `infrastructure/docker/Dockerfile.admin:23` copies non-existent `apps/admin-panel/public`; `infrastructure/docker/Dockerfile.api:22` copies `node_modules` from `dependencies` stage (pre-`prisma:generate`) and omits `packages/*/dist` and `apps/api/node_modules` | Both Docker builds/containers will fail at build time (`Dockerfile.admin`) or runtime (`Dockerfile.api` missing Prisma client / workspace builds). | Agent 12 (DevOps) — Phase 1 |

---

## P1 — High-Priority Technical Debt

| ID | Issue | Location / Evidence | Impact | Recommended Owner & Phase |
|---|---|---|---|---|
| **TD-010** | **Single-Role `User` Model Blocks Separate Account Identities** | `apps/api/prisma/schema.prisma:96-103` (`phone @unique`, single `role: UserRole`); `apps/api/src/modules/auth/auth.service.ts:43-92` | Conflicts with Production Plan requirement for separate Customer, Vendor, and Delivery Partner accounts (even for the same phone number) with isolated sessions and workspace switching. | Agent 3 (Database), Agent 4 (Security), Agent 2 (Backend) — Phase 1 |
| **TD-011** | **Inventory `effectiveStock` Double-Subtracts `reservedQuantity`** | `apps/api/src/modules/inventory/inventory.service.ts:37,72,96-97,220,256` | `reserveStockBatch()` already decrements `quantity` AND increments `reserved_quantity`. Subsequently computing `effectiveStock = inv.quantity - inv.reservedQuantity` subtracts reserved stock twice, causing false low-stock/out-of-stock reports. | Agent 2 (Backend) & Agent 3 (Database) — Phase 1 |
| **TD-012** | **In-Memory Haversine Shop Filtering Instead of PostGIS `ST_DWithin`** | `apps/api/src/modules/customer/customer.service.ts:42-92`; `schema.prisma:291-326` (no `geometry(Point, 4326)` column or GIST index) | Loads all open, verified shops into Node.js memory on every discovery request; violates `AGENTS.md` §4 and will degrade linearly as shop count grows. | Agent 3 (Database) & Agent 2 (Backend) — Phase 1 |
| **TD-013** | **All 3 Mobile Apps Are 100% Mocked (Zero Live API Calls)** | `apps/customer-app/src/`, `apps/vendor-app/src/`, `apps/delivery-app/src/` (grep confirms 0 imports of `@yourmart/api-client`, `axios`, or `fetch`) | No mobile workflow communicates with `apps/api`; all screens use static arrays and hardcoded Zustand profiles. Must be replaced with live TanStack Query hooks during migration to unified `apps/mobile-app`. | Agents 5, 6, 7, 8 (Mobile) — Phases 2–3 |
| **TD-014** | **SMS OTP Gateway Not Integrated + Unbounded In-Memory Attempt Fallback** | `apps/api/src/modules/auth/otp.service.ts:55,169-179` | OTPs are never sent over SMS (MSG91/Twilio); in-memory `localAttemptsStore` has no 15-minute TTL cleanup when Redis is down. | Agent 2 (Backend) & Agent 4 (Security) — Phase 1 |
| **TD-015** | **Socket.IO Realtime Gateway Unimplemented** | `apps/api/package.json` (no `socket.io` / `@nestjs/websockets`), `infrastructure/nginx/nginx.conf:63` (proxies `/realtime/` to API) | Live order status updates, vendor new-order alerts, and real-time driver GPS tracking do not function. | Agent 10 (Realtime) — Phase 5 |
| **TD-016** | **BullMQ Background Workers Unimplemented** | `apps/api/package.json` (no `bullmq`), `packages/shared-constants/src/index.ts:11` (`STOCK_RESERVATION_TTL_MINUTES = 15`) | No scheduled/delayed jobs for stock reservation expiration, order auto-cancel timeout (`10m`), or async notification/invoice generation. | Agent 10 (Realtime) — Phase 5 |
| **TD-017** | **Firebase Admin SDK (FCM) & Notification Persistence Missing** | `apps/api/package.json` (no `firebase-admin`), `schema.prisma` (no `Notification` model) | Push notifications cannot be dispatched to mobile devices; no unread notification inbox or history. | Agent 10 (Realtime) — Phase 5 |
| **TD-018** | **S3 / MinIO File Upload Service Missing** | `apps/api/package.json` (no `@aws-sdk/client-s3`), `vendors.controller.ts:56` (accepts arbitrary `fileUrl` string) | Vendors cannot securely upload KYC documents or product images to MinIO/S3 with MIME/size validation; arbitrary URLs risk SSRF/broken links. | Agent 2 (Backend) & Agent 4 (Security) — Phase 1 |

---

## P2 — Medium-Priority Technical Debt & Hygiene

| ID | Issue | Location / Evidence | Impact | Recommended Owner & Phase |
|---|---|---|---|---|
| **TD-019** | **`pnpm typecheck` Is a Silent No-Op Across Monorepo** | Root `package.json:15` runs `pnpm --recursive run typecheck`, but **0 of 11 workspaces** define a `typecheck` script | CI's `Typecheck monorepo packages` step exits `0` without running `tsc --noEmit`, defeating TypeScript strict-mode enforcement (`AGENTS.md` §7). Also mobile `package.json` files declare `lint`/`test` scripts without `eslint`/`jest` devDependencies. | Agent 12 (QA/DevOps) — Phase 1 |
| **TD-020** | **pnpm Version Drift (`9.0.0` vs `8.9.0`)** | Root `package.json:22` (`pnpm@9.0.0`) vs `.github/workflows/ci.yml:26,79` and `Dockerfile.api:3` / `Dockerfile.admin:3` (`pnpm@8.9.0`) | Lockfile format incompatibility risk between local dev and CI/Docker `--frozen-lockfile` builds. | Agent 12 (QA/DevOps) — Phase 1 |
| **TD-021** | **24 `any` Usages in Backend Source Violate Zero-Any Policy** | `apps/api/src/` (excl. specs): e.g. `auth.service.ts:181` (`(this.tokenService as any).hashToken`), `customer.service.ts:28,48`, `payments.service.ts:177` (`payload: any`) | Violates `AGENTS.md` §3 Zero-Any policy; `payments.service.ts` also falls back to `evt_${Date.now()}` if webhook `event_id` is absent, weakening idempotency. | Agent 2 (Backend) — Phase 1 |
| **TD-022** | **iOS Template `HelloWorld.xcodeproj` & Delivery App Bundle ID Mismatch** | All 3 mobile apps use `ios/HelloWorld.xcodeproj`; `delivery-app` has Android `applicationId "com.yourmart.partner"` vs iOS `PRODUCT_BUNDLE_IDENTIFIER = "com.yourmart.delivery"`; test targets retain `org.reactjs.native.example.*` | Unprofessional project naming and bundle ID mismatch across platforms (will be superseded by clean unified `apps/mobile-app` naming, e.g., `com.yourmart.app`). | Agent 5 (Mobile Architect) — Phase 2 |
| **TD-023** | **Duplicated & Diverged UI Components Across 3 Mobile Apps** | `Icon.tsx`, `Shimmer.tsx`, `SplashScreen.tsx` duplicated across `customer-app`, `vendor-app`, `delivery-app` (all 9 files have distinct MD5 hashes) | Maintenance overhead and visual drift; consolidate once into `apps/mobile-app/src/components/`. | Agent 5 (Mobile Architect) — Phase 2 |
| **TD-024** | **Admin Panel API Client Bypasses `@yourmart/api-client` & Mismatches Envelope Type** | `apps/admin-panel/src/lib/api.ts:15-49` (raw `fetch`, returns `{ success, data }` envelope typed as `T`); `@yourmart/api-client` listed in `package.json` but unused | Type mismatch between `TransformInterceptor` envelope and page expectations; duplicated HTTP error/auth handling. | Agent 11 (Admin) — Phase 6 |
| **TD-025** | **Missing Admin UI Workflows (Shop Verify, Payments/Refunds, Roles, Master Catalogue)** | `apps/admin-panel/src/app/shops/page.tsx` (no `verify` action); no `/payments` or `/roles` or `/catalogue` pages | Operations team cannot issue refunds, verify shops, manage master catalogue, or administer sub-roles via UI despite partial backend support. | Agent 11 (Admin) — Phase 6 |
| **TD-026** | **Missing Backend Endpoints for Reviews, Product Variant Cart/Order Selection & Vendor Reports** | `schema.prisma` defines `Review` (unused) and `ProductVariant` (not linked to `CartItem`/`OrderItem`); no vendor analytics endpoint | Customer reviews/ratings, variant-level checkout, and vendor sales dashboards lack backend support. | Agent 2 (Backend) & Agent 3 (Database) — Phase 1 / Phase 3 |
