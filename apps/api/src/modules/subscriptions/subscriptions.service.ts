import {
  Injectable,
  NotFoundException,
  BadRequestException,
  UnauthorizedException,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../core/database/prisma.service';
import { RazorpayService } from '../payments/razorpay.service';
import {
  CreateSubscriptionPlanDto,
  UpdateSubscriptionPlanDto,
  CheckoutSubscriptionDto,
  BillingCycle,
  VerifySubscriptionDto,
  ComplimentarySubscriptionDto,
} from './dto';
import { PaymentStatus, SubscriptionStatus, SubscriptionTier } from '@yourmart/shared-types';

@Injectable()
export class SubscriptionsService {
  private readonly logger = new Logger(SubscriptionsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly razorpayService: RazorpayService,
  ) {}

  /**
   * List all subscription plans, seeding defaults if empty
   */
  async listPlans(activeOnly = true) {
    let plans = await this.prisma.subscriptionPlan.findMany({
      where: activeOnly ? { isActive: true } : {},
      orderBy: { monthlyPrice: 'asc' },
    });

    if (plans.length === 0) {
      this.logger.log('No subscription plans found. Seeding default Starter, Growth, and Business plans...');
      await this.seedDefaultPlans();
      plans = await this.prisma.subscriptionPlan.findMany({
        where: activeOnly ? { isActive: true } : {},
        orderBy: { monthlyPrice: 'asc' },
      });
    }

    return plans;
  }

  /**
   * Get plan details by ID
   */
  async getPlanById(id: string) {
    const plan = await this.prisma.subscriptionPlan.findUnique({
      where: { id },
    });

    if (!plan) {
      throw new NotFoundException(`Subscription plan with ID ${id} not found`);
    }

    return plan;
  }

  /**
   * Admin: Create a new subscription plan
   */
  async createPlan(dto: CreateSubscriptionPlanDto) {
    const existing = await this.prisma.subscriptionPlan.findUnique({
      where: { tier: dto.tier },
    });

    if (existing) {
      throw new BadRequestException(`A plan for tier ${dto.tier} already exists.`);
    }

    return await this.prisma.subscriptionPlan.create({
      data: {
        tier: dto.tier,
        name: dto.name,
        description: dto.description,
        monthlyPrice: dto.monthlyPrice,
        annualPrice: dto.annualPrice,
        maxShops: dto.maxShops || 1,
        maxProductsPerShop: dto.maxProductsPerShop || 100,
        features: dto.features as Prisma.InputJsonValue,
        isActive: dto.isActive !== undefined ? dto.isActive : true,
      },
    });
  }

  /**
   * Admin: Update subscription plan pricing and feature flags
   */
  async updatePlan(id: string, dto: UpdateSubscriptionPlanDto) {
    await this.getPlanById(id);

    return await this.prisma.subscriptionPlan.update({
      where: { id },
      data: {
        ...(dto.name && { name: dto.name }),
        ...(dto.description !== undefined && { description: dto.description }),
        ...(dto.monthlyPrice !== undefined && { monthlyPrice: dto.monthlyPrice }),
        ...(dto.annualPrice !== undefined && { annualPrice: dto.annualPrice }),
        ...(dto.maxShops !== undefined && { maxShops: dto.maxShops }),
        ...(dto.maxProductsPerShop !== undefined && { maxProductsPerShop: dto.maxProductsPerShop }),
        ...(dto.features && { features: dto.features as Prisma.InputJsonValue }),
        ...(dto.isActive !== undefined && { isActive: dto.isActive }),
      },
    });
  }

  /**
   * Get current active subscription for a vendor
   */
  async getCurrentSubscription(vendorId: string) {
    const vendor = await this.prisma.vendor.findUnique({
      where: { id: vendorId },
    });

    if (!vendor) {
      throw new NotFoundException(`Vendor with ID ${vendorId} not found`);
    }

    const now = new Date();
    const activeSub = await this.prisma.subscription.findFirst({
      where: {
        vendorId,
        status: SubscriptionStatus.ACTIVE,
        endAt: { gte: now },
      },
      include: {
        plan: true,
      },
      orderBy: { endAt: 'desc' },
    });

    if (!activeSub) {
      // Check if there was an expired subscription
      const lastSub = await this.prisma.subscription.findFirst({
        where: { vendorId },
        include: { plan: true },
        orderBy: { endAt: 'desc' },
      });

      return {
        hasActiveSubscription: false,
        status: lastSub ? SubscriptionStatus.EXPIRED : 'NONE',
        subscription: lastSub || null,
        limits: {
          maxShops: 0,
          maxProductsPerShop: 0,
        },
      };
    }

    const daysRemaining = Math.max(
      0,
      Math.ceil((activeSub.endAt.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)),
    );

    return {
      hasActiveSubscription: true,
      status: SubscriptionStatus.ACTIVE,
      subscription: activeSub,
      daysRemaining,
      limits: {
        maxShops: activeSub.plan.maxShops,
        maxProductsPerShop: activeSub.plan.maxProductsPerShop,
        features: activeSub.plan.features,
      },
    };
  }

  /**
   * Initiate subscription checkout via Razorpay order creation
   */
  async checkoutSubscription(vendorId: string, dto: CheckoutSubscriptionDto) {
    const vendor = await this.prisma.vendor.findUnique({
      where: { id: vendorId },
    });

    if (!vendor) {
      throw new NotFoundException(`Vendor with ID ${vendorId} not found`);
    }

    const plan = await this.getPlanById(dto.planId);
    if (!plan.isActive) {
      throw new BadRequestException('Selected subscription plan is no longer available');
    }

    const amountInRupees =
      dto.billingCycle === BillingCycle.ANNUAL
        ? Number(plan.annualPrice)
        : Number(plan.monthlyPrice);

    const amountPaise = Math.round(amountInRupees * 100);
    const receipt = `SUB-${vendorId.slice(0, 8)}-${Date.now().toString().slice(-6)}`;

    // Create Razorpay order
    const rzpOrder = await this.razorpayService.createOrder(amountPaise, receipt, {
      vendorId,
      planId: plan.id,
      billingCycle: dto.billingCycle,
    });

    // Create pending/trial subscription record until payment signature is verified
    const durationDays = dto.billingCycle === BillingCycle.ANNUAL ? 365 : 30;
    const now = new Date();
    const endAt = new Date(now.getTime() + durationDays * 24 * 60 * 60 * 1000);

    const subscription = await this.prisma.subscription.create({
      data: {
        vendorId,
        planId: plan.id,
        status: SubscriptionStatus.TRIAL,
        startAt: now,
        endAt,
      },
    });

    return {
      subscriptionId: subscription.id,
      razorpayOrderId: rzpOrder.id,
      amount: amountInRupees,
      amountPaise,
      currency: 'INR',
      keyId: rzpOrder.keyId,
      planName: plan.name,
      billingCycle: dto.billingCycle,
    };
  }

  /**
   * Cryptographically verify payment signature and activate vendor subscription
   */
  async verifySubscription(vendorId: string, dto: VerifySubscriptionDto) {
    const isValid = this.razorpayService.verifyPaymentSignature(
      dto.razorpayOrderId,
      dto.razorpayPaymentId,
      dto.razorpaySignature,
    );

    if (!isValid) {
      throw new UnauthorizedException('Cryptographic payment signature verification failed');
    }

    const subscription = await this.prisma.subscription.findUnique({
      where: { id: dto.subscriptionId },
      include: { plan: true },
    });

    if (!subscription || subscription.vendorId !== vendorId) {
      throw new NotFoundException('Subscription record not found for this vendor');
    }

    const durationDays =
      subscription.startAt && subscription.endAt
        ? Math.round(
            (subscription.endAt.getTime() - subscription.startAt.getTime()) /
              (1000 * 60 * 60 * 24),
          )
        : 30;
    const isAnnual = durationDays >= 300;
    const billedAmount = isAnnual
      ? subscription.plan.annualPrice
      : subscription.plan.monthlyPrice;
    const activatedAt = new Date();
    const activeEndAt = new Date(
      activatedAt.getTime() + (isAnnual ? 365 : 30) * 24 * 60 * 60 * 1000,
    );

    return await this.prisma.$transaction(async (tx) => {
      // Update subscription to ACTIVE for the chosen billing cycle
      const active = await tx.subscription.update({
        where: { id: subscription.id },
        data: {
          status: SubscriptionStatus.ACTIVE,
          startAt: activatedAt,
          endAt: activeEndAt,
        },
        include: { plan: true },
      });

      // Record subscription payment with accurate billing cycle amount
      await tx.subscriptionPayment.create({
        data: {
          subscriptionId: subscription.id,
          amount: billedAmount,
          paymentStatus: PaymentStatus.COMPLETED,
          transactionId: dto.razorpayPaymentId,
        },
      });

      // Generate invoice record with accurate billing cycle amount
      const invoiceNumber = `INV-${Date.now().toString().slice(-8).toUpperCase()}`;
      const invoice = await tx.subscriptionInvoice.create({
        data: {
          subscriptionId: subscription.id,
          invoiceNumber,
          amount: billedAmount,
        },
      });

      this.logger.log(`[SUBSCRIPTION ACTIVATED] Vendor ${vendorId} activated ${subscription.plan.name} (${invoiceNumber})`);

      return {
        success: true,
        message: 'Subscription successfully activated',
        subscription: active,
        invoice,
      };
    });
  }

  /**
   * Cancel subscription (turns off auto-renewal at end of period)
   */
  async cancelSubscription(vendorId: string) {
    const active = await this.prisma.subscription.findFirst({
      where: {
        vendorId,
        status: SubscriptionStatus.ACTIVE,
      },
      orderBy: { endAt: 'desc' },
    });

    if (!active) {
      throw new BadRequestException('No active subscription found to cancel');
    }

    const cancelled = await this.prisma.subscription.update({
      where: { id: active.id },
      data: { status: SubscriptionStatus.CANCELLED },
    });

    this.logger.log(`[SUBSCRIPTION CANCELLED] Vendor ${vendorId} cancelled subscription ${active.id}`);
    return {
      success: true,
      message: 'Subscription cancelled. Existing access will remain valid until the end date.',
      subscription: cancelled,
    };
  }

  /**
   * Admin: Grant complimentary subscription to a vendor
   */
  async grantComplimentary(adminId: string, dto: ComplimentarySubscriptionDto) {
    const vendor = await this.prisma.vendor.findUnique({
      where: { id: dto.vendorId },
    });

    if (!vendor) {
      throw new NotFoundException(`Vendor with ID ${dto.vendorId} not found`);
    }

    const plan = await this.getPlanById(dto.planId);
    const durationDays = dto.durationDays || 30;
    const now = new Date();
    const endAt = new Date(now.getTime() + durationDays * 24 * 60 * 60 * 1000);

    return await this.prisma.$transaction(async (tx) => {
      const subscription = await tx.subscription.create({
        data: {
          vendorId: dto.vendorId,
          planId: plan.id,
          status: SubscriptionStatus.ACTIVE,
          startAt: now,
          endAt,
        },
        include: { plan: true },
      });

      const invoiceNumber = `INV-COMP-${Date.now().toString().slice(-6)}`;
      await tx.subscriptionInvoice.create({
        data: {
          subscriptionId: subscription.id,
          invoiceNumber,
          amount: 0,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: adminId,
          action: 'SUBSCRIPTION_COMPLIMENTARY_GRANTED',
          entityType: 'SUBSCRIPTION',
          entityId: subscription.id,
          metadata: {
            vendorId: dto.vendorId,
            planName: plan.name,
            durationDays,
            reason: dto.reason,
          },
        },
      });

      this.logger.log(`[COMPLIMENTARY SUB] Admin ${adminId} granted ${durationDays} days of ${plan.name} to vendor ${dto.vendorId}`);
      return subscription;
    });
  }

  /**
   * List all historical subscription invoices for a vendor
   */
  async listInvoices(vendorId: string) {
    return await this.prisma.subscriptionInvoice.findMany({
      where: {
        subscription: { vendorId },
      },
      include: {
        subscription: {
          include: { plan: { select: { name: true, tier: true } } },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Check if vendor is entitled to create new shops or products
   */
  async checkVendorEntitlement(vendorId: string) {
    const current = await this.getCurrentSubscription(vendorId);

    if (!current.hasActiveSubscription) {
      return {
        canCreateShop: false,
        canAddProduct: false,
        reason: 'Active subscription required. Please subscribe to a plan to manage shops and catalogue.',
        limits: current.limits,
      };
    }

    const [shopsCount, productsCount] = await Promise.all([
      this.prisma.shop.count({ where: { vendorId } }),
      this.prisma.shopProduct.count({ where: { shop: { vendorId } } }),
    ]);

    const canCreateShop = shopsCount < current.limits.maxShops;
    const canAddProduct = productsCount < (current.limits.maxProductsPerShop * current.limits.maxShops);

    return {
      canCreateShop,
      canAddProduct,
      currentShopsCount: shopsCount,
      currentProductsCount: productsCount,
      limits: current.limits,
    };
  }

  /**
   * Seeds Starter, Growth, and Business subscription plans
   */
  private async seedDefaultPlans() {
    const defaultPlans = [
      {
        tier: SubscriptionTier.STARTER,
        name: 'Starter Plan',
        description: 'For local grocers starting out. 1 shop, up to 100 products.',
        monthlyPrice: 299.0,
        annualPrice: 2990.0,
        maxShops: 1,
        maxProductsPerShop: 100,
        features: {
          deliveryModes: ['VENDOR_MANAGED'],
          analytics: 'BASIC',
          offers: false,
          staffAccounts: 1,
        },
      },
      {
        tier: SubscriptionTier.GROWTH,
        name: 'Growth Plan',
        description: 'For growing merchants. 1 shop, up to 500 products, both delivery modes and promotional offers.',
        monthlyPrice: 599.0,
        annualPrice: 5990.0,
        maxShops: 1,
        maxProductsPerShop: 500,
        features: {
          deliveryModes: ['VENDOR_MANAGED', 'YOURMART_FLEET'],
          analytics: 'ENHANCED',
          offers: true,
          staffAccounts: 3,
        },
      },
      {
        tier: SubscriptionTier.BUSINESS,
        name: 'Business Plan',
        description: 'For high-volume retail chains. Up to 5 shops, 2000 products/shop, full fleet delivery, staff accounts, advanced analytics.',
        monthlyPrice: 999.0,
        annualPrice: 9990.0,
        maxShops: 5,
        maxProductsPerShop: 2000,
        features: {
          deliveryModes: ['VENDOR_MANAGED', 'YOURMART_FLEET'],
          analytics: 'ADVANCED',
          offers: true,
          staffAccounts: 10,
        },
      },
    ];

    for (const plan of defaultPlans) {
      await this.prisma.subscriptionPlan.upsert({
        where: { tier: plan.tier },
        update: {},
        create: {
          tier: plan.tier,
          name: plan.name,
          description: plan.description,
          monthlyPrice: plan.monthlyPrice,
          annualPrice: plan.annualPrice,
          maxShops: plan.maxShops,
          maxProductsPerShop: plan.maxProductsPerShop,
          features: plan.features,
          isActive: true,
        },
      });
    }
  }
}
