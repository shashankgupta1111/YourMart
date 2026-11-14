# YourMart — Architecture Overview

## 1. System Topology

```mermaid
graph TD
    ClientCustomer([Customer App<br/>React Native]) -->|HTTPS / WSS| Nginx[Nginx Reverse Proxy :80]
    ClientVendor([Vendor App<br/>React Native]) -->|HTTPS / WSS| Nginx
    ClientDelivery([Delivery App<br/>React Native]) -->|HTTPS / WSS| Nginx
    ClientAdmin([Admin Portal<br/>Next.js 14 App Router]) -->|HTTPS| Nginx

    Nginx -->|/api/*| API[NestJS Modular Monolith :4000]
    Nginx -->|/realtime/*| API
    Nginx -->|/*| Admin[Next.js SSR :3000]

    API --> Postgres[(PostgreSQL 15 + PostGIS)]
    API --> Redis[(Redis 7)]
    API --> MinIO[(MinIO / S3 Storage)]
    API --> Razorpay[Razorpay Gateway]
    API --> FCM[Firebase Cloud Messaging]
    API --> Maps[Google Maps API]
```

## 2. Modular Monolith Architecture

The backend (`apps/api`) encapsulates all domain modules within a single, highly maintainable NestJS runtime:

- **Auth & Identity**: Mobile OTP, JWT access tokens (15m), rotating refresh tokens (7d), RBAC.
- **Vendors & KYC**: Onboarding, document verification, multi-shop support.
- **Shops & Spatial**: Operating hours, delivery radius, PostGIS `ST_DWithin` discovery.
- **Catalog & Inventory**: Reusable product taxonomy, dynamic attributes, atomic inventory reservations with 15m TTL.
- **Cart & Checkout**: Strict shop isolation (1 shop per cart), price computation, delivery fees.
- **Orders & Payments**: Order state machine, Razorpay order generation, HMAC-SHA256 signature verification, idempotency.
- **Fulfillment & Dispatch**: Dual delivery architecture (vendor-managed vs YourMart-managed fleet).
- **Subscriptions & Monetization**: Starter, Growth, and Business tiers for vendor SaaS revenue.

## 3. Monorepo Organization (pnpm workspaces)

- `apps/api`: NestJS REST & WebSocket API.
- `apps/customer-app`: Customer shopping mobile application.
- `apps/vendor-app`: Merchant order & catalog management mobile app.
- `apps/delivery-app`: Rider navigation & delivery fulfillment mobile app.
- `apps/admin-panel`: Platform operations & KYC governance web console.
- `packages/shared-types`: Universal TypeScript interfaces and enums.
- `packages/shared-constants`: Shared application constants, timeouts, and limits.
- `packages/shared-utils`: Shared currency, date, and geolocation algorithms.
- `packages/validation`: Shared Zod validation schemas.
- `packages/ui-tokens`: Unified brand color palettes, spacing, and typography tokens.
- `packages/api-client`: Universal type-safe HTTP client abstraction.
