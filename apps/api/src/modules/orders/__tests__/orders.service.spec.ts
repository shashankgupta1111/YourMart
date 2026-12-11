import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { OrdersService } from '../orders.service';
import { OrderStatus, PaymentMethod, PaymentStatus, UserRole } from '@yourmart/shared-types';

describe('OrdersService', () => {
  let service: OrdersService;
  let mockPrisma: any;
  let mockInventoryService: any;
  let mockCheckoutService: any;

  beforeEach(() => {
    mockPrisma = {
      order: {
        create: jest.fn(),
        findUnique: jest.fn(),
        findMany: jest.fn(),
        count: jest.fn(),
        update: jest.fn(),
      },
      orderItem: {
        createMany: jest.fn(),
      },
      orderStatusHistory: {
        create: jest.fn(),
      },
      payment: {
        create: jest.fn(),
      },
      cart: {
        deleteMany: jest.fn(),
      },
      $transaction: jest.fn((callback) => {
        if (typeof callback === 'function') {
          return callback(mockPrisma);
        }
        return Promise.all(callback);
      }),
    };

    mockInventoryService = {
      reserveStockBatch: jest.fn().mockResolvedValue(true),
      releaseStockBatch: jest.fn().mockResolvedValue(true),
    };

    mockCheckoutService = {
      calculatePreview: jest.fn(),
    };

    service = new OrdersService(
      mockPrisma,
      mockInventoryService,
      mockCheckoutService,
    );
  });

  describe('createOrder', () => {
    it('should calculate preview, atomically reserve stock, create order records and clear cart', async () => {
      mockCheckoutService.calculatePreview.mockResolvedValue({
        shopId: 'shop-1',
        shopName: 'Fresh Grocers',
        addressId: 'addr-1',
        deliveryMode: 'YOURMART_FLEET',
        distanceKm: 2.5,
        items: [
          {
            shopProductId: 'sp-1',
            productName: 'Organic Milk 1L',
            unitPrice: 60,
            quantity: 2,
            totalPrice: 120,
          },
        ],
        subtotal: 120,
        deliveryFee: 35,
        packagingFee: 10,
        taxAmount: 6,
        discountAmount: 0,
        totalAmount: 171,
        totalPaise: 17100,
      });

      mockPrisma.order.create.mockResolvedValue({
        id: 'order-1',
        orderNumber: 'YM-2026-TEST',
        userId: 'user-1',
        shopId: 'shop-1',
        totalAmount: 171,
      });

      mockPrisma.order.findUnique.mockResolvedValue({
        id: 'order-1',
        orderNumber: 'YM-2026-TEST',
        status: OrderStatus.PENDING,
        items: [{ shopProductId: 'sp-1', quantity: 2 }],
      });

      const order = await service.createOrder('user-1', {
        addressId: 'addr-1',
        paymentMethod: PaymentMethod.CASH_ON_DELIVERY,
      });

      expect(mockCheckoutService.calculatePreview).toHaveBeenCalledWith('user-1', {
        addressId: 'addr-1',
        couponCode: undefined,
      });

      expect(mockInventoryService.reserveStockBatch).toHaveBeenCalledWith(
        [{ shopProductId: 'sp-1', quantity: 2 }],
        mockPrisma,
      );

      expect(mockPrisma.order.create).toHaveBeenCalled();
      expect(mockPrisma.orderItem.createMany).toHaveBeenCalled();
      expect(mockPrisma.orderStatusHistory.create).toHaveBeenCalled();
      expect(mockPrisma.cart.deleteMany).toHaveBeenCalledWith({
        where: { userId: 'user-1', shopId: 'shop-1' },
      });
      expect(order).toBeDefined();
    });
  });

  describe('updateStatus', () => {
    it('should transition order from PENDING to ACCEPTED by vendor', async () => {
      mockPrisma.order.findUnique.mockResolvedValue({
        id: 'order-1',
        status: OrderStatus.PENDING,
        userId: 'cust-1',
        shop: { vendorId: 'vendor-1' },
        items: [{ shopProductId: 'sp-1', quantity: 2 }],
      });
      mockPrisma.order.update.mockResolvedValue({
        id: 'order-1',
        status: OrderStatus.ACCEPTED,
      });

      const result = await service.updateStatus(
        'order-1',
        OrderStatus.ACCEPTED,
        'vendor-1',
        'VENDOR',
        'Order accepted by vendor',
      );

      expect(result.status).toBe(OrderStatus.ACCEPTED);
      expect(mockPrisma.orderStatusHistory.create).toHaveBeenCalled();
      expect(mockInventoryService.releaseStockBatch).not.toHaveBeenCalled();
    });

    it('should reject invalid state transitions (e.g. PENDING to DELIVERED)', async () => {
      mockPrisma.order.findUnique.mockResolvedValue({
        id: 'order-1',
        status: OrderStatus.PENDING,
        userId: 'cust-1',
        shop: { vendorId: 'vendor-1' },
        items: [],
      });

      await expect(
        service.updateStatus('order-1', OrderStatus.DELIVERED, 'vendor-1', 'VENDOR'),
      ).rejects.toThrow(BadRequestException);
    });

    it('should atomically release stock when order is REJECTED', async () => {
      mockPrisma.order.findUnique.mockResolvedValue({
        id: 'order-1',
        orderNumber: 'YM-TEST-REJECT',
        status: OrderStatus.PENDING,
        userId: 'cust-1',
        shop: { vendorId: 'vendor-1' },
        items: [{ shopProductId: 'sp-1', quantity: 3 }],
      });
      mockPrisma.order.update.mockResolvedValue({
        id: 'order-1',
        status: OrderStatus.REJECTED,
      });

      await service.updateStatus(
        'order-1',
        OrderStatus.REJECTED,
        'vendor-1',
        'VENDOR',
        'Shop closing early',
      );

      expect(mockInventoryService.releaseStockBatch).toHaveBeenCalledWith(
        [{ shopProductId: 'sp-1', quantity: 3 }],
        mockPrisma,
      );
    });

    it('should forbid non-owner vendor from accepting order', async () => {
      mockPrisma.order.findUnique.mockResolvedValue({
        id: 'order-1',
        status: OrderStatus.PENDING,
        userId: 'cust-1',
        shop: { vendorId: 'vendor-original' },
        items: [],
      });

      await expect(
        service.updateStatus('order-1', OrderStatus.ACCEPTED, 'vendor-intruder', 'VENDOR'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should forbid non-owner vendor from rejecting order', async () => {
      mockPrisma.order.findUnique.mockResolvedValue({
        id: 'order-1',
        status: OrderStatus.PENDING,
        userId: 'cust-1',
        shop: { vendorId: 'vendor-b' },
        items: [{ shopProductId: 'sp-1', quantity: 1 }],
      });

      await expect(
        service.updateStatus('order-1', OrderStatus.REJECTED, 'vendor-a', 'VENDOR', 'Not my shop'),
      ).rejects.toThrow(ForbiddenException);
      expect(mockInventoryService.releaseStockBatch).not.toHaveBeenCalled();
    });
  });

  describe('getOrderById', () => {
    it('should throw NotFoundException if order does not exist', async () => {
      mockPrisma.order.findUnique.mockResolvedValue(null);

      await expect(
        service.getOrderById('order-none', 'user-1', UserRole.CUSTOMER),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw ForbiddenException if customer does not own order', async () => {
      mockPrisma.order.findUnique.mockResolvedValue({
        id: 'order-1',
        userId: 'customer-owner',
        shop: { vendorId: 'vendor-1' },
      });

      await expect(
        service.getOrderById('order-1', 'customer-stranger', UserRole.CUSTOMER),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should return order if customer is owner', async () => {
      mockPrisma.order.findUnique.mockResolvedValue({
        id: 'order-1',
        userId: 'customer-owner',
        shop: { vendorId: 'vendor-1' },
      });

      const order = await service.getOrderById('order-1', 'customer-owner', UserRole.CUSTOMER);
      expect(order.id).toBe('order-1');
    });

    it('should throw ForbiddenException if Vendor A tries to read Vendor B order', async () => {
      mockPrisma.order.findUnique.mockResolvedValue({
        id: 'order-b',
        userId: 'customer-1',
        shop: { vendorId: 'vendor-b' },
      });

      await expect(
        service.getOrderById('order-b', 'vendor-a', UserRole.VENDOR),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should return order if Vendor A owns the shop for the order', async () => {
      mockPrisma.order.findUnique.mockResolvedValue({
        id: 'order-a',
        userId: 'customer-1',
        shop: { vendorId: 'vendor-a' },
      });

      const order = await service.getOrderById('order-a', 'vendor-a', UserRole.VENDOR);
      expect(order.id).toBe('order-a');
    });
  });
});
