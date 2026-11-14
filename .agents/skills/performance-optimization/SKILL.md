---
name: performance-optimization
description: Performance optimization strategies, Redis caching, PostgreSQL indexing, query optimization, React Native rendering speed, and bundle size reduction for YourMart. Use when profiling slow endpoints, diagnosing UI frame drops, optimizing database queries, or reducing bundle size.
---

# Performance Optimization Guide for YourMart

YourMart targets sub-100ms API response times and a steady 60 FPS mobile UI to deliver instant responsiveness.

## 1. Backend & Database Performance

### 1. Redis Caching Strategy
Cache frequently read, infrequently updated data in Redis:
- Dynamic categories & attributes (TTL: 1 hour)
- Shop profiles and operating hours (TTL: 5 minutes, invalidated on shop edit)
- Customer delivery address geocodes (TTL: 7 days)

```typescript
// Cache-aside pattern in NestJS
export async function getCachedShopDetails(shopId: string, redis: Redis, prisma: PrismaClient) {
  const cacheKey = `shop:details:${shopId}`;
  const cached = await redis.get(cacheKey);
  if (cached) return JSON.parse(cached);

  const shop = await prisma.shop.findUnique({ where: { id: shopId } });
  if (shop) {
    await redis.set(cacheKey, JSON.stringify(shop), 'EX', 300); // 5 min TTL
  }
  return shop;
}
```

### 2. Eliminating N+1 Query Anti-Patterns
Never query child relations inside loops:
- **Bad**: Fetching 20 orders, then looping over each to query `orderItems` and `shopProduct`.
- **Good**: Use Prisma `include` with indexed foreign keys or join queries:
  ```typescript
  const orders = await prisma.order.findMany({
    where: { userId },
    include: {
      orderItems: { include: { shopProduct: true } },
      shop: { select: { id: true, name: true, logoUrl: true } },
    },
    take: 20,
  });
  ```

## 2. Mobile React Native Performance

1. **Adopt `@shopify/flash-list`**:
   Replace `FlatList` with `FlashList` for shop product grids and category feeds. Recycling views reduces memory consumption and prevents scrolling stutters.
2. **Memoize Complex Computations**:
   Wrap expensive price and distance calculations in `useMemo` and callbacks in `useCallback`.
3. **Image Optimization**:
   Always serve WebP images resized dynamically on the CDN/backend to match device display sizes (e.g. `image.webp?w=400&q=80`). Never download full-resolution 4K vendor uploads to mobile devices.
4. **Hermes Engine Enabled**:
   Ensure `enableHermes: true` in `android/app/build.gradle` and iOS Podfile for rapid startup and low memory footprint.
