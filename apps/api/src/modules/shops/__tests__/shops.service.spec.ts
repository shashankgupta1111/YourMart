import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { ShopsService } from '../shops.service';
import { DeliveryMode, VerificationStatus } from '@yourmart/shared-types';

describe('ShopsService', () => {
  let service: ShopsService;
  let mockPrisma: any;

  beforeEach(() => {
    mockPrisma = {
      vendor: {
        findUnique: jest.fn(),
      },
      vendorCategory: {
        findUnique: jest.fn(),
      },
      shop: {
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        findMany: jest.fn(),
        count: jest.fn(),
      },
      shopHour: {
        createMany: jest.fn(),
        upsert: jest.fn(),
        findMany: jest.fn(),
      },
      shopDeliverySetting: {
        create: jest.fn(),
        upsert: jest.fn(),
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

    service = new ShopsService(mockPrisma);
  });

  describe('createShop', () => {
    it('should throw ForbiddenException if vendor is not approved', async () => {
      mockPrisma.vendor.findUnique.mockResolvedValue({
        id: 'vendor-1',
        verificationStatus: VerificationStatus.PENDING,
        subscriptions: [],
        _count: { shops: 0 },
      });

      await expect(
        service.createShop('vendor-1', {
          name: 'Sharma Mart',
          categoryId: 'cat-1',
          street: 'Main Street',
          city: 'Gurugram',
          state: 'Haryana',
          postalCode: '122001',
          latitude: 28.45,
          longitude: 77.02,
        }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw ForbiddenException if shop limit for current plan is exceeded', async () => {
      mockPrisma.vendor.findUnique.mockResolvedValue({
        id: 'vendor-1',
        verificationStatus: VerificationStatus.APPROVED,
        subscriptions: [
          {
            status: 'ACTIVE',
            plan: { maxShops: 1 },
          },
        ],
        _count: { shops: 1 }, // Already has 1 shop
      });

      await expect(
        service.createShop('vendor-1', {
          name: 'Sharma Mart Branch 2',
          categoryId: 'cat-1',
          street: 'Sector 15',
          city: 'Gurugram',
          state: 'Haryana',
          postalCode: '122001',
          latitude: 28.46,
          longitude: 77.03,
        }),
      ).rejects.toThrow(/Shop limit reached/);
    });

    it('should create shop, default 7-day hours, and delivery settings when vendor is approved and within limits', async () => {
      mockPrisma.vendor.findUnique.mockResolvedValue({
        id: 'vendor-1',
        verificationStatus: VerificationStatus.APPROVED,
        subscriptions: [
          {
            status: 'ACTIVE',
            plan: { maxShops: 3 },
          },
        ],
        _count: { shops: 0 },
      });
      mockPrisma.vendorCategory.findUnique.mockResolvedValue({ id: 'cat-1' });
      mockPrisma.shop.findUnique.mockResolvedValue(null); // Slug unique
      mockPrisma.shop.create.mockResolvedValue({
        id: 'shop-1',
        vendorId: 'vendor-1',
        name: 'Sharma Mart',
        slug: 'sharma-mart',
      });
      mockPrisma.shopHour.createMany.mockResolvedValue({ count: 7 });
      mockPrisma.shopDeliverySetting.create.mockResolvedValue({ id: 'ds-1' });

      // After transaction, returning shop with includes
      mockPrisma.shop.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({
        id: 'shop-1',
        name: 'Sharma Mart',
        slug: 'sharma-mart',
        hours: [],
        deliverySettings: {},
      });

      const shop = await service.createShop('vendor-1', {
        name: 'Sharma Mart',
        categoryId: 'cat-1',
        street: 'Main Street',
        city: 'Gurugram',
        state: 'Haryana',
        postalCode: '122001',
        latitude: 28.45,
        longitude: 77.02,
      });

      expect(shop).not.toBeNull();
      expect(mockPrisma.shop.create).toHaveBeenCalled();
      expect(mockPrisma.shopHour.createMany).toHaveBeenCalledWith({
        data: expect.arrayContaining([
          expect.objectContaining({ dayOfWeek: 0, openTime: '09:00', closeTime: '21:00' }),
          expect.objectContaining({ dayOfWeek: 6, openTime: '09:00', closeTime: '21:00' }),
        ]),
      });
      expect(mockPrisma.shopDeliverySetting.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          mode: DeliveryMode.VENDOR_MANAGED,
          baseDeliveryFee: 30.0,
        }),
      });
    });
  });

  describe('toggleOpenStatus', () => {
    it('should flip isOpen boolean status for the shop owner', async () => {
      mockPrisma.shop.findUnique.mockResolvedValue({
        id: 'shop-1',
        vendorId: 'vendor-1',
        isOpen: true,
      });
      mockPrisma.shop.update.mockResolvedValue({
        id: 'shop-1',
        name: 'Sharma Mart',
        isOpen: false,
      });

      const result = await service.toggleOpenStatus('shop-1', 'vendor-1');
      expect(result.isOpen).toBe(false);
      expect(mockPrisma.shop.update).toHaveBeenCalledWith({
        where: { id: 'shop-1' },
        data: { isOpen: false },
        select: { id: true, name: true, isOpen: true },
      });
    });

    it('should throw ForbiddenException if another vendor attempts to toggle shop', async () => {
      mockPrisma.shop.findUnique.mockResolvedValue({
        id: 'shop-1',
        vendorId: 'vendor-1',
        isOpen: true,
      });

      await expect(
        service.toggleOpenStatus('shop-1', 'intruder-vendor-999'),
      ).rejects.toThrow(ForbiddenException);
    });
  });
});
