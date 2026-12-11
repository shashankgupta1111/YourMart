import { BadRequestException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { PaymentsService } from '../payments.service';
import { PaymentStatus, OrderStatus } from '@yourmart/shared-types';

describe('PaymentsService', () => {
  let service: PaymentsService;
  let mockPrisma: any;
  let mockRazorpayService: any;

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
        create: jest.fn(({ data }) =>
          Promise.resolve({
            id: 'ref-1',
            ...data,
          }),
        ),
      },
      auditLog: {
        create: jest.fn(),
      },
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
      }),
      verifyPaymentSignature: jest.fn().mockReturnValue(true),
      verifyWebhookSignature: jest.fn().mockReturnValue(true),
      getKeyId: jest.fn().mockReturnValue('rzp_test_key'),
    };

    service = new PaymentsService(mockPrisma, mockRazorpayService);
  });

  const mockOrder = {
    id: 'order-1',
    orderNumber: 'YM-2026-0001',
    userId: 'user-1',
    status: OrderStatus.PENDING,
    paymentStatus: PaymentStatus.PENDING,
    totalAmount: 350.0,
    payments: [],
  };

  describe('createOrderPayment', () => {
    it('should create Razorpay order with amount converted to paise and record payment', async () => {
      mockPrisma.order.findUnique.mockResolvedValue(mockOrder);

      const result = await service.createOrderPayment('user-1', 'order-1');

      expect(mockRazorpayService.createOrder).toHaveBeenCalledWith(
        35000, // 350.00 * 100 paise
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
    it('should verify signature and mark payment and order as COMPLETED', async () => {
      mockRazorpayService.verifyPaymentSignature.mockReturnValue(true);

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
    it('should verify signature and handle payment.captured idempotently', async () => {
      mockRazorpayService.verifyWebhookSignature.mockReturnValue(true);
      mockPrisma.paymentWebhookEvent.findUnique.mockResolvedValue(null); // not previously processed

      mockPrisma.payment.findFirst.mockResolvedValue({
        id: 'pay-1',
        orderId: 'order-1',
        razorpayOrderId: 'order_rzp_pay_999',
      });

      const payload = {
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
      expect(mockPrisma.paymentWebhookEvent.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ eventId: 'evt_12345' }),
      });
      expect(mockPrisma.payment.update).toHaveBeenCalled();
      expect(mockPrisma.order.update).toHaveBeenCalled();
    });

    it('should return already_processed on duplicate webhook events without re-applying', async () => {
      mockRazorpayService.verifyWebhookSignature.mockReturnValue(true);
      mockPrisma.paymentWebhookEvent.findUnique.mockResolvedValue({
        id: 'evt-db-1',
        eventId: 'evt_duplicate_99',
      });

      const payload = { event_id: 'evt_duplicate_99', event: 'payment.captured' };
      const result = await service.processWebhook(
        JSON.stringify(payload),
        'sig_webhook_valid',
        payload,
      );

      expect(result.status).toBe('already_processed');
      expect(mockPrisma.payment.update).not.toHaveBeenCalled();
    });

    it('should reject webhook with invalid HMAC signature', async () => {
      mockRazorpayService.verifyWebhookSignature.mockReturnValue(false);

      await expect(
        service.processWebhook('body', 'sig_invalid', {}),
      ).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('issueRefund', () => {
    it('should issue partial refund and log audit trail', async () => {
      mockPrisma.payment.findUnique.mockResolvedValue({
        id: 'pay-1',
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

      expect(refund).toBeDefined();
      expect(mockPrisma.refund.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          amount: 200.0,
          status: 'COMPLETED',
          reason: 'One item damaged',
        }),
      });
      expect(mockPrisma.auditLog.create).toHaveBeenCalled();
    });

    it('should mark payment and order REFUNDED on full refund', async () => {
      mockPrisma.payment.findUnique.mockResolvedValue({
        id: 'pay-1',
        amount: 300.0,
        status: PaymentStatus.COMPLETED,
        orderId: 'order-1',
        refunds: [],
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
  });
});
