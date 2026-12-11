import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  Logger,
} from '@nestjs/common';
import * as crypto from 'crypto';

const RAZORPAY_API_BASE_URL = 'https://api.razorpay.com/v1';
const RAZORPAY_TIMEOUT_MS = 10_000;

const DEV_DEFAULT_KEY_ID = 'rzp_test_yourmart_dev';
const DEV_DEFAULT_KEY_SECRET = 'rzp_secret_yourmart_dev_key';
const DEV_DEFAULT_WEBHOOK_SECRET = 'rzp_webhook_secret_dev';

export interface RazorpayOrderResult {
  id: string;
  amount: number;
  currency: string;
  receipt: string;
  status: string;
  keyId: string;
}

export interface RazorpayRefundResult {
  id: string;
  paymentId: string;
  amount: number;
  currency: string;
  status: string;
}

interface RazorpayApiOrderResponse {
  id: string;
  amount: number;
  currency: string;
  receipt: string;
  status: string;
}

interface RazorpayApiRefundResponse {
  id: string;
  payment_id: string;
  amount: number;
  currency: string;
  status: string;
}

interface RazorpayApiErrorResponse {
  error?: {
    code?: string;
    description?: string;
    reason?: string;
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function parseOrderResponse(data: unknown): RazorpayApiOrderResponse {
  if (
    !isRecord(data) ||
    typeof data.id !== 'string' ||
    typeof data.amount !== 'number' ||
    typeof data.currency !== 'string' ||
    typeof data.status !== 'string'
  ) {
    throw new BadGatewayException('Unexpected response payload from Razorpay Orders API');
  }

  return {
    id: data.id,
    amount: data.amount,
    currency: data.currency,
    receipt: typeof data.receipt === 'string' ? data.receipt : '',
    status: data.status,
  };
}

function parseRefundResponse(data: unknown): RazorpayApiRefundResponse {
  if (
    !isRecord(data) ||
    typeof data.id !== 'string' ||
    typeof data.payment_id !== 'string' ||
    typeof data.amount !== 'number' ||
    typeof data.currency !== 'string' ||
    typeof data.status !== 'string'
  ) {
    throw new BadGatewayException('Unexpected response payload from Razorpay Refunds API');
  }

  return {
    id: data.id,
    payment_id: data.payment_id,
    amount: data.amount,
    currency: data.currency,
    status: data.status,
  };
}

function extractRazorpayErrorMessage(data: unknown, fallbackStatus: number): string {
  if (isRecord(data)) {
    const errObj = (data as RazorpayApiErrorResponse).error;
    if (errObj?.description) {
      return errObj.description;
    }
  }
  return `Razorpay API responded with HTTP ${fallbackStatus}`;
}

@Injectable()
export class RazorpayService {
  private readonly logger = new Logger(RazorpayService.name);
  private readonly keyId: string;
  private readonly keySecret: string;
  private readonly webhookSecret: string;
  private readonly testStubEnabled: boolean;

  constructor() {
    const isProduction = process.env.NODE_ENV === 'production';
    const rawKeyId = process.env.RAZORPAY_KEY_ID?.trim();
    const rawKeySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
    const rawWebhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim();
    const rawTestStub = process.env.RAZORPAY_TEST_STUB === 'true';

    if (isProduction) {
      if (!rawKeyId || rawKeyId === DEV_DEFAULT_KEY_ID) {
        throw new Error(
          'RAZORPAY_KEY_ID must be configured with a non-default value in production',
        );
      }
      if (!rawKeySecret || rawKeySecret === DEV_DEFAULT_KEY_SECRET) {
        throw new Error(
          'RAZORPAY_KEY_SECRET must be configured with a non-default value in production',
        );
      }
      if (!rawWebhookSecret || rawWebhookSecret === DEV_DEFAULT_WEBHOOK_SECRET) {
        throw new Error(
          'RAZORPAY_WEBHOOK_SECRET must be configured with a non-default value in production',
        );
      }
      if (rawTestStub) {
        throw new Error('RAZORPAY_TEST_STUB cannot be enabled in production');
      }
    }

    this.keyId = rawKeyId || DEV_DEFAULT_KEY_ID;
    this.keySecret = rawKeySecret || DEV_DEFAULT_KEY_SECRET;
    this.webhookSecret = rawWebhookSecret || DEV_DEFAULT_WEBHOOK_SECRET;
    this.testStubEnabled = !isProduction && rawTestStub;
  }

  getKeyId(): string {
    return this.keyId;
  }

  private getAuthHeader(): string {
    const credentials = Buffer.from(`${this.keyId}:${this.keySecret}`, 'utf8').toString('base64');
    return `Basic ${credentials}`;
  }

  /**
   * Create Razorpay order with amount in integer paise via Razorpay REST v1 API
   */
  async createOrder(
    amountPaise: number,
    receipt: string,
    notes?: Record<string, string>,
  ): Promise<RazorpayOrderResult> {
    if (!Number.isInteger(amountPaise) || amountPaise <= 0) {
      throw new BadRequestException('Razorpay order amount must be a positive integer in paise');
    }

    if (this.testStubEnabled) {
      const orderId = `order_${crypto.randomBytes(8).toString('hex')}`;
      this.logger.log(
        `[RAZORPAY STUB ORDER] Created order ${orderId} for receipt ${receipt}, amount: ₹${amountPaise / 100}`,
      );

      return {
        id: orderId,
        amount: amountPaise,
        currency: 'INR',
        receipt,
        status: 'created',
        keyId: this.keyId,
      };
    }

    let response: Response;
    try {
      response = await fetch(`${RAZORPAY_API_BASE_URL}/orders`, {
        method: 'POST',
        headers: {
          Authorization: this.getAuthHeader(),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: amountPaise,
          currency: 'INR',
          receipt,
          payment_capture: 1,
          ...(notes ? { notes } : {}),
        }),
        signal: AbortSignal.timeout(RAZORPAY_TIMEOUT_MS),
      });
    } catch (err) {
      this.logger.error(`Razorpay createOrder request failed: ${(err as Error).message}`);
      throw new BadGatewayException('Failed to reach Razorpay Orders API');
    }

    const body: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const message = extractRazorpayErrorMessage(body, response.status);
      this.logger.error(`Razorpay createOrder failed (${response.status}): ${message}`);
      throw new BadGatewayException(`Razorpay order creation failed: ${message}`);
    }

    const parsed = parseOrderResponse(body);
    this.logger.log(
      `[RAZORPAY ORDER] Created order ${parsed.id} for receipt ${receipt}, amount: ₹${parsed.amount / 100}`,
    );

    return {
      id: parsed.id,
      amount: parsed.amount,
      currency: parsed.currency,
      receipt: parsed.receipt || receipt,
      status: parsed.status,
      keyId: this.keyId,
    };
  }

  /**
   * Create Razorpay refund for a captured payment with amount in integer paise
   */
  async createRefund(
    razorpayPaymentId: string,
    amountPaise: number,
    notes?: Record<string, string>,
  ): Promise<RazorpayRefundResult> {
    if (!razorpayPaymentId || !razorpayPaymentId.trim()) {
      throw new BadRequestException('Razorpay payment ID is required to issue a refund');
    }
    if (!Number.isInteger(amountPaise) || amountPaise <= 0) {
      throw new BadRequestException('Razorpay refund amount must be a positive integer in paise');
    }

    if (this.testStubEnabled) {
      const refundId = `rfnd_${crypto.randomBytes(8).toString('hex')}`;
      this.logger.log(
        `[RAZORPAY STUB REFUND] Created refund ${refundId} for payment ${razorpayPaymentId}, amount: ₹${amountPaise / 100}`,
      );

      return {
        id: refundId,
        paymentId: razorpayPaymentId,
        amount: amountPaise,
        currency: 'INR',
        status: 'processed',
      };
    }

    let response: Response;
    try {
      response = await fetch(
        `${RAZORPAY_API_BASE_URL}/payments/${encodeURIComponent(razorpayPaymentId)}/refund`,
        {
          method: 'POST',
          headers: {
            Authorization: this.getAuthHeader(),
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            amount: amountPaise,
            speed: 'normal',
            ...(notes ? { notes } : {}),
          }),
          signal: AbortSignal.timeout(RAZORPAY_TIMEOUT_MS),
        },
      );
    } catch (err) {
      this.logger.error(`Razorpay createRefund request failed: ${(err as Error).message}`);
      throw new BadGatewayException('Failed to reach Razorpay Refunds API');
    }

    const body: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const message = extractRazorpayErrorMessage(body, response.status);
      this.logger.error(`Razorpay createRefund failed (${response.status}): ${message}`);
      throw new BadGatewayException(`Razorpay refund creation failed: ${message}`);
    }

    const parsed = parseRefundResponse(body);
    this.logger.log(
      `[RAZORPAY REFUND] Created refund ${parsed.id} for payment ${parsed.payment_id}, amount: ₹${parsed.amount / 100}`,
    );

    return {
      id: parsed.id,
      paymentId: parsed.payment_id,
      amount: parsed.amount,
      currency: parsed.currency,
      status: parsed.status,
    };
  }

  /**
   * Cryptographically verify client checkout HMAC-SHA256 signature (timing-safe)
   */
  verifyPaymentSignature(
    razorpayOrderId: string,
    razorpayPaymentId: string,
    signature: string,
  ): boolean {
    try {
      if (!signature) {
        return false;
      }

      const text = `${razorpayOrderId}|${razorpayPaymentId}`;
      const expected = crypto
        .createHmac('sha256', this.keySecret)
        .update(text)
        .digest('hex');

      const expectedBuf = Buffer.from(expected, 'utf8');
      const signatureBuf = Buffer.from(signature, 'utf8');

      if (expectedBuf.length !== signatureBuf.length) {
        return false;
      }

      return crypto.timingSafeEqual(expectedBuf, signatureBuf);
    } catch (err) {
      this.logger.error(`Signature verification failed: ${(err as Error).message}`);
      return false;
    }
  }

  /**
   * Cryptographically verify Razorpay Webhook HMAC-SHA256 signature (timing-safe)
   */
  verifyWebhookSignature(rawBody: string, signature: string): boolean {
    try {
      if (!signature) {
        return false;
      }

      const expected = crypto
        .createHmac('sha256', this.webhookSecret)
        .update(rawBody)
        .digest('hex');

      const expectedBuf = Buffer.from(expected, 'utf8');
      const signatureBuf = Buffer.from(signature, 'utf8');

      if (expectedBuf.length !== signatureBuf.length) {
        return false;
      }

      return crypto.timingSafeEqual(expectedBuf, signatureBuf);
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
