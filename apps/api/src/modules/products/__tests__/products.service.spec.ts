import { ForbiddenException, ConflictException, NotFoundException } from '@nestjs/common';
import { ProductsService } from '../products.service';

describe('ProductsService', () => {
  let service: ProductsService;
  let mockPrisma: any;

  beforeEach(() => {
    mockPrisma = {
      productCategory: {
        findUnique: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
      },
      product: {
        findUnique: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
      },
      shop: {
        findUnique: jest.fn(),
      },
      shopProduct: {
        findUnique: jest.fn(),
        findMany: jest.fn(),
        count: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      inventory: {
        create: jest.fn(),
      },
      productVariant: {
        createMany: jest.fn(),
      },
      $transaction: jest.fn((callback) => {
        if (typeof callback === 'function') {
          return callback(mockPrisma);
        }
        return Promise.all(callback);
      }),
    };

    service = new ProductsService(mockPrisma);
  });

  describe('createShopProductListing', () => {
    it('should throw ForbiddenException if shop product limit for subscription plan is reached', async () => {
      mockPrisma.shop.findUnique.mockResolvedValue({
        id: 'shop-1',
        vendorId: 'vendor-1',
        vendor: {
          subscriptions: [
            {
              status: 'ACTIVE',
              plan: { maxProductsPerShop: 100 },
            },
          ],
        },
        _count: { shopProducts: 100 }, // Max reached
      });

      await expect(
        service.createShopProductListing('shop-1', 'vendor-1', {
          productId: 'prod-1',
          price: 50.0,
        }),
      ).rejects.toThrow(/Product catalogue limit reached/);
    });

    it('should throw ConflictException if the product is already listed in the shop', async () => {
      mockPrisma.shop.findUnique.mockResolvedValue({
        id: 'shop-1',
        vendorId: 'vendor-1',
        vendor: { subscriptions: [] },
        _count: { shopProducts: 10 },
      });
      mockPrisma.shopProduct.findUnique.mockResolvedValue({ id: 'existing-sp-1' });

      await expect(
        service.createShopProductListing('shop-1', 'vendor-1', {
          productId: 'prod-1',
          price: 50.0,
        }),
      ).rejects.toThrow('This product is already listed in your shop.');
    });

    it('should create shop product listing with initial inventory and variants atomically', async () => {
      mockPrisma.shop.findUnique.mockResolvedValue({
        id: 'shop-1',
        vendorId: 'vendor-1',
        vendor: { subscriptions: [] },
        _count: { shopProducts: 5 },
      });
      mockPrisma.shopProduct.findUnique
        .mockResolvedValueOnce(null) // Not existing
        .mockResolvedValueOnce({
          id: 'sp-1',
          price: 50.0,
          inventory: { quantity: 20 },
          variants: [],
        }); // Final read
      mockPrisma.shopProduct.create.mockResolvedValue({ id: 'sp-1' });
      mockPrisma.inventory.create.mockResolvedValue({ id: 'inv-1' });

      const listing = await service.createShopProductListing('shop-1', 'vendor-1', {
        productId: 'prod-1',
        price: 50.0,
        initialStock: 20,
      });

      expect(listing).not.toBeNull();
      expect(mockPrisma.shopProduct.create).toHaveBeenCalled();
      expect(mockPrisma.inventory.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          shopProductId: 'sp-1',
          quantity: 20,
          reservedQuantity: 0,
        }),
      });
    });
  });

  describe('listShopProducts', () => {
    it('should list products with pagination and category filtering', async () => {
      mockPrisma.shopProduct.count.mockResolvedValue(1);
      mockPrisma.shopProduct.findMany.mockResolvedValue([
        {
          id: 'sp-1',
          price: 50.0,
          product: { name: 'Amul Milk', categoryId: 'cat-dairy' },
        },
      ]);

      const result = await service.listShopProducts('shop-1', {
        page: 1,
        limit: 10,
        categoryId: 'cat-dairy',
      });

      expect(result.items.length).toBe(1);
      expect(result.meta.total).toBe(1);
      expect(mockPrisma.shopProduct.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          skip: 0,
          take: 10,
          where: expect.objectContaining({
            shopId: 'shop-1',
            product: expect.objectContaining({ categoryId: 'cat-dairy' }),
          }),
        }),
      );
    });
  });
});
