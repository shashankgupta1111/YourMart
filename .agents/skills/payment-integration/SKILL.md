---
name: payment-integration
description: Razorpay payment gateway integration, order creation, client checkout handling, webhook signature verification, and idempotent transaction processing for YourMart. Use when implementing checkout payments, vendor subscription billing, webhook endpoints, or refunds.
---

# Razorpay Payment Integration & Webhook Security for YourMart

YourMart processes customer orders and vendor subscription fees via Razorpay. All transactions require strict server-side validation and cryptographic signature verification.

## 1. End-to-End Payment Flow

```text
Customer App                      NestJS API (Payments Module)                   Razorpay Gateway
     │                                         │                                         │
     ├─── 1. POST /checkout/pay ──────────────>│                                         │
     │    (orderId)                            ├─── 2. razorpay.orders.create({ ... }) ─>│
     │                                         │<── 3. { id: "order_rcptid_11", ... } ───┤
     │<── 4. { razorpayOrderId, keyId } ───────┤                                         │
     │                                                                                   │
     ├─── 5. Opens Razorpay Native SDK Sheet ───────────────────────────────────────────>│
     │<── 6. Returns { paymentId, orderId, signature } ──────────────────────────────────┤
     │                                                                                   │
     ├─── 7. POST /payments/verify ───────────>│ Verifies HMAC SHA-256 Signature         │
     │                                         │ Commits inventory, updates order status │
     │<── 8. 200 OK (Payment Verified) ────────┤                                         │
     │                                         │                                         │
     │                                         │<── 9. Webhook: payment.captured ────────┤
     │                                         │    (Verifies webhook secret signature)  │
     │                                         │    (Enforces idempotency, acknowledges) │
```

## 2. Server-Side Razorpay Order Generation

```typescript
import Razorpay from 'razorpay';

const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID!,
  key_secret: process.env.RAZORPAY_KEY_SECRET!,
});

export async function createRazorpayOrder(amountInRupees: number, orderNumber: string) {
  const options = {
    amount: Math.round(amountInRupees * 100), // In paise
    currency: 'INR',
    receipt: orderNumber,
    payment_capture: 1, // Automatic capture
  };
  return await razorpay.orders.create(options);
}
```

## 3. Cryptographic Signature Verification

Always verify HMAC-SHA256 signatures before acknowledging success:

```typescript
import * as crypto from 'crypto';

export function verifyPaymentSignature(
  razorpayOrderId: string,
  razorpayPaymentId: string,
  signature: string,
  secret: string,
): boolean {
  const body = razorpayOrderId + '|' + razorpayPaymentId;
  const expectedSignature = crypto
    .createHmac('sha256', secret)
    .update(body.toString())
    .digest('hex');

  return crypto.timingSafeEqual(
    Buffer.from(expectedSignature, 'utf8'),
    Buffer.from(signature, 'utf8'),
  );
}
```

## 4. Webhook Processing & Idempotency Table

Webhooks ensure payments are captured even if the user closes the app before verification:

```sql
CREATE TABLE payment_webhook_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id VARCHAR(255) UNIQUE NOT NULL,
  provider VARCHAR(50) NOT NULL DEFAULT 'RAZORPAY',
  payload JSONB NOT NULL,
  processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

```typescript
// Webhook controller
@Post('webhooks/razorpay')
async handleRazorpayWebhook(@Req() req: RawBodyRequest<Request>, @Headers('x-razorpay-signature') signature: string) {
  const rawBody = req.rawBody?.toString('utf8');
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET!;

  const isValid = crypto
    .createHmac('sha256', secret)
    .update(rawBody!)
    .digest('hex') === signature;

  if (!isValid) {
    throw new UnauthorizedException('Invalid webhook signature');
  }

  const event = req.body;
  // Idempotency check: if event already processed, return 200 OK immediately
  const existing = await this.prisma.paymentWebhookEvent.findUnique({ where: { eventId: event.event_id } });
  if (existing) {
    return { status: 'already_processed' };
  }

  await this.paymentsService.processWebhookEvent(event);
  await this.prisma.paymentWebhookEvent.create({ data: { eventId: event.event_id, payload: event } });

  return { status: 'ok' };
}
```

## 5. Security Guardrails
1. **Never Trust Frontend Status**: An order is NEVER marked paid without backend cryptographic verification or a signed webhook.
2. **Timing Safe Comparison**: Always use `crypto.timingSafeEqual` to prevent timing attacks during signature validation.
3. **Capture Raw Request Body**: For webhook signature verification, use NestJS `rawBody: true` option; JSON parsing can alter key order or spacing.
