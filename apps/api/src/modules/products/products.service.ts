import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  ConflictException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../core/database/prisma.service';
import { expandSearchTerms } from '../../common/search-synonyms';
import { CreateProductCategoryDto } from './dto/create-product-category.dto';
import { CreateProductDto } from './dto/create-product.dto';
import { CreateShopProductDto } from './dto/create-shop-product.dto';
import { UpdateShopProductDto } from './dto/update-shop-product.dto';
import { FilterProductsDto } from './dto/filter-products.dto';
import { BulkImportProductsDto } from './dto/bulk-import-products.dto';

@Injectable()
export class ProductsService {
  private readonly logger = new Logger(ProductsService.name);

  constructor(private readonly prisma: PrismaService) {}

  // ---------------------------------------------------------------------------
  // 1. Product Categories (Catalogue Hierarchy)
  // ---------------------------------------------------------------------------
  async createCategory(dto: CreateProductCategoryDto) {
    const slug = dto.slug || this.slugify(dto.name);
    const existing = await this.prisma.productCategory.findUnique({ where: { slug } });
    if (existing) {
      throw new ConflictException(`Category with slug '${slug}' already exists`);
    }

    return await this.prisma.productCategory.create({
      data: {
        name: dto.name,
        slug,
        parentId: dto.parentId,
        isActive: dto.isActive ?? true,
      },
    });
  }

  async listCategories() {
    return await this.prisma.productCategory.findMany({
      where: { isActive: true },
      include: {
        children: { where: { isActive: true } },
        _count: { select: { products: true } },
      },
      orderBy: { name: 'asc' },
    });
  }

  // ---------------------------------------------------------------------------
  // 2. Master Product Catalogue
  // ---------------------------------------------------------------------------
  async createMasterProduct(dto: CreateProductDto) {
    const category = await this.prisma.productCategory.findUnique({ where: { id: dto.categoryId } });
    if (!category) {
      throw new NotFoundException('Product category not found');
    }

    return await this.prisma.product.create({
      data: {
        categoryId: dto.categoryId,
        name: dto.name,
        brand: dto.brand,
        description: dto.description,
        baseImage: dto.baseImage,
      },
      include: { category: true },
    });
  }

  async searchMasterCatalogue(query: string, categoryId?: string, limit = 20) {
    const terms = expandSearchTerms(query);
    const where: Prisma.ProductWhereInput = {};
    if (categoryId) where.categoryId = categoryId;
    if (terms.length > 0) {
      where.OR = terms.flatMap((term) => [
        { name: { contains: term, mode: 'insensitive' as const } },
        { brand: { contains: term, mode: 'insensitive' as const } },
        { description: { contains: term, mode: 'insensitive' as const } },
        { category: { name: { contains: term, mode: 'insensitive' as const } } },
      ]);
    }

    return await this.prisma.product.findMany({
      where,
      take: limit,
      include: {
        category: true,
        shopOffers: {
          where: {
            isActive: true,
            shop: { isOpen: true, isVerified: true },
          },
          orderBy: { price: 'asc' },
          take: 1,
          select: {
            id: true,
            shopId: true,
            price: true,
            mrp: true,
            shop: {
              select: { id: true, name: true, isOpen: true },
            },
          },
        },
      },
      orderBy: { name: 'asc' },
    });
  }

  // ---------------------------------------------------------------------------
  // 3. Shop Product Listings & Offers
  // ---------------------------------------------------------------------------
  async createShopProductListing(shopId: string, vendorId: string, dto: CreateShopProductDto) {
    // 1. Verify shop ownership
    const shop = await this.prisma.shop.findUnique({
      where: { id: shopId },
      include: {
        vendor: {
          include: {
            subscriptions: {
              where: { status: 'ACTIVE' },
              include: { plan: true },
              take: 1,
            },
          },
        },
        _count: { select: { shopProducts: true } },
      },
    });

    if (!shop) {
      throw new NotFoundException('Shop not found');
    }

    if (shop.vendorId !== vendorId) {
      throw new ForbiddenException('You do not own this shop');
    }

    // 2. Enforce subscription product limit
    const currentProductsCount = shop._count.shopProducts;
    const activeSubscription = shop.vendor.subscriptions[0];
    const maxProductsAllowed = activeSubscription ? activeSubscription.plan.maxProductsPerShop : 100; // 100 default Starter

    if (currentProductsCount >= maxProductsAllowed) {
      throw new ForbiddenException(
        `Product catalogue limit reached (${currentProductsCount}/${maxProductsAllowed}). Please upgrade your vendor subscription plan.`,
      );
    }

    // 3. Determine master product ID (link existing or create new)
    let productId = dto.productId;
    if (!productId) {
      if (!dto.newProductName || !dto.newProductCategoryId) {
        throw new BadRequestException('Either productId or newProductName and newProductCategoryId must be provided.');
      }

      const master = await this.prisma.product.create({
        data: {
          name: dto.newProductName,
          categoryId: dto.newProductCategoryId,
          brand: dto.brand,
          description: dto.description,
          baseImage: dto.baseImage,
        },
      });
      productId = master.id;
    }

    // Check if shop already lists this product
    const existingListing = await this.prisma.shopProduct.findUnique({
      where: {
        shopId_productId: { shopId, productId },
      },
    });

    if (existingListing) {
      throw new ConflictException('This product is already listed in your shop.');
    }

    // 4. Atomically create ShopProduct, Inventory, and ProductVariant records
    return await this.prisma.$transaction(async (tx) => {
      const shopProduct = await tx.shopProduct.create({
        data: {
          shopId,
          productId: productId!,
          price: dto.price,
          mrp: dto.mrp,
          isActive: dto.isActive ?? true,
        },
      });

      // Initialize inventory row
      await tx.inventory.create({
        data: {
          shopProductId: shopProduct.id,
          quantity: dto.initialStock ?? 0,
          reservedQuantity: 0,
        },
      });

      // Create variants if supplied
      if (dto.variants && dto.variants.length > 0) {
        await tx.productVariant.createMany({
          data: dto.variants.map((v) => ({
            shopProductId: shopProduct.id,
            name: v.name,
            sku: v.sku,
            price: v.price,
            attributes: v.attributes
              ? (v.attributes as Prisma.InputJsonValue)
              : Prisma.JsonNull,
          })),
        });
      }

      return await tx.shopProduct.findUnique({
        where: { id: shopProduct.id },
        include: {
          product: { include: { category: true } },
          inventory: true,
          variants: true,
        },
      });
    });
  }

  /**
   * List products in a shop with filtering, search, and pagination
   */
  async listShopProducts(shopId: string, filters: FilterProductsDto) {
    const page = Math.max(Number(filters.page) || 1, 1);
    const limit = Math.min(Math.max(Number(filters.limit) || 20, 1), 100);
    const skip = (page - 1) * limit;

    const where: Prisma.ShopProductWhereInput = { shopId };
    const productFilter: Prisma.ProductWhereInput = {};

    if (filters.search) {
      const terms = expandSearchTerms(filters.search);
      if (terms.length > 0) {
        productFilter.OR = terms.flatMap((term) => [
          { name: { contains: term, mode: 'insensitive' as const } },
          { brand: { contains: term, mode: 'insensitive' as const } },
          { description: { contains: term, mode: 'insensitive' as const } },
        ]);
      }
    }

    if (filters.categoryId) {
      productFilter.categoryId = filters.categoryId;
    }

    if (Object.keys(productFilter).length > 0) {
      where.product = productFilter;
    }

    if (filters.minPrice !== undefined || filters.maxPrice !== undefined) {
      const priceFilter: Prisma.DecimalFilter<'ShopProduct'> = {};
      if (filters.minPrice !== undefined) priceFilter.gte = filters.minPrice;
      if (filters.maxPrice !== undefined) priceFilter.lte = filters.maxPrice;
      where.price = priceFilter;
    }

    if (filters.inStockOnly) {
      where.inventory = {
        quantity: { gt: 0 },
      };
    }

    const orderBy: Prisma.ShopProductOrderByWithRelationInput = {};
    if (filters.sortBy === 'price') {
      orderBy.price = filters.sortOrder || 'asc';
    } else if (filters.sortBy === 'name') {
      orderBy.product = { name: filters.sortOrder || 'asc' };
    } else {
      orderBy.createdAt = filters.sortOrder || 'desc';
    }

    const [total, items] = await Promise.all([
      this.prisma.shopProduct.count({ where }),
      this.prisma.shopProduct.findMany({
        where,
        skip,
        take: limit,
        include: {
          product: { include: { category: true } },
          inventory: true,
          variants: true,
        },
        orderBy,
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
   * Get single shop product detail
   */
  async getShopProductById(shopProductId: string) {
    const item = await this.prisma.shopProduct.findUnique({
      where: { id: shopProductId },
      include: {
        product: { include: { category: true } },
        shop: { select: { id: true, name: true, vendorId: true, isOpen: true } },
        inventory: true,
        variants: true,
      },
    });

    if (!item) {
      throw new NotFoundException(`Shop product with ID ${shopProductId} not found`);
    }

    return item;
  }

  /**
   * Update shop product listing price or availability
   */
  async updateShopProductListing(
    shopProductId: string,
    vendorId: string,
    dto: UpdateShopProductDto,
  ) {
    const item = await this.getShopProductById(shopProductId);
    if (item.shop.vendorId !== vendorId) {
      throw new ForbiddenException('You do not own this shop product');
    }

    return await this.prisma.shopProduct.update({
      where: { id: shopProductId },
      data: dto,
      include: {
        product: true,
        inventory: true,
        variants: true,
      },
    });
  }

  /**
   * Deactivate or remove product listing from shop
   */
  async deleteShopProductListing(shopProductId: string, vendorId: string) {
    const item = await this.getShopProductById(shopProductId);
    if (item.shop.vendorId !== vendorId) {
      throw new ForbiddenException('You do not own this shop product');
    }

    // Soft toggle to inactive
    return await this.prisma.shopProduct.update({
      where: { id: shopProductId },
      data: { isActive: false },
    });
  }

  /**
   * Bulk import products into shop
   */
  async bulkImportShopProducts(shopId: string, vendorId: string, dto: BulkImportProductsDto) {
    const results = [];
    for (const itemDto of dto.products) {
      try {
        const created = await this.createShopProductListing(shopId, vendorId, itemDto);
        results.push({ success: true, item: created });
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Unknown error';
        results.push({ success: false, error: message, name: itemDto.newProductName || itemDto.productId });
      }
    }

    return {
      total: dto.products.length,
      imported: results.filter((r) => r.success).length,
      failed: results.filter((r) => !r.success).length,
      results,
    };
  }

  /**
   * Verify that a shop belongs to the given vendor
   */
  async verifyShopOwnership(shopId: string, vendorId: string): Promise<void> {
    const shop = await this.prisma.shop.findUnique({
      where: { id: shopId },
      select: { id: true, vendorId: true },
    });

    if (!shop) {
      throw new NotFoundException(`Shop with ID ${shopId} not found`);
    }

    if (shop.vendorId !== vendorId) {
      throw new ForbiddenException('You do not own this shop');
    }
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
