import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  ConflictException,
  Logger,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../core/database/prisma.service';
import { CreateShopDto } from './dto/create-shop.dto';
import { UpdateShopDto } from './dto/update-shop.dto';
import { UpdateHoursDto } from './dto/update-hours.dto';
import { UpdateDeliverySettingsDto } from './dto/update-delivery-settings.dto';
import { DeliveryMode, VerificationStatus } from '@yourmart/shared-types';

@Injectable()
export class ShopsService {
  private readonly logger = new Logger(ShopsService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Create a new shop under a verified vendor, checking subscription plan limits
   */
  async createShop(vendorId: string, dto: CreateShopDto) {
    // 1. Verify vendor approval status
    const vendor = await this.prisma.vendor.findUnique({
      where: { id: vendorId },
      include: {
        subscriptions: {
          where: { status: 'ACTIVE' },
          include: { plan: true },
          take: 1,
        },
        _count: { select: { shops: true } },
      },
    });

    if (!vendor) {
      throw new NotFoundException('Vendor profile not found');
    }

    if (vendor.verificationStatus !== VerificationStatus.APPROVED) {
      throw new ForbiddenException(
        'Unapproved vendors cannot create or publish shops. Please wait for admin KYC approval.',
      );
    }

    // 2. Check subscription shop limits
    const currentShopCount = vendor._count.shops;
    const activeSubscription = vendor.subscriptions[0];
    const maxShopsAllowed = activeSubscription ? activeSubscription.plan.maxShops : 1; // 1 shop default during onboarding

    if (currentShopCount >= maxShopsAllowed) {
      throw new ForbiddenException(
        `Shop limit reached (${currentShopCount}/${maxShopsAllowed}). Please upgrade your subscription plan to add more shops.`,
      );
    }

    // 3. Verify Category exists
    const category = await this.prisma.vendorCategory.findUnique({
      where: { id: dto.categoryId },
    });
    if (!category) {
      throw new NotFoundException('Selected category does not exist');
    }

    // 4. Generate unique slug
    let slug = this.slugify(dto.name);
    const existingSlug = await this.prisma.shop.findUnique({ where: { slug } });
    if (existingSlug) {
      slug = `${slug}-${Math.floor(1000 + Math.random() * 9000)}`;
    }

    // 5. Create shop, default 7-day operating hours, and delivery settings atomically
    return await this.prisma.$transaction(async (tx) => {
      const shop = await tx.shop.create({
        data: {
          vendorId,
          categoryId: dto.categoryId,
          name: dto.name,
          slug,
          description: dto.description,
          logoUrl: dto.logoUrl,
          coverImageUrl: dto.coverImageUrl,
          street: dto.street,
          city: dto.city,
          state: dto.state,
          postalCode: dto.postalCode,
          latitude: dto.latitude,
          longitude: dto.longitude,
          deliveryRadiusKm: dto.deliveryRadiusKm ?? 5.0,
          minOrderAmount: dto.minOrderAmount ?? 0.0,
          isOpen: true,
          isVerified: false, // Requires admin verification before customer discovery
        },
      });

      // Default operating hours: Monday (1) through Sunday (0), 09:00 - 21:00
      const defaultHours = [0, 1, 2, 3, 4, 5, 6].map((day) => ({
        shopId: shop.id,
        dayOfWeek: day,
        openTime: '09:00',
        closeTime: '21:00',
        isClosed: false,
      }));
      await tx.shopHour.createMany({ data: defaultHours });

      // Default delivery settings
      await tx.shopDeliverySetting.create({
        data: {
          shopId: shop.id,
          mode: DeliveryMode.VENDOR_MANAGED,
          baseDeliveryFee: 30.0,
          freeDeliveryThreshold: 499.0,
          perKmRate: 5.0,
        },
      });

      return await tx.shop.findUnique({
        where: { id: shop.id },
        include: {
          category: true,
          hours: true,
          deliverySettings: true,
        },
      });
    });
  }

  /**
   * List all shops owned by vendor
   */
  async getVendorShops(vendorId: string) {
    return await this.prisma.shop.findMany({
      where: { vendorId },
      include: {
        category: true,
        hours: { orderBy: { dayOfWeek: 'asc' } },
        deliverySettings: true,
        _count: { select: { shopProducts: true, orders: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Get single shop by ID with full settings
   */
  async getShopById(shopId: string) {
    const shop = await this.prisma.shop.findUnique({
      where: { id: shopId },
      include: {
        vendor: { select: { id: true, businessName: true, verificationStatus: true } },
        category: true,
        hours: { orderBy: { dayOfWeek: 'asc' } },
        deliverySettings: true,
        _count: { select: { shopProducts: true, orders: true } },
      },
    });

    if (!shop) {
      throw new NotFoundException(`Shop with ID ${shopId} not found`);
    }

    return shop;
  }

  /**
   * Update shop metadata
   */
  async updateShop(shopId: string, vendorId: string, dto: UpdateShopDto) {
    const shop = await this.getShopById(shopId);
    if (shop.vendorId !== vendorId) {
      throw new ForbiddenException('You do not own this shop');
    }

    return await this.prisma.shop.update({
      where: { id: shopId },
      data: {
        name: dto.name,
        categoryId: dto.categoryId,
        description: dto.description,
        logoUrl: dto.logoUrl,
        coverImageUrl: dto.coverImageUrl,
        street: dto.street,
        city: dto.city,
        state: dto.state,
        postalCode: dto.postalCode,
        latitude: dto.latitude,
        longitude: dto.longitude,
        deliveryRadiusKm: dto.deliveryRadiusKm,
        minOrderAmount: dto.minOrderAmount,
        isOpen: dto.isOpen,
      },
      include: {
        category: true,
        hours: true,
        deliverySettings: true,
      },
    });
  }

  /**
   * Update 7-day operating schedule
   */
  async updateOperatingHours(shopId: string, vendorId: string, dto: UpdateHoursDto) {
    const shop = await this.getShopById(shopId);
    if (shop.vendorId !== vendorId) {
      throw new ForbiddenException('You do not own this shop');
    }

    await this.prisma.$transaction(
      dto.schedules.map((schedule) =>
        this.prisma.shopHour.upsert({
          where: {
            shopId_dayOfWeek: { shopId, dayOfWeek: schedule.dayOfWeek },
          },
          update: {
            openTime: schedule.openTime,
            closeTime: schedule.closeTime,
            isClosed: schedule.isClosed,
          },
          create: {
            shopId,
            dayOfWeek: schedule.dayOfWeek,
            openTime: schedule.openTime,
            closeTime: schedule.closeTime,
            isClosed: schedule.isClosed,
          },
        }),
      ),
    );

    return await this.prisma.shopHour.findMany({
      where: { shopId },
      orderBy: { dayOfWeek: 'asc' },
    });
  }

  /**
   * Update delivery mode and fee rules
   */
  async updateDeliverySettings(shopId: string, vendorId: string, dto: UpdateDeliverySettingsDto) {
    const shop = await this.getShopById(shopId);
    if (shop.vendorId !== vendorId) {
      throw new ForbiddenException('You do not own this shop');
    }

    return await this.prisma.shopDeliverySetting.upsert({
      where: { shopId },
      update: {
        mode: dto.mode,
        baseDeliveryFee: dto.baseDeliveryFee,
        freeDeliveryThreshold: dto.freeDeliveryThreshold,
        perKmRate: dto.perKmRate,
      },
      create: {
        shopId,
        mode: dto.mode,
        baseDeliveryFee: dto.baseDeliveryFee,
        freeDeliveryThreshold: dto.freeDeliveryThreshold,
        perKmRate: dto.perKmRate,
      },
    });
  }

  /**
   * Quick toggle open/closed status
   */
  async toggleOpenStatus(shopId: string, vendorId: string) {
    const shop = await this.getShopById(shopId);
    if (shop.vendorId !== vendorId) {
      throw new ForbiddenException('You do not own this shop');
    }

    return await this.prisma.shop.update({
      where: { id: shopId },
      data: { isOpen: !shop.isOpen },
      select: { id: true, name: true, isOpen: true },
    });
  }

  /**
   * Admin: List all shops across the platform with pagination
   */
  async adminListShops(query: {
    page?: number;
    limit?: number;
    search?: string;
    isVerified?: boolean;
  }) {
    const page = Math.max(Number(query.page) || 1, 1);
    const limit = Math.min(Math.max(Number(query.limit) || 20, 1), 100);
    const skip = (page - 1) * limit;

    const where: Prisma.ShopWhereInput = {};
    if (query.isVerified !== undefined) {
      where.isVerified = query.isVerified;
    }
    if (query.search) {
      where.OR = [
        { name: { contains: query.search, mode: 'insensitive' } },
        { vendor: { businessName: { contains: query.search, mode: 'insensitive' } } },
        { city: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    const [total, items] = await Promise.all([
      this.prisma.shop.count({ where }),
      this.prisma.shop.findMany({
        where,
        skip,
        take: limit,
        include: {
          vendor: { select: { id: true, businessName: true, ownerName: true } },
          category: { select: { id: true, name: true } },
          _count: { select: { shopProducts: true, orders: true } },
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
   * Admin: Verify shop to enable customer discovery
   */
  async adminVerifyShop(shopId: string, isVerified: boolean, adminId: string) {
    const shop = await this.getShopById(shopId);

    const updated = await this.prisma.shop.update({
      where: { id: shopId },
      data: { isVerified },
    });

    await this.prisma.auditLog.create({
      data: {
        actorId: adminId,
        action: isVerified ? 'SHOP_VERIFIED' : 'SHOP_UNVERIFIED',
        entityType: 'SHOP',
        entityId: shopId,
        metadata: { shopName: shop.name },
      },
    });

    return updated;
  }

  private slugify(text: string): string {
    return text
      .toLowerCase()
      .trim()
      .replace(/[^\w\s-]/g, '')
      .replace(/[\s_-]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }
}
