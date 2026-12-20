import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { OrderStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../../core/database/prisma.service';
import {
  FEATURE_FLAG_KEYS,
  FeatureFlagsService,
} from '../auth/feature-flags.service';
import { ReviewsService } from './reviews.service';

describe('ReviewsService', () => {
  let service: ReviewsService;
  let prisma: {
    order: { findUnique: jest.Mock };
    review: {
      upsert: jest.Mock;
      aggregate: jest.Mock;
      findUnique: jest.Mock;
      update: jest.Mock;
      findMany: jest.Mock;
      count: jest.Mock;
      groupBy: jest.Mock;
    };
    itemReview: {
      upsert: jest.Mock;
      aggregate: jest.Mock;
    };
    deliveryPartnerReview: {
      upsert: jest.Mock;
      aggregate: jest.Mock;
    };
    shop: { update: jest.Mock; findUnique: jest.Mock; findMany: jest.Mock };
    shopProduct: { update: jest.Mock; findUnique: jest.Mock };
    deliveryPartner: { update: jest.Mock; findUnique: jest.Mock };
    $transaction: jest.Mock;
  };

  beforeEach(() => {
    prisma = {
      order: { findUnique: jest.fn() },
      review: {
        upsert: jest.fn(),
        aggregate: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
        findMany: jest.fn(),
        count: jest.fn(),
        groupBy: jest.fn(),
      },
      itemReview: {
        upsert: jest.fn(),
        aggregate: jest.fn(),
      },
      deliveryPartnerReview: {
        upsert: jest.fn(),
        aggregate: jest.fn(),
      },
      shop: { update: jest.fn(), findUnique: jest.fn(), findMany: jest.fn() },
      shopProduct: { update: jest.fn(), findUnique: jest.fn() },
      deliveryPartner: { update: jest.fn(), findUnique: jest.fn() },
      $transaction: jest.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
        cb(prisma),
      ),
    };

    service = new ReviewsService(prisma as unknown as PrismaService);
  });

  describe('submitOrderReview', () => {
    it('rejects empty review payload', async () => {
      await expect(
        service.submitOrderReview('order-1', 'user-1', {}),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects when order does not exist', async () => {
      prisma.order.findUnique.mockResolvedValue(null);

      await expect(
        service.submitOrderReview('order-missing', 'user-1', {
          shop: { rating: 5 },
        }),
      ).rejects.toThrow(NotFoundException);
    });

    it('rejects when order belongs to another customer', async () => {
      prisma.order.findUnique.mockResolvedValue({
        id: 'order-1',
        userId: 'other-user',
        shopId: 'shop-1',
        status: OrderStatus.DELIVERED,
        items: [],
        delivery: null,
      });

      await expect(
        service.submitOrderReview('order-1', 'user-1', {
          shop: { rating: 5 },
        }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('rejects when order is not yet delivered', async () => {
      prisma.order.findUnique.mockResolvedValue({
        id: 'order-1',
        userId: 'user-1',
        shopId: 'shop-1',
        status: OrderStatus.PREPARING,
        items: [],
        delivery: null,
      });

      await expect(
        service.submitOrderReview('order-1', 'user-1', {
          shop: { rating: 5 },
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects rider review when no delivery partner was assigned', async () => {
      prisma.order.findUnique.mockResolvedValue({
        id: 'order-1',
        userId: 'user-1',
        shopId: 'shop-1',
        status: OrderStatus.DELIVERED,
        items: [],
        delivery: { id: 'del-1', assignments: [] },
      });

      await expect(
        service.submitOrderReview('order-1', 'user-1', {
          rider: { rating: 5, tags: ['ON_TIME'] },
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('saves shop, item, and rider ratings atomically and updates all aggregates', async () => {
      prisma.order.findUnique.mockResolvedValue({
        id: 'order-1',
        userId: 'user-1',
        shopId: 'shop-1',
        status: OrderStatus.DELIVERED,
        items: [
          {
            id: 'oi-1',
            shopProductId: 'sp-1',
            productName: 'Organic Apples',
          },
        ],
        delivery: {
          id: 'del-1',
          assignments: [{ id: 'asgn-1', partnerId: 'partner-1', status: 'ACCEPTED' }],
        },
      });

      prisma.review.upsert.mockResolvedValue({ id: 'rev-1', rating: 5 });
      prisma.review.aggregate.mockResolvedValue({
        _avg: { rating: 4.5 },
        _count: { rating: 2 },
      });
      prisma.itemReview.upsert.mockResolvedValue({ id: 'irev-1', rating: 4 });
      prisma.itemReview.aggregate.mockResolvedValue({
        _avg: { rating: 4.0 },
        _count: { rating: 1 },
      });
      prisma.deliveryPartnerReview.upsert.mockResolvedValue({
        id: 'drev-1',
        rating: 5,
        tags: ['ON_TIME', 'POLITE'],
      });
      prisma.deliveryPartnerReview.aggregate.mockResolvedValue({
        _avg: { rating: 4.8 },
        _count: { rating: 5 },
      });

      const result = await service.submitOrderReview('order-1', 'user-1', {
        shop: { rating: 5, comment: 'Great packing!' },
        items: [{ orderItemId: 'oi-1', rating: 4, comment: 'Fresh apples' }],
        rider: { rating: 5, tags: ['on_time', 'Polite', 'ON_TIME'] },
      });

      expect(result.shopReview).toEqual({ id: 'rev-1', rating: 5 });
      expect(result.itemReviews).toHaveLength(1);
      expect(result.riderReview).toEqual({
        id: 'drev-1',
        rating: 5,
        tags: ['ON_TIME', 'POLITE'],
      });

      expect(prisma.shop.update).toHaveBeenCalledWith({
        where: { id: 'shop-1' },
        data: {
          averageRating: new Prisma.Decimal('4.50'),
          ratingCount: 2,
        },
      });
      expect(prisma.shopProduct.update).toHaveBeenCalledWith({
        where: { id: 'sp-1' },
        data: {
          averageRating: new Prisma.Decimal('4.00'),
          ratingCount: 1,
        },
      });
      expect(prisma.deliveryPartner.update).toHaveBeenCalledWith({
        where: { id: 'partner-1' },
        data: {
          averageRating: new Prisma.Decimal('4.80'),
          ratingCount: 5,
        },
      });
    });
  });

  describe('replyToShopReview', () => {
    it('blocks replying to a review belonging to another vendor', async () => {
      prisma.review.findUnique.mockResolvedValue({
        id: 'rev-1',
        shop: { id: 'shop-1', vendorId: 'vendor-other' },
      });

      await expect(
        service.replyToShopReview('vendor-1', 'rev-1', 'Thanks!'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('saves vendor reply when vendor owns the shop', async () => {
      prisma.review.findUnique.mockResolvedValue({
        id: 'rev-1',
        shop: { id: 'shop-1', vendorId: 'vendor-1' },
      });
      prisma.review.update.mockResolvedValue({
        id: 'rev-1',
        vendorReply: 'Thank you!',
      });

      const updated = await service.replyToShopReview(
        'vendor-1',
        'rev-1',
        '  Thank you!  ',
      );

      expect(updated.vendorReply).toBe('Thank you!');
      expect(prisma.review.update).toHaveBeenCalledWith({
        where: { id: 'rev-1' },
        data: {
          vendorReply: 'Thank you!',
          vendorRepliedAt: expect.any(Date),
        },
      });
    });
  });

  describe('feature flag toggle', () => {
    it('blocks review operations when ratings_reviews_enabled is false', async () => {
      const mockFlags = {
        isEnabled: jest.fn().mockResolvedValue(false),
      } as unknown as FeatureFlagsService;
      const gatedService = new ReviewsService(
        prisma as unknown as PrismaService,
        mockFlags,
      );

      await expect(
        gatedService.submitOrderReview('order-1', 'user-1', {
          shop: { rating: 5 },
        }),
      ).rejects.toThrow(ForbiddenException);

      await expect(gatedService.listShopReviews('shop-1')).rejects.toThrow(
        ForbiddenException,
      );

      expect(mockFlags.isEnabled).toHaveBeenCalledWith(
        FEATURE_FLAG_KEYS.RATINGS_REVIEWS_ENABLED,
      );
    });
  });
});
