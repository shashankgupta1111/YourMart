# YourMart — Master Project Execution Tracker (Phases 0–8)

> **Owner:** Agent 0 (`coordinator`) · **Blueprint:** [PRODUCTION_PLAN.md](./architecture/PRODUCTION_PLAN.md) · **Technical Design:** [IMPLEMENTATION_PLAN.md](./architecture/IMPLEMENTATION_PLAN.md) · **Ownership Rules:** [AGENT_OWNERSHIP.md](./architecture/AGENT_OWNERSHIP.md)  
> **Allowed Statuses:** `Pending` · `In Progress` · `Review` · `Done` · `Blocked`

---

## 1. Phase Gate Dashboard

| Gate | Phase | Target Window | Gate Exit Criteria | Gate Status | Approver |
|---|---|---|---|---|---|
| **Gate 0** | Phase 0 — Discovery & Audit | Week 1 | Audit docs, baseline CI/test report, implementation plan, ownership matrix & tracker reviewed | `In Progress` | Agent 0 |
| **Gate 1** | Phase 1 — Backend, DB & Security Foundation | Weeks 2–3 | Account isolation (`phone, role`), Prisma migrations + PostGIS `GIST`, API ownership fixes, CORS/OTP hardening, green CI | `Pending` | Agents 0, 2, 3, 4 |
| **Gate 2** | Phase 2 — Unified Mobile Foundation | Weeks 3–4 | `apps/mobile-app` Android & iOS build, Account Selector, isolated Keychain/QueryClients/Zustand verified | `Pending` | Agents 0, 4, 5, 12 |
| **Gate 3** | Phase 3 — Gradual Mobile Feature Migration | Weeks 4–6 | Customer, Vendor & Delivery E2E flows live in `apps/mobile-app` against real APIs (zero mock data) | `Pending` | Agents 0, 2, 5 |
| **Gate 4** | Phase 4 — Payments & Transaction Integrity | Weeks 6–7 | Real Razorpay orders/refunds, idempotent webhooks, atomic `commitStockBatch()` & expiry tests pass | `Pending` | Agents 0, 2, 3, 9 |
| **Gate 5** | Phase 5 — Realtime & Notifications | Weeks 7–8 | Socket.IO `/realtime`, BullMQ 15m TTL expiry, FCM push, Notification inbox & reconnect tests pass | `Pending` | Agents 0, 2, 5, 10 |
| **Gate 6** | Phase 6 — Admin & Operations | Week 8 | Admin `httpOnly` cookie `/login`, all 9 portal routes wired to live APIs, Playwright E2E pass | `Pending` | Agents 0, 4, 11, 12 |
| **Gate 7** | Phase 7 — Complete System Verification | Weeks 9–10 | All 13 core verification scenarios, security audit, backup/restore drill & Android/iOS release builds pass | `Pending` | Agents 0, 12 |
| **Gate 8** | Phase 8 — Pilot & Migration Completion | Weeks 10–12 | Staging soak, Razorpay live smoke, pilot cluster verified, legacy 3 mobile apps retired | `Pending` | Agent 0 |

---

## 2. Task Execution Register

### Phase 0 — Discovery and Audit (Week 1)

| Task ID | Task Description | Owner | Status | Dependencies | Expected Files Affected | Required Tests | Reviewer | Completion Evidence |
|---|---|---|---|---|---|---|---|---|
| **YM-001** | Complete full repository audit, feature parity matrix, and technical debt register | Agent 1 (`repo-auditor`) | `Review` | None | `docs/audit/INITIAL_AUDIT.md`, `docs/audit/FEATURE_MATRIX.md`, `docs/audit/TECHNICAL_DEBT.md` | Read-only codebase inspection | Agent 0, Agent 12 | All 3 audit docs created (`#6`: 26 defects — 9 P0, 9 P1, 8 P2) |
| **YM-002** | Archive canonical plan and author implementation plan, ownership matrix & tracker | Agent 0 (`arch-docs`) | `Review` | None | `docs/architecture/PRODUCTION_PLAN.md`, `docs/architecture/IMPLEMENTATION_PLAN.md`, `docs/architecture/AGENT_OWNERSHIP.md`, `docs/PROJECT_EXECUTION_TRACKER.md` | Cross-check against `schema.prisma`, `apps/*`, `packages/*` | Agent 0 (`coordinator`) | All 4 architecture/tracker files written and synced with Phase 0 findings |
| **YM-003** | Execute Phase 0 baseline verification (Jest, typecheck, lint, builds, CI/Docker/E2E audit) | Agent 12 (`qa-devops`) | `Review` | None | None (read-only Phase 0) | `pnpm --filter @yourmart/api test`, `pnpm typecheck`, `pnpm lint`, `build` | Agent 0, Agent 1 | Baseline report (`#5`): API 91/93 tests, `api` build OK, `typecheck` no-op, `lint` ENOENT, CI/Docker/backup gaps logged |

### Phase 1 — Backend, Database & Security Foundation (Weeks 2–3)

| Task ID | Task Description | Owner | Status | Dependencies | Expected Files Affected | Required Tests | Reviewer | Completion Evidence |
|---|---|---|---|---|---|---|---|---|
| **YM-004** | Fix failing refund mock assertions in `payments.service.spec.ts`, fix CI action order/`JWT_ACCESS_SECRET`/`prisma:generate`, fix `Dockerfile.{api,admin}`, and align `pnpm@9.0.0` | Agent 12 (`qa-devops`) | `Pending` | YM-003 | `apps/api/src/modules/payments/__tests__/payments.service.spec.ts`, `.github/workflows/ci.yml`, `infrastructure/docker/Dockerfile.{api,admin}`, `docker-compose.yml` | `pnpm --filter @yourmart/api test -- --runInBand` (93/93 pass) + Docker builds | Agent 9, Agent 0 | — |
| **YM-005** | Add `typecheck` & working `eslint` scripts across all workspace packages/apps (and remove `ignoreDuringBuilds` in `next.config.js`) so `pnpm typecheck` & `pnpm lint` enforce strict checks in CI | Agent 12 (`qa-devops`) | `Pending` | YM-003 | `package.json`, `apps/*/package.json`, `packages/*/package.json`, `apps/admin-panel/next.config.js` | `pnpm typecheck`, `pnpm lint` (0 errors) | Agent 0, Agent 2 | — |
| **YM-006** | Evolve Prisma schema for composite `(phone, role)` / `(email, role)` identity, scoped `RefreshToken.accountType`, `DeviceToken @@unique([userId, deviceToken])`, `Order.inventoryCommittedAt`, `Order.reservationExpiresAt`, `Refund.razorpayRefundId`, and `Notification` model | Agent 3 (`db-architect`) | `Pending` | YM-001, YM-002 | `apps/api/prisma/schema.prisma`, `apps/api/prisma/seed.ts` | `prisma validate`, `prisma generate`, seed idempotency test | Agent 2, Agent 4, Agent 0 | — |
| **YM-007** | Generate reproducible baseline + Phase 1 Prisma migrations including PostGIS `geography(Point, 4326)` column & `GIST` index on `shops` and `delivery_partners` | Agent 3 (`db-architect`) | `Pending` | YM-006 | `apps/api/prisma/migrations/**` | `prisma migrate deploy` on clean PostGIS DB + `EXPLAIN ANALYZE` on spatial index | Agent 0, Agent 12 | — |
| **YM-008** | Rewrite `CustomerService.findNearbyShops()` (and `delivery.service` spatial queries) to use PostGIS `ST_DWithin` SQL with pagination | Agent 3 (`db-architect`) | `Pending` | YM-007 | `apps/api/src/modules/customer/customer.service.ts`, `apps/api/src/modules/delivery/delivery.service.ts` | Integration test against PostGIS verifying radius boundary & sort order | Agent 2, Agent 12 | — |
| **YM-009** | Implement explicit `accountType` scoping in `SendOtpDto`, `VerifyOtpDto`, `AuthService`, `OtpService` (Redis keys scoped by `accountType`), and `TokenService` (JWT `accountType`/`sessionId`, strict prod secret validation) | Agent 4 (`security-eng`) | `Pending` | YM-006 | `apps/api/src/modules/auth/**`, `packages/validation/src/index.ts`, `packages/shared-types/src/**` | Unit & integration tests for same-phone multi-role OTP, token rotation, & cross-role isolation | Agent 2, Agent 0 | — |
| **YM-010** | Harden `OtpService` (abstract SMS provider, gate `9999999999`/`123456` test bypass strictly behind `NODE_ENV=test`) and restrict CORS allowlist (`CORS_ORIGINS`) in `main.ts` | Agent 4 (`security-eng`) | `Pending` | YM-009 | `apps/api/src/modules/auth/otp.service.ts`, `apps/api/src/main.ts`, `.env.example` | Unit tests verifying prod bypass rejection & CORS origin enforcement | Agent 2, Agent 12 | — |
| **YM-011** | Complete Security Audit report covering OTP, JWT, RBAC, CORS, uploads, and session isolation | Agent 4 (`security-eng`) | `Pending` | YM-009, YM-010 | `docs/security/SECURITY_AUDIT.md` | Security checklist review | Agent 0, Agent 12 | — |
| **YM-012** | Fix `VendorOrdersController` (`@CurrentUser('vendorId')` vs `sub`) & enforce `ResourceOwnershipGuard` / `VendorGuard` across vendor, customer, cart, order, and delivery routes | Agent 2 (`backend-eng`) | `Pending` | YM-009 | `apps/api/src/modules/orders/vendor-orders.controller.ts`, `orders.service.ts`, `apps/api/src/modules/auth/guards/**` | Integration tests proving Vendor A cannot read/mutate Vendor B orders | Agent 4, Agent 12 | — |
| **YM-013** | Implement S3/MinIO presigned upload module (`StorageModule`) with `FILE_UPLOAD_LIMITS` MIME/size validation & update `packages/api-client` typed endpoints | Agent 2 (`backend-eng`) | `Pending` | YM-009 | `apps/api/src/modules/storage/**`, `apps/api/src/app.module.ts`, `packages/api-client/src/**` | Unit tests for MIME/size rejection & MinIO presigned URL generation | Agent 4, Agent 5 | — |
| **YM-014** | Add pagination, filtering, missing CRUD endpoints, and updated Swagger/OpenAPI docs across `customer`, `vendors`, `shops`, `products`, `orders`, `delivery` | Agent 2 (`backend-eng`) | `Pending` | YM-007, YM-012 | `apps/api/src/modules/**`, `docs/api/contracts.md` | `orders.service.spec.ts`, `vendors.service.spec.ts`, `delivery.service.spec.ts`, `products.service.spec.ts` | Agent 0, Agent 12 | — |

### Phase 2 — Unified Mobile Foundation (Weeks 3–4)

| Task ID | Task Description | Owner | Status | Dependencies | Expected Files Affected | Required Tests | Reviewer | Completion Evidence |
|---|---|---|---|---|---|---|---|---|
| **YM-015** | Scaffold `apps/mobile-app` (RN 0.74.1, TypeScript strict, monorepo Metro resolver, Android & iOS native projects with canonical `com.yourmart.app` IDs & launcher icons) | Agent 5 (`mobile-arch`) | `Pending` | YM-005, YM-013 | `apps/mobile-app/{package.json,tsconfig.json,metro.config.js,app.json,android/**,ios/**}`, `pnpm-workspace.yaml` | `pnpm --filter @yourmart/mobile-app typecheck`, Android debug & iOS simulator builds | Agent 12, Agent 0 | — |
| **YM-016** | Port reusable shared components (`SplashScreen`, `Shimmer`, `Icon`) & `@yourmart/ui-tokens` theme provider into `apps/mobile-app` | Agent 5 (`mobile-arch`) | `Pending` | YM-015 | `apps/mobile-app/src/components/**`, `apps/mobile-app/src/theme/**`, `apps/mobile-app/src/app/**` | Component render tests & Jest snapshot/unit suite | Agent 6, Agent 7, Agent 8 | — |
| **YM-017** | Implement Keychain/Keystore per-`accountType` session storage, request-bound `@yourmart/api-client` factory with token refresh mutex, and isolated `QueryClient` map | Agent 5 (`mobile-arch`) | `Pending` | YM-009, YM-015 | `apps/mobile-app/src/services/{apiClientFactory,sessionStorage}.ts`, `apps/mobile-app/src/stores/sessionRegistryStore.ts`, `apps/mobile-app/src/app/providers/**` | Automated session isolation tests verifying zero cache/token leakage on account switch | Agent 4, Agent 12 | — |
| **YM-018** | Implement `RootNavigator`, `AccountSelectorNavigator`, parameterized `AuthNavigator` (OTP login per `accountType`), role navigator skeletons (`CustomerNavigator`, `VendorNavigator`, `DeliveryNavigator`), and `yourmart://` deep linking | Agent 5 (`mobile-arch`) | `Pending` | YM-016, YM-017 | `apps/mobile-app/src/navigation/**`, `apps/mobile-app/src/features/{authentication,account-selector}/**` | Navigation unit tests + Android/iOS smoke launch | Agent 4, Agent 0 | — |

### Phase 3 — Gradual Mobile Feature Migration (Weeks 4–6)

| Task ID | Task Description | Owner | Status | Dependencies | Expected Files Affected | Required Tests | Reviewer | Completion Evidence |
|---|---|---|---|---|---|---|---|---|
| **YM-019** | Migrate Customer discovery & catalogue (`HomeScreen`, category filters, nearby PostGIS shops, `ShopScreen`, `ProductDetailScreen` with variants) wired to live APIs | Agent 6 (`customer-exp`) | `Pending` | YM-008, YM-014, YM-018 | `apps/mobile-app/src/features/customer/**`, `apps/mobile-app/src/stores/customer/**` | Screen unit tests + loading/error/empty state tests | Agent 5, Agent 2 | — |
| **YM-020** | Migrate Customer Cart, Address Book, Checkout Preview, Order History, Order Detail, Cancellation, Reviews & Profile wired to live APIs | Agent 6 (`customer-exp`) | `Pending` | YM-019 | `apps/mobile-app/src/features/customer/**`, `apps/mobile-app/__tests__/customer/**` | Single-shop cart isolation & checkout breakdown tests | Agent 5, Agent 2, Agent 12 | — |
| **YM-021** | Migrate Vendor KYC Onboarding/Status, Multi-Shop Switcher (subscription entitlements), Shop Settings/Hours/Delivery Config & S3 image upload | Agent 7 (`vendor-exp`) | `Pending` | YM-013, YM-014, YM-018 | `apps/mobile-app/src/features/vendor/**`, `apps/mobile-app/src/stores/vendor/**` | Vendor onboarding & shop CRUD integration tests | Agent 5, Agent 2 | — |
| **YM-022** | Migrate Vendor Dashboard, Live Orders (accept/reject/preparing/ready), Catalogue/Variants, Inventory/Low-Stock, Subscriptions/Invoices & Sales Reports | Agent 7 (`vendor-exp`) | `Pending` | YM-021 | `apps/mobile-app/src/features/vendor/**`, `apps/mobile-app/__tests__/vendor/**` | Vendor order lifecycle & stock update tests | Agent 5, Agent 2, Agent 12 | — |
| **YM-023** | Migrate Delivery Partner KYC Onboarding/Status, Online/Offline GPS toggle, PII-sanitized `JobsFeedScreen` & atomic Job Acceptance | Agent 8 (`delivery-exp`) | `Pending` | YM-014, YM-018 | `apps/mobile-app/src/features/delivery/**`, `apps/mobile-app/src/stores/delivery/**` | Job feed & atomic claim UI tests | Agent 5, Agent 2 | — |
| **YM-024** | Migrate Delivery `ActiveTripScreen` (pickup, GPS telemetry, 6-digit handover OTP, COD capture), `EarningsScreen`, History & Profile | Agent 8 (`delivery-exp`) | `Pending` | YM-023 | `apps/mobile-app/src/features/delivery/**`, `apps/mobile-app/__tests__/delivery/**` | Invalid OTP rejection & COD completion tests | Agent 5, Agent 2, Agent 12 | — |

### Phase 4 — Payments & Transaction Integrity (Weeks 6–7)

| Task ID | Task Description | Owner | Status | Dependencies | Expected Files Affected | Required Tests | Reviewer | Completion Evidence |
|---|---|---|---|---|---|---|---|---|
| **YM-025** | Integrate real Razorpay Orders & Refunds REST/SDK client in `RazorpayService` (sandbox & prod env-guarded) | Agent 9 (`payments-eng`) | `Pending` | YM-004 | `apps/api/src/modules/payments/razorpay.service.ts`, `apps/api/package.json` | Razorpay sandbox integration & signature tests | Agent 2, Agent 4 | — |
| **YM-026** | Implement idempotent settlement in `PaymentsService` (`verifyOrderPayment` + `processWebhook`) with atomic `inventory_committed_at IS NULL` guard invoking `InventoryService.commitStockBatch()` | Agent 9 (`payments-eng`) | `Pending` | YM-007, YM-025 | `apps/api/src/modules/payments/payments.service.ts`, `apps/api/src/modules/inventory/inventory.service.ts` | Concurrency/duplicate webhook/delayed webhook/crash recovery Jest tests | Agent 3, Agent 2, Agent 12 | — |
| **YM-027** | Fix `InventoryService` `effectiveStock` double-subtraction, implement `restockCommittedBatch()`, and wire COD `commitStockBatch()` lifecycle on vendor accept + cancel/reject symmetry | Agent 2 (`backend-eng`) | `Pending` | YM-026 | `apps/api/src/modules/inventory/inventory.service.ts`, `apps/api/src/modules/checkout/checkout.service.ts`, `apps/api/src/modules/orders/orders.service.ts` | Unit + integration tests for online vs COD cancel/reject & available stock invariants | Agent 3, Agent 9 | — |
| **YM-028** | Implement Razorpay Refunds API + `refund.processed` / `refund.failed` webhooks + Subscription Razorpay billing verification & reconciliation runbook | Agent 9 (`payments-eng`) | `Pending` | YM-025, YM-026 | `apps/api/src/modules/payments/**`, `apps/api/src/modules/subscriptions/**`, `docs/runbooks/payment-reconciliation.md` | Partial/full/over-refund & subscription webhook tests | Agent 2, Agent 4, Agent 12 | — |
| **YM-029** | Wire `react-native-razorpay` native checkout & retry/failure handling into `apps/mobile-app` CheckoutScreen & Vendor SubscriptionScreen | Agent 6 (`customer-exp`), Agent 7 (`vendor-exp`), Agent 9 (`payments-eng`) | `Pending` | YM-020, YM-022, YM-026 | `apps/mobile-app/src/services/razorpay.ts`, `apps/mobile-app/src/features/{customer,vendor}/**` | Razorpay sandbox test card/UPI flow verification | Agent 5, Agent 12 | — |

### Phase 5 — Realtime & Notifications (Weeks 7–8)

| Task ID | Task Description | Owner | Status | Dependencies | Expected Files Affected | Required Tests | Reviewer | Completion Evidence |
|---|---|---|---|---|---|---|---|---|
| **YM-030** | Implement BullMQ core module + `stock-reservations` 15m TTL expiry worker & `order-timeouts` worker | Agent 10 (`realtime-eng`) | `Pending` | YM-007, YM-027 | `apps/api/src/core/queues/**`, `apps/api/src/modules/orders/orders.service.ts`, `apps/api/package.json` | Integration tests for 15m reservation expiry releasing stock & skipping paid orders | Agent 2, Agent 3, Agent 12 | — |
| **YM-031** | Implement Socket.IO `/realtime` gateway with Redis adapter, JWT handshake auth, room authorization & domain event emitters | Agent 10 (`realtime-eng`) | `Pending` | YM-009, YM-030 | `apps/api/src/modules/realtime/**`, `apps/api/src/modules/{orders,delivery,inventory}/**` | WebSocket auth, unauthorized room rejection & event broadcast tests | Agent 4, Agent 2 | — |
| **YM-032** | Implement `NotificationsModule` (REST inbox + unread count) & Firebase Admin SDK FCM push worker with dead-token cleanup | Agent 10 (`realtime-eng`) | `Pending` | YM-007, YM-030 | `apps/api/src/modules/notifications/**` | FCM mock dispatch, invalid-token deactivation & unread count tests | Agent 2, Agent 4 | — |
| **YM-033** | Integrate `socket.io-client` reconnect/resync, `@react-native-firebase/messaging` push routing & `NotificationsScreen` in `apps/mobile-app` | Agent 5 (`mobile-arch`), Agent 10 (`realtime-eng`), Agents 6–8 | `Pending` | YM-018, YM-031, YM-032 | `apps/mobile-app/src/services/{realtime,notifications}.ts`, `apps/mobile-app/src/features/notifications/**`, `apps/mobile-app/src/features/{customer,vendor,delivery}/**` | Offline reconnect + cross-account notification routing tests | Agent 4, Agent 12 | — |

### Phase 6 — Admin & Operations (Week 8)

| Task ID | Task Description | Owner | Status | Dependencies | Expected Files Affected | Required Tests | Reviewer | Completion Evidence |
|---|---|---|---|---|---|---|---|---|
| **YM-034** | Implement Admin `/admin/auth/{login,refresh,logout,me}` with `httpOnly` Secure cookies, `bcrypt` password verification, and cookie extraction + CSRF origin check in `JwtAuthGuard` | Agent 4 (`security-eng`), Agent 11 (`admin-eng`) | `Pending` | YM-009, YM-010 | `apps/api/src/modules/admin/**`, `apps/api/src/modules/auth/guards/jwt-auth.guard.ts`, `apps/api/prisma/seed.ts` | Admin cookie login, RBAC sub-role & unauthorized access rejection tests | Agent 2, Agent 0 | — |
| **YM-035** | Build Next.js `/login` + `middleware.ts`, migrate `fetchWithAuth` to `credentials: 'include'` (remove `localStorage` & prod demo fallbacks), and add Payments/Refunds, Financial Reports, & Admin Roles UI | Agent 11 (`admin-eng`) | `Pending` | YM-034, YM-028 | `apps/admin-panel/src/**`, `apps/admin-panel/middleware.ts` | `pnpm --filter @yourmart/admin-panel build`, `typecheck`, component tests | Agent 4, Agent 2 | — |
| **YM-036** | Wire all 9 existing admin routes (`/`, `/vendors`, `/shops`, `/orders`, `/users`, `/subscriptions`, `/delivery`, `/coupons`, `/audit-logs`) to live APIs and update Playwright E2E suite | Agent 11 (`admin-eng`) | `Pending` | YM-035 | `apps/admin-panel/src/app/**`, `apps/admin-panel/e2e/**` | `npx playwright test` across all E2E specs against live API | Agent 12, Agent 0 | — |

### Phase 7 — Complete System Verification (Weeks 9–10)

| Task ID | Task Description | Owner | Status | Dependencies | Expected Files Affected | Required Tests | Reviewer | Completion Evidence |
|---|---|---|---|---|---|---|---|---|
| **YM-037** | Execute all 13 Section 5 end-to-end verification scenarios (role logins, account switch isolation, checkout, duplicate webhook, stock guards, reject release, atomic job claim, invalid OTP, unauthorized admin, offline recovery) | Agent 12 (`qa-devops`) + All | `Pending` | Gates 1–6 | `apps/api/test/**`, `apps/mobile-app/e2e/**`, `apps/admin-panel/e2e/**`, `docs/testing/VERIFICATION_REPORT.md` | Full Jest + Supertest + Detox + Playwright suite | Agent 0, Agent 4 | — |
| **YM-038** | Fix `docker exec -t` TTY bug in `infrastructure/scripts/backup-restore.sh` (add `ON_ERROR_STOP=1`/checksums) and execute PostgreSQL + PostGIS backup & restore drill | Agent 3 (`db-architect`), Agent 12 (`qa-devops`) | `Pending` | YM-007 | `infrastructure/scripts/backup-restore.sh`, `docs/runbooks/disaster-recovery.md` | Automated backup -> wipe -> restore -> integrity row-count check | Agent 0 | — |
| **YM-039** | Configure Sentry DSNs, health checks, and verify signed Android `.aab`/`.apk` & iOS `.ipa` release builds + Docker production images | Agent 12 (`qa-devops`), Agent 5 (`mobile-arch`) | `Pending` | YM-037 | `infrastructure/docker/*`, `apps/mobile-app/{android,ios}/**`, `.github/workflows/ci.yml` | `docker compose build`, Android & iOS release build verification | Agent 0, Agent 4 | — |

### Phase 8 — Production Pilot & Legacy Retirement (Weeks 10–12)

| Task ID | Task Description | Owner | Status | Dependencies | Expected Files Affected | Required Tests | Reviewer | Completion Evidence |
|---|---|---|---|---|---|---|---|---|
| **YM-040** | Deploy staging environment, complete physical-device Android/iOS testing, and verify Razorpay sandbox-to-production config | Agent 12 (`qa-devops`), Agent 9 (`payments-eng`), Agent 5 (`mobile-arch`) | `Pending` | Gate 7 | `docs/deployment/STAGING_SIGNOFF.md`, `infrastructure/**` | Physical device checkout, FCM push & live GPS tracking smoke | Agent 0 | — |
| **YM-041** | Launch limited pilot cluster (Indiranagar & Koramangala), monitor Sentry/API logs, Razorpay reconciliation & order lifecycle | Agent 0 (`coordinator`) + All | `Pending` | YM-040 | `docs/pilot-launch-guide.md` | Live pilot order reconciliation & zero P0/P1 incidents | Agent 0, Agent 12 | — |
| **YM-042** | Retire legacy `apps/customer-app`, `apps/vendor-app`, and `apps/delivery-app` workspaces after unified app release verification | Agent 0 (`coordinator`), Agent 12 (`qa-devops`) | `Pending` | YM-041 | `pnpm-workspace.yaml`, removal/archival of `apps/{customer,vendor,delivery}-app` | Final `pnpm install`, `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build` | Agent 0 | — |
