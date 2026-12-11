import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { CheckoutService } from '../checkout.service';
import { DeliveryMode } from '@yourmart/shared-types';

describe('CheckoutService', () => {
  let service: CheckoutService;
  let mockPrisma: any;

  beforeEach(() => {
    mockPrisma = {
      cart: {
        findFirst: jest.fn(),
      },
      address: {
        findUnique: jest.fn(),
      },
      coupon: {
        findUnique: jest.fn(),
      },
    };

    service = new CheckoutService(mockPrisma);
  });

  const baseShop = {
    id: 'shop-1',
    name: 'Fresh Fruits',
    isOpen: true,
    latitude: 12.9716,
    longitude: 77.5946,
    deliveryRadiusKm: 10,
    minOrderAmount: 100,
    deliverySettings: {
      mode: DeliveryMode.YOURMART_MANAGED,
      baseDeliveryFee: 30,
      perKmRate: 10,
      freeDeliveryThreshold: 500,
    },
  };

  const baseAddress = {
    id: 'addr-1',
    userId: 'user-1',
    latitude: 12.9816,
    longitude: 77.6046, // ~1.5 km away
  };

  const baseItem = {
    shopProductId: 'sp-1',
    quantity: 2,
    shopProduct: {
      price: 150,
      product: { name: 'Alphonso Mango 1kg' },
      inventory: {
        quantity: 10,
        reservedQuantity: 2, // 8 available, requested 2 -> OK
      },
    },
  };

  describe('calculatePreview', () => {
    it('should throw BadRequestException if cart is empty', async () => {
      mockPrisma.cart.findFirst.mockResolvedValue(null);

      await expect(
        service.calculatePreview('user-1', { addressId: 'addr-1' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw BadRequestException if shop is closed', async () => {
      mockPrisma.cart.findFirst.mockResolvedValue({
        shop: { ...baseShop, isOpen: false },
        items: [baseItem],
      });

      await expect(
        service.calculatePreview('user-1', { addressId: 'addr-1' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw NotFoundException if address does not exist or belong to user', async () => {
      mockPrisma.cart.findFirst.mockResolvedValue({
        shop: baseShop,
        items: [baseItem],
      });
      mockPrisma.address.findUnique.mockResolvedValue(null);

      await expect(
        service.calculatePreview('user-1', { addressId: 'addr-nonexistent' }),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw BadRequestException if customer address exceeds delivery radius', async () => {
      mockPrisma.cart.findFirst.mockResolvedValue({
        shop: { ...baseShop, deliveryRadiusKm: 1 }, // 1 km radius
        items: [baseItem],
      });
      // Far coordinates (~100 km)
      mockPrisma.address.findUnique.mockResolvedValue({
        ...baseAddress,
        latitude: 13.5,
        longitude: 78.5,
      });

      await expect(
        service.calculatePreview('user-1', { addressId: 'addr-1' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw ConflictException if stock is insufficient', async () => {
      mockPrisma.cart.findFirst.mockResolvedValue({
        shop: baseShop,
        items: [
          {
            ...baseItem,
            quantity: 10, // requested 10
            shopProduct: {
              ...baseItem.shopProduct,
              inventory: { quantity: 5, reservedQuantity: 0 }, // only 5 available
            },
          },
        ],
      });
      mockPrisma.address.findUnique.mockResolvedValue(baseAddress);

      await expect(
        service.calculatePreview('user-1', { addressId: 'addr-1' }),
      ).rejects.toThrow(ConflictException);
    });

    it('should not double-subtract reservedQuantity when checking available shelf stock', async () => {
      // 2 units left on shelf while 5 units are reserved by other in-flight checkouts -> requesting 2 must succeed
      mockPrisma.cart.findFirst.mockResolvedValue({
        shop: baseShop,
        items: [
          {
            ...baseItem,
            quantity: 2,
            shopProduct: {
              ...baseItem.shopProduct,
              inventory: { quantity: 2, reservedQuantity: 5 },
            },
          },
        ],
      });
      mockPrisma.address.findUnique.mockResolvedValue(baseAddress);

      const result = await service.calculatePreview('user-1', { addressId: 'addr-1' });
      expect(result.subtotal).toBe(300);
      expect(result.items[0]?.quantity).toBe(2);
    });

    it('should throw BadRequestException if subtotal is below minimum order amount', async () => {
      mockPrisma.cart.findFirst.mockResolvedValue({
        shop: { ...baseShop, minOrderAmount: 500 }, // min 500
        items: [
          {
            ...baseItem,
            shopProduct: { ...baseItem.shopProduct, price: 50 }, // 2 * 50 = 100 < 500
          },
        ],
      });
      mockPrisma.address.findUnique.mockResolvedValue(baseAddress);

      await expect(
        service.calculatePreview('user-1', { addressId: 'addr-1' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should calculate preview accurately with subtotal, taxes, packaging, and free delivery', async () => {
      // Subtotal = 2 * 300 = 600 (>= 500 freeDeliveryThreshold)
      mockPrisma.cart.findFirst.mockResolvedValue({
        shop: baseShop,
        items: [
          {
            shopProductId: 'sp-1',
            quantity: 2,
            shopProduct: {
              price: 300,
              product: { name: 'Alphonso Mango' },
              inventory: { quantity: 10, reservedQuantity: 0 },
            },
          },
        ],
      });
      mockPrisma.address.findUnique.mockResolvedValue(baseAddress);

      const result = await service.calculatePreview('user-1', { addressId: 'addr-1' });

      expect(result.subtotal).toBe(600);
      expect(result.deliveryFee).toBe(0); // free delivery threshold met
      expect(result.packagingFee).toBe(10);
      expect(result.taxAmount).toBe(30); // 5% of 600
      expect(result.totalAmount).toBe(640); // 600 + 0 + 10 + 30
      expect(result.totalPaise).toBe(64000);
    });

    it('should apply percentage coupon discount with maximum cap', async () => {
      mockPrisma.cart.findFirst.mockResolvedValue({
        shop: baseShop,
        items: [
          {
            shopProductId: 'sp-1',
            quantity: 1,
            shopProduct: {
              price: 1000,
              product: { name: 'Exotic Fruit Basket' },
              inventory: { quantity: 10, reservedQuantity: 0 },
            },
          },
        ],
      });
      mockPrisma.address.findUnique.mockResolvedValue(baseAddress);
      mockPrisma.coupon.findUnique.mockResolvedValue({
        code: 'SAVE20',
        isActive: true,
        validUntil: new Date(Date.now() + 86400000),
        minOrderValue: 200,
        discountType: 'PERCENTAGE',
        discountValue: 20, // 20% of 1000 = 200
        maxDiscount: 100, // capped at 100
      });

      const result = await service.calculatePreview('user-1', {
        addressId: 'addr-1',
        couponCode: 'SAVE20',
      });

      expect(result.discountAmount).toBe(100);
      expect(result.subtotal).toBe(1000);
      expect(result.totalAmount).toBe(1000 + 0 + 10 + 50 - 100); // 960
    });
  });
});
