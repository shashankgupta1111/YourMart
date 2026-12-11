import {
  BadGatewayException,
  BadRequestException,
  UnauthorizedException,
} from '@nestjs/common';
import { PaymentsService, RazorpayWebhookPayload } from '../payments.service';
import { RazorpayService } from '../razorpay.service';
import { PaymentStatus, OrderStatus } from '@yourmart/shared-types';

describe('PaymentsService', () => {
  let service: PaymentsService;
  let mockPrisma: any;
  let mockRazorpayService: any;
  let mockInventoryService: any;

  beforeEach(() => {
    mockPrisma = {
      order: {
        findUnique: jest.fn(),
        update: jest.fn(),
      },
      payment: {
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
      orderStatusHistory: {
        create: jest.fn(),
      },
      paymentWebhookEvent: {
        findUnique: jest.fn(),
        create: jest.fn(),
      },
      refund: {
        findUnique: jest.fn(),
        create: jest.fn(({ data }) =>
          Promise.resolve({
            id: 'ref-1',
            ...data,
          }),
        ),
        update: jest.fn(),
      },
      auditLog: {
        create: jest.fn(),
      },
      $executeRaw: jest.fn().mockResolvedValue(1),
      $transaction: jest.fn((callback) => {
        if (typeof callback === 'function') {
          return callback(mockPrisma);
        }
        return Promise.all(callback);
      }),
    };

    mockRazorpayService = {
      createOrder: jest.fn().mockResolvedValue({
        id: 'order_rzp_pay_999',
        keyId: 'rzp_test_key',
        amount: 35000,
        currency: 'INR',
        receipt: 'YM-2026-0001',
        status: 'created',
      }),
      createRefund: jest.fn().mockResolvedValue({
        id: 'rfnd_rzp_123',
        paymentId: 'pay_rzp_111',
        amount: 20000,
        currency: 'INR',
        status: 'processed',
      }),
      verifyPaymentSignature: jest.fn().mockReturnValue(true),
      verifyWebhookSignature: jest.fn().mockReturnValue(true),
      getKeyId: jest.fn().mockReturnValue('rzp_test_key'),
    };

    mockInventoryService = {
      commitStockBatch: jest.fn().mockResolvedValue(true),
    };

    service = new PaymentsService(
      mockPrisma,
      mockRazorpayService,
      mockInventoryService,
    );
  });

  const mockOrder = {
    id: 'order-1',
    orderNumber: 'YM-2026-0001',
    userId: 'user-1',
    status: OrderStatus.PENDING,
    paymentStatus: PaymentStatus.PENDING,
    totalAmount: 350.0,
    payments: [],
    items: [
      { shopProductId: 'sp-1', quantity: 2 },
      { shopProductId: 'sp-2', quantity: 1 },
    ],
  };

  describe('createOrderPayment', () => {
    it('should create Razorpay order with amount converted to paise and record payment', async () => {
      mockPrisma.order.findUnique.mockResolvedValue(mockOrder);

      const result = await service.createOrderPayment('user-1', 'order-1');

      expect(mockRazorpayService.createOrder).toHaveBeenCalledWith(
        35000,
        'YM-2026-0001',
        { orderId: 'order-1', userId: 'user-1' },
      );
      expect(result.amountPaise).toBe(35000);
      expect(result.amount).toBe(350.0);
      expect(result.razorpayOrderId).toBe('order_rzp_pay_999');
      expect(mockPrisma.payment.create).toHaveBeenCalled();
    });

    it('should forbid unauthorized user from initiating payment', async () => {
      mockPrisma.order.findUnique.mockResolvedValue(mockOrder);

      await expect(
        service.createOrderPayment('user-impostor', 'order-1'),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('should reject payment creation for already paid orders', async () => {
      mockPrisma.order.findUnique.mockResolvedValue({
        ...mockOrder,
        paymentStatus: PaymentStatus.COMPLETED,
      });

      await expect(
        service.createOrderPayment('user-1', 'order-1'),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('verifyOrderPayment', () => {
    it('should verify signature, commit reserved stock once, and mark payment and order COMPLETED', async () => {
      mockRazorpayService.verifyPaymentSignature.mockReturnValue(true);
      mockPrisma.$executeRaw.mockResolvedValue(1);

      mockPrisma.order.findUnique.mockResolvedValue(mockOrder);
      mockPrisma.payment.findFirst.mockResolvedValue({
        id: 'pay-rec-1',
        orderId: 'order-1',
        razorpayOrderId: 'order_rzp_pay_999',
      });

      const result = await service.verifyOrderPayment('user-1', {
        orderId: 'order-1',
        razorpayOrderId: 'order_rzp_pay_999',
        razorpayPaymentId: 'pay_rzp_111',
        razorpaySignature: 'sig_valid',
      });

      expect(result.success).toBe(true);
      expect(mockPrisma.$executeRaw).toHaveBeenCalled();
      expect(mockInventoryService.commitStockBatch).toHaveBeenCalledTimes(1);
      expect(mockInventoryService.commitStockBatch).toHaveBeenCalledWith(
        [
          { shopProductId: 'sp-1', quantity: 2 },
          { shopProductId: 'sp-2', quantity: 1 },
        ],
        mockPrisma,
      );
      expect(mockPrisma.payment.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: PaymentStatus.COMPLETED,
            razorpayPaymentId: 'pay_rzp_111',
          }),
        }),
      );
      expect(mockPrisma.order.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ paymentStatus: PaymentStatus.COMPLETED }),
        }),
      );
      expect(mockPrisma.orderStatusHistory.create).toHaveBeenCalled();
    });

    it('should reject tampered signature with UnauthorizedException', async () => {
      mockRazorpayService.verifyPaymentSignature.mockReturnValue(false);

      await expect(
        service.verifyOrderPayment('user-1', {
          orderId: 'order-1',
          razorpayOrderId: 'order_rzp_pay_999',
          razorpayPaymentId: 'pay_rzp_111',
          razorpaySignature: 'sig_fake',
        }),
      ).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('processWebhook', () => {
    it('should verify signature, commit stock, and handle payment.captured idempotently', async () => {
      mockRazorpayService.verifyWebhookSignature.mockReturnValue(true);
      mockPrisma.paymentWebhookEvent.findUnique.mockResolvedValue(null);
      mockPrisma.$executeRaw.mockResolvedValue(1);

      mockPrisma.payment.findFirst.mockResolvedValue({
        id: 'pay-1',
        orderId: 'order-1',
        razorpayOrderId: 'order_rzp_pay_999',
        order: {
          items: [{ shopProductId: 'sp-1', quantity: 2 }],
        },
      });

      const payload: RazorpayWebhookPayload = {
        event_id: 'evt_12345',
        event: 'payment.captured',
        payload: {
          payment: {
            entity: {
              id: 'pay_cap_555',
              order_id: 'order_rzp_pay_999',
            },
          },
        },
      };

      const result = await service.processWebhook(
        JSON.stringify(payload),
        'sig_webhook_valid',
        payload,
      );

      expect(result.status).toBe('ok');
      expect(mockInventoryService.commitStockBatch).toHaveBeenCalledTimes(1);
      expect(mockPrisma.paymentWebhookEvent.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ eventId: 'evt_12345' }),
      });
      expect(mockPrisma.payment.update).toHaveBeenCalled();
      expect(mockPrisma.order.update).toHaveBeenCalled();
    });

    it('should accept x-razorpay-event-id header when payload has no event_id', async () => {
      mockRazorpayService.verifyWebhookSignature.mockReturnValue(true);
      mockPrisma.paymentWebhookEvent.findUnique.mockResolvedValue(null);

      const payload: RazorpayWebhookPayload = {
        event: 'payment.failed',
        payload: {
          payment: {
            entity: { order_id: 'order_rzp_fail_1' },
          },
        },
      };

      const result = await service.processWebhook(
        JSON.stringify(payload),
        'sig_webhook_valid',
        payload,
        'evt_hdr_999',
      );

      expect(result).toEqual({ status: 'ok', eventId: 'evt_hdr_999' });
      expect(mockPrisma.payment.updateMany).toHaveBeenCalledWith({
        where: {
          razorpayOrderId: 'order_rzp_fail_1',
          status: { not: PaymentStatus.COMPLETED },
        },
        data: { status: PaymentStatus.FAILED },
      });
    });

    it('should reject webhook missing eventId in both header and payload with BadRequestException', async () => {
      mockRazorpayService.verifyWebhookSignature.mockReturnValue(true);

      const payload: RazorpayWebhookPayload = {
        event: 'payment.captured',
      };

      await expect(
        service.processWebhook(JSON.stringify(payload), 'sig_webhook_valid', payload),
      ).rejects.toThrow(BadRequestException);
      expect(mockPrisma.paymentWebhookEvent.create).not.toHaveBeenCalled();
    });

    it('should return already_processed on duplicate webhook events without re-applying', async () => {
      mockRazorpayService.verifyWebhookSignature.mockReturnValue(true);
      mockPrisma.paymentWebhookEvent.findUnique.mockResolvedValue({
        id: 'evt-db-1',
        eventId: 'evt_duplicate_99',
      });

      const payload: RazorpayWebhookPayload = {
        event_id: 'evt_duplicate_99',
        event: 'payment.captured',
      };
      const result = await service.processWebhook(
        JSON.stringify(payload),
        'sig_webhook_valid',
        payload,
      );

      expect(result.status).toBe('already_processed');
      expect(mockPrisma.payment.update).not.toHaveBeenCalled();
      expect(mockInventoryService.commitStockBatch).not.toHaveBeenCalled();
    });

    it('should commit inventory exactly once when verifyOrderPayment and webhook race concurrently', async () => {
      let committed = false;
      mockPrisma.$executeRaw.mockImplementation(async () => {
        if (!committed) {
          committed = true;
          return 1; // atomic UPDATE ... WHERE inventory_committed_at IS NULL succeeds once
        }
        return 0; // second concurrent transaction sees 0 rows affected
      });

      mockPrisma.order.findUnique.mockResolvedValue(mockOrder);
      mockPrisma.paymentWebhookEvent.findUnique.mockResolvedValue(null);
      mockPrisma.payment.findFirst.mockResolvedValue({
        id: 'pay-1',
        orderId: 'order-1',
        razorpayOrderId: 'order_rzp_pay_999',
        order: { items: mockOrder.items },
      });

      const webhookPayload: RazorpayWebhookPayload = {
        event_id: 'evt_race_1',
        event: 'order.paid',
        payload: {
          payment: {
            entity: {
              id: 'pay_rzp_111',
              order_id: 'order_rzp_pay_999',
            },
          },
        },
      };

      const [verifyResult, webhookResult] = await Promise.all([
        service.verifyOrderPayment('user-1', {
          orderId: 'order-1',
          razorpayOrderId: 'order_rzp_pay_999',
          razorpayPaymentId: 'pay_rzp_111',
          razorpaySignature: 'sig_valid',
        }),
        service.processWebhook(
          JSON.stringify(webhookPayload),
          'sig_webhook_valid',
          webhookPayload,
        ),
      ]);

      expect(verifyResult.success).toBe(true);
      expect(webhookResult.status).toBe('ok');
      expect(mockInventoryService.commitStockBatch).toHaveBeenCalledTimes(1);
    });

    it('should handle refund.processed webhook and mark payment and order REFUNDED when fully refunded', async () => {
      mockPrisma.paymentWebhookEvent.findUnique.mockResolvedValue(null);
      mockPrisma.refund.findUnique.mockResolvedValue({
        id: 'ref-1',
        paymentId: 'pay-1',
        razorpayRefundId: 'rfnd_rzp_123',
        amount: 300.0,
        status: PaymentStatus.PENDING,
        payment: {
          id: 'pay-1',
          orderId: 'order-1',
          amount: 300.0,
          status: PaymentStatus.COMPLETED,
          refunds: [
            { id: 'ref-1', amount: 300.0, status: PaymentStatus.PENDING },
          ],
        },
      });

      const payload: RazorpayWebhookPayload = {
        event_id: 'evt_ref_proc_1',
        event: 'refund.processed',
        payload: {
          refund: {
            entity: {
              id: 'rfnd_rzp_123',
              payment_id: 'pay_rzp_111',
              amount: 30000,
              status: 'processed',
            },
          },
        },
      };

      const result = await service.processWebhook(
        JSON.stringify(payload),
        'sig_webhook_valid',
        payload,
      );

      expect(result.status).toBe('ok');
      expect(mockPrisma.refund.update).toHaveBeenCalledWith({
        where: { id: 'ref-1' },
        data: { status: PaymentStatus.COMPLETED },
      });
      expect(mockPrisma.payment.update).toHaveBeenCalledWith({
        where: { id: 'pay-1' },
        data: { status: PaymentStatus.REFUNDED },
      });
      expect(mockPrisma.order.update).toHaveBeenCalledWith({
        where: { id: 'order-1' },
        data: { paymentStatus: PaymentStatus.REFUNDED },
      });
    });

    it('should handle refund.failed webhook and revert payment status if previously marked REFUNDED', async () => {
      mockPrisma.paymentWebhookEvent.findUnique.mockResolvedValue(null);
      mockPrisma.refund.findUnique.mockResolvedValue({
        id: 'ref-1',
        paymentId: 'pay-1',
        razorpayRefundId: 'rfnd_rzp_fail_1',
        amount: 300.0,
        status: PaymentStatus.COMPLETED,
        payment: {
          id: 'pay-1',
          orderId: 'order-1',
          amount: 300.0,
          status: PaymentStatus.REFUNDED,
          refunds: [
            { id: 'ref-1', amount: 300.0, status: PaymentStatus.COMPLETED },
          ],
        },
      });

      const payload: RazorpayWebhookPayload = {
        event_id: 'evt_ref_fail_1',
        event: 'refund.failed',
        payload: {
          refund: {
            entity: {
              id: 'rfnd_rzp_fail_1',
              payment_id: 'pay_rzp_111',
              amount: 30000,
              status: 'failed',
            },
          },
        },
      };

      const result = await service.processWebhook(
        JSON.stringify(payload),
        'sig_webhook_valid',
        payload,
      );

      expect(result.status).toBe('ok');
      expect(mockPrisma.refund.update).toHaveBeenCalledWith({
        where: { id: 'ref-1' },
        data: { status: PaymentStatus.FAILED },
      });
      expect(mockPrisma.payment.update).toHaveBeenCalledWith({
        where: { id: 'pay-1' },
        data: { status: PaymentStatus.COMPLETED },
      });
      expect(mockPrisma.order.update).toHaveBeenCalledWith({
        where: { id: 'order-1' },
        data: { paymentStatus: PaymentStatus.COMPLETED },
      });
    });

    it('should reject webhook with invalid HMAC signature', async () => {
      mockRazorpayService.verifyWebhookSignature.mockReturnValue(false);

      await expect(
        service.processWebhook('body', 'sig_invalid', { event: 'payment.captured' }),
      ).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('issueRefund', () => {
    it('should call Razorpay createRefund for online partial refund, store razorpayRefundId, and log audit trail', async () => {
      mockPrisma.payment.findUnique.mockResolvedValue({
        id: 'pay-1',
        provider: 'RAZORPAY',
        razorpayPaymentId: 'pay_rzp_111',
        amount: 500.0,
        status: PaymentStatus.COMPLETED,
        orderId: 'order-1',
        refunds: [],
      });

      const refund = await service.issueRefund('admin-1', {
        paymentId: 'pay-1',
        amount: 200.0,
        reason: 'One item damaged',
      });

      expect(mockRazorpayService.createRefund).toHaveBeenCalledWith(
        'pay_rzp_111',
        20000,
        expect.objectContaining({
          paymentId: 'pay-1',
          orderId: 'order-1',
          reason: 'One item damaged',
        }),
      );
      expect(refund).toBeDefined();
      expect(mockPrisma.refund.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          razorpayRefundId: 'rfnd_rzp_123',
          amount: 200.0,
          status: PaymentStatus.COMPLETED,
          reason: 'One item damaged',
        }),
      });
      expect(mockPrisma.payment.update).not.toHaveBeenCalled();
      expect(mockPrisma.auditLog.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          action: 'PAYMENT_REFUND_ISSUED',
          metadata: expect.objectContaining({
            razorpayRefundId: 'rfnd_rzp_123',
            amount: 200.0,
          }),
        }),
      });
    });

    it('should mark payment and order REFUNDED on full refund', async () => {
      mockPrisma.payment.findUnique.mockResolvedValue({
        id: 'pay-1',
        provider: 'RAZORPAY',
        razorpayPaymentId: 'pay_rzp_111',
        amount: 300.0,
        status: PaymentStatus.COMPLETED,
        orderId: 'order-1',
        refunds: [],
      });
      mockRazorpayService.createRefund.mockResolvedValue({
        id: 'rfnd_rzp_full',
        paymentId: 'pay_rzp_111',
        amount: 30000,
        currency: 'INR',
        status: 'processed',
      });

      await service.issueRefund('admin-1', {
        paymentId: 'pay-1',
        amount: 300.0,
        reason: 'Customer cancelled prior to dispatch',
      });

      expect(mockPrisma.payment.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ status: PaymentStatus.REFUNDED }),
        }),
      );
      expect(mockPrisma.order.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ paymentStatus: PaymentStatus.REFUNDED }),
        }),
      );
    });

    it('should reject over-refund attempts exceeding captured amount', async () => {
      mockPrisma.payment.findUnique.mockResolvedValue({
        id: 'pay-1',
        provider: 'RAZORPAY',
        razorpayPaymentId: 'pay_rzp_111',
        amount: 300.0,
        status: PaymentStatus.COMPLETED,
        orderId: 'order-1',
        refunds: [{ id: 'ref-prev', amount: 200.0, status: PaymentStatus.COMPLETED }],
      });

      await expect(
        service.issueRefund('admin-1', {
          paymentId: 'pay-1',
          amount: 150.0,
          reason: 'Exceeds remaining refundable amount',
        }),
      ).rejects.toThrow(BadRequestException);
      expect(mockRazorpayService.createRefund).not.toHaveBeenCalled();
    });
  });
});

describe('RazorpayService', () => {
  const originalEnv = process.env;
  const originalFetch = global.fetch;

  beforeEach(() => {
    process.env = { ...originalEnv };
    delete process.env.NODE_ENV;
    delete process.env.RAZORPAY_KEY_ID;
    delete process.env.RAZORPAY_KEY_SECRET;
    delete process.env.RAZORPAY_WEBHOOK_SECRET;
    delete process.env.RAZORPAY_TEST_STUB;
  });

  afterEach(() => {
    process.env = originalEnv;
    global.fetch = originalFetch;
  });

  it('should fail fast in production when Razorpay credentials are missing or dev defaults', () => {
    process.env.NODE_ENV = 'production';
    expect(() => new RazorpayService()).toThrow(/RAZORPAY_KEY_ID/);

    process.env.RAZORPAY_KEY_ID = 'rzp_live_123';
    expect(() => new RazorpayService()).toThrow(/RAZORPAY_KEY_SECRET/);

    process.env.RAZORPAY_KEY_SECRET = 'live_secret_123';
    expect(() => new RazorpayService()).toThrow(/RAZORPAY_WEBHOOK_SECRET/);

    process.env.RAZORPAY_WEBHOOK_SECRET = 'live_webhook_123';
    process.env.RAZORPAY_TEST_STUB = 'true';
    expect(() => new RazorpayService()).toThrow(/RAZORPAY_TEST_STUB/);

    delete process.env.RAZORPAY_TEST_STUB;
    expect(() => new RazorpayService()).not.toThrow();
  });

  it('should call Razorpay REST v1 Orders API with Basic Auth and integer paise', async () => {
    process.env.RAZORPAY_KEY_ID = 'rzp_test_abc';
    process.env.RAZORPAY_KEY_SECRET = 'secret_xyz';

    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        id: 'order_live_123',
        amount: 49900,
        currency: 'INR',
        receipt: 'YM-001',
        status: 'created',
      }),
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    const rzp = new RazorpayService();
    const order = await rzp.createOrder(49900, 'YM-001', { orderId: 'o1' });

    expect(order.id).toBe('order_live_123');
    expect(order.keyId).toBe('rzp_test_abc');
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.razorpay.com/v1/orders',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          Authorization: `Basic ${Buffer.from('rzp_test_abc:secret_xyz').toString('base64')}`,
        }),
      }),
    );
  });

  it('should call Razorpay REST v1 Refunds API and throw BadGatewayException on upstream error', async () => {
    process.env.RAZORPAY_KEY_ID = 'rzp_test_abc';
    process.env.RAZORPAY_KEY_SECRET = 'secret_xyz';

    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          id: 'rfnd_live_1',
          payment_id: 'pay_123',
          amount: 15000,
          currency: 'INR',
          status: 'processed',
        }),
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 400,
        json: async () => ({
          error: { description: 'Payment already fully refunded' },
        }),
      });
    global.fetch = fetchMock as unknown as typeof fetch;

    const rzp = new RazorpayService();
    const refund = await rzp.createRefund('pay_123', 15000);
    expect(refund.id).toBe('rfnd_live_1');
    expect(refund.amount).toBe(15000);

    await expect(rzp.createRefund('pay_123', 15000)).rejects.toThrow(
      BadGatewayException,
    );
  });

  it('should verify payment and webhook HMAC signatures using timing-safe comparison', () => {
    const rzp = new RazorpayService();
    const paySig = rzp.generateTestSignature('order_1', 'pay_1');
    expect(rzp.verifyPaymentSignature('order_1', 'pay_1', paySig)).toBe(true);
    expect(rzp.verifyPaymentSignature('order_1', 'pay_1', 'invalid_sig')).toBe(false);

    const rawBody = '{"event":"payment.captured"}';
    const whSig = rzp.generateTestWebhookSignature(rawBody);
    expect(rzp.verifyWebhookSignature(rawBody, whSig)).toBe(true);
    expect(rzp.verifyWebhookSignature(rawBody, `${whSig}00`)).toBe(false);
  });
});
