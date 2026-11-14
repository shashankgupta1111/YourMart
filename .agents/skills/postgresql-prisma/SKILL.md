---
name: postgresql-prisma
description: PostgreSQL database modeling, Prisma schema design, migrations, PostGIS spatial queries, indexing strategies, and transactional integrity for YourMart. Use when designing models, writing migrations, querying database tables, optimizing slow queries, or working with PostGIS.
---

# PostgreSQL & Prisma Database Architecture for YourMart

YourMart utilizes PostgreSQL 15+ with the PostGIS extension and Prisma ORM as the primary data persistence layer.

## 1. Schema Design Principles

1. **UUIDv4 Primary Keys**: All tables use `@id @default(uuid()) @db.Uuid`.
2. **Timestamps**: All tables include `createdAt DateTime @default(now()) @db.Timestamptz` and `updatedAt DateTime @updatedAt @db.Timestamptz`.
3. **Monetary Decimals**: All currency fields (`price`, `subtotal`, `deliveryFee`, `totalAmount`) use `@db.Decimal(12, 2)`. Never use `Float`.
4. **Soft Deletes vs Status Enums**: Prefer explicit status enums (`ACTIVE`, `INACTIVE`, `SUSPENDED`, `ARCHIVED`) over generic boolean flags.
5. **Foreign Keys & Indices**: Every foreign key column must be indexed (`@@index([shopId])`). Frequently queried composite attributes (e.g. `[shopId, status]`) must have composite indices.

## 2. Core Prisma Schema Excerpt

```prisma
datasource db {
  provider   = "postgresql"
  url        = env("DATABASE_URL")
  extensions = [postgis]
}

generator client {
  provider        = "prisma-client-js"
  previewFeatures = ["postgresqlExtensions"]
}

enum UserRole {
  CUSTOMER
  VENDOR
  DELIVERY_PARTNER
  ADMIN
}

enum OrderStatus {
  PENDING
  ACCEPTED
  PREPARING
  READY_FOR_PICKUP
  ASSIGNED
  PICKED_UP
  OUT_FOR_DELIVERY
  DELIVERED
  CANCELLED
  REJECTED
}

model Shop {
  id               String      @id @default(uuid()) @db.Uuid
  vendorId         String      @map("vendor_id") @db.Uuid
  categoryId       String      @map("category_id") @db.Uuid
  name             String      @db.VarChar(255)
  slug             String      @unique @db.VarChar(255)
  latitude         Decimal     @db.Decimal(10, 8)
  longitude        Decimal     @db.Decimal(11, 8)
  deliveryRadiusKm Decimal     @default(5.0) @map("delivery_radius_km") @db.Decimal(5, 2)
  minOrderAmount   Decimal     @default(0.00) @map("min_order_amount") @db.Decimal(12, 2)
  isOpen           Boolean     @default(true) @map("is_open")
  isVerified       Boolean     @default(false) @map("is_verified")
  createdAt        DateTime    @default(now()) @map("created_at") @db.Timestamptz
  updatedAt        DateTime    @updatedAt @map("updated_at") @db.Timestamptz

  products         ShopProduct[]
  orders           Order[]
  inventory        Inventory[]

  @@index([vendorId])
  @@index([categoryId])
  @@index([isOpen, isVerified])
  @@map("shops")
}

model Inventory {
  id               String      @id @default(uuid()) @db.Uuid
  shopProductId    String      @unique @map("shop_product_id") @db.Uuid
  quantity         Int         @default(0)
  reservedQuantity Int         @default(0) @map("reserved_quantity")
  shopProduct      ShopProduct @relation(fields: [shopProductId], references: [id], onDelete: Cascade)
  updatedAt        DateTime    @updatedAt @map("updated_at") @db.Timestamptz

  @@map("inventory")
}
```

## 3. PostGIS Spatial Queries in Prisma

For geographic proximity search, query the spatial index using `$queryRaw`:

```typescript
// Find verified, open shops within customer distance
export async function findNearbyShops(
  prisma: PrismaClient,
  lat: number,
  lng: number,
  maxDistanceKm: number = 10,
) {
  return prisma.$queryRaw<Shop[]>`
    SELECT 
      id, name, latitude, longitude, delivery_radius_km,
      ST_Distance(
        ST_SetSRID(ST_MakePoint(longitude::float, latitude::float), 4326)::geography,
        ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography
      ) / 1000.0 AS distance_km
    FROM shops
    WHERE 
      is_open = true 
      AND is_verified = true
      AND ST_DWithin(
        ST_SetSRID(ST_MakePoint(longitude::float, latitude::float), 4326)::geography,
        ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography,
        delivery_radius_km * 1000.0
      )
    ORDER BY distance_km ASC;
  `;
}
```

## 4. Migration & Concurrency Best Practices
1. **Always Check Generated SQL**: Run `npx prisma migrate dev --create-only` and inspect migrations before applying them to verify constraint creation and indices.
2. **Never Run Raw ALTERs in Production**: All changes go through version-controlled migration files in `apps/api/prisma/migrations`.
3. **Connection Pooling**: Use PgBouncer or Prisma Client connection pool limits (`?connection_limit=20`) to prevent database connection exhaustion under load.
