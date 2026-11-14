---
name: ecommerce-architecture
description: Hyperlocal e-commerce architecture, isolated shop carts, checkout fee computation, order state machine, and multi-vendor order routing for YourMart. Use when implementing cart operations, checkout preview, order placement, or order lifecycle transitions.
---

# E-Commerce Architecture & Order Lifecycle for YourMart

YourMart is a multi-vendor hyperlocal marketplace where orders are placed directly with specific local merchants.

## 1. Shop-Isolated Carts

- **One Shop Per Cart**: A customer cannot combine items from different shops into a single order. If a customer adds items from "Shop B" while having items from "Shop A", prompt the customer with a confirmation dialog: *"Replace cart with items from Shop B?"*.
- **Database Model**: The `carts` table is keyed by `[user_id, shop_id]`. Only one active cart per customer is treated as the current cart in mobile apps.

## 2. Order Lifecycle State Machine

Orders must transition strictly through allowed states. Invalid transitions must throw a `400 Bad Request` or `409 Conflict`.

```text
               ┌─────────────┐
               │   PENDING   │
               └──────┬──────┘
         ┌────────────┼────────────┐
         ▼            ▼            ▼
   ┌───────────┐ ┌─────────┐ ┌───────────┐
   │ REJECTED  │ │CANCELLED│ │ ACCEPTED  │
   └───────────┘ └─────────┘ └─────┬─────┘
                                   ▼
                             ┌───────────┐
                             │ PREPARING │
                             └─────┬─────┘
                                   ▼
                          ┌──────────────────┐
                          │ READY_FOR_PICKUP │
                          └────────┬─────────┘
                                   ▼
                             ┌───────────┐
                             │ ASSIGNED  │
                             └─────┬─────┘
                                   ▼
                             ┌───────────┐
                             │ PICKED_UP │
                             └─────┬─────┘
                                   ▼
                         ┌───────────────────┐
                         │ OUT_FOR_DELIVERY  │
                         └─────────┬─────────┘
                                   ▼
                             ┌───────────┐
                             │ DELIVERED │
                             └───────────┘
```

### Transition Validation Matrix

```typescript
const ALLOWED_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  [OrderStatus.PENDING]: [OrderStatus.ACCEPTED, OrderStatus.REJECTED, OrderStatus.CANCELLED],
  [OrderStatus.ACCEPTED]: [OrderStatus.PREPARING, OrderStatus.CANCELLED],
  [OrderStatus.PREPARING]: [OrderStatus.READY_FOR_PICKUP, OrderStatus.CANCELLED],
  [OrderStatus.READY_FOR_PICKUP]: [OrderStatus.ASSIGNED, OrderStatus.PICKED_UP, OrderStatus.CANCELLED],
  [OrderStatus.ASSIGNED]: [OrderStatus.PICKED_UP, OrderStatus.CANCELLED],
  [OrderStatus.PICKED_UP]: [OrderStatus.OUT_FOR_DELIVERY],
  [OrderStatus.OUT_FOR_DELIVERY]: [OrderStatus.DELIVERED],
  [OrderStatus.DELIVERED]: [],
  [OrderStatus.CANCELLED]: [],
  [OrderStatus.REJECTED]: [],
};

export function validateStateTransition(current: OrderStatus, next: OrderStatus): void {
  const allowed = ALLOWED_TRANSITIONS[current];
  if (!allowed || !allowed.includes(next)) {
    throw new BadRequestException(`Cannot transition order status from ${current} to ${next}.`);
  }
}
```

## 3. Checkout Pricing Calculation Pipeline

Pricing calculation must occur deterministically on the backend during `/checkout/preview` and `/orders`:

1. **Item Subtotal**: Sum of `shop_product.price * item.quantity`.
2. **Item Availability Check**: Ensure all products exist, are active, and have sufficient unreserved inventory.
3. **Delivery Fee Calculation**:
   - If subtotal $\ge$ `shop.freeDeliveryThreshold`, delivery fee = `0`.
   - Else, base fee + (distance in km * per_km_rate).
4. **Taxes / Packaging**: Packaging fee (if configured by shop) + applicable GST.
5. **Coupons / Discounts**: Validated against coupon restrictions (min order value, validity dates, shop applicability).
6. **Total Amount**: `Subtotal + DeliveryFee + PackagingFee + Tax - Discount`.
7. **Paise Conversion**: Multiply total by 100 for Razorpay order generation.

## 4. Delivery Mode Handling
- **Vendor-Managed**: Skip `ASSIGNED` step or map internally to vendor's private delivery staff.
- **YourMart-Managed**: On `READY_FOR_PICKUP`, broadcast delivery assignment request to nearby eligible fleet partners.
