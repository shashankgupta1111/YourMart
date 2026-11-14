---
name: inventory-management
description: Real-time inventory tracking, atomic stock holds, checkout reservation timeouts, race condition prevention, and reconciliation for YourMart. Use when implementing stock updates, checkout locking, inventory reservation release, or out-of-stock guards.
---

# Inventory Management & Atomic Reservations for YourMart

In a hyperlocal marketplace, physical shop inventory can be limited and volatile. YourMart avoids overselling through **Atomic Stock Reservations** with automatic TTL expiration.

## 1. Inventory Model & Stock States

Each shop product has an associated `inventory` record:
- `quantity`: Total available stock on shelves.
- `reservedQuantity`: Stock currently held for orders in the checkout or pending acceptance window.
- `effectiveStock`: `quantity - reservedQuantity`.

```sql
CREATE TABLE inventory (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_product_id UUID UNIQUE NOT NULL REFERENCES shop_products(id) ON DELETE CASCADE,
  quantity INTEGER NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  reserved_quantity INTEGER NOT NULL DEFAULT 0 CHECK (reserved_quantity >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

## 2. Atomic Reservation During Checkout

When a customer initiates order placement or enters payment checkout, reserve the stock atomically using a single SQL query:

```typescript
// Atomically reserve stock for an item
export async function reserveStock(
  tx: Prisma.TransactionClient,
  shopProductId: string,
  quantityToReserve: number,
): Promise<boolean> {
  const result = await tx.$executeRaw`
    UPDATE inventory
    SET 
      quantity = quantity - ${quantityToReserve},
      reserved_quantity = reserved_quantity + ${quantityToReserve},
      updated_at = NOW()
    WHERE 
      shop_product_id = ${shopProductId}::uuid
      AND quantity >= ${quantityToReserve};
  `;

  return result > 0; // True if row was updated (stock was available)
}
```

## 3. Reservation Expiration & Release (TTL via BullMQ)

- When stock is reserved for payment, schedule a delayed job in BullMQ (e.g. 15 minutes TTL).
- If payment completes (`PAYMENT_SUCCESS`), commit the reservation:
  ```sql
  UPDATE inventory 
  SET reserved_quantity = reserved_quantity - $qty 
  WHERE shop_product_id = $id;
  ```
- If payment fails, times out, or customer cancels:
  ```sql
  UPDATE inventory 
  SET 
    quantity = quantity + $qty, 
    reserved_quantity = reserved_quantity - $qty 
  WHERE shop_product_id = $id;
  ```

## 4. Concurrency Guardrails
1. **Never Check Then Update**: `SELECT quantity FROM inventory` followed by `UPDATE` in separate statements causes race conditions under simultaneous checkouts. Always use atomic `UPDATE ... WHERE quantity >= $qty`.
2. **Database Constraints**: The check constraints `CHECK (quantity >= 0)` and `CHECK (reserved_quantity >= 0)` guarantee PostgreSQL rejects any query that would cause negative inventory.
3. **Vendor Low Stock Alerts**: When `effectiveStock <= 5`, trigger a low-stock notification to the vendor via Socket.IO and Push Notification.
