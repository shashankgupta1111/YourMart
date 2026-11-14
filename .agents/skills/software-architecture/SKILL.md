---
name: software-architecture
description: Modular monolith architecture, system design, pnpm monorepo boundaries, and domain-driven design guidelines for YourMart. Use when designing new modules, evaluating service boundaries, structuring codebases, or planning system refactoring.
---

# Software Architecture Guidelines for YourMart

YourMart is built as a **Modular Monolith** in a pnpm monorepo. This balances developer velocity, simplified operations, and single-database transactional integrity while preserving strict boundaries between business domains for potential future microservice extraction.

## 1. Monorepo Structure

```text
yourmart/
├── apps/
│   ├── api/             # NestJS Modular Monolith backend
│   ├── customer-app/    # React Native mobile app for shoppers
│   ├── vendor-app/      # React Native mobile app for shop owners
│   ├── delivery-app/    # React Native mobile app for delivery partners
│   └── admin-panel/     # Next.js 14+ administrative dashboard
├── packages/
│   ├── shared-types/    # Universal TypeScript interfaces and DTO definitions
│   ├── validation/      # Shared Zod / class-validator schemas
│   ├── api-client/      # Strongly-typed HTTP API client with Axios / TanStack
│   └── ui-tokens/       # Design tokens (colors, typography, spacing)
├── infrastructure/
│   ├── docker/          # Dockerfiles & docker-compose configurations
│   └── nginx/           # Nginx reverse proxy configuration
└── docs/                # Architecture specifications and diagrams
```

## 2. Modular Monolith Architecture (Backend)

The NestJS backend (`apps/api`) organizes code by feature domain, not technical layer:

```text
src/
├── core/                # Shared kernel: database (Prisma), redis, logger, decorators
├── modules/
│   ├── auth/            # Authentication (OTP, JWT, Refresh Tokens)
│   ├── users/           # User profiles, addresses, role mappings
│   ├── vendors/         # Vendor onboarding, KYC, document verification
│   ├── shops/           # Shop settings, timings, categories
│   ├── products/        # Product catalogue, variants, dynamic attributes
│   ├── inventory/       # Stock tracking, atomic holds, reservations
│   ├── cart/            # Isolated carts per shop
│   ├── checkout/        # Order preview, delivery fee calculation, tax
│   ├── orders/          # Order state machine, lifecycle management
│   ├── payments/        # Razorpay integration, webhook processing, idempotency
│   ├── subscriptions/   # Vendor subscription plans, billing cycles, limits
│   ├── delivery/        # Partner dispatching, assignment, real-time tracking
│   ├── notifications/   # Push notifications (FCM), SMS/WhatsApp
│   └── audit/           # Admin audit logging
└── main.ts
```

### Module Boundary Rules
1. **No Cross-Module Database Tampering**: Module A must never query or mutate tables belonging to Module B directly via Prisma without going through Module B's exported service.
2. **Exported Interfaces**: Each module exposes an explicit public API via its service (`OrdersService`, `InventoryService`).
3. **Decoupled Asynchronous Events**: For cross-cutting side effects (e.g., sending push notification on order placed), emit an internal event (`EventEmitter2` or BullMQ job) rather than making tight synchronous calls.

## 3. Architecture Decision Principles
- **Monolith First**: Keep all backend logic in `apps/api`. Do not split into microservices until team size or traffic patterns demand it.
- **Single Database with Logical Schemas**: PostgreSQL serves all modules. Use database transactions for multi-entity operations (e.g. order placement + inventory deduction).
- **Graceful Degradation**: Real-time Socket.IO events must be supplemented by HTTP REST endpoints so clients can poll or refetch state if disconnected.
