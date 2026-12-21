import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../../core/database/prisma.service';
import {
  AdminQueryOrdersDto,
  AdminQueryUsersDto,
  CreateCouponDto,
} from './dto';
import { UserRole, VerificationStatus, OrderStatus } from '@yourmart/shared-types';

@Injectable()
export class AdminService {
  private readonly logger = new Logger(AdminService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Aggregate platform-wide KPIs for the Super Admin executive overview
   */
  async getDashboardMetrics() {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    const [
      totalUsers,
      customersCount,
      vendorsCount,
      deliveryPartnersCount,
      pendingVendorsCount,
      totalShops,
      openShopsCount,
      totalOrders,
      todayOrders,
      totalGmvAgg,
      todayGmvAgg,
      subscriptionRevAgg,
      onlineDriversCount,
      recentOrders,
      recentAuditLogs,
    ] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.user.count({ where: { role: UserRole.CUSTOMER } }),
      this.prisma.user.count({ where: { role: UserRole.VENDOR } }),
      this.prisma.user.count({ where: { role: UserRole.DELIVERY_PARTNER } }),
      this.prisma.vendor.count({ where: { verificationStatus: VerificationStatus.PENDING } }),
      this.prisma.shop.count(),
      this.prisma.shop.count({ where: { isOpen: true } }),
      this.prisma.order.count(),
      this.prisma.order.count({ where: { createdAt: { gte: startOfToday } } }),
      this.prisma.order.aggregate({
        where: {
          status: {
            notIn: [OrderStatus.CANCELLED, OrderStatus.REJECTED],
          },
        },
        _sum: { totalAmount: true },
      }),
      this.prisma.order.aggregate({
        where: {
          status: {
            notIn: [OrderStatus.CANCELLED, OrderStatus.REJECTED],
          },
          createdAt: { gte: startOfToday },
        },
        _sum: { totalAmount: true },
      }),
      this.prisma.subscriptionPayment.aggregate({
        _sum: { amount: true },
      }),
      this.prisma.deliveryPartner.count({ where: { isOnline: true } }),
      this.prisma.order.findMany({
        take: 5,
        orderBy: { createdAt: 'desc' },
        include: {
          shop: { select: { name: true } },
          user: { select: { name: true, phone: true } },
        },
      }),
      this.prisma.auditLog.findMany({
        take: 5,
        orderBy: { createdAt: 'desc' },
        include: {
          actor: { select: { name: true, email: true } },
        },
      }),
    ]);

    const totalGmv = Number(totalGmvAgg._sum.totalAmount ?? 0);
    const todayGmv = Number(todayGmvAgg._sum.totalAmount ?? 0);
    const totalSubscriptionRevenue = Number(subscriptionRevAgg._sum.amount ?? 0);

    return {
      kpi: {
        totalGmvRupees: Math.round(totalGmv * 100) / 100,
        todayGmvRupees: Math.round(todayGmv * 100) / 100,
        totalOrders,
        todayOrders,
        totalUsers,
        customersCount,
        vendorsCount,
        pendingVendorsCount,
        deliveryPartnersCount,
        onlineDriversCount,
        totalShops,
        openShopsCount,
        totalSubscriptionRevenue: Math.round(totalSubscriptionRevenue * 100) / 100,
      },
      recentOrders,
      recentAuditLogs,
    };
  }

  /**
   * Paginated list of all orders across all shops and vendors
   */
  async listOrders(query: AdminQueryOrdersDto) {
    const page = Math.max(Number(query.page) || 1, 1);
    const limit = Math.min(Math.max(Number(query.limit) || 20, 1), 100);
    const skip = (page - 1) * limit;

    const where: Record<string, unknown> = {};
    if (query.status) where.status = query.status;
    if (query.shopId) where.shopId = query.shopId;
    if (query.userId) where.userId = query.userId;

    const [total, items] = await Promise.all([
      this.prisma.order.count({ where }),
      this.prisma.order.findMany({
        where,
        skip,
        take: limit,
        include: {
          shop: { select: { id: true, name: true, city: true } },
          user: { select: { id: true, name: true, phone: true } },
          payments: true,
          delivery: true,
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    return {
      items,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Paginated list of registered platform users
   */
  async listUsers(query: AdminQueryUsersDto) {
    const page = Math.max(Number(query.page) || 1, 1);
    const limit = Math.min(Math.max(Number(query.limit) || 20, 1), 100);
    const skip = (page - 1) * limit;

    const where: Record<string, unknown> = {};
    if (query.role) where.role = query.role;
    if (query.search) {
      where.OR = [
        { name: { contains: query.search, mode: 'insensitive' } },
        { phone: { contains: query.search } },
        { email: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    const [total, items] = await Promise.all([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        skip,
        take: limit,
        select: {
          id: true,
          phone: true,
          email: true,
          name: true,
          role: true,
          isActive: true,
          createdAt: true,
          updatedAt: true,
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    return {
      items,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Activate or suspend a user account
   */
  async toggleUserStatus(adminId: string, userId: string, isActive: boolean) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new NotFoundException(`User with ID ${userId} not found`);
    }

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: { isActive },
      select: {
        id: true,
        phone: true,
        email: true,
        name: true,
        role: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!isActive && this.prisma.refreshToken?.updateMany) {
      await this.prisma.refreshToken.updateMany({
        where: { userId, isRevoked: false },
        data: { isRevoked: true },
      });
    }

    await this.prisma.auditLog.create({
      data: {
        actorId: adminId,
        action: isActive ? 'USER_ACTIVATED' : 'USER_SUSPENDED',
        entityType: 'USER',
        entityId: userId,
        metadata: {
          userName: user.name,
          phone: user.phone,
          role: user.role,
        },
      },
    });

    this.logger.log(`[USER STATUS] Admin ${adminId} set user ${userId} active: ${isActive}`);
    return updated;
  }

  /**
   * View immutable audit trail
   */
  async listAuditLogs(page = 1, limit = 20, entityType?: string) {
    const skip = (page - 1) * limit;
    const where: Record<string, unknown> = {};
    if (entityType) where.entityType = entityType;

    const [total, items] = await Promise.all([
      this.prisma.auditLog.count({ where }),
      this.prisma.auditLog.findMany({
        where,
        skip,
        take: limit,
        include: {
          actor: { select: { id: true, name: true, email: true, role: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    return {
      items,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * List promotional coupons
   */
  async listCoupons() {
    return await this.prisma.coupon.findMany({
      orderBy: { validUntil: 'desc' },
    });
  }

  /**
   * Create promotional discount coupon
   */
  async createCoupon(adminId: string, dto: CreateCouponDto) {
    const code = dto.code.toUpperCase().trim();
    const existing = await this.prisma.coupon.findUnique({
      where: { code },
    });

    if (existing) {
      throw new BadRequestException(`Coupon with code ${code} already exists.`);
    }

    const coupon = await this.prisma.coupon.create({
      data: {
        code,
        discountType: dto.discountType,
        discountValue: dto.discountValue,
        minOrderValue: dto.minOrderValue || 0,
        maxDiscount: dto.maxDiscount || null,
        validFrom: new Date(dto.validFrom),
        validUntil: new Date(dto.validUntil),
        isActive: dto.isActive !== undefined ? dto.isActive : true,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        actorId: adminId,
        action: 'COUPON_CREATED',
        entityType: 'COUPON',
        entityId: coupon.id,
        metadata: { code, discountType: dto.discountType, discountValue: dto.discountValue },
      },
    });

    return coupon;
  }

  /**
   * Paginated list of platform payments and associated refunds
   */
  async listPayments(page = 1, limit = 20, status?: string) {
    const safePage = Math.max(Number(page) || 1, 1);
    const safeLimit = Math.min(Math.max(Number(limit) || 20, 1), 100);
    const skip = (safePage - 1) * safeLimit;

    const where: Record<string, unknown> = {};
    if (status) {
      where.status = status;
    }

    const [total, items] = await Promise.all([
      this.prisma.payment.count({ where }),
      this.prisma.payment.findMany({
        where,
        skip,
        take: safeLimit,
        include: {
          order: {
            select: {
              id: true,
              orderNumber: true,
              totalAmount: true,
              status: true,
              shop: { select: { id: true, name: true } },
              user: { select: { id: true, name: true, phone: true } },
            },
          },
          refunds: {
            orderBy: { createdAt: 'desc' },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    return {
      items,
      meta: {
        page: safePage,
        limit: safeLimit,
        total,
        totalPages: Math.ceil(total / safeLimit),
      },
    };
  }

  /**
   * List defined admin sub-roles and their permissions
   */
  async listRoles() {
    return await this.prisma.role.findMany({
      include: {
        permissions: {
          include: {
            permission: true,
          },
        },
        _count: {
          select: { userRoles: true },
        },
      },
      orderBy: { name: 'asc' },
    });
  }

  /**
   * Assign admin sub-roles to an ADMIN user with audit trail
   */
  async assignUserRoles(adminId: string, userId: string, roleIds: string[]) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, role: true, email: true, name: true },
    });

    if (!user) {
      throw new NotFoundException(`User with ID ${userId} not found`);
    }

    if ((user.role as UserRole) !== UserRole.ADMIN) {
      throw new BadRequestException('Sub-roles can only be assigned to ADMIN accounts.');
    }

    const uniqueRoleIds = Array.from(new Set(roleIds));

    if (uniqueRoleIds.length > 0) {
      const existingRoles = await this.prisma.role.findMany({
        where: { id: { in: uniqueRoleIds } },
        select: { id: true },
      });
      if (existingRoles.length !== uniqueRoleIds.length) {
        throw new BadRequestException('One or more specified role IDs do not exist.');
      }
    }

    await this.prisma.$transaction([
      this.prisma.userRoleMapping.deleteMany({ where: { userId } }),
      ...(uniqueRoleIds.length > 0
        ? [
            this.prisma.userRoleMapping.createMany({
              data: uniqueRoleIds.map((roleId) => ({ userId, roleId })),
            }),
          ]
        : []),
    ]);

    await this.prisma.auditLog.create({
      data: {
        actorId: adminId,
        action: 'ADMIN_ROLES_UPDATED',
        entityType: 'USER',
        entityId: userId,
        metadata: { roleIds: uniqueRoleIds, targetEmail: user.email },
      },
    });

    const updatedRoles = await this.prisma.userRoleMapping.findMany({
      where: { userId },
      include: { role: true },
    });

    return {
      userId,
      roles: updatedRoles.map((r) => r.role),
    };
  }
}
