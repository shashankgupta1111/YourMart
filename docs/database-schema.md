# YourMart — Database Architecture & Data Dictionary

YourMart uses PostgreSQL 15 with the PostGIS spatial extension, managed via Prisma ORM.

## 1. Core Architectural Invariants

1. **UUIDv4 Primary Keys**: All tables use UUIDv4 (`gen_random_uuid()`).
2. **Timestamps**: All timestamps (`createdAt`, `updatedAt`, `processedAt`) use UTC (`TIMESTAMPTZ`).
3. **Currency Precision**: Monetary fields use `DECIMAL(12, 2)`. Amounts sent to Razorpay are converted to integer paise (`amount * 100`).
4. **Spatial Indexing**: Coordinates are stored as `Decimal(10,8)` for latitude and `Decimal(11,8)` for longitude, indexed with PostGIS GIST indexes for geographic radius filtering.

## 2. Relational Entity Groups

```mermaid
erDiagram
    users ||--o{ addresses : has
    users ||--o| vendors : owns
    users ||--o| delivery_partners : employs
    vendors ||--o{ shops : operates
    shops ||--o{ shop_products : offers
    products ||--o{ shop_products : referenced_by
    shop_products ||--o| inventory : tracks
    users ||--o{ carts : creates
    carts ||--o{ cart_items : contains
    users ||--o{ orders : places
    shops ||--o{ orders : receives
    orders ||--o{ order_items : contains
    orders ||--o| payments : pays_for
    orders ||--o| deliveries : fulfilled_by
    vendors ||--o{ subscriptions : subscribes_to
    subscription_plans ||--o{ subscriptions : tier_of
```

## 3. Table Overview

| Table | Purpose | Key Indices / Constraints |
|---|---|---|
| `users` | Primary user identity across all 4 roles | `phone (unique)`, `email (unique)` |
| `roles` & `permissions` | RBAC access control definitions | `name (unique)`, `key (unique)` |
| `addresses` | Customer saved delivery locations | `userId` |
| `vendors` | Registered merchant businesses | `userId (unique)`, `gstin` |
| `shops` | Physical store locations and parameters | `vendorId`, `categoryId`, `isOpen`, `isVerified` |
| `products` | Universal reusable product definitions | `categoryId` |
| `shop_products` | Store-specific listings & pricing | `[shopId, productId] (unique)` |
| `inventory` | Stock counts and active holds | `shopProductId (unique)`, `CHECK(quantity >= 0)` |
| `carts` & `cart_items` | Isolated carts per shop | `[userId, shopId] (unique)` |
| `orders` & `order_items` | Immutable customer orders and snapshots | `orderNumber (unique)`, `userId`, `shopId`, `status` |
| `payments` & `webhooks` | Razorpay payment records & idempotency | `eventId (unique)`, `orderId` |
| `deliveries` | Rider dispatch & location updates | `orderId (unique)`, `status` |
| `subscriptions` | Vendor SaaS billing records & plan tiers | `vendorId`, `status` |
