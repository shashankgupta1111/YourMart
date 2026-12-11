import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../core/database/prisma.service';
import { NearbyShopsDto } from './dto/nearby-shops.dto';
import { CreateAddressDto, UpdateAddressDto } from './dto/create-address.dto';

export type ShopWithRelations = Prisma.ShopGetPayload<{
  include: {
    category: true;
    deliverySettings: true;
    hours: true;
    _count: { select: { shopProducts: true } };
  };
}>;

export interface NearbyShopResult extends ShopWithRelations {
  distanceKm: number;
  isDeliverable: boolean;
}

export interface NearbyShopsQuery extends NearbyShopsDto {
  page?: number;
  limit?: number;
}

interface NearbyShopRawRow {
  id: string;
  distanceKm: number;
}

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

    let nearbyShops: NearbyShopResult[] = [];
    if (lat !== undefined && lng !== undefined) {
      nearbyShops = await this.findNearbyShops({
        lat,
        lng,
        radiusKm: 10.0,
        page: 1,
        limit: 10,
      });
    }

    return {
      categories,
      nearbyShops: nearbyShops.slice(0, 10),
    };
  }

  /**
   * Discover nearby open, verified shops within their individual delivery radiuses
   * using PostGIS ST_DWithin + ST_Distance backed by the GIST spatial index.
   */
  async findNearbyShops(dto: NearbyShopsQuery): Promise<NearbyShopResult[]> {
    const userLat = Number(dto.lat);
    const userLng = Number(dto.lng);
    const searchRadiusKm = Number(dto.radiusKm) || 10.0;
    const searchRadiusMeters = searchRadiusKm * 1000;
    const page = Math.max(1, Math.floor(Number(dto.page) || 1));
    const limit = Math.min(50, Math.max(1, Math.floor(Number(dto.limit) || 20)));
    const offset = (page - 1) * limit;

    const categoryFilter = dto.categoryId
      ? Prisma.sql`AND s.category_id = ${dto.categoryId}::uuid`
      : Prisma.empty;

    const trimmedSearch = dto.search?.trim();
    const searchPattern = trimmedSearch ? `%${trimmedSearch}%` : null;
    const searchFilter = searchPattern
      ? Prisma.sql`AND (s.name ILIKE ${searchPattern} OR COALESCE(s.description, '') ILIKE ${searchPattern})`
      : Prisma.empty;

    const rows = await this.prisma.$queryRaw<NearbyShopRawRow[]>(Prisma.sql`
      SELECT
        s.id,
        ROUND(
          (
            ST_Distance(
              s.location,
              ST_SetSRID(ST_MakePoint(${userLng}::double precision, ${userLat}::double precision), 4326)::geography
            ) / 1000.0
          )::numeric,
          2
        )::double precision AS "distanceKm"
      FROM shops s
      WHERE s.is_verified = true
        AND s.is_open = true
        AND s.location IS NOT NULL
        AND ST_DWithin(
          s.location,
          ST_SetSRID(ST_MakePoint(${userLng}::double precision, ${userLat}::double precision), 4326)::geography,
          ${searchRadiusMeters}::double precision
        )
        AND ST_DWithin(
          s.location,
          ST_SetSRID(ST_MakePoint(${userLng}::double precision, ${userLat}::double precision), 4326)::geography,
          (s.delivery_radius_km::double precision * 1000.0)
        )
        ${categoryFilter}
        ${searchFilter}
      ORDER BY "distanceKm" ASC, s.id ASC
      LIMIT ${limit} OFFSET ${offset}
    `);

    if (rows.length === 0) {
      return [];
    }

    const shops = await this.prisma.shop.findMany({
      where: { id: { in: rows.map((row) => row.id) } },
      include: {
        category: true,
        deliverySettings: true,
        hours: true,
        _count: { select: { shopProducts: true } },
      },
    });

    const shopMap = new Map<string, ShopWithRelations>(
      shops.map((shop) => [shop.id, shop]),
    );

    const results: NearbyShopResult[] = [];
    for (const row of rows) {
      const shop = shopMap.get(row.id);
      if (!shop) {
        continue;
      }
      results.push({
        ...shop,
        distanceKm: Number(row.distanceKm),
        isDeliverable: true,
      });
    }

    return results;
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
