# YourMart — Razorpay Payment & Refund Reconciliation Runbook

> **Owner:** Payments Engineering (Agent 9) & Finance / Operations Admin  
> **Scope:** Razorpay Orders (`ONLINE_RAZORPAY`), Webhooks, Refunds, Vendor Subscriptions, and Atomic Inventory Settlement  
> **Related Code:** `apps/api/src/modules/payments/`, `apps/api/src/modules/orders/orders.service.ts`, `apps/api/src/modules/inventory/inventory.service.ts`, `apps/api/src/modules/subscriptions/subscriptions.service.ts`

---

## 1. System Invariants & Settlement Architecture

YourMart enforces the following financial and inventory invariants across all online and COD orders:

1. **No Frontend Trust:** Orders are never marked `payment_status = 'COMPLETED'` without server-side HMAC-SHA256 verification (`POST /api/v1/payments/razorpay/verify`) or a verified Razorpay webhook (`POST /api/v1/payments/razorpay/webhook`).
2. **Webhook Idempotency:** Every webhook requires a deterministic event ID (`x-razorpay-event-id` header or `payload.event_id`/`payload.id`) and is recorded in `payment_webhook_events` (`event_id UNIQUE`). Duplicate deliveries return `200 OK { status: "already_processed" }` without re-running settlement.
3. **At-Most-Once Inventory Commit:** Both `verifyOrderPayment()` and `processWebhook()` execute:
   ```sql
   UPDATE orders
   SET inventory_committed_at = NOW()
   WHERE id = $orderId::uuid AND inventory_committed_at IS NULL;
   ```
   Only the winning transaction invokes `InventoryService.commitStockBatch()` (`reserved_quantity -= qty`). Concurrent client verification and webhook delivery cannot double-commit stock.
4. **Cancellation / Rejection Stock Symmetry:**
   - If `orders.inventory_committed_at IS NULL`, `OrdersService.updateStatus()` calls `releaseStockBatch()` (`quantity += qty`, `reserved_quantity -= qty`).
   - If `orders.inventory_committed_at IS NOT NULL`, `OrdersService.updateStatus()` calls `restockCommittedBatch()` (`quantity += qty` ONLY, leaving `reserved_quantity` untouched).
5. **COD Lifecycle:** `CASH_ON_DELIVERY` orders hold reserved stock while `PENDING` and atomically commit stock via the same `inventory_committed_at IS NULL` guard on `PENDING -> ACCEPTED`.
6. **Production Fail-Fast:** `RazorpayService` refuses to boot in `NODE_ENV=production` if `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, or `RAZORPAY_WEBHOOK_SECRET` are missing or set to dev defaults, or if `RAZORPAY_TEST_STUB=true`.

---

## 2. Daily Reconciliation Checklist

Run the following read-only audit queries against PostgreSQL and compare with the **Razorpay Dashboard → Settlements / Payments / Refunds** export.

### 2.1 Stuck `PENDING` Online Payments Older Than 15 Minutes
```sql
SELECT
  o.id AS order_id,
  o.order_number,
  o.status AS order_status,
  o.payment_status,
  o.reservation_expires_at,
  o.inventory_committed_at,
  p.id AS payment_id,
  p.razorpay_order_id,
  p.razorpay_payment_id,
  p.amount,
  p.created_at
FROM orders o
JOIN payments p ON p.order_id = o.id
WHERE o.payment_method = 'ONLINE_RAZORPAY'
  AND p.status = 'PENDING'
  AND p.created_at < NOW() - INTERVAL '15 minutes'
ORDER BY p.created_at ASC;
```
**Action:**
- Look up `razorpay_order_id` in Razorpay Dashboard (or `GET https://api.razorpay.com/v1/orders/{razorpay_order_id}/payments`).
- **If captured in Razorpay:** Trigger webhook redelivery from **Razorpay Dashboard → Settings → Webhooks → Delivery Logs** for the `payment.captured` or `order.paid` event.
- **If unpaid/abandoned in Razorpay:** Confirm the reservation expiry worker cancelled the order and released stock (`status = 'CANCELLED'`, `inventory_committed_at IS NULL`).

### 2.2 Paid Orders Missing Inventory Commit (`inventory_committed_at IS NULL`)
```sql
SELECT
  o.id,
  o.order_number,
  o.status,
  o.payment_method,
  o.payment_status,
  o.created_at
FROM orders o
WHERE (
    (o.payment_method = 'ONLINE_RAZORPAY' AND o.payment_status = 'COMPLETED')
    OR (o.payment_method = 'CASH_ON_DELIVERY' AND o.status IN ('ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP', 'ASSIGNED', 'PICKED_UP', 'OUT_FOR_DELIVERY', 'DELIVERED'))
  )
  AND o.inventory_committed_at IS NULL
ORDER BY o.created_at ASC;
```
**Expected result:** `0 rows`. Any row indicates a broken settlement path and requires immediate investigation.

### 2.3 Pending or Failed Refunds Reconciliation
```sql
SELECT
  r.id AS refund_id,
  r.razorpay_refund_id,
  r.amount AS refund_amount,
  r.status AS refund_status,
  r.created_at,
  p.id AS payment_id,
  p.razorpay_payment_id,
  p.amount AS captured_amount,
  p.status AS payment_status,
  o.order_number
FROM refunds r
JOIN payments p ON p.id = r.payment_id
JOIN orders o ON o.id = p.order_id
WHERE r.status IN ('PENDING', 'FAILED')
ORDER BY r.created_at ASC;
```
**Action:**
- For `PENDING` refunds older than 24 hours: check `razorpay_refund_id` in Razorpay (`GET https://api.razorpay.com/v1/refunds/{razorpay_refund_id}`) and replay the `refund.processed` or `refund.failed` webhook.
- For `FAILED` refunds: verify `payments.status` was reverted to `COMPLETED` (not stuck in `REFUNDED`), notify the customer/finance team, and re-initiate via `POST /api/v1/admin/payments/refund` once the underlying issue (e.g., closed card/bank account) is resolved.

### 2.4 Inventory `reserved_quantity` Drift Audit
```sql
WITH active_reservations AS (
  SELECT
    oi.shop_product_id,
    SUM(oi.quantity) AS expected_reserved
  FROM order_items oi
  JOIN orders o ON o.id = oi.order_id
  WHERE o.inventory_committed_at IS NULL
    AND o.status NOT IN ('CANCELLED', 'REJECTED')
  GROUP BY oi.shop_product_id
)
SELECT
  i.shop_product_id,
  i.quantity AS shelf_qty,
  i.reserved_quantity AS db_reserved,
  COALESCE(ar.expected_reserved, 0) AS expected_reserved,
  (i.reserved_quantity - COALESCE(ar.expected_reserved, 0)) AS drift
FROM inventory i
LEFT JOIN active_reservations ar ON ar.shop_product_id = i.shop_product_id
WHERE i.reserved_quantity <> COALESCE(ar.expected_reserved, 0);
```
**Expected result:** `0 rows`. Non-zero drift means a reservation was neither committed nor released.

---

## 3. Incident Playbooks

### 3.1 Webhook Delivery Failures (401 / 400 / 5xx)
1. Check `apps/api` logs for `[WEBHOOK REJECTED]`:
   - `Invalid Razorpay webhook signature`: Verify `RAZORPAY_WEBHOOK_SECRET` matches the active secret configured in Razorpay Dashboard, and verify Nginx/NestJS preserves raw request bodies (`rawBody: true`).
   - `Missing Razorpay webhook event ID`: Confirm Razorpay is sending `x-razorpay-event-id` header or `event_id`/`id` in JSON body.
2. Once fixed, replay failed deliveries from Razorpay Dashboard. Idempotency in `payment_webhook_events` guarantees safe replay.

### 3.2 Manual Refund Issued in Razorpay Dashboard
- When Finance issues a refund directly in the Razorpay Dashboard, Razorpay dispatches a `refund.processed` webhook.
- `PaymentsService.processWebhook()` automatically reconciles the external refund by matching `payload.refund.entity.payment_id` against `payments.razorpay_payment_id`, inserting a `refunds` record, and updating `payments.status` / `orders.payment_status` to `REFUNDED` if total refunded equals captured amount.
- Verify the reconciled row in `refunds` and `audit_logs`.

### 3.3 Admin Refund API Errors (`POST /api/v1/admin/payments/refund`)
- **`400 BadRequestException` ("Refund exceeds total captured amount")**: Check existing `COMPLETED` and `PENDING` rows in `refunds` for that `payment_id`. Partial refunds are cumulative.
- **`502 BadGatewayException` ("Razorpay refund creation failed")**: Check Razorpay API status and verify whether the refund was created on Razorpay before retrying (avoid duplicate refunds by checking `GET /v1/payments/{payment_id}/refunds` first).

### 3.4 Vendor Subscription Billing Discrepancy
- Verify `subscriptions.status`, `subscription_payments`, and `subscription_invoices` match the chosen billing cycle (`monthly_price` for 30-day cycles, `annual_price` for 365-day cycles).
- Unverified checkouts remain in `TRIAL` status and do not grant `ACTIVE` entitlements until `POST /api/v1/subscriptions/verify` validates the Razorpay HMAC signature.

---

## 4. Escalation & Audit Trail
- Every admin-initiated refund writes an immutable `audit_logs` entry (`action = 'PAYMENT_REFUND_ISSUED'`, `entity_type = 'PAYMENT'`, `metadata` containing `orderId`, `refundId`, `razorpayRefundId`, `amount`, `reason`, `status`).
- Never perform manual `UPDATE payments` or `UPDATE inventory` in production without a peer-reviewed incident ticket and backup snapshot.
