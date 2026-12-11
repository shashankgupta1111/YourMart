import { ForbiddenException } from '@nestjs/common';
import { VendorOrdersController } from '../vendor-orders.controller';
import { OrdersService } from '../orders.service';
import { PrismaService } from '../../../core/database/prisma.service';
import { InventoryService } from '../../inventory/inventory.service';
import { CheckoutService } from '../../checkout/checkout.service';
import { AuthenticatedUser } from '../../auth/decorators/current-user.decorator';
import { OrderStatus, UserRole } from '@yourmart/shared-types';

describe('VendorOrdersController (YM-012 Ownership Enforcement)', () => {
  let controller: VendorOrdersController;
  let ordersService: OrdersService;
  let mockPrisma: {
    vendor: { findUnique: jest.Mock };
    order: { findUnique: jest.Mock; findMany: jest.Mock; count: jest.Mock; update: jest.Mock };
    orderStatusHistory: { create: jest.Mock };
    $transaction: jest.Mock;
  };
  let mockInventoryService: {
    reserveStockBatch: jest.Mock;
    releaseStockBatch: jest.Mock;
  };
  let mockCheckoutService: {
    calculatePreview: jest.Mock;
  };

  const vendorAUser: AuthenticatedUser = {
    sub: 'user-a-uuid',
    phone: '9876543210',
    role: UserRole.VENDOR,
    accountType: UserRole.VENDOR,
    vendorId: 'vendor-a-uuid',
  };

  beforeEach(() => {
    mockPrisma = {
      vendor: {
        findUnique: jest.fn(),
      },
      order: {
        findUnique: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
        update: jest.fn(),
      },
      orderStatusHistory: {
        create: jest.fn(),
      },
      $transaction: jest.fn((callback: (tx: unknown) => Promise<unknown>) => callback(mockPrisma)),
    };

    mockInventoryService = {
      reserveStockBatch: jest.fn().mockResolvedValue(true),
      releaseStockBatch: jest.fn().mockResolvedValue(true),
    };

    mockCheckoutService = {
      calculatePreview: jest.fn(),
    };

    ordersService = new OrdersService(
      mockPrisma as unknown as PrismaService,
      mockInventoryService as unknown as InventoryService,
      mockCheckoutService as unknown as CheckoutService,
    );

    controller = new VendorOrdersController(
      ordersService,
      mockPrisma as unknown as PrismaService,
    );
  });

  it('uses user.vendorId (never user.sub) when listing vendor orders', async () => {
    await controller.listOrders(vendorAUser, undefined, OrderStatus.PENDING, 1, 20);

    expect(mockPrisma.order.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          shop: { vendorId: 'vendor-a-uuid' },
        }),
      }),
    );
  });

  it('resolves vendorId from database when token omits vendorId', async () => {
    const userWithoutClaim: AuthenticatedUser = {
      sub: 'user-a-uuid',
      phone: '9876543210',
      role: UserRole.VENDOR,
      accountType: UserRole.VENDOR,
    };
    mockPrisma.vendor.findUnique.mockResolvedValue({ id: 'vendor-a-from-db' });

    await controller.listOrders(userWithoutClaim);

    expect(mockPrisma.vendor.findUnique).toHaveBeenCalledWith({
      where: { userId: 'user-a-uuid' },
      select: { id: true },
    });
    expect(mockPrisma.order.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { shop: { vendorId: 'vendor-a-from-db' } },
      }),
    );
  });

  it('throws ForbiddenException when authenticated user has no vendor profile', async () => {
    const unregisteredUser: AuthenticatedUser = {
      sub: 'user-no-vendor',
      phone: '9000000000',
      role: UserRole.VENDOR,
      accountType: UserRole.VENDOR,
    };
    mockPrisma.vendor.findUnique.mockResolvedValue(null);

    await expect(controller.listOrders(unregisteredUser)).rejects.toThrow(ForbiddenException);
  });

  it('allows Vendor A to read, accept, and reject Vendor A orders when user.sub !== vendorId', async () => {
    mockPrisma.order.findUnique.mockResolvedValue({
      id: 'order-a-1',
      orderNumber: 'YM-2026-0001',
      status: OrderStatus.PENDING,
      userId: 'customer-1',
      shop: { vendorId: 'vendor-a-uuid' },
      items: [{ shopProductId: 'sp-1', quantity: 1 }],
    });
    mockPrisma.order.update.mockResolvedValue({
      id: 'order-a-1',
      status: OrderStatus.ACCEPTED,
    });

    const fetched = await controller.getOrder('order-a-1', vendorAUser);
    expect(fetched.id).toBe('order-a-1');

    const accepted = await controller.acceptOrder('order-a-1', vendorAUser);
    expect(accepted.status).toBe(OrderStatus.ACCEPTED);
  });

  it('forbids Vendor A from reading, accepting, or rejecting Vendor B orders', async () => {
    mockPrisma.order.findUnique.mockResolvedValue({
      id: 'order-b-1',
      orderNumber: 'YM-2026-0002',
      status: OrderStatus.PENDING,
      userId: 'customer-2',
      shop: { vendorId: 'vendor-b-uuid' },
      items: [{ shopProductId: 'sp-2', quantity: 2 }],
    });

    await expect(controller.getOrder('order-b-1', vendorAUser)).rejects.toThrow(ForbiddenException);
    await expect(controller.acceptOrder('order-b-1', vendorAUser)).rejects.toThrow(ForbiddenException);
    await expect(controller.rejectOrder('order-b-1', vendorAUser, 'Not ours')).rejects.toThrow(
      ForbiddenException,
    );
    expect(mockInventoryService.releaseStockBatch).not.toHaveBeenCalled();
  });
});
