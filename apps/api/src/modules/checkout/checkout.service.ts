import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../../core/database/prisma.service';
import { CheckoutPreviewDto } from './dto/checkout-preview.dto';
import { calculateHaversineDistanceKm } from '@yourmart/shared-utils';
import { DeliveryMode } from '@yourmart/shared-types';

export interface CheckoutCalculation {
  shopId: string;
  shopName: string;
  addressId: string;
  deliveryMode: DeliveryMode;
  distanceKm: number;
  items: Array<{
    shopProductId: string;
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
  totalAmount: number;
  totalPaise: number;
}

@Injectable()
export class CheckoutService {
  constructor(private readonly prisma: PrismaService) {}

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
      const price = Number(item.shopProduct.price);
      const itemTotal = price * item.quantity;
      subtotal += itemTotal;

      const availStock = item.shopProduct.inventory
        ? item.shopProduct.inventory.quantity - item.shopProduct.inventory.reservedQuantity
        : 0;

      if (availStock < item.quantity) {
        throw new ConflictException(
          `Insufficient stock for "${item.shopProduct.product.name}". Requested: ${item.quantity}, Available: ${Math.max(availStock, 0)}.`,
        );
      }

      items.push({
        shopProductId: item.shopProductId,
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

    // 8. Discount calculation
    let discountAmount = 0;
    if (dto.couponCode) {
      const coupon = await this.prisma.coupon.findUnique({
        where: { code: dto.couponCode.toUpperCase() },
      });

      if (coupon && coupon.isActive && new Date() <= coupon.validUntil) {
        if (subtotal >= Number(coupon.minOrderValue)) {
          if (coupon.discountType === 'PERCENTAGE') {
            discountAmount = (subtotal * Number(coupon.discountValue)) / 100;
            if (coupon.maxDiscount) {
              discountAmount = Math.min(discountAmount, Number(coupon.maxDiscount));
            }
          } else {
            discountAmount = Number(coupon.discountValue);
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
      totalAmount,
      totalPaise,
    };
  }
}
