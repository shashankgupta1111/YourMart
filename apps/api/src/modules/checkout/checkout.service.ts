import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../../core/database/prisma.service';
import {
  FEATURE_FLAG_KEYS,
  FeatureFlagsService,
} from '../auth/feature-flags.service';
import { CheckoutPreviewDto } from './dto/checkout-preview.dto';
import { calculateHaversineDistanceKm } from '@yourmart/shared-utils';
import { DeliveryMode } from '@yourmart/shared-types';

export interface AvailableCouponDto {
  id: string;
  code: string;
  description: string | null;
  discountType: string;
  discountValue: number;
  minOrderValue: number;
  maxDiscount: number | null;
  maxUsesPerUser: number | null;
  firstOrderOnly: boolean;
  shopId: string | null;
  validUntil: Date;
  eligible: boolean;
  ineligibleReason: string | null;
  estimatedSavings: number;
  remainingUsesForUser: number | null;
}

export interface CheckoutCalculation {
  shopId: string;
  shopName: string;
  addressId: string;
  deliveryMode: DeliveryMode;
  distanceKm: number;
  items: Array<{
    shopProductId: string;
    variantId: string | null;
    variantName: string | null;
    productName: string;
    unitPrice: number;
    quantity: number;
    totalPrice: number;
  }>;
  subtotal: number;
  deliveryFee: number;
  packagingFee: number;
  taxAmount: number;
  discountAmount: number;
  appliedCoupon: {
    id: string;
    code: string;
    discountAmount: number;
  } | null;
  totalAmount: number;
  totalPaise: number;
}

@Injectable()
export class CheckoutService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly featureFlagsService?: FeatureFlagsService,
  ) {}

  /**
   * Calculate deterministic pricing breakdown, delivery charges, and inventory validity
   */
  async calculatePreview(userId: string, dto: CheckoutPreviewDto): Promise<CheckoutCalculation> {
    // 1. Fetch active customer cart
    const cart = await this.prisma.cart.findFirst({
      where: {
        userId,
        items: { some: {} },
      },
      include: {
        shop: {
          include: {
            deliverySettings: true,
          },
        },
        items: {
          include: {
            variant: true,
            shopProduct: {
              include: {
                product: true,
                inventory: true,
              },
            },
          },
        },
      },
    });

    if (!cart || cart.items.length === 0) {
      throw new BadRequestException('Your cart is empty. Please add items before checking out.');
    }

    const shop = cart.shop;
    if (!shop.isOpen) {
      throw new BadRequestException(`"${shop.name}" is currently closed and not accepting orders.`);
    }

    // 2. Fetch customer delivery address
    const address = await this.prisma.address.findUnique({
      where: { id: dto.addressId },
    });

    if (!address || address.userId !== userId) {
      throw new NotFoundException('Selected delivery address was not found.');
    }

    // 3. Distance calculation & delivery range check
    const shopLat = Number(shop.latitude);
    const shopLng = Number(shop.longitude);
    const userLat = Number(address.latitude);
    const userLng = Number(address.longitude);

    const distanceKm = calculateHaversineDistanceKm(userLat, userLng, shopLat, shopLng);
    const deliveryRadiusKm = Number(shop.deliveryRadiusKm);

    if (distanceKm > deliveryRadiusKm) {
      throw new BadRequestException(
        `Selected address is ${distanceKm.toFixed(1)} km away, which is outside the shop's delivery radius of ${deliveryRadiusKm} km.`,
      );
    }

    // 4. Calculate items subtotal and verify stock availability
    let subtotal = 0;
    const items = [];

    for (const item of cart.items) {
      const price = item.variant ? Number(item.variant.price) : Number(item.shopProduct.price);
      const itemTotal = price * item.quantity;
      subtotal += itemTotal;

      const availStock = item.shopProduct.inventory
        ? Math.max(item.shopProduct.inventory.quantity, 0)
        : 0;

      if (availStock < item.quantity) {
        throw new ConflictException(
          `Insufficient stock for "${item.shopProduct.product.name}". Requested: ${item.quantity}, Available: ${Math.max(availStock, 0)}.`,
        );
      }

      items.push({
        shopProductId: item.shopProductId,
        variantId: item.variantId ?? null,
        variantName: item.variant?.name ?? null,
        productName: item.shopProduct.product.name,
        unitPrice: price,
        quantity: item.quantity,
        totalPrice: itemTotal,
      });
    }

    // 5. Minimum order amount check
    const minOrder = Number(shop.minOrderAmount);
    if (subtotal < minOrder) {
      throw new BadRequestException(
        `Minimum order amount for "${shop.name}" is ₹${minOrder}. Current subtotal is ₹${subtotal}.`,
      );
    }

    // 6. Delivery Fee calculation
    let deliveryFee = 0;
    const settings = shop.deliverySettings;

    if (settings) {
      const freeThreshold = Number(settings.freeDeliveryThreshold);
      if (freeThreshold > 0 && subtotal >= freeThreshold) {
        deliveryFee = 0; // Free delivery threshold met
      } else {
        const baseFee = Number(settings.baseDeliveryFee);
        const perKm = Number(settings.perKmRate);
        deliveryFee = baseFee + Math.max(0, distanceKm - 2) * perKm;
      }
    } else {
      deliveryFee = 30.0; // Standard fallback
    }

    deliveryFee = Math.round(deliveryFee * 100) / 100;

    // 7. Packaging & Tax
    const packagingFee = 10.0; // Flat ₹10 hygienic packaging
    const taxAmount = Math.round(subtotal * 0.05 * 100) / 100; // 5% GST

    // 8. Discount calculation with validity, shop scope, first-order & per-user limits
    let discountAmount = 0;
    let appliedCoupon: CheckoutCalculation['appliedCoupon'] = null;
    if (dto.couponCode) {
      await this.featureFlagsService?.assertEnabled(
        FEATURE_FLAG_KEYS.COUPONS_ENABLED,
        'Promotional coupons are currently disabled.',
      );

      const coupon = await this.prisma.coupon.findUnique({
        where: { code: dto.couponCode.toUpperCase() },
      });

      const now = new Date();
      const validFromOk = !coupon?.validFrom || now >= coupon.validFrom;
      const validUntilOk = Boolean(coupon && now <= coupon.validUntil);
      const shopScopeOk = !coupon?.shopId || coupon.shopId === shop.id;

      if (coupon && coupon.isActive && validFromOk && validUntilOk && shopScopeOk) {
        let eligible = subtotal >= Number(coupon.minOrderValue);

        if (eligible && coupon.firstOrderOnly && this.prisma.order?.count) {
          const priorOrders = await this.prisma.order.count({
            where: {
              userId,
              status: { notIn: ['CANCELLED', 'REJECTED'] },
            },
          });
          if (priorOrders > 0) {
            eligible = false;
          }
        }

        if (eligible && coupon.maxUsesPerUser && this.prisma.couponRedemption?.count) {
          const userUses = await this.prisma.couponRedemption.count({
            where: { couponId: coupon.id, userId },
          });
          if (userUses >= coupon.maxUsesPerUser) {
            eligible = false;
          }
        }

        if (eligible && coupon.totalMaxUses && this.prisma.couponRedemption?.count) {
          const totalUses = await this.prisma.couponRedemption.count({
            where: { couponId: coupon.id },
          });
          if (totalUses >= coupon.totalMaxUses) {
            eligible = false;
          }
        }

        if (eligible) {
          if (coupon.discountType === 'PERCENTAGE') {
            discountAmount = (subtotal * Number(coupon.discountValue)) / 100;
            if (coupon.maxDiscount) {
              discountAmount = Math.min(discountAmount, Number(coupon.maxDiscount));
            }
          } else {
            discountAmount = Number(coupon.discountValue);
          }
          discountAmount = Math.min(subtotal, Math.round(discountAmount * 100) / 100);
          if (discountAmount > 0) {
            appliedCoupon = {
              id: coupon.id,
              code: coupon.code,
              discountAmount,
            };
          }
        }
      }
    }

    discountAmount = Math.round(discountAmount * 100) / 100;

    // 9. Final total
    const totalAmount = Math.max(
      0,
      Math.round((subtotal + deliveryFee + packagingFee + taxAmount - discountAmount) * 100) / 100,
    );
    const totalPaise = Math.round(totalAmount * 100);

    return {
      shopId: shop.id,
      shopName: shop.name,
      addressId: address.id,
      deliveryMode: (settings?.mode as unknown as DeliveryMode) || DeliveryMode.VENDOR_MANAGED,
      distanceKm,
      items,
      subtotal: Math.round(subtotal * 100) / 100,
      deliveryFee,
      packagingFee,
      taxAmount,
      discountAmount,
      appliedCoupon,
      totalAmount,
      totalPaise,
    };
  }

  /**
   * List browseable active coupons with per-user eligibility and estimated savings
   */
  async getAvailableCoupons(
    userId: string,
    shopId?: string,
    subtotal?: number,
  ): Promise<AvailableCouponDto[]> {
    const couponsEnabled = await this.featureFlagsService?.isEnabled(
      FEATURE_FLAG_KEYS.COUPONS_ENABLED,
    );
    if (couponsEnabled === false) {
      return [];
    }

    const now = new Date();
    const coupons = await this.prisma.coupon.findMany({
      where: {
        isActive: true,
        validFrom: { lte: now },
        validUntil: { gte: now },
        ...(shopId ? { OR: [{ shopId: null }, { shopId }] } : {}),
      },
      orderBy: [{ discountValue: 'desc' }, { validUntil: 'asc' }],
    });

    if (coupons.length === 0) {
      return [];
    }

    const [priorOrders, userRedemptions, totalRedemptions] = await Promise.all([
      this.prisma.order.count({
        where: { userId, status: { notIn: ['CANCELLED', 'REJECTED'] } },
      }),
      this.prisma.couponRedemption.groupBy({
        by: ['couponId'],
        where: { userId, couponId: { in: coupons.map((c) => c.id) } },
        _count: { _all: true },
      }),
      this.prisma.couponRedemption.groupBy({
        by: ['couponId'],
        where: { couponId: { in: coupons.map((c) => c.id) } },
        _count: { _all: true },
      }),
    ]);

    const userUsageMap = new Map(userRedemptions.map((r) => [r.couponId, r._count._all]));
    const totalUsageMap = new Map(totalRedemptions.map((r) => [r.couponId, r._count._all]));
    const effectiveSubtotal = typeof subtotal === 'number' && Number.isFinite(subtotal) ? subtotal : null;

    return coupons.map((coupon) => {
      const minOrder = Number(coupon.minOrderValue);
      const discountVal = Number(coupon.discountValue);
      const maxDisc = coupon.maxDiscount !== null ? Number(coupon.maxDiscount) : null;
      const usedByUser = userUsageMap.get(coupon.id) ?? 0;
      const usedTotal = totalUsageMap.get(coupon.id) ?? 0;

      let eligible = true;
      let ineligibleReason: string | null = null;

      if (coupon.firstOrderOnly && priorOrders > 0) {
        eligible = false;
        ineligibleReason = 'Valid on your first order only';
      } else if (coupon.maxUsesPerUser !== null && usedByUser >= coupon.maxUsesPerUser) {
        eligible = false;
        ineligibleReason = 'You have reached the usage limit for this coupon';
      } else if (coupon.totalMaxUses !== null && usedTotal >= coupon.totalMaxUses) {
        eligible = false;
        ineligibleReason = 'Coupon redemption limit reached';
      } else if (effectiveSubtotal !== null && effectiveSubtotal < minOrder) {
        eligible = false;
        const remaining = Math.max(0, Math.ceil((minOrder - effectiveSubtotal) * 100) / 100);
        ineligibleReason = `Add ₹${remaining.toFixed(0)} more to unlock this offer`;
      }

      let estimatedSavings = 0;
      if (effectiveSubtotal !== null && effectiveSubtotal >= minOrder) {
        if (coupon.discountType === 'PERCENTAGE') {
          estimatedSavings = (effectiveSubtotal * discountVal) / 100;
          if (maxDisc !== null) {
            estimatedSavings = Math.min(estimatedSavings, maxDisc);
          }
        } else {
          estimatedSavings = Math.min(effectiveSubtotal, discountVal);
        }
        estimatedSavings = Math.round(estimatedSavings * 100) / 100;
      }

      const remainingUsesForUser =
        coupon.maxUsesPerUser !== null ? Math.max(0, coupon.maxUsesPerUser - usedByUser) : null;

      return {
        id: coupon.id,
        code: coupon.code,
        description: coupon.description ?? null,
        discountType: coupon.discountType,
        discountValue: discountVal,
        minOrderValue: minOrder,
        maxDiscount: maxDisc,
        maxUsesPerUser: coupon.maxUsesPerUser,
        firstOrderOnly: coupon.firstOrderOnly,
        shopId: coupon.shopId,
        validUntil: coupon.validUntil,
        eligible,
        ineligibleReason,
        estimatedSavings,
        remainingUsesForUser,
      };
    });
  }
}
