# YourMart — Production Engineering Plan

> **Canonical Blueprint Archive**  
> **Source:** Archived from canonical planning specification (`plan (1).md`, v1.0)  
> **Project:** YourMart Hyperlocal Multi-Vendor Marketplace  
> **Plan Version:** 1.0  
> **Objective:** Evolve the existing YourMart monorepo into a secure, production-ready marketplace using one unified React Native mobile application, a separate Next.js admin portal, and the existing NestJS modular-monolith backend.

---

## 1. Executive Summary

YourMart connects customers with nearby retail shops and supports vendor-managed and YourMart-managed delivery. The platform includes customer shopping, vendor operations, delivery partner workflows, subscriptions, payments, and centralized administration.

The project will be improved incrementally. The existing architecture and working code should be preserved wherever practical. The work will focus on completing missing integrations, consolidating the three mobile applications, strengthening security and transaction integrity, and validating the complete system before launch.

### Confirmed Architecture Decisions

| Decision | Final Choice |
|---|---|
| Mobile applications | One unified React Native application |
| Account model | Separate Customer, Vendor, and Delivery Partner accounts |
| Workspace selection | Account/workspace selector |
| Migration strategy | Gradual migration from existing apps |
| Project priority | Production readiness |
| Admin portal | Separate Next.js application |
| Backend | Existing NestJS modular monolith |
| Database | PostgreSQL + PostGIS with Prisma |
| Supporting infrastructure | Redis, Docker, Nginx, object storage, FCM and realtime services |

### Account Model Clarification

Customer, Vendor, and Delivery Partner are separate account identities. A user may have separate accounts for different account types, even if the same phone number is permitted by the account registration policy.

The unified app provides a workspace/account selector. Each account must retain its own authentication context, permissions, profile, and role-specific data. Switching accounts must switch to the selected account's own valid session. If no valid session exists, the user must authenticate.

The UI selector is not an authorization mechanism. The backend remains the source of truth for account identity, permissions, and resource ownership.

---

## 2. Target Architecture

```text
yourmart-monorepo/
├── apps/
│   ├── api/                    # Existing NestJS backend
│   ├── admin-panel/            # Existing Next.js admin portal
│   ├── mobile-app/             # New unified React Native application
│   ├── customer-app/           # Temporary migration source
│   ├── vendor-app/             # Temporary migration source
│   └── delivery-app/           # Temporary migration source
│
├── packages/
│   ├── shared-types/
│   ├── shared-constants/
│   ├── shared-utils/
│   ├── validation/
│   ├── ui-tokens/
│   └── api-client/
│
├── docs/
│   ├── audit/
│   ├── architecture/
│   ├── security/
│   ├── api/
│   ├── testing/
│   └── deployment/
│
├── infrastructure/
├── scripts/
├── releases/
└── pnpm-workspace.yaml
```

### Unified Mobile Application Structure

```text
apps/mobile-app/
├── android/
├── ios/
├── src/
│   ├── app/
│   │   ├── App.tsx
│   │   └── providers/
│   ├── navigation/
│   │   ├── RootNavigator.tsx
│   │   ├── AuthNavigator.tsx
│   │   ├── AccountSelectorNavigator.tsx
│   │   ├── CustomerNavigator.tsx
│   │   ├── VendorNavigator.tsx
│   │   └── DeliveryNavigator.tsx
│   ├── features/
│   │   ├── authentication/
│   │   ├── account-selector/
│   │   ├── customer/
│   │   ├── vendor/
│   │   ├── delivery/
│   │   ├── notifications/
│   │   └── profile/
│   ├── components/
│   ├── services/
│   ├── stores/
│   ├── hooks/
│   ├── theme/
│   ├── utils/
│   └── types/
└── package.json
```

### Technology Preservation

Retain the existing technology stack unless the repository audit identifies a documented reason to change it:

- pnpm workspaces
- NestJS modular monolith
- PostgreSQL 15 and PostGIS
- Prisma ORM
- Redis 7
- Next.js admin portal
- React Native CLI
- TypeScript
- Zustand
- TanStack Query
- Firebase Cloud Messaging
- Razorpay
- Docker and Nginx

Do not introduce microservices or replace frameworks as part of this project by default. Any material technology change requires an architecture decision record and approval from the Chief Architect.

---

## 3. Multi-Agent Organization

One Chief Architect/Orchestrator coordinates twelve specialist agents. These are logical responsibilities and may be assigned to separate coding agents or executed in controlled batches depending on available agent capacity.

| Agent | Role | Primary Ownership |
|---|---|---|
| Agent 0 | Chief Architect / Orchestrator | Architecture, planning, coordination, integration and approval |
| Agent 1 | Repository Auditor | Codebase audit, feature inventory and technical debt |
| Agent 2 | Backend Engineer | NestJS modules, API contracts and business workflows |
| Agent 3 | Database Engineer | Prisma schema, migrations, indexes and data integrity |
| Agent 4 | Security Engineer | Authentication, authorization, session isolation and security review |
| Agent 5 | Mobile Architect | Unified app foundation, navigation, shared UI and migration |
| Agent 6 | Customer Experience Engineer | Customer workflows in the unified app |
| Agent 7 | Vendor Experience Engineer | Vendor workflows in the unified app |
| Agent 8 | Delivery Experience Engineer | Delivery workflows in the unified app |
| Agent 9 | Payments Engineer | Razorpay, payment lifecycle, refunds and reconciliation |
| Agent 10 | Realtime Engineer | Socket.IO, FCM, BullMQ and notifications |
| Agent 11 | Admin Engineer | Next.js administration and operations |
| Agent 12 | QA / DevOps Engineer | Testing, CI/CD, builds, deployment and recovery verification |

### Ownership and Coordination

| Work Area | Owner | Required Coordination |
|---|---|---|
| Project architecture | Agent 0 | All agents |
| Repository audit | Agent 1 | Agents 0 and 12 |
| API implementation | Agent 2 | Agents 3, 4, 9 and 10 |
| Database changes | Agent 3 | Agents 2 and 9 |
| Security | Agent 4 | Agents 2, 5 and 11 |
| Mobile foundation | Agent 5 | Agents 6, 7 and 8 |
| Customer features | Agent 6 | Agents 2, 5, 9 and 10 |
| Vendor features | Agent 7 | Agents 2, 5, 9 and 10 |
| Delivery features | Agent 8 | Agents 2, 5 and 10 |
| Payments | Agent 9 | Agents 2 and 3 |
| Realtime | Agent 10 | Agents 2, 5, 6, 7 and 8 |
| Admin | Agent 11 | Agents 2, 3 and 4 |
| Quality and deployment | Agent 12 | All agents |

---

## 4. Agent Responsibilities

### Agent 0 — Chief Architect / Orchestrator
- Read repository guidance and architecture documentation.
- Establish agent ownership and dependencies.
- Define and approve API contracts.
- Maintain the implementation tracker.
- Prevent conflicting edits and duplicated work.
- Review architecture changes and integration pull requests.
- Coordinate phase gates and release approval.
- Ensure existing working functionality is preserved.

### Agent 1 — Repository Auditor
- Inspect all workspaces and packages.
- Identify implemented, incomplete, mocked, duplicated, and unused functionality.
- Compare API capabilities with mobile and admin requirements.
- Inspect build, lint, typecheck and test status.
- Identify security, performance and maintainability risks.
- Document existing functionality that can be reused.

Deliverables:
- `docs/audit/INITIAL_AUDIT.md`
- `docs/audit/FEATURE_MATRIX.md`
- `docs/audit/TECHNICAL_DEBT.md`

### Agent 2 — Backend Engineer
- Complete existing NestJS modules.
- Standardize API request, response and error contracts.
- Implement missing CRUD and workflow operations.
- Enforce order state transitions.
- Complete customer, vendor and delivery APIs.
- Add backend pagination, filtering and validation.
- Implement transaction-safe business operations.
- Maintain API documentation.

### Agent 3 — Database Engineer
- Review existing Prisma models, relations and constraints.
- Generate and test reproducible Prisma migrations.
- Add appropriate indexes and constraints.
- Optimize nearby-shop queries using PostGIS.
- Review stock reservation and settlement consistency.
- Verify monetary precision and timestamp conventions.
- Create and test backup and restore procedures.

Avoid unnecessary schema redesign. All migrations must be reviewed, reproducible and safe for existing data.

### Agent 4 — Security Engineer
- Review OTP authentication and account identity handling.
- Secure access and refresh token lifecycle.
- Enforce account-specific backend authorization.
- Review resource ownership and admin permissions.
- Secure admin authentication and session handling.
- Restrict CORS and configure rate limits.
- Validate uploads and protect payment webhooks.
- Remove development-only authentication bypasses from production.
- Review account switching and cross-account data isolation.

Deliverable: `docs/security/SECURITY_AUDIT.md`

### Agent 5 — Mobile Architect
- Create `apps/mobile-app`.
- Establish shared app providers and navigation.
- Implement authentication entry points and account selector.
- Implement separate account sessions and role-specific navigation.
- Centralize API client, error handling and token storage.
- Establish shared UI components and design tokens.
- Configure notification routing and deep links.
- Preserve Android and iOS support.
- Coordinate gradual migration from the three existing apps.

### Agent 6 — Customer Experience Engineer
Implement and integrate:
- Customer authentication.
- Address and location management.
- Nearby shop discovery.
- Categories and product search.
- Shop and product details.
- Product variants.
- Single-shop cart behavior.
- Checkout and fee breakdown.
- Payment initiation and status.
- Order history and details.
- Order tracking.
- Cancellation and refund status.
- Reviews, ratings and profile.
- Customer notifications.

### Agent 7 — Vendor Experience Engineer
Implement and integrate:
- Vendor registration and KYC submission.
- KYC status.
- Shop creation and management.
- Multiple shops subject to subscription entitlements.
- Product catalogue and variants.
- Pricing and MRP.
- Inventory management and low-stock alerts.
- Order acceptance, rejection and preparation.
- Ready-for-pickup workflow.
- Vendor-managed delivery configuration.
- Subscription management and invoices.
- Sales and order reports.

### Agent 8 — Delivery Experience Engineer
Implement and integrate:
- Delivery partner registration.
- KYC status.
- Online/offline availability.
- Available job feed.
- Atomic job acceptance.
- Pickup workflow.
- GPS updates and active trip.
- Customer handover OTP.
- COD handling.
- Earnings and delivery history.
- Delivery notifications.

### Agent 9 — Payments Engineer
- Integrate actual Razorpay order creation.
- Verify payment signatures.
- Verify webhook signatures.
- Implement idempotent webhook processing.
- Handle delayed and duplicate events.
- Implement payment failure and retry handling.
- Coordinate stock settlement with the database and backend agents.
- Implement refunds and payment reconciliation.
- Test sandbox scenarios before production credentials are enabled.

### Agent 10 — Realtime Engineer
- Implement Socket.IO gateway and authenticated events.
- Implement FCM push notifications.
- Implement BullMQ background workers.
- Implement stock reservation expiry.
- Implement order and delivery notifications.
- Implement live delivery location updates.
- Implement notification persistence and unread counts.
- Handle reconnection, offline states and duplicate events.

### Agent 11 — Admin Engineer
Improve the existing Next.js admin portal:
- Secure admin login.
- Executive dashboard and KPIs.
- Vendor and shop KYC.
- Customer and vendor management.
- Order monitoring.
- Delivery fleet monitoring.
- Subscription plans and complimentary grants.
- Coupon management.
- Payments and refunds.
- Financial reports and payouts.
- Audit logs.
- Admin roles and permissions.

### Agent 12 — QA / DevOps Engineer
- Establish baseline and continuous test execution.
- Implement or improve unit and integration tests.
- Verify admin E2E tests.
- Verify mobile workflows on Android and iOS.
- Test payment sandbox scenarios.
- Coordinate security and regression testing.
- Correct CI/CD failures.
- Verify Docker builds and deployment configuration.
- Test backup and restore.
- Verify release builds and production readiness.

---

## 5. Execution Phases and Order

The plan uses a dependency-aware sequence. Parallel work is permitted only after ownership, interfaces and dependencies are agreed.

### Phase 0 — Discovery and Audit
**Target: Week 1**

Execution:
1. Agent 0 establishes project rules and ownership.
2. Agent 1 audits the complete repository.
3. Agent 12 records baseline builds, tests and CI status.

Deliverables:
- `docs/audit/INITIAL_AUDIT.md`
- `docs/audit/FEATURE_MATRIX.md`
- `docs/audit/TECHNICAL_DEBT.md`
- `docs/architecture/IMPLEMENTATION_PLAN.md`
- `docs/PROJECT_EXECUTION_TRACKER.md`
- `docs/architecture/AGENT_OWNERSHIP.md`

**Gate 0:** Do not begin large-scale implementation until the audit, existing functionality and dependencies are understood and reviewed.

### Phase 1 — Backend, Database and Security Foundation
**Target: Weeks 2–3**

Parallel work:
1. Agent 3 reviews the database schema and migration strategy.
2. Agent 4 audits authentication, authorization and security.
3. Agent 2 reviews and improves backend modules and API contracts.
4. Agent 12 fixes baseline CI, typecheck and test infrastructure.

Requirements:
- Separate account identities for the three account types.
- Explicit account context in authentication.
- Independent refresh-token sessions.
- Account-specific authorization and resource ownership.
- Database constraints and indexes.
- Reproducible Prisma migrations.
- Secure admin authentication.
- Production-safe CORS, OTP and secrets configuration.

**Gate 1:** Account isolation, migrations, security design and API contracts pass review.

### Phase 2 — Unified Mobile Foundation
**Target: Weeks 3–4**

Execution:
1. Agent 5 creates `apps/mobile-app`.
2. Agent 5 implements authentication entry points and account selector.
3. Agent 5 creates independent customer, vendor and delivery navigation trees.
4. Agent 4 reviews authentication and session isolation.
5. Agent 12 verifies Android and iOS builds.

Requirements:
- Separate account sessions.
- Account selector.
- Secure token storage.
- Shared API client.
- Independent role-specific Zustand stores.
- Isolated TanStack Query cache keys.
- Shared UI components.
- Deep links and notification routing.
- Loading, error and offline states.

On switching accounts, clear or isolate account-specific cache and state. Never expose one account's data inside another account's workspace.

**Gate 2:** The unified application builds and account isolation tests pass.

### Phase 3 — Gradual Mobile Feature Migration
**Target: Weeks 4–6**

Run the following agents in parallel:
- Agent 6 migrates customer functionality.
- Agent 7 migrates vendor functionality.
- Agent 8 migrates delivery functionality.
- Agent 5 reviews shared navigation, components and integration.
- Agent 2 provides API support.

For each migrated feature:
1. Inspect the old implementation.
2. Identify reusable components and business logic.
3. Migrate to the unified app.
4. Replace demo data with actual APIs.
5. Add loading, error and empty states.
6. Add appropriate tests.
7. Submit a migration report.

**Gate 3:** Each account type completes its required end-to-end workflows in the unified app.

### Phase 4 — Payments and Transaction Integrity
**Target: Weeks 6–7**

- Agent 2 owns order and payment API coordination.
- Agent 3 owns database consistency and transaction design.
- Agent 9 owns Razorpay integration.
- Agent 12 owns payment test scenarios.

Required flow:

```text
Customer Checkout
       |
Calculate Order Total
       |
Reserve Inventory
       |
Create Razorpay Order
       |
Customer Payment
       |
Verify Payment / Webhook
       |
Idempotent Settlement
       |
Commit Inventory
       |
Confirm Order
       |
Notify Vendor
```

Failure handling must include duplicate webhooks, delayed webhooks, payment retries, process crashes, reservation expiry, payment failure and stock release.

Settlement must be safely retryable and must not double-commit stock or payments.

**Gate 4:** Payment and inventory lifecycle tests pass, including failure and duplicate-event scenarios.

### Phase 5 — Realtime and Notifications
**Target: Weeks 7–8**

- Agent 2 integrates backend events.
- Agent 10 implements Socket.IO, FCM and BullMQ.
- Agent 5 integrates shared mobile realtime infrastructure.
- Agents 6–8 integrate role-specific events.

Complete:
- Vendor new-order notifications.
- Customer order updates.
- Delivery job notifications.
- Live delivery tracking.
- Stock reservation expiry jobs.
- Notification history and unread counts.
- Reconnection and offline handling.

**Gate 5:** Realtime events and background jobs work reliably in integration tests.

### Phase 6 — Admin and Operations
**Target: Week 8**

Agent 11 owns the admin portal. Agents 2, 3 and 4 support API, database and permission requirements.

Complete:
- Admin authentication.
- Vendor and shop KYC.
- Customer and vendor management.
- Order and delivery monitoring.
- Subscription management.
- Coupons.
- Refunds and payment visibility.
- Financial reporting.
- Audit logs.
- Admin role and permission management.

**Gate 6:** Critical admin operations are tested against real backend APIs.

### Phase 7 — Complete System Verification
**Target: Weeks 9–10**

Agent 12 leads verification. Every engineering agent must fix failures in their own ownership area.

Required test scenarios:

| Scenario | Expected Outcome |
|---|---|
| Customer login | Customer-only account access |
| Vendor login | Vendor-only account access |
| Delivery login | Delivery-only account access |
| Account switching | No cross-account session or data leakage |
| Customer checkout | Correct order and fee calculation |
| Duplicate payment webhook | No duplicate settlement |
| Insufficient stock | Reservation rejected safely |
| Vendor rejects order | Correct inventory release |
| Driver accepts job | Only one successful assignment |
| Invalid delivery OTP | Delivery not completed |
| Unauthorized admin request | Access rejected |
| Mobile offline state | Graceful recovery |
| Database restoration | Data recoverable from backup |

Also run unit tests, API integration tests, mobile tests, admin E2E tests, security tests, lint, typecheck and release builds.

**Gate 7:** No unresolved critical or high-severity production issues.

### Phase 8 — Production Pilot and Migration Completion
**Target: Weeks 10–12**

- Deploy staging.
- Complete physical-device testing.
- Test Razorpay sandbox and production configuration.
- Verify backups and recovery.
- Launch with a limited pilot cluster.
- Monitor errors, payment reconciliation and order lifecycle.
- Release the unified mobile application.
- Retire the old applications only after feature parity and release verification.

The timeline is an engineering estimate, not a guaranteed delivery date. Actual effort depends on the initial audit, agent capacity, integration complexity and external service readiness.

---

## 6. Mobile Migration Policy

Do not delete the existing mobile applications at the beginning.

1. Preserve all three old workspaces as migration sources.
2. Keep their current builds working where possible.
3. Create and verify the unified app foundation.
4. Migrate customer workflows.
5. Verify customer parity.
6. Migrate vendor workflows.
7. Verify vendor parity.
8. Migrate delivery workflows.
9. Verify delivery parity.
10. Release the unified app.
11. Retire old applications only after successful migration and release verification.

Preserve existing backend account records and order histories. If authentication formats differ, implement a safe session migration or require reauthentication. Do not automatically merge separate account identities.

---

## 7. Project Management and Git Rules

### Shared Execution Tracker

Maintain `docs/PROJECT_EXECUTION_TRACKER.md`.

Each task must include:
- Unique task ID.
- Responsible agent.
- Status: `Pending`, `In Progress`, `Review`, `Done` or `Blocked`.
- Dependencies.
- Expected files affected.
- Required tests.
- Reviewer.
- Completion evidence.

### Git Branch Strategy

```text
main
└── develop
    ├── feature/backend-foundation
    ├── feature/database-migrations
    ├── feature/security-hardening
    ├── feature/unified-mobile
    ├── feature/customer-migration
    ├── feature/vendor-migration
    ├── feature/delivery-migration
    ├── feature/payment-integration
    ├── feature/realtime
    └── feature/admin-improvements

release/1.0.0
```

Rules:
- Each agent owns its feature branch.
- Agents must not overwrite another agent's work.
- Database changes require Agent 3 review.
- API contract changes require Agent 2 review.
- Security-sensitive changes require Agent 4 review.
- Integration PRs require Agent 0 review.
- Only tested changes enter `develop`.
- Production releases must use approved release branches.

### Agent Completion Report

Every agent must report:
1. Files inspected.
2. Files created or modified.
3. Features completed.
4. API contracts affected.
5. Database changes.
6. Tests executed and actual results.
7. Known bugs and remaining work.
8. Dependencies or blockers.
9. Evidence supporting completion.

---

## 8. Engineering Rules

1. Audit before modifying.
2. Reuse working code and business logic.
3. Maintain only one active mobile application workspace after migration completion.
4. Keep the three old apps until migration verification.
5. Backend is the source of truth for authorization and business rules.
6. Agree on API contracts before dependent frontend work.
7. Only the database owner approves schema and migration changes.
8. Do not introduce duplicate business logic or unnecessary dependencies.
9. Do not use mock production integrations.
10. Do not hardcode secrets.
11. Do not make breaking API changes without approval and migration planning.
12. Test all critical workflows before declaring completion.
13. Update documentation alongside implementation.
14. Do not report success without test evidence.
15. Keep the project a modular monolith unless an approved architecture decision says otherwise.

---

## 9. Production Release Acceptance Criteria

YourMart is production-ready only when all applicable requirements below have been verified:

- [ ] One unified Android and iOS mobile application.
- [ ] Separate Customer, Vendor and Delivery Partner accounts.
- [ ] Secure account selector and session isolation.
- [ ] All mobile workflows connected to real APIs.
- [ ] Admin portal operational.
- [ ] Database migrations reproducible.
- [ ] Payment integration verified.
- [ ] Inventory reservation and settlement consistent.
- [ ] Refund workflows verified.
- [ ] Notifications and realtime tracking operational.
- [ ] Admin authentication and RBAC secured.
- [ ] Critical and high-severity security findings resolved.
- [ ] Automated CI checks passing.
- [ ] Android and iOS release builds verified.
- [ ] Backup and restore tested.
- [ ] Production monitoring and error reporting enabled.
- [ ] Pilot launch successfully verified.

A checklist item must not be marked complete without evidence.

---

## 10. Initial Orchestrator Command

The Chief Architect / Orchestrator must begin by understanding the existing repository and establishing controlled execution.

### First Tasks
1. Inspect the complete repository structure.
2. Read `AGENTS.md` and all architecture documentation.
3. Inspect all applications and shared packages.
4. Identify completed, incomplete and mocked features.
5. Run available builds, lint, typecheck and tests.
6. Record baseline failures.
7. Identify security and integration gaps.
8. Map dependencies between engineering tasks.
9. Define agent ownership and file boundaries.
10. Create the execution tracker and proposed schedule.

### Initial Deliverables
Create:
- `docs/audit/INITIAL_AUDIT.md`
- `docs/audit/FEATURE_MATRIX.md`
- `docs/audit/TECHNICAL_DEBT.md`
- `docs/architecture/IMPLEMENTATION_PLAN.md`
- `docs/PROJECT_EXECUTION_TRACKER.md`
- `docs/architecture/AGENT_OWNERSHIP.md`

### Initial Approval Gate
Stop after completing the initial audit and proposed execution plan.

Present:
1. Current architecture findings.
2. Existing functionality that can be reused.
3. Critical defects.
4. Required database and API changes.
5. Unified mobile migration plan.
6. Agent dependency graph.
7. Estimated implementation effort.
8. Production risks.

Wait for approval before beginning large-scale implementation.

---

## Final Objective

Deliver a secure, maintainable and production-ready YourMart marketplace with:
- One unified React Native application.
- Separate customer, vendor and delivery account identities.
- A role-specific workspace selector.
- One NestJS modular-monolith backend.
- One Next.js admin portal.
- Reliable database and payment transactions.
- Working notifications and delivery tracking.
- Verified Android and iOS releases.
- Reproducible deployment and recovery procedures.

Prioritize correctness, security, maintainability and complete end-to-end functionality over unnecessary architectural complexity.
