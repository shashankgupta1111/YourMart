import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { CustomerService } from '../customer.service';

describe('CustomerService', () => {
  let service: CustomerService;
  let mockPrisma: {
    vendorCategory: { findMany: jest.Mock };
    shop: { findMany: jest.Mock };
    address: {
      findMany: jest.Mock;
      findUnique: jest.Mock;
      count: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      updateMany: jest.Mock;
      delete: jest.Mock;
    };
    $queryRaw: jest.Mock;
    $transaction: jest.Mock;
  };

  beforeEach(() => {
    mockPrisma = {
      vendorCategory: { findMany: jest.fn() },
      shop: { findMany: jest.fn() },
      address: {
        findMany: jest.fn(),
        findUnique: jest.fn(),
        count: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
        delete: jest.fn(),
      },
      $queryRaw: jest.fn(),
      $transaction: jest.fn((callback: (tx: typeof mockPrisma) => unknown) => callback(mockPrisma)),
    };

    service = new CustomerService(mockPrisma as never);
  });

  describe('findNearbyShops', () => {
    it('should query PostGIS ST_DWithin + ST_Distance via $queryRaw and preserve distance ordering', async () => {
      mockPrisma.$queryRaw.mockResolvedValue([
        { id: 'shop-2', distanceKm: 0.85 },
        { id: 'shop-1', distanceKm: 2.4 },
      ]);

      mockPrisma.shop.findMany.mockResolvedValue([
        { id: 'shop-1', name: 'Farther Shop', deliveryRadiusKm: 5 },
        { id: 'shop-2', name: 'Closer Shop', deliveryRadiusKm: 5 },
      ]);

      const result = await service.findNearbyShops({
        lat: 12.9716,
        lng: 77.5946,
        radiusKm: 8,
        page: 2,
        limit: 5,
      });

      expect(mockPrisma.$queryRaw).toHaveBeenCalledTimes(1);
      const sqlArg = mockPrisma.$queryRaw.mock.calls[0][0] as Prisma.Sql;
      const sqlText = sqlArg.strings.join(' ');
      expect(sqlText).toContain('ST_DWithin');
      expect(sqlText).toContain('ST_Distance');
      expect(sqlText).toContain('LIMIT');
      expect(sqlText).toContain('OFFSET');
      expect(sqlArg.values).toContain(77.5946);
      expect(sqlArg.values).toContain(12.9716);
      expect(sqlArg.values).toContain(8000);
      expect(sqlArg.values).toContain(5); // limit
      expect(sqlArg.values).toContain(5); // offset for page 2, limit 5

      expect(mockPrisma.shop.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: { in: ['shop-2', 'shop-1'] } },
        }),
      );

      expect(result).toHaveLength(2);
      expect(result[0]).toMatchObject({
        id: 'shop-2',
        distanceKm: 0.85,
        isDeliverable: true,
      });
      expect(result[1]).toMatchObject({
        id: 'shop-1',
        distanceKm: 2.4,
      });
    });

    it('should include categoryId and search filters in PostGIS $queryRaw parameters', async () => {
      mockPrisma.$queryRaw.mockResolvedValue([]);

      const result = await service.findNearbyShops({
        lat: 12.9716,
        lng: 77.5946,
        radiusKm: 10,
        categoryId: '11111111-1111-1111-1111-111111111111',
        search: 'Greens',
      });

      expect(result).toEqual([]);
      expect(mockPrisma.shop.findMany).not.toHaveBeenCalled();

      const sqlArg = mockPrisma.$queryRaw.mock.calls[0][0] as Prisma.Sql;
      expect(sqlArg.values).toContain('11111111-1111-1111-1111-111111111111');
      expect(sqlArg.values).toContain('%Greens%');
    });
  });

  describe('getHomeFeed', () => {
    it('should skip spatial shop query when coordinates are omitted', async () => {
      mockPrisma.vendorCategory.findMany.mockResolvedValue([{ id: 'cat-1', name: 'Groceries' }]);

      const result = await service.getHomeFeed();

      expect(result.categories).toHaveLength(1);
      expect(result.nearbyShops).toEqual([]);
      expect(mockPrisma.$queryRaw).not.toHaveBeenCalled();
    });

    it('should return nearby shops when coordinates are provided', async () => {
      mockPrisma.vendorCategory.findMany.mockResolvedValue([{ id: 'cat-1', name: 'Groceries' }]);
      mockPrisma.$queryRaw.mockResolvedValue([{ id: 'shop-1', distanceKm: 1.2 }]);
      mockPrisma.shop.findMany.mockResolvedValue([{ id: 'shop-1', name: 'Fresh Greens' }]);

      const result = await service.getHomeFeed(12.9716, 77.5946);

      expect(result.nearbyShops).toHaveLength(1);
      expect(result.nearbyShops[0]?.distanceKm).toBe(1.2);
    });
  });

  describe('address ownership', () => {
    it('should throw NotFoundException when updating missing address', async () => {
      mockPrisma.address.findUnique.mockResolvedValue(null);

      await expect(
        service.updateAddress('addr-1', 'user-1', { street: 'New St' }),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw ForbiddenException when deleting another user address', async () => {
      mockPrisma.address.findUnique.mockResolvedValue({ id: 'addr-1', userId: 'other-user' });

      await expect(service.deleteAddress('addr-1', 'user-1')).rejects.toThrow(ForbiddenException);
    });
  });
});
