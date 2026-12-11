import * as crypto from 'crypto';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { UserRole } from '@yourmart/shared-types';
import { PrismaService } from '../../../core/database/prisma.service';
import { QUEUE_NAMES, QueueService } from '../../../core/queues/queue.service';
import { FcmService } from '../fcm.service';
import { NotificationsService } from '../notifications.service';

describe('NotificationsService & FcmService', () => {
  let mockPrisma: {
    notification: {
      create: jest.Mock;
      count: jest.Mock;
      findMany: jest.Mock;
      findUnique: jest.Mock;
      update: jest.Mock;
      updateMany: jest.Mock;
    };
    deviceToken: {
      findMany: jest.Mock;
      updateMany: jest.Mock;
    };
  };
  let fcmService: FcmService;
  let queueService: QueueService;
  let notificationsService: NotificationsService;

  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env = { ...originalEnv };
    delete process.env.FIREBASE_PROJECT_ID;
    delete process.env.FIREBASE_CLIENT_EMAIL;
    delete process.env.FIREBASE_PRIVATE_KEY;

    mockPrisma = {
      notification: {
        create: jest.fn(({ data }: { data: Record<string, unknown> }) =>
          Promise.resolve({
            id: 'notif-uuid-1',
            isRead: false,
            readAt: null,
            createdAt: new Date(),
            ...data,
          }),
        ),
        count: jest.fn(),
        findMany: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
      deviceToken: {
        findMany: jest.fn().mockResolvedValue([]),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
    };

    fcmService = new FcmService(mockPrisma as unknown as PrismaService);
    queueService = new QueueService(undefined);
    notificationsService = new NotificationsService(
      mockPrisma as unknown as PrismaService,
      fcmService,
      queueService,
    );
    notificationsService.onModuleInit();
  });

  afterEach(() => {
    queueService.onModuleDestroy();
    process.env = { ...originalEnv };
    jest.restoreAllMocks();
  });

  describe('FcmService', () => {
    it('runs as a clean dev stub when Firebase credentials are not configured outside production', async () => {
      process.env.NODE_ENV = 'development';
      const result = await fcmService.sendToToken({
        token: 'fcm-dev-token-123456',
        title: 'Order confirmed',
        body: 'Your order is confirmed',
      });

      expect(result.success).toBe(true);
      expect(result.stubbed).toBe(true);
    });

    it('signs RS256 OAuth2 JWT, sends FCM HTTP v1 message, and deactivates UNREGISTERED tokens', async () => {
      const { privateKey } = crypto.generateKeyPairSync('rsa', {
        modulusLength: 2048,
        privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
        publicKeyEncoding: { type: 'spki', format: 'pem' },
      });

      process.env.FIREBASE_PROJECT_ID = 'yourmart-prod';
      process.env.FIREBASE_CLIENT_EMAIL = 'fcm@yourmart-prod.iam.gserviceaccount.com';
      process.env.FIREBASE_PRIVATE_KEY = privateKey;

      const fetchSpy = jest
        .spyOn(global, 'fetch')
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          json: async () => ({
            access_token: 'ya29.mock-google-token',
            expires_in: 3600,
          }),
        } as unknown as Response)
        .mockResolvedValueOnce({
          ok: false,
          status: 404,
          statusText: 'Not Found',
          text: async () =>
            JSON.stringify({
              error: {
                code: 404,
                status: 'NOT_FOUND',
                message: 'Requested entity was not found.',
                details: [{ errorCode: 'UNREGISTERED' }],
              },
            }),
        } as unknown as Response);

      const res = await fcmService.sendToToken({
        token: 'stale-device-token-xyz',
        title: 'Order Delivered',
        body: 'Enjoy your groceries!',
        data: { orderId: 'order-99' },
      });

      expect(fetchSpy).toHaveBeenCalledTimes(2);
      expect(res.success).toBe(false);
      expect(res.tokenInvalid).toBe(true);
      expect(res.errorCode).toBe('UNREGISTERED');
      expect(mockPrisma.deviceToken.updateMany).toHaveBeenCalledWith({
        where: { deviceToken: 'stale-device-token-xyz' },
        data: { isActive: false },
      });
    });
  });

  describe('NotificationsService', () => {
    it('persists Notification and enqueues async push job targeting (userId, accountType) active tokens', async () => {
      mockPrisma.deviceToken.findMany.mockResolvedValue([
        { id: 'dt-1', deviceToken: 'token-customer-1' },
      ]);
      const sendSpy = jest.spyOn(fcmService, 'sendToToken').mockResolvedValue({
        success: true,
        stubbed: true,
      });

      const created = await notificationsService.createAndSend({
        userId: 'user-1',
        accountType: UserRole.CUSTOMER,
        title: 'Order Placed',
        body: 'Order #YM-1 has been placed',
        type: 'ORDER_CREATED',
        data: { orderId: 'order-1' },
      });

      expect(created.id).toBe('notif-uuid-1');
      expect(mockPrisma.notification.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            userId: 'user-1',
            accountType: UserRole.CUSTOMER,
            type: 'ORDER_CREATED',
          }),
        }),
      );

      // Process queued push job
      const processed = await queueService.processDueJobs(
        QUEUE_NAMES.NOTIFICATIONS,
        Date.now() + 1_000,
      );
      expect(processed).toBe(1);
      expect(mockPrisma.deviceToken.findMany).toHaveBeenCalledWith({
        where: {
          userId: 'user-1',
          accountType: UserRole.CUSTOMER,
          isActive: true,
        },
        select: { id: true, deviceToken: true },
      });
      expect(sendSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          token: 'token-customer-1',
          title: 'Order Placed',
        }),
      );
    });

    it('enforces ownership on markAsRead and isolates by accountType', async () => {
      mockPrisma.notification.findUnique.mockResolvedValueOnce(null);
      await expect(
        notificationsService.markAsRead('missing-id', 'user-1', UserRole.CUSTOMER),
      ).rejects.toThrow(NotFoundException);

      // Owned by same userId but different accountType (VENDOR vs CUSTOMER) -> Forbidden
      mockPrisma.notification.findUnique.mockResolvedValueOnce({
        id: 'notif-vendor-1',
        userId: 'user-1',
        accountType: UserRole.VENDOR,
        isRead: false,
      });
      await expect(
        notificationsService.markAsRead('notif-vendor-1', 'user-1', UserRole.CUSTOMER),
      ).rejects.toThrow(ForbiddenException);

      // Matching userId and accountType -> succeeds
      mockPrisma.notification.findUnique.mockResolvedValueOnce({
        id: 'notif-cust-1',
        userId: 'user-1',
        accountType: UserRole.CUSTOMER,
        isRead: false,
      });
      mockPrisma.notification.update.mockResolvedValueOnce({
        id: 'notif-cust-1',
        userId: 'user-1',
        accountType: UserRole.CUSTOMER,
        isRead: true,
        readAt: new Date(),
      });

      const updated = await notificationsService.markAsRead(
        'notif-cust-1',
        'user-1',
        UserRole.CUSTOMER,
      );
      expect(updated.isRead).toBe(true);
    });

    it('returns unread count and marks all unread notifications as read', async () => {
      mockPrisma.notification.count.mockResolvedValue(4);
      const countRes = await notificationsService.getUnreadCount(
        'user-1',
        UserRole.VENDOR,
      );
      expect(countRes).toEqual({ unreadCount: 4 });

      mockPrisma.notification.updateMany.mockResolvedValue({ count: 4 });
      const readAllRes = await notificationsService.markAllAsRead(
        'user-1',
        UserRole.VENDOR,
      );
      expect(readAllRes).toEqual({ updatedCount: 4 });
    });
  });
});
