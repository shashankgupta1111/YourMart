import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  Logger,
  Optional,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../core/database/prisma.service';
import { expandSearchTerms } from '../../common/search-synonyms';
import {
  DEFAULT_SHOP_DISCOVERY_RADIUS_KM,
  FeatureFlagsService,
} from '../auth/feature-flags.service';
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
  private categoriesCache: {
    data: Awaited<ReturnType<PrismaService['vendorCategory']['findMany']>>;
    expiresAt: number;
  } | null = null;

  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly featureFlagsService?: FeatureFlagsService,
  ) {}

  private async getCachedHomeCategories() {
    const now = Date.now();
    if (this.categoriesCache && this.categoriesCache.expiresAt > now) {
      return this.categoriesCache.data;
    }
    const categories = await this.prisma.vendorCategory.findMany({
      where: { isActive: true },
      take: 12,
      orderBy: { sortOrder: 'asc' },
    });
    if (process.env.NODE_ENV !== 'test') {
      this.categoriesCache = {
        data: categories,
        expiresAt: now + 5 * 60_000, // 5 min TTL
      };
    }
    return categories;
  }

  /**
   * Home discovery feed: categories and nearby shops fetched in parallel
   */
  async getHomeFeed(lat?: number, lng?: number) {
    const categoriesPromise = this.getCachedHomeCategories();
    const nearbyShopsPromise: Promise<NearbyShopResult[]> =
      lat !== undefined && lng !== undefined
        ? this.findNearbyShops({
            lat,
            lng,
            page: 1,
            limit: 10,
          })
        : Promise.resolve([]);

    const [categories, nearbyShops] = await Promise.all([
      categoriesPromise,
      nearbyShopsPromise,
    ]);

    return {
      categories,
      nearbyShops: nearbyShops.slice(0, 10),
    };
  }

  /**
   * Discover nearby open, verified shops using PostGIS ST_DWithin + ST_Distance
   * backed by the GIST spatial index. Respects the Super Admin `shop_discovery_radius_km`
   * feature flag when enabled.
   */
  async findNearbyShops(dto: NearbyShopsQuery): Promise<NearbyShopResult[]> {
    const userLat = Number(dto.lat);
    const userLng = Number(dto.lng);
    const discoveryConfig = this.featureFlagsService
      ? await this.featureFlagsService.getShopDiscoveryRadiusConfig()
      : { enabled: false, radiusKm: DEFAULT_SHOP_DISCOVERY_RADIUS_KM };
    const searchRadiusKm = discoveryConfig.enabled
      ? discoveryConfig.radiusKm
      : Number(dto.radiusKm) || DEFAULT_SHOP_DISCOVERY_RADIUS_KM;
    const searchRadiusMeters = searchRadiusKm * 1000;
    const shopRadiusFilter = discoveryConfig.enabled
      ? Prisma.empty
      : Prisma.sql`AND ST_DWithin(
          s.location,
          ST_SetSRID(ST_MakePoint(${userLng}::double precision, ${userLat}::double precision), 4326)::geography,
          (s.delivery_radius_km::double precision * 1000.0)
        )`;
    const page = Math.max(1, Math.floor(Number(dto.page) || 1));
    const limit = Math.min(50, Math.max(1, Math.floor(Number(dto.limit) || 20)));
    const offset = (page - 1) * limit;

    const categoryFilter = dto.categoryId
      ? Prisma.sql`AND s.category_id = ${dto.categoryId}::uuid`
      : Prisma.empty;

    const searchTerms = expandSearchTerms(dto.search);
    const searchPatterns = searchTerms.map((term) => `%${term}%`);
    const searchPatternArray =
      searchPatterns.length > 0
        ? Prisma.sql`ARRAY[${Prisma.join(
            searchPatterns.map((p) => Prisma.sql`${p}`),
            ', ',
          )}]::text[]`
        : null;
    const searchFilter = searchPatternArray
      ? Prisma.sql`AND (
          s.name ILIKE ANY(${searchPatternArray})
          OR COALESCE(s.description, '') ILIKE ANY(${searchPatternArray})
          OR EXISTS (
            SELECT 1
            FROM vendor_categories vc
            WHERE vc.id = s.category_id
              AND vc.name ILIKE ANY(${searchPatternArray})
          )
          OR EXISTS (
            SELECT 1
            FROM shop_products sp
            INNER JOIN products p ON p.id = sp.product_id
            WHERE sp.shop_id = s.id
              AND sp.is_active = true
              AND (
                p.name ILIKE ANY(${searchPatternArray})
                OR COALESCE(p.brand, '') ILIKE ANY(${searchPatternArray})
                OR COALESCE(p.description, '') ILIKE ANY(${searchPatternArray})
              )
          )
        )`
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
        ${shopRadiusFilter}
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
