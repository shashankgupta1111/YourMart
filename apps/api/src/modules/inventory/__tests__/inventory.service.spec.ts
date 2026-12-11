import { ConflictException, ForbiddenException } from '@nestjs/common';
import { InventoryService } from '../inventory.service';

describe('InventoryService', () => {
  let service: InventoryService;
  let mockPrisma: any;

  beforeEach(() => {
    mockPrisma = {
      inventory: {
        findUnique: jest.fn(),
        upsert: jest.fn(),
        findMany: jest.fn(),
      },
      shopProduct: {
        findUnique: jest.fn(),
      },
      shop: {
        findUnique: jest.fn(),
      },
      $executeRaw: jest.fn(),
      $transaction: jest.fn((callback) => {
        if (typeof callback === 'function') {
          return callback(mockPrisma);
        }
        return Promise.all(callback);
      }),
    };

    service = new InventoryService(mockPrisma);
  });

  describe('getStock', () => {
    it('should treat quantity as already-available unreserved stock (no double subtraction)', async () => {
      mockPrisma.inventory.findUnique.mockResolvedValue({
        shopProductId: 'sp-1',
        quantity: 10,
        reservedQuantity: 6,
      });

      const stock = await service.getStock('sp-1');
      expect(stock.quantity).toBe(10);
      expect(stock.reservedQuantity).toBe(6);
      expect(stock.effectiveStock).toBe(10);
      expect(stock.isLowStock).toBe(false);
    });

    it('should identify low stock when available quantity is at or below 5', async () => {
      mockPrisma.inventory.findUnique.mockResolvedValue({
        shopProductId: 'sp-2',
        quantity: 4,
        reservedQuantity: 6,
      });

      const stock = await service.getStock('sp-2');
      expect(stock.quantity).toBe(4);
      expect(stock.reservedQuantity).toBe(6);
      expect(stock.effectiveStock).toBe(4);
      expect(stock.isLowStock).toBe(true); // <= 5
    });
  });

  describe('updateStock', () => {
    it('should allow shop owner to update shelf stock', async () => {
      mockPrisma.shopProduct.findUnique.mockResolvedValue({
        id: 'sp-1',
        shop: { vendorId: 'vendor-1' },
      });
      mockPrisma.inventory.upsert.mockResolvedValue({
        shopProductId: 'sp-1',
        quantity: 50,
        reservedQuantity: 0,
      });

      const result = await service.updateStock('sp-1', 50, 'vendor-1');
      expect(result.quantity).toBe(50);
      expect(result.effectiveStock).toBe(50);
      expect(result.isLowStock).toBe(false);
    });

    it('should reject update if vendor does not own the shop', async () => {
      mockPrisma.shopProduct.findUnique.mockResolvedValue({
        id: 'sp-1',
        shop: { vendorId: 'vendor-1' },
      });

      await expect(
        service.updateStock('sp-1', 50, 'intruder-vendor-999'),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('reserveStockBatch', () => {
    it('should succeed when all items have sufficient available stock', async () => {
      mockPrisma.$executeRaw.mockResolvedValue(1); // 1 row updated = success

      const success = await service.reserveStockBatch([
        { shopProductId: 'sp-1', quantity: 2 },
        { shopProductId: 'sp-2', quantity: 1 },
      ]);

      expect(success).toBe(true);
      expect(mockPrisma.$executeRaw).toHaveBeenCalledTimes(2);
    });

    it('should throw ConflictException if any item has insufficient stock', async () => {
      mockPrisma.$executeRaw
        .mockResolvedValueOnce(1) // sp-1 success
        .mockResolvedValueOnce(0); // sp-2 failure (0 rows affected)

      mockPrisma.shopProduct.findUnique.mockResolvedValue({
        product: { name: 'Fresh Milk' },
        inventory: { quantity: 1 },
      });

      await expect(
        service.reserveStockBatch([
          { shopProductId: 'sp-1', quantity: 2 },
          { shopProductId: 'sp-2', quantity: 5 }, // requested 5, only 1 available
        ]),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('releaseStockBatch', () => {
    it('should execute release query for all items', async () => {
      mockPrisma.$executeRaw.mockResolvedValue(1);

      const success = await service.releaseStockBatch([
        { shopProductId: 'sp-1', quantity: 2 },
      ]);

      expect(success).toBe(true);
      expect(mockPrisma.$executeRaw).toHaveBeenCalled();
    });
  });

  describe('commitStockBatch', () => {
    it('should execute commit query for all items upon payment success', async () => {
      mockPrisma.$executeRaw.mockResolvedValue(1);

      const success = await service.commitStockBatch([
        { shopProductId: 'sp-1', quantity: 2 },
      ]);

      expect(success).toBe(true);
      expect(mockPrisma.$executeRaw).toHaveBeenCalled();
    });
  });

  describe('restockCommittedBatch', () => {
    it('should increment shelf quantity only without touching reserved_quantity', async () => {
      mockPrisma.$executeRaw.mockResolvedValue(1);

      const success = await service.restockCommittedBatch([
        { shopProductId: 'sp-1', quantity: 3 },
        { shopProductId: 'sp-2', quantity: 1 },
      ]);

      expect(success).toBe(true);
      expect(mockPrisma.$executeRaw).toHaveBeenCalledTimes(2);
      const sqlTemplate = mockPrisma.$executeRaw.mock.calls[0][0].join(' ');
      expect(sqlTemplate).toContain('quantity = quantity +');
      expect(sqlTemplate).not.toContain('reserved_quantity');
    });

    it('should use external transaction when provided', async () => {
      const externalTx = { $executeRaw: jest.fn().mockResolvedValue(1) } as any;

      const success = await service.restockCommittedBatch(
        [{ shopProductId: 'sp-1', quantity: 2 }],
        externalTx,
      );

      expect(success).toBe(true);
      expect(externalTx.$executeRaw).toHaveBeenCalledTimes(1);
      expect(mockPrisma.$transaction).not.toHaveBeenCalled();
    });
  });
});
