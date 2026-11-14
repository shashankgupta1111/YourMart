import { Injectable, Logger } from '@nestjs/common';
import * as crypto from 'crypto';

export interface RazorpayOrderResult {
  id: string;
  amount: number;
  currency: string;
  receipt: string;
  status: string;
  keyId: string;
}

@Injectable()
export class RazorpayService {
  private readonly logger = new Logger(RazorpayService.name);
  private readonly keyId = process.env.RAZORPAY_KEY_ID || 'rzp_test_yourmart_dev';
  private readonly keySecret = process.env.RAZORPAY_KEY_SECRET || 'rzp_secret_yourmart_dev_key';
  private readonly webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET || 'rzp_webhook_secret_dev';

  getKeyId(): string {
    return this.keyId;
  }

  /**
   * Create Razorpay order with amount in integer paise
   */
  async createOrder(
    amountPaise: number,
    receipt: string,
    notes?: Record<string, string>,
  ): Promise<RazorpayOrderResult> {
    const orderId = `order_${crypto.randomBytes(8).toString('hex')}`;
    this.logger.log(`[RAZORPAY ORDER] Created order ${orderId} for receipt ${receipt}, amount: ₹${amountPaise / 100}`);

    return {
      id: orderId,
      amount: amountPaise,
      currency: 'INR',
      receipt,
      status: 'created',
      keyId: this.keyId,
    };
  }

  /**
   * Cryptographically verify client checkout HMAC-SHA256 signature
   */
  verifyPaymentSignature(
    razorpayOrderId: string,
    razorpayPaymentId: string,
    signature: string,
  ): boolean {
    try {
      const text = `${razorpayOrderId}|${razorpayPaymentId}`;
      const expected = crypto
        .createHmac('sha256', this.keySecret)
        .update(text)
        .digest('hex');

      if (expected.length !== signature.length) {
        return false;
      }

      return crypto.timingSafeEqual(
        Buffer.from(expected, 'utf8'),
        Buffer.from(signature, 'utf8'),
      );
    } catch (err) {
      this.logger.error(`Signature verification failed: ${(err as Error).message}`);
      return false;
    }
  }

  /**
   * Cryptographically verify Razorpay Webhook HMAC-SHA256 signature
   */
  verifyWebhookSignature(rawBody: string, signature: string): boolean {
    try {
      const expected = crypto
        .createHmac('sha256', this.webhookSecret)
        .update(rawBody)
        .digest('hex');

      if (expected.length !== signature.length) {
        return false;
      }

      return crypto.timingSafeEqual(
        Buffer.from(expected, 'utf8'),
        Buffer.from(signature, 'utf8'),
      );
    } catch (err) {
      this.logger.error(`Webhook signature verification failed: ${(err as Error).message}`);
      return false;
    }
  }

  /**
   * Helper to generate a valid test signature for unit tests and local verification
   */
  generateTestSignature(razorpayOrderId: string, razorpayPaymentId: string): string {
    const text = `${razorpayOrderId}|${razorpayPaymentId}`;
    return crypto
      .createHmac('sha256', this.keySecret)
      .update(text)
      .digest('hex');
  }

  /**
   * Helper to generate a valid test webhook signature for tests
   */
  generateTestWebhookSignature(rawBody: string): string {
    return crypto
      .createHmac('sha256', this.webhookSecret)
      .update(rawBody)
      .digest('hex');
  }
}
