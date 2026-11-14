import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../../core/database/prisma.service';
import { NearbyShopsDto } from './dto/nearby-shops.dto';
import { CreateAddressDto, UpdateAddressDto } from './dto/create-address.dto';
import { calculateHaversineDistanceKm } from '@yourmart/shared-utils';

@Injectable()
export class CustomerService {
  private readonly logger = new Logger(CustomerService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Home discovery feed: categories, nearby shops, and recent active banners
   */
  async getHomeFeed(lat?: number, lng?: number) {
    const categories = await this.prisma.vendorCategory.findMany({
      where: { isActive: true },
      take: 12,
      orderBy: { sortOrder: 'asc' },
    });

    let nearbyShops: any[] = [];
    if (lat !== undefined && lng !== undefined) {
      nearbyShops = await this.findNearbyShops({ lat, lng, radiusKm: 10.0 });
    }

    return {
      categories,
      nearbyShops: nearbyShops.slice(0, 10),
    };
  }

  /**
   * Discover nearby open, verified shops within their individual delivery radiuses
   */
  async findNearbyShops(dto: NearbyShopsDto) {
    const userLat = Number(dto.lat);
    const userLng = Number(dto.lng);
    const searchRadius = Number(dto.radiusKm) || 10.0;

    // Fetch candidate shops (verified and open)
    const where: any = {
      isVerified: true,
      isOpen: true,
    };

    if (dto.categoryId) {
      where.categoryId = dto.categoryId;
    }

    if (dto.search) {
      where.OR = [
        { name: { contains: dto.search, mode: 'insensitive' } },
        { description: { contains: dto.search, mode: 'insensitive' } },
      ];
    }

    const shops = await this.prisma.shop.findMany({
      where,
      include: {
        category: true,
        deliverySettings: true,
        hours: true,
        _count: { select: { shopProducts: true } },
      },
    });

    // Compute distance and filter within delivery radius
    const nearby = shops
      .map((shop) => {
        const shopLat = Number(shop.latitude);
        const shopLng = Number(shop.longitude);
        const distanceKm = calculateHaversineDistanceKm(userLat, userLng, shopLat, shopLng);
        const deliveryRadius = Number(shop.deliveryRadiusKm);

        return {
          ...shop,
          distanceKm,
          isDeliverable: distanceKm <= deliveryRadius,
        };
      })
      .filter((shop) => shop.distanceKm <= searchRadius && shop.isDeliverable)
      .sort((a, b) => a.distanceKm - b.distanceKm);

    return nearby;
  }

  // ---------------------------------------------------------------------------
  // Customer Saved Addresses
  // ---------------------------------------------------------------------------
  async listAddresses(userId: string) {
    return await this.prisma.address.findMany({
      where: { userId },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
    });
  }

  async createAddress(userId: string, dto: CreateAddressDto) {
    return await this.prisma.$transaction(async (tx) => {
      // If setting as default address, remove existing default flags
      if (dto.isDefault) {
        await tx.address.updateMany({
          where: { userId, isDefault: true },
          data: { isDefault: false },
        });
      }

      // Check if user has no addresses yet; if so, make this first one default
      const count = await tx.address.count({ where: { userId } });
      const shouldBeDefault = dto.isDefault || count === 0;

      return await tx.address.create({
        data: {
          userId,
          label: dto.label,
          street: dto.street,
          landmark: dto.landmark,
          city: dto.city,
          state: dto.state,
          postalCode: dto.postalCode,
          latitude: dto.latitude,
          longitude: dto.longitude,
          isDefault: shouldBeDefault,
        },
      });
    });
  }

  async updateAddress(addressId: string, userId: string, dto: UpdateAddressDto) {
    const address = await this.prisma.address.findUnique({ where: { id: addressId } });
    if (!address) {
      throw new NotFoundException('Address not found');
    }
    if (address.userId !== userId) {
      throw new ForbiddenException('You do not own this address');
    }

    return await this.prisma.$transaction(async (tx) => {
      if (dto.isDefault) {
        await tx.address.updateMany({
          where: { userId, isDefault: true },
          data: { isDefault: false },
        });
      }

      return await tx.address.update({
        where: { id: addressId },
        data: dto,
      });
    });
  }

  async deleteAddress(addressId: string, userId: string) {
    const address = await this.prisma.address.findUnique({ where: { id: addressId } });
    if (!address) {
      throw new NotFoundException('Address not found');
    }
    if (address.userId !== userId) {
      throw new ForbiddenException('You do not own this address');
    }

    await this.prisma.address.delete({ where: { id: addressId } });
    return { success: true };
  }
}
