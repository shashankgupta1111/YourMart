import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { OrderStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../../core/database/prisma.service';
import {
  FEATURE_FLAG_KEYS,
  FeatureFlagsService,
} from '../auth/feature-flags.service';
import { SubmitOrderReviewDto } from './dto';

export interface RatingDistribution {
  1: number;
  2: number;
  3: number;
  4: number;
  5: number;
}

export interface RatingSummary {
  averageRating: number;
  ratingCount: number;
  distribution: RatingDistribution;
}

function emptyDistribution(): RatingDistribution {
  return { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
}

function roundRating(value: number | null | undefined): Prisma.Decimal {
  if (!value || Number.isNaN(value)) {
    return new Prisma.Decimal('0.00');
  }
  return new Prisma.Decimal(value.toFixed(2));
}

function toDistribution(
  grouped: Array<{ rating: number; _count: { rating: number } }>,
): RatingDistribution {
  const dist = emptyDistribution();
  for (const row of grouped) {
    if (row.rating >= 1 && row.rating <= 5) {
      dist[row.rating as 1 | 2 | 3 | 4 | 5] = row._count.rating;
    }
  }
  return dist;
}

@Injectable()
export class ReviewsService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly featureFlagsService?: FeatureFlagsService,
  ) {}

  private async assertRatingsReviewsEnabled(): Promise<void> {
    if (!this.featureFlagsService) {
      return;
    }
    const enabled = await this.featureFlagsService.isEnabled(
      FEATURE_FLAG_KEYS.RATINGS_REVIEWS_ENABLED,
    );
    if (!enabled) {
      throw new ForbiddenException(
        'Ratings & Reviews is currently disabled by platform administrators.',
      );
    }
  }

  async submitOrderReview(
    orderId: string,
    userId: string,
    dto: SubmitOrderReviewDto,
  ) {
    await this.assertRatingsReviewsEnabled();
    const hasShop = Boolean(dto.shop);
    const hasItems = Boolean(dto.items && dto.items.length > 0);
    const hasRider = Boolean(dto.rider);

    if (!hasShop && !hasItems && !hasRider) {
      throw new BadRequestException(
        'Provide at least one rating (shop, items, or rider).',
      );
    }

    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: {
        items: true,
        delivery: {
          include: {
            assignments: {
              where: { status: 'ACCEPTED' },
              orderBy: { createdAt: 'desc' },
              take: 1,
            },
          },
        },
      },
    });

    if (!order) {
      throw new NotFoundException('Order not found.');
    }

    if (order.userId !== userId) {
      throw new ForbiddenException('You can only review your own orders.');
    }

    if (order.status !== OrderStatus.DELIVERED) {
      throw new BadRequestException(
        'Orders can only be reviewed after they have been delivered.',
      );
    }

    const orderItemMap = new Map(order.items.map((item) => [item.id, item]));
    if (dto.items) {
      for (const itemInput of dto.items) {
        if (!orderItemMap.has(itemInput.orderItemId)) {
          throw new BadRequestException(
            `Order item ${itemInput.orderItemId} does not belong to this order.`,
          );
        }
      }
    }

    const acceptedAssignment = order.delivery?.assignments[0] ?? null;
    if (dto.rider && (!order.delivery || !acceptedAssignment)) {
      throw new BadRequestException(
        'No delivery partner was assigned to this order.',
      );
    }

    return await this.prisma.$transaction(async (tx) => {
      let shopReview = null;
      if (dto.shop) {
        shopReview = await tx.review.upsert({
          where: { orderId: order.id },
          create: {
            orderId: order.id,
            userId,
            shopId: order.shopId,
            rating: dto.shop.rating,
            comment: dto.shop.comment?.trim() || null,
            photoUrls: dto.shop.photoUrls ?? [],
          },
          update: {
            rating: dto.shop.rating,
            comment: dto.shop.comment?.trim() || null,
            photoUrls: dto.shop.photoUrls ?? [],
          },
        });

        const shopAgg = await tx.review.aggregate({
          where: { shopId: order.shopId },
          _avg: { rating: true },
          _count: { rating: true },
        });

        await tx.shop.update({
          where: { id: order.shopId },
          data: {
            averageRating: roundRating(shopAgg._avg.rating),
            ratingCount: shopAgg._count.rating,
          },
        });
      }

      const itemReviews = [];
      if (dto.items && dto.items.length > 0) {
        const affectedShopProductIds = new Set<string>();

        for (const itemInput of dto.items) {
          const orderItem = orderItemMap.get(itemInput.orderItemId);
          if (!orderItem) {
            continue;
          }

          const saved = await tx.itemReview.upsert({
            where: { orderItemId: orderItem.id },
            create: {
              orderId: order.id,
              orderItemId: orderItem.id,
              userId,
              shopProductId: orderItem.shopProductId,
              rating: itemInput.rating,
              comment: itemInput.comment?.trim() || null,
            },
            update: {
              rating: itemInput.rating,
              comment: itemInput.comment?.trim() || null,
            },
          });

          itemReviews.push(saved);
          affectedShopProductIds.add(orderItem.shopProductId);
        }

        for (const shopProductId of affectedShopProductIds) {
          const itemAgg = await tx.itemReview.aggregate({
            where: { shopProductId },
            _avg: { rating: true },
            _count: { rating: true },
          });

          await tx.shopProduct.update({
            where: { id: shopProductId },
            data: {
              averageRating: roundRating(itemAgg._avg.rating),
              ratingCount: itemAgg._count.rating,
            },
          });
        }
      }

      let riderReview = null;
      if (dto.rider && order.delivery && acceptedAssignment) {
        const normalizedTags = Array.from(
          new Set(
            (dto.rider.tags ?? [])
              .map((tag) => tag.trim().toUpperCase())
              .filter((tag) => tag.length > 0),
          ),
        );

        riderReview = await tx.deliveryPartnerReview.upsert({
          where: { orderId: order.id },
          create: {
            orderId: order.id,
            deliveryId: order.delivery.id,
            userId,
            partnerId: acceptedAssignment.partnerId,
            rating: dto.rider.rating,
            tags: normalizedTags,
            comment: dto.rider.comment?.trim() || null,
          },
          update: {
            rating: dto.rider.rating,
            tags: normalizedTags,
            comment: dto.rider.comment?.trim() || null,
          },
        });

        const riderAgg = await tx.deliveryPartnerReview.aggregate({
          where: { partnerId: acceptedAssignment.partnerId },
          _avg: { rating: true },
          _count: { rating: true },
        });

        await tx.deliveryPartner.update({
          where: { id: acceptedAssignment.partnerId },
          data: {
            averageRating: roundRating(riderAgg._avg.rating),
            ratingCount: riderAgg._count.rating,
          },
        });
      }

      return {
        orderId: order.id,
        shopReview,
        itemReviews,
        riderReview,
      };
    });
  }

  async getOrderReview(orderId: string, userId: string) {
    await this.assertRatingsReviewsEnabled();
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: {
        review: true,
        itemReviews: true,
        deliveryPartnerReview: true,
        delivery: {
          include: {
            assignments: {
              where: { status: 'ACCEPTED' },
              orderBy: { createdAt: 'desc' },
              take: 1,
              include: {
                partner: {
                  include: {
                    user: { select: { name: true } },
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!order) {
      throw new NotFoundException('Order not found.');
    }

    if (order.userId !== userId) {
      throw new ForbiddenException('You can only view reviews for your own orders.');
    }

    const acceptedAssignment = order.delivery?.assignments[0] ?? null;

    return {
      orderId: order.id,
      canReview: order.status === OrderStatus.DELIVERED,
      canRateRider:
        order.status === OrderStatus.DELIVERED && Boolean(acceptedAssignment),
      riderName: acceptedAssignment?.partner.user.name ?? null,
      shopReview: order.review,
      itemReviews: order.itemReviews,
      riderReview: order.deliveryPartnerReview,
    };
  }

  async listShopReviews(shopId: string, page = 1, limit = 20) {
    await this.assertRatingsReviewsEnabled();
    const safePage = Math.max(1, Math.floor(page));
    const safeLimit = Math.min(50, Math.max(1, Math.floor(limit)));
    const skip = (safePage - 1) * safeLimit;

    const shop = await this.prisma.shop.findUnique({
      where: { id: shopId },
      select: { id: true, averageRating: true, ratingCount: true },
    });

    if (!shop) {
      throw new NotFoundException('Shop not found.');
    }

    const [items, total, grouped] = await Promise.all([
      this.prisma.review.findMany({
        where: { shopId },
        include: {
          user: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: safeLimit,
      }),
      this.prisma.review.count({ where: { shopId } }),
      this.prisma.review.groupBy({
        by: ['rating'],
        where: { shopId },
        _count: { rating: true },
      }),
    ]);

    const summary: RatingSummary = {
      averageRating: Number(shop.averageRating),
      ratingCount: shop.ratingCount,
      distribution: toDistribution(grouped),
    };

    return {
      summary,
      items: items.map((item) => ({
        id: item.id,
        orderId: item.orderId,
        rating: item.rating,
        comment: item.comment,
        photoUrls: item.photoUrls,
        vendorReply: item.vendorReply,
        vendorRepliedAt: item.vendorRepliedAt,
        createdAt: item.createdAt,
        customerName: item.user.name || 'Customer',
      })),
      meta: {
        page: safePage,
        limit: safeLimit,
        total,
        totalPages: Math.max(1, Math.ceil(total / safeLimit)),
      },
    };
  }

  async listProductReviews(shopProductId: string, page = 1, limit = 20) {
    await this.assertRatingsReviewsEnabled();
    const safePage = Math.max(1, Math.floor(page));
    const safeLimit = Math.min(50, Math.max(1, Math.floor(limit)));
    const skip = (safePage - 1) * safeLimit;

    const shopProduct = await this.prisma.shopProduct.findUnique({
      where: { id: shopProductId },
      select: { id: true, averageRating: true, ratingCount: true },
    });

    if (!shopProduct) {
      throw new NotFoundException('Shop product not found.');
    }

    const [items, total, grouped] = await Promise.all([
      this.prisma.itemReview.findMany({
        where: { shopProductId },
        include: {
          user: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: safeLimit,
      }),
      this.prisma.itemReview.count({ where: { shopProductId } }),
      this.prisma.itemReview.groupBy({
        by: ['rating'],
        where: { shopProductId },
        _count: { rating: true },
      }),
    ]);

    const summary: RatingSummary = {
      averageRating: Number(shopProduct.averageRating),
      ratingCount: shopProduct.ratingCount,
      distribution: toDistribution(grouped),
    };

    return {
      summary,
      items: items.map((item) => ({
        id: item.id,
        orderId: item.orderId,
        rating: item.rating,
        comment: item.comment,
        createdAt: item.createdAt,
        customerName: item.user.name || 'Customer',
      })),
      meta: {
        page: safePage,
        limit: safeLimit,
        total,
        totalPages: Math.max(1, Math.ceil(total / safeLimit)),
      },
    };
  }

  async listVendorReviews(
    vendorId: string,
    options: {
      shopId?: string;
      rating?: number;
      replied?: boolean;
      page?: number;
      limit?: number;
    },
  ) {
    await this.assertRatingsReviewsEnabled();
    const safePage = Math.max(1, Math.floor(options.page ?? 1));
    const safeLimit = Math.min(50, Math.max(1, Math.floor(options.limit ?? 20)));
    const skip = (safePage - 1) * safeLimit;

    const vendorShops = await this.prisma.shop.findMany({
      where: { vendorId },
      select: { id: true, name: true, averageRating: true, ratingCount: true },
    });

    const shopIds = vendorShops.map((s) => s.id);
    if (options.shopId && !shopIds.includes(options.shopId)) {
      throw new ForbiddenException('You do not own this shop.');
    }

    const targetShopIds = options.shopId ? [options.shopId] : shopIds;
    if (targetShopIds.length === 0) {
      return {
        summary: {
          averageRating: 0,
          ratingCount: 0,
          distribution: emptyDistribution(),
        },
        items: [],
        meta: { page: safePage, limit: safeLimit, total: 0, totalPages: 1 },
      };
    }

    const where: Prisma.ReviewWhereInput = {
      shopId: { in: targetShopIds },
      ...(options.rating ? { rating: options.rating } : {}),
      ...(options.replied === true
        ? { vendorReply: { not: null } }
        : options.replied === false
          ? { vendorReply: null }
          : {}),
    };

    const [items, total, grouped, aggregate] = await Promise.all([
      this.prisma.review.findMany({
        where,
        include: {
          user: { select: { id: true, name: true } },
          shop: { select: { id: true, name: true } },
          order: { select: { id: true, orderNumber: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: safeLimit,
      }),
      this.prisma.review.count({ where }),
      this.prisma.review.groupBy({
        by: ['rating'],
        where: { shopId: { in: targetShopIds } },
        _count: { rating: true },
      }),
      this.prisma.review.aggregate({
        where: { shopId: { in: targetShopIds } },
        _avg: { rating: true },
        _count: { rating: true },
      }),
    ]);

    return {
      summary: {
        averageRating: Number(roundRating(aggregate._avg.rating)),
        ratingCount: aggregate._count.rating,
        distribution: toDistribution(grouped),
      },
      items: items.map((item) => ({
        id: item.id,
        orderId: item.orderId,
        orderNumber: item.order?.orderNumber ?? null,
        shopId: item.shop.id,
        shopName: item.shop.name,
        rating: item.rating,
        comment: item.comment,
        photoUrls: item.photoUrls,
        vendorReply: item.vendorReply,
        vendorRepliedAt: item.vendorRepliedAt,
        createdAt: item.createdAt,
        customerName: item.user.name || 'Customer',
      })),
      meta: {
        page: safePage,
        limit: safeLimit,
        total,
        totalPages: Math.max(1, Math.ceil(total / safeLimit)),
      },
    };
  }

  async replyToShopReview(vendorId: string, reviewId: string, reply: string) {
    await this.assertRatingsReviewsEnabled();
    const review = await this.prisma.review.findUnique({
      where: { id: reviewId },
      include: {
        shop: { select: { id: true, vendorId: true } },
      },
    });

    if (!review) {
      throw new NotFoundException('Review not found.');
    }

    if (review.shop.vendorId !== vendorId) {
      throw new ForbiddenException(
        'You can only reply to reviews for your own shops.',
      );
    }

    return await this.prisma.review.update({
      where: { id: reviewId },
      data: {
        vendorReply: reply.trim(),
        vendorRepliedAt: new Date(),
      },
    });
  }

  async listDeliveryPartnerReviews(userId: string, page = 1, limit = 20) {
    await this.assertRatingsReviewsEnabled();
    const safePage = Math.max(1, Math.floor(page));
    const safeLimit = Math.min(50, Math.max(1, Math.floor(limit)));
    const skip = (safePage - 1) * safeLimit;

    const partner = await this.prisma.deliveryPartner.findUnique({
      where: { userId },
      select: { id: true, averageRating: true, ratingCount: true },
    });

    if (!partner) {
      return {
        summary: {
          averageRating: 0,
          ratingCount: 0,
          distribution: emptyDistribution(),
          topTags: [] as Array<{ tag: string; count: number }>,
        },
        items: [],
        meta: { page: safePage, limit: safeLimit, total: 0, totalPages: 1 },
      };
    }

    const [items, total, grouped, allTagRows] = await Promise.all([
      this.prisma.deliveryPartnerReview.findMany({
        where: { partnerId: partner.id },
        include: {
          user: { select: { id: true, name: true } },
          order: { select: { id: true, orderNumber: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: safeLimit,
      }),
      this.prisma.deliveryPartnerReview.count({
        where: { partnerId: partner.id },
      }),
      this.prisma.deliveryPartnerReview.groupBy({
        by: ['rating'],
        where: { partnerId: partner.id },
        _count: { rating: true },
      }),
      this.prisma.deliveryPartnerReview.findMany({
        where: { partnerId: partner.id },
        select: { tags: true },
        take: 200,
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const tagCounts = new Map<string, number>();
    for (const row of allTagRows) {
      for (const tag of row.tags) {
        tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
      }
    }

    const topTags = Array.from(tagCounts.entries())
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);

    return {
      summary: {
        averageRating: Number(partner.averageRating),
        ratingCount: partner.ratingCount,
        distribution: toDistribution(grouped),
        topTags,
      },
      items: items.map((item) => ({
        id: item.id,
        orderId: item.orderId,
        orderNumber: item.order.orderNumber,
        rating: item.rating,
        tags: item.tags,
        comment: item.comment,
        createdAt: item.createdAt,
        customerName: item.user.name || 'Customer',
      })),
      meta: {
        page: safePage,
        limit: safeLimit,
        total,
        totalPages: Math.max(1, Math.ceil(total / safeLimit)),
      },
    };
  }
}
