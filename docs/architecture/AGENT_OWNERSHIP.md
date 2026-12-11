# YourMart — Multi-Agent Ownership, Boundaries & Governance Matrix

> **Status:** Phase 0 Governance Specification (Gate 0 Deliverable)  
> **Canonical Reference:** [PRODUCTION_PLAN.md](./PRODUCTION_PLAN.md) · [IMPLEMENTATION_PLAN.md](./IMPLEMENTATION_PLAN.md) · [AGENTS.md](../../AGENTS.md)

---

## 1. Agent Roster, Swarm Names & Model Tiers

All 13 logical roles (Agent 0 through Agent 12) operate under strict workspace boundaries and model tiering:
- **Hydrogen High:** Assigned to top architecture, database integrity, security, and mobile-architecture roles (`Agent 0`, `Agent 3`, `Agent 4`, `Agent 5`).
- **Neon Medium:** Assigned to all domain implementation, audit, and QA/DevOps worker roles (`Agent 1`, `Agent 2`, `Agent 6`, `Agent 7`, `Agent 8`, `Agent 9`, `Agent 10`, `Agent 11`, `Agent 12`).

| Agent ID | Role Title | Swarm Roster Name | Model Tier | Primary Feature Branch |
|---|---|---|---|---|
| **Agent 0** | Chief Architect / Orchestrator *(Phase 0 assisted by `arch-docs`)* | `coordinator` *(helper: `arch-docs`)* | **Hydrogen High** | `develop`, `release/1.0.0` |
| **Agent 1** | Repository Auditor | `repo-auditor` | **Neon Medium** | Read-only / `docs/audit/*` |
| **Agent 2** | Backend Engineer | `backend-eng` | **Neon Medium** | `feature/backend-foundation` |
| **Agent 3** | Database Engineer | `db-architect` | **Hydrogen High** | `feature/database-migrations` |
| **Agent 4** | Security Engineer | `security-eng` | **Hydrogen High** | `feature/security-hardening` |
| **Agent 5** | Mobile Architect | `mobile-arch` | **Hydrogen High** | `feature/unified-mobile` |
| **Agent 6** | Customer Experience Engineer | `customer-exp` | **Neon Medium** | `feature/customer-migration` |
| **Agent 7** | Vendor Experience Engineer | `vendor-exp` | **Neon Medium** | `feature/vendor-migration` |
| **Agent 8** | Delivery Experience Engineer | `delivery-exp` | **Neon Medium** | `feature/delivery-migration` |
| **Agent 9** | Payments Engineer | `payments-eng` | **Neon Medium** | `feature/payment-integration` |
| **Agent 10** | Realtime Engineer | `realtime-eng` | **Neon Medium** | `feature/realtime` |
| **Agent 11** | Admin Engineer | `admin-eng` | **Neon Medium** | `feature/admin-improvements` |
| **Agent 12** | QA / DevOps Engineer | `qa-devops` | **Neon Medium** | `feature/ci-qa-hardening` |

*(Note: The `monitor` swarm worker operates solely as a stall-detection watchdog per `swarm_monitor` and owns no repository files.)*

---

## 2. Strict File & Directory Ownership Matrix

No agent may modify files outside its owned write scope without explicit coordination and PR review from the owning agent and `coordinator` (Agent 0).

| Agent | Owned Write Paths (Exclusive / Primary) | Read-Only Reference Paths | Strictly Forbidden Paths |
|---|---|---|---|
| **Agent 0 (`coordinator` / `arch-docs`)** | `docs/architecture/*`, `docs/PROJECT_EXECUTION_TRACKER.md`, `AGENTS.md`, `GEMINI.md`, `pnpm-workspace.yaml` (retirement/merge PRs) | Entire repository | Direct feature implementation on active worker branches |
| **Agent 1 (`repo-auditor`)** | `docs/audit/INITIAL_AUDIT.md`, `docs/audit/FEATURE_MATRIX.md`, `docs/audit/TECHNICAL_DEBT.md` | Entire repository | All `apps/*`, `packages/*`, `infrastructure/*`, `docs/architecture/*` |
| **Agent 2 (`backend-eng`)** | `apps/api/src/modules/{categories,vendors,shops,products,inventory,customer,cart,checkout,orders,subscriptions,delivery,storage}/**`, `apps/api/src/core/{filters,interceptors,health,logger}/**`, `packages/shared-types/**`, `packages/validation/**`, `packages/api-client/**`, `docs/api/**` | `apps/api/prisma/schema.prisma`, `apps/api/src/modules/{auth,payments,realtime,notifications}/**` | `apps/api/prisma/migrations/**`, `apps/mobile-app/**`, `apps/admin-panel/**` |
| **Agent 3 (`db-architect`)** | `apps/api/prisma/schema.prisma`, `apps/api/prisma/migrations/**`, `apps/api/prisma/seed.ts`, `apps/api/src/core/database/**`, `infrastructure/scripts/backup-restore.sh` (with Agent 12), PostGIS raw SQL queries in `customer.service.ts` / `delivery.service.ts` | All `apps/api/src/modules/**` | `apps/mobile-app/**`, `apps/admin-panel/**`, `apps/*-app/**` |
| **Agent 4 (`security-eng`)** | `docs/security/SECURITY_AUDIT.md`, `apps/api/src/modules/auth/**`, `apps/api/src/main.ts` (CORS/Helmet/env guards), `apps/api/src/modules/admin/admin-auth*` | Entire repository | `apps/api/prisma/migrations/**`, UI feature screens |
| **Agent 5 (`mobile-arch`)** | `apps/mobile-app/{package.json,tsconfig.json,metro.config.js,babel.config.js,app.json,index.js,android/**,ios/**}`, `apps/mobile-app/src/{app,navigation,components,services,stores,hooks,theme,utils,types}/**`, `apps/mobile-app/src/features/{authentication,account-selector,profile}/**`, `packages/ui-tokens/**` | `apps/{customer,vendor,delivery}-app/**`, `packages/*`, `apps/api/src/modules/auth/**` | `apps/api/**`, `apps/admin-panel/**`, deleting `apps/*-app` before Phase 8 |
| **Agent 6 (`customer-exp`)** | `apps/mobile-app/src/features/customer/**`, `apps/mobile-app/src/stores/customer/**`, `apps/mobile-app/__tests__/customer/**` | `apps/customer-app/**`, `apps/mobile-app/src/{navigation,components,services}/**`, `apps/api/src/modules/{customer,cart,checkout,orders}/**` | `apps/api/**`, `apps/mobile-app/src/features/{vendor,delivery}/**`, `apps/customer-app/**` (source is read-only) |
| **Agent 7 (`vendor-exp`)** | `apps/mobile-app/src/features/vendor/**`, `apps/mobile-app/src/stores/vendor/**`, `apps/mobile-app/__tests__/vendor/**` | `apps/vendor-app/**`, `apps/mobile-app/src/{navigation,components,services}/**`, `apps/api/src/modules/{vendors,shops,products,inventory,orders,subscriptions}/**` | `apps/api/**`, `apps/mobile-app/src/features/{customer,delivery}/**`, `apps/vendor-app/**` (source is read-only) |
| **Agent 8 (`delivery-exp`)** | `apps/mobile-app/src/features/delivery/**`, `apps/mobile-app/src/stores/delivery/**`, `apps/mobile-app/__tests__/delivery/**` | `apps/delivery-app/**`, `apps/mobile-app/src/{navigation,components,services}/**`, `apps/api/src/modules/delivery/**` | `apps/api/**`, `apps/mobile-app/src/features/{customer,vendor}/**`, `apps/delivery-app/**` (source is read-only) |
| **Agent 9 (`payments-eng`)** | `apps/api/src/modules/payments/**`, `apps/api/src/modules/subscriptions/{subscriptions.service.ts,*.spec.ts}` (Razorpay subscription billing coordination), `apps/mobile-app/src/services/razorpay*`, `docs/runbooks/payment-reconciliation.md` | `apps/api/src/modules/{orders,checkout,inventory}/**`, `apps/api/prisma/schema.prisma` | `apps/api/prisma/migrations/**` (request via Agent 3), `apps/admin-panel/**` |
| **Agent 10 (`realtime-eng`)** | `apps/api/src/modules/realtime/**`, `apps/api/src/modules/notifications/**`, `apps/api/src/core/queues/**`, `apps/mobile-app/src/services/{realtime,notifications}*`, `apps/mobile-app/src/features/notifications/**` | `apps/api/src/modules/{orders,delivery,inventory}/**`, `infrastructure/nginx/nginx.conf` | `apps/api/prisma/migrations/**`, `apps/admin-panel/**` |
| **Agent 11 (`admin-eng`)** | `apps/admin-panel/src/**`, `apps/admin-panel/e2e/**`, `apps/admin-panel/{middleware.ts,next.config.js,package.json,tsconfig.json}`, `apps/api/src/modules/admin/**` (with Agent 2/4 review) | `packages/*`, `apps/api/src/modules/{vendors,shops,orders,payments,subscriptions,delivery}/**` | `apps/api/prisma/migrations/**`, `apps/mobile-app/**` |
| **Agent 12 (`qa-devops`)** | `.github/workflows/**`, `docker-compose.yml`, `infrastructure/**`, `package.json` (root workspace scripts/engines), `**/tsconfig.json` (`typecheck` scripts), `apps/api/test/**`, `apps/mobile-app/e2e/**`, `docs/testing/**`, `docs/deployment/**` | Entire repository | Modifying business logic without owning agent coordination (except fixing broken test mocks in Phase 1 with Agent 9) |

---

## 3. Shared File Conflict Prevention Rules

1. **Database Schema (`apps/api/prisma/schema.prisma`) & Migrations (`apps/api/prisma/migrations/**`)**:
   - **Single Writer:** Only **Agent 3 (`db-architect`)** edits `schema.prisma` and generates `prisma migrate dev` migrations.
   - Other agents requiring columns/models (e.g., Agent 4 for `RefreshToken.accountType`/`DeviceToken`, Agent 9 for `Order.inventoryCommittedAt`/`Refund.razorpayRefundId`, Agent 10 for `Notification`) submit a schema change request referencing the exact field types and indexes; Agent 3 batches and validates migrations cleanly.
2. **Unified Mobile Core (`apps/mobile-app/src/navigation/**`, `src/app/**`, `package.json`)**:
   - **Single Writer:** Only **Agent 5 (`mobile-arch`)** modifies `package.json`, native `android/`/`ios/` configs, `RootNavigator`, and shared `services/apiClientFactory.ts`.
   - Agents 6, 7, and 8 add screens strictly inside `src/features/{customer,vendor,delivery}/` and register routes via typed navigator contract files exported for their role (`CustomerNavigator.tsx`, `VendorNavigator.tsx`, `DeliveryNavigator.tsx`).
3. **API DTOs & Shared Packages (`packages/shared-types`, `packages/validation`, `packages/api-client`)**:
   - **Contract-First Rule:** Agent 2 (`backend-eng`) and Agent 4 (`security-eng`) finalize DTO/Zod contracts in Phase 1 before Agents 5–8 and 11 bind mobile/admin screens to them.
4. **Legacy Mobile Workspaces (`apps/customer-app`, `apps/vendor-app`, `apps/delivery-app`)**:
   - Frozen as **read-only migration sources** during Phases 2–7. Only retired in Phase 8 by Agent 0 + Agent 12 after Gate 7 parity and release approval.

---

## 4. Branch Strategy & Mandatory Review Matrix

### 4.1 Git Branch Topology

```text
main (protected production releases)
└── develop (integration branch — CI must be green)
    ├── feature/database-migrations   (Agent 3)
    ├── feature/security-hardening    (Agent 4)
    ├── feature/backend-foundation    (Agent 2)
    ├── feature/ci-qa-hardening       (Agent 12)
    ├── feature/unified-mobile        (Agent 5)
    ├── feature/customer-migration    (Agent 6)
    ├── feature/vendor-migration      (Agent 7)
    ├── feature/delivery-migration    (Agent 8)
    ├── feature/payment-integration   (Agent 9)
    ├── feature/realtime              (Agent 10)
    └── feature/admin-improvements    (Agent 11)
release/1.0.0 (cut from verified develop for Phase 8)
```

### 4.2 Mandatory PR Reviewers & Phase Gate Sign-Offs

| Change Category | Author(s) | Mandatory Reviewer(s) | Gate |
|---|---|---|---|
| Prisma schema, indexes, PostGIS queries, backups | Agent 3 | Agent 2, Agent 0 | Gate 1 / 4 / 7 |
| Auth, OTP, JWT, CORS, RBAC, Admin `httpOnly` cookies | Agent 4 | Agent 2, Agent 11, Agent 0 | Gate 1 / 6 / 7 |
| NestJS API contracts, DTOs, order state machine | Agent 2 | Agent 3 (if DB), Agent 4 (if auth), Agent 0 | Gate 1 / 4 |
| `apps/mobile-app` shell, Keychain, Account Selector | Agent 5 | Agent 4 (session isolation), Agent 12 (builds), Agent 0 | Gate 2 |
| Customer / Vendor / Delivery migrated screens | Agents 6, 7, 8 | Agent 5 (navigation/UI parity), Agent 2 (API), Agent 12 (tests) | Gate 3 |
| Razorpay integration, webhooks, refunds, settlement | Agent 9 | Agent 2, Agent 3 (stock atomicity), Agent 4 (HMAC), Agent 12 | Gate 4 |
| Socket.IO, BullMQ TTL workers, FCM notifications | Agent 10 | Agent 2, Agent 5 (mobile realtime), Agent 12 | Gate 5 |
| Next.js Admin portal pages & Playwright E2E | Agent 11 | Agent 4 (RBAC/cookies), Agent 2 (API), Agent 12 (E2E) | Gate 6 |
| CI/CD, Docker, backup/restore drill, release builds | Agent 12 | Agent 0, Agent 3 (backup/restore) | Gate 1 / 7 / 8 |

---

## 5. Required Agent Completion Report Template

Every agent transitioning a task in [PROJECT_EXECUTION_TRACKER.md](../PROJECT_EXECUTION_TRACKER.md) to `Review` or `Done` must provide:

1. **Files inspected**
2. **Files created or modified**
3. **Features completed**
4. **API contracts affected**
5. **Database changes**
6. **Tests executed and actual results** (exact command + pass/fail counts)
7. **Known bugs and remaining work**
8. **Dependencies or blockers**
9. **Evidence supporting completion** (test logs, build artifacts, migration output)
