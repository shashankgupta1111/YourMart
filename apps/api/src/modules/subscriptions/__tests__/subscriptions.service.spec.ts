import { BadRequestException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { SubscriptionsService } from '../subscriptions.service';
import { BillingCycle } from '../dto/checkout-subscription.dto';
import { SubscriptionStatus, SubscriptionPlanTier } from '@yourmart/shared-types';

describe('SubscriptionsService', () => {
  let service: SubscriptionsService;
  let mockPrisma: any;
  let mockRazorpayService: any;

  beforeEach(() => {
    mockPrisma = {
      subscriptionPlan: {
        findMany: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        upsert: jest.fn(),
      },
      subscription: {
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      subscriptionPayment: {
        create: jest.fn(),
      },
      subscriptionInvoice: {
        create: jest.fn(),
        findMany: jest.fn(),
      },
      vendor: {
        findUnique: jest.fn(),
      },
      shop: {
        count: jest.fn(),
      },
      shopProduct: {
        count: jest.fn(),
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
        id: 'order_rzp_sub_123',
        keyId: 'rzp_test_key',
        amount: 59900,
      }),
      verifyPaymentSignature: jest.fn().mockReturnValue(true),
      getKeyId: jest.fn().mockReturnValue('rzp_test_key'),
    };

    service = new SubscriptionsService(mockPrisma, mockRazorpayService);
  });

  const mockPlan = {
    id: 'plan-growth',
    tier: SubscriptionPlanTier.GROWTH,
    name: 'Growth Plan',
    monthlyPrice: 599.0,
    annualPrice: 5990.0,
    maxShops: 1,
    maxProductsPerShop: 500,
    features: { offers: true },
    isActive: true,
  };

  describe('listPlans', () => {
    it('should return active plans from database', async () => {
      mockPrisma.subscriptionPlan.findMany.mockResolvedValue([mockPlan]);

      const plans = await service.listPlans(true);
      expect(plans).toHaveLength(1);
      expect(plans[0]?.name).toBe('Growth Plan');
    });

    it('should seed default plans if none exist in the database', async () => {
      mockPrisma.subscriptionPlan.findMany
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([mockPlan]);

      const plans = await service.listPlans(true);
      expect(mockPrisma.subscriptionPlan.upsert).toHaveBeenCalledTimes(3);
      expect(plans).toHaveLength(1);
    });
  });

  describe('getCurrentSubscription', () => {
    it('should return active subscription details with remaining days', async () => {
      mockPrisma.vendor.findUnique.mockResolvedValue({ id: 'vendor-1' });

      const futureDate = new Date(Date.now() + 15 * 24 * 60 * 60 * 1000); // 15 days left
      mockPrisma.subscription.findFirst.mockResolvedValue({
        id: 'sub-1',
        vendorId: 'vendor-1',
        status: SubscriptionStatus.ACTIVE,
        endAt: futureDate,
        plan: mockPlan,
      });

      const result = await service.getCurrentSubscription('vendor-1');
      expect(result.hasActiveSubscription).toBe(true);
      expect(result.status).toBe(SubscriptionStatus.ACTIVE);
      expect(result.daysRemaining).toBe(15);
      expect(result.limits.maxProductsPerShop).toBe(500);
    });

    it('should report inactive when no active subscription exists', async () => {
      mockPrisma.vendor.findUnique.mockResolvedValue({ id: 'vendor-1' });
      mockPrisma.subscription.findFirst.mockResolvedValue(null);

      const result = await service.getCurrentSubscription('vendor-1');
      expect(result.hasActiveSubscription).toBe(false);
      expect(result.limits.maxShops).toBe(0);
    });
  });

  describe('checkoutSubscription', () => {
    it('should create TRIAL subscription and Razorpay order with monthly price in paise', async () => {
      mockPrisma.vendor.findUnique.mockResolvedValue({ id: 'vendor-1' });
      mockPrisma.subscriptionPlan.findUnique.mockResolvedValue(mockPlan);
      mockPrisma.subscription.create.mockResolvedValue({
        id: 'sub-new',
        status: SubscriptionStatus.TRIAL,
      });

      const checkout = await service.checkoutSubscription('vendor-1', {
        planId: 'plan-growth',
        billingCycle: BillingCycle.MONTHLY,
      });

      expect(mockPrisma.subscription.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          status: SubscriptionStatus.TRIAL,
        }),
      });
      expect(mockRazorpayService.createOrder).toHaveBeenCalledWith(
        59900,
        expect.stringContaining('SUB-vendor-1'),
        expect.any(Object),
      );
      expect(checkout.amount).toBe(599.0);
      expect(checkout.amountPaise).toBe(59900);
    });

    it('should create TRIAL subscription and Razorpay order with annual price in paise', async () => {
      mockPrisma.vendor.findUnique.mockResolvedValue({ id: 'vendor-1' });
      mockPrisma.subscriptionPlan.findUnique.mockResolvedValue(mockPlan);
      mockPrisma.subscription.create.mockResolvedValue({
        id: 'sub-new',
        status: SubscriptionStatus.TRIAL,
      });

      const checkout = await service.checkoutSubscription('vendor-1', {
        planId: 'plan-growth',
        billingCycle: BillingCycle.ANNUAL,
      });

      expect(mockPrisma.subscription.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          status: SubscriptionStatus.TRIAL,
        }),
      });
      expect(mockRazorpayService.createOrder).toHaveBeenCalledWith(
        599000,
        expect.stringContaining('SUB-vendor-1'),
        expect.any(Object),
      );
      expect(checkout.amount).toBe(5990.0);
    });
  });

  describe('verifySubscription', () => {
    it('should verify signature, activate monthly subscription, and record monthlyPrice on payment and invoice', async () => {
      mockRazorpayService.verifyPaymentSignature.mockReturnValue(true);

      const startAt = new Date('2026-01-01T00:00:00Z');
      const endAt = new Date(startAt.getTime() + 30 * 24 * 60 * 60 * 1000);

      mockPrisma.subscription.findUnique.mockResolvedValue({
        id: 'sub-1',
        vendorId: 'vendor-1',
        status: SubscriptionStatus.TRIAL,
        startAt,
        endAt,
        plan: mockPlan,
      });
      mockPrisma.subscription.update.mockResolvedValue({
        id: 'sub-1',
        status: SubscriptionStatus.ACTIVE,
        plan: mockPlan,
      });
      mockPrisma.subscriptionInvoice.create.mockResolvedValue({
        id: 'inv-1',
        invoiceNumber: 'INV-12345678',
        amount: 599.0,
      });

      const result = await service.verifySubscription('vendor-1', {
        subscriptionId: 'sub-1',
        razorpayOrderId: 'order_rzp_sub_123',
        razorpayPaymentId: 'pay_123',
        razorpaySignature: 'sig_valid',
      });

      expect(result.success).toBe(true);
      expect(mockPrisma.subscription.update).toHaveBeenCalled();
      expect(mockPrisma.subscriptionPayment.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          amount: 599.0,
          transactionId: 'pay_123',
        }),
      });
      expect(mockPrisma.subscriptionInvoice.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          amount: 599.0,
        }),
      });
    });

    it('should verify signature, activate annual subscription, and record annualPrice on payment and invoice', async () => {
      mockRazorpayService.verifyPaymentSignature.mockReturnValue(true);

      const startAt = new Date('2026-01-01T00:00:00Z');
      const endAt = new Date(startAt.getTime() + 365 * 24 * 60 * 60 * 1000);

      mockPrisma.subscription.findUnique.mockResolvedValue({
        id: 'sub-annual-1',
        vendorId: 'vendor-1',
        status: SubscriptionStatus.TRIAL,
        startAt,
        endAt,
        plan: mockPlan,
      });
      mockPrisma.subscription.update.mockResolvedValue({
        id: 'sub-annual-1',
        status: SubscriptionStatus.ACTIVE,
        plan: mockPlan,
      });
      mockPrisma.subscriptionInvoice.create.mockResolvedValue({
        id: 'inv-annual-1',
        invoiceNumber: 'INV-87654321',
        amount: 5990.0,
      });

      const result = await service.verifySubscription('vendor-1', {
        subscriptionId: 'sub-annual-1',
        razorpayOrderId: 'order_rzp_sub_annual',
        razorpayPaymentId: 'pay_annual_1',
        razorpaySignature: 'sig_valid',
      });

      expect(result.success).toBe(true);
      expect(mockPrisma.subscriptionPayment.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          amount: 5990.0,
          transactionId: 'pay_annual_1',
        }),
      });
      expect(mockPrisma.subscriptionInvoice.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          amount: 5990.0,
        }),
      });
    });

    it('should reject invalid cryptographic signature with UnauthorizedException', async () => {
      mockRazorpayService.verifyPaymentSignature.mockReturnValue(false);

      await expect(
        service.verifySubscription('vendor-1', {
          subscriptionId: 'sub-1',
          razorpayOrderId: 'order_rzp_sub_123',
          razorpayPaymentId: 'pay_123',
          razorpaySignature: 'sig_tampered',
        }),
      ).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('cancelSubscription', () => {
    it('should mark active subscription as CANCELLED without deleting vendor data', async () => {
      mockPrisma.subscription.findFirst.mockResolvedValue({
        id: 'sub-1',
        status: SubscriptionStatus.ACTIVE,
      });
      mockPrisma.subscription.update.mockResolvedValue({
        id: 'sub-1',
        status: SubscriptionStatus.CANCELLED,
      });

      const result = await service.cancelSubscription('vendor-1');
      expect(result.success).toBe(true);
      expect(result.subscription.status).toBe(SubscriptionStatus.CANCELLED);
    });
  });

  describe('grantComplimentary', () => {
    it('should grant complimentary subscription and record audit log', async () => {
      mockPrisma.vendor.findUnique.mockResolvedValue({ id: 'vendor-1' });
      mockPrisma.subscriptionPlan.findUnique.mockResolvedValue(mockPlan);
      mockPrisma.subscription.create.mockResolvedValue({
        id: 'sub-comp',
        status: SubscriptionStatus.ACTIVE,
        plan: mockPlan,
      });

      const sub = await service.grantComplimentary('admin-1', {
        vendorId: 'vendor-1',
        planId: 'plan-growth',
        durationDays: 60,
        reason: 'Beta tester partner grant',
      });

      expect(sub).toBeDefined();
      expect(mockPrisma.subscriptionInvoice.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ amount: 0 }),
      });
      expect(mockPrisma.auditLog.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          action: 'SUBSCRIPTION_COMPLIMENTARY_GRANTED',
        }),
      });
    });
  });
});
