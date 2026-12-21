import { BadRequestException, NotFoundException } from '@nestjs/common';
import { AdminService } from '../admin.service';
import { UserRole, VendorStatus, OrderStatus } from '@yourmart/shared-types';

describe('AdminService', () => {
  let service: AdminService;
  let mockPrisma: any;

  beforeEach(() => {
    mockPrisma = {
      user: {
        count: jest.fn(),
        findMany: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
      },
      vendor: {
        count: jest.fn(),
      },
      shop: {
        count: jest.fn(),
      },
      order: {
        count: jest.fn(),
        findMany: jest.fn(),
        aggregate: jest.fn(),
      },
      subscriptionPayment: {
        findMany: jest.fn(),
        aggregate: jest.fn(),
      },
      deliveryPartner: {
        count: jest.fn(),
      },
      auditLog: {
        count: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
      },
      coupon: {
        findMany: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
      },
    };

    service = new AdminService(mockPrisma);
  });

  describe('getDashboardMetrics', () => {
    it('should aggregate GMV, order volume, and active fleet statistics', async () => {
      mockPrisma.user.count
        .mockResolvedValueOnce(150) // totalUsers
        .mockResolvedValueOnce(120) // customers
        .mockResolvedValueOnce(20)  // vendors
        .mockResolvedValueOnce(10); // deliveryPartners

      mockPrisma.vendor.count.mockResolvedValue(3); // pendingVendors
      mockPrisma.shop.count
        .mockResolvedValueOnce(25) // totalShops
        .mockResolvedValueOnce(18); // openShops

      mockPrisma.order.count
        .mockResolvedValueOnce(500) // totalOrders
        .mockResolvedValueOnce(45); // todayOrders

      mockPrisma.order.aggregate
        .mockResolvedValueOnce({ _sum: { totalAmount: 1000.0 } }) // totalGmv
        .mockResolvedValueOnce({ _sum: { totalAmount: 400.0 } }); // todayGmv

      mockPrisma.order.findMany.mockResolvedValueOnce([]); // recentOrders

      mockPrisma.subscriptionPayment.aggregate.mockResolvedValue({
        _sum: { amount: 1598.0 },
      });

      mockPrisma.deliveryPartner.count.mockResolvedValue(5); // online drivers
      mockPrisma.auditLog.findMany.mockResolvedValue([]); // recent audit logs

      const dashboard = await service.getDashboardMetrics();

      expect(dashboard.kpi.totalUsers).toBe(150);
      expect(dashboard.kpi.customersCount).toBe(120);
      expect(dashboard.kpi.vendorsCount).toBe(20);
      expect(dashboard.kpi.pendingVendorsCount).toBe(3);
      expect(dashboard.kpi.totalGmvRupees).toBe(1000); // 400 + 600
      expect(dashboard.kpi.totalSubscriptionRevenue).toBe(1598); // 599 + 999
      expect(dashboard.kpi.onlineDriversCount).toBe(5);
    });
  });

  describe('toggleUserStatus', () => {
    it('should update user status and record immutable audit log', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'usr-1',
        name: 'Bad Actor',
        phone: '9999999999',
        role: UserRole.CUSTOMER,
      });

      mockPrisma.user.update.mockResolvedValue({
        id: 'usr-1',
        isActive: false,
      });

      const updated = await service.toggleUserStatus('admin-1', 'usr-1', false);

      expect(mockPrisma.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'usr-1' },
          data: { isActive: false },
          select: expect.not.objectContaining({ passwordHash: true }),
        }),
      );
      expect(mockPrisma.auditLog.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          action: 'USER_SUSPENDED',
          entityType: 'USER',
          entityId: 'usr-1',
        }),
      });
      expect(updated.isActive).toBe(false);
    });
  });

  describe('createCoupon', () => {
    it('should uppercase code and create promo coupon with audit log', async () => {
      mockPrisma.coupon.findUnique.mockResolvedValue(null);
      mockPrisma.coupon.create.mockResolvedValue({
        id: 'cpn-1',
        code: 'WELCOME50',
        discountType: 'PERCENTAGE',
        discountValue: 50,
      });

      const coupon = await service.createCoupon('admin-1', {
        code: 'welcome50',
        discountType: 'PERCENTAGE',
        discountValue: 50,
        validFrom: new Date().toISOString(),
        validUntil: new Date(Date.now() + 86400000).toISOString(),
      });

      expect(mockPrisma.coupon.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ code: 'WELCOME50' }),
      });
      expect(mockPrisma.auditLog.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ action: 'COUPON_CREATED' }),
      });
      expect(coupon.code).toBe('WELCOME50');
    });

    it('should throw BadRequestException if coupon code already exists', async () => {
      mockPrisma.coupon.findUnique.mockResolvedValue({ id: 'cpn-exist', code: 'EXIST50' });

      await expect(
        service.createCoupon('admin-1', {
          code: 'exist50',
          discountType: 'PERCENTAGE',
          discountValue: 50,
          validFrom: new Date().toISOString(),
          validUntil: new Date().toISOString(),
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });
});
