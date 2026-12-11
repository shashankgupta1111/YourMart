import { OrderStatus, PaymentStatus, UserRole } from '@yourmart/shared-types';
import { QUEUE_NAMES, QueueService } from '../queue.service';
import { StockReservationProcessor } from '../stock-reservation.processor';
import { PrismaService } from '../../database/prisma.service';
import { InventoryService } from '../../../modules/inventory/inventory.service';
import { RealtimeService } from '../../../modules/realtime/realtime.service';
import { NotificationsService } from '../../../modules/notifications/notifications.service';
import { RedisService } from '../../redis/redis.service';

describe('QueueService & StockReservationProcessor', () => {
  describe('QueueService (in-memory fallback)', () => {
    let queueService: QueueService;

    beforeEach(() => {
      queueService = new QueueService(undefined);
    });

    afterEach(() => {
      queueService.onModuleDestroy();
    });

    it('delays job execution until runAt timestamp is reached', async () => {
      const processed: string[] = [];
      queueService.registerProcessor<{ orderId: string }>(
        QUEUE_NAMES.STOCK_RESERVATIONS,
        async (job) => {
          processed.push(job.payload.orderId);
        },
      );

      const job = await queueService.enqueue(
        QUEUE_NAMES.STOCK_RESERVATIONS,
        'expire-order-1',
        { orderId: 'order-1' },
        { delayMs: 15 * 60_000 },
      );

      // Before expiry: should not execute
      const ranEarly = await queueService.processDueJobs(
        QUEUE_NAMES.STOCK_RESERVATIONS,
        job.runAt - 1_000,
      );
      expect(ranEarly).toBe(0);
      expect(processed).toEqual([]);
      expect(await queueService.getPendingCount(QUEUE_NAMES.STOCK_RESERVATIONS)).toBe(1);

      // At/after expiry: executes once
      const ranDue = await queueService.processDueJobs(
        QUEUE_NAMES.STOCK_RESERVATIONS,
        job.runAt + 1,
      );
      expect(ranDue).toBe(1);
      expect(processed).toEqual(['order-1']);
      expect(await queueService.getPendingCount(QUEUE_NAMES.STOCK_RESERVATIONS)).toBe(0);
    });

    it('removes a scheduled job before it fires', async () => {
      const handler = jest.fn().mockResolvedValue(undefined);
      queueService.registerProcessor(QUEUE_NAMES.STOCK_RESERVATIONS, handler);

      const job = await queueService.enqueue(
        QUEUE_NAMES.STOCK_RESERVATIONS,
        'expire-order-paid',
        { orderId: 'order-paid' },
        { delayMs: 60_000 },
      );

      const removed = await queueService.removeJob(
        QUEUE_NAMES.STOCK_RESERVATIONS,
        'expire-order-paid',
      );
      expect(removed).toBe(true);
      expect(await queueService.getJob(QUEUE_NAMES.STOCK_RESERVATIONS, 'expire-order-paid')).toBeNull();

      await queueService.processDueJobs(
        QUEUE_NAMES.STOCK_RESERVATIONS,
        job.runAt + 10_000,
      );
      expect(handler).not.toHaveBeenCalled();
    });

    it('retries failed jobs with exponential backoff and moves to DLQ after maxAttempts', async () => {
      const handler = jest.fn().mockRejectedValue(new Error('Transient failure'));
      queueService.registerProcessor(QUEUE_NAMES.NOTIFICATIONS, handler);

      const job = await queueService.enqueue(
        QUEUE_NAMES.NOTIFICATIONS,
        'push-1',
        { id: '1' },
        { delayMs: 0, maxAttempts: 3, backoffMs: 1_000 },
      );

      // Attempt 1 fails -> scheduled for +1000ms
      await queueService.processDueJobs(QUEUE_NAMES.NOTIFICATIONS, job.runAt);
      expect(handler).toHaveBeenCalledTimes(1);
      const after1 = await queueService.getJob(QUEUE_NAMES.NOTIFICATIONS, 'push-1');
      expect(after1?.attempts).toBe(1);
      expect(after1?.runAt).toBe(job.runAt + 1_000);

      // Attempt 2 fails -> scheduled for +2000ms
      await queueService.processDueJobs(QUEUE_NAMES.NOTIFICATIONS, job.runAt + 1_000);
      expect(handler).toHaveBeenCalledTimes(2);
      const after2 = await queueService.getJob(QUEUE_NAMES.NOTIFICATIONS, 'push-1');
      expect(after2?.attempts).toBe(2);
      expect(after2?.runAt).toBe(job.runAt + 1_000 + 2_000);

      // Attempt 3 fails -> moved to DLQ
      await queueService.processDueJobs(QUEUE_NAMES.NOTIFICATIONS, job.runAt + 3_000);
      expect(handler).toHaveBeenCalledTimes(3);
      expect(await queueService.getJob(QUEUE_NAMES.NOTIFICATIONS, 'push-1')).toBeNull();

      const dlq = await queueService.getDeadLetterJobs(QUEUE_NAMES.NOTIFICATIONS);
      expect(dlq).toHaveLength(1);
      expect(dlq[0]?.id).toBe('push-1');
      expect(dlq[0]?.lastError).toBe('Transient failure');
    });
  });

  describe('QueueService (Redis sorted-set path)', () => {
    it('uses Redis ZADD / HSET on enqueue and ZREM / HDEL on removeJob when Redis is ready', async () => {
      const multiChain = {
        hset: jest.fn().mockReturnThis(),
        zadd: jest.fn().mockReturnThis(),
        zrem: jest.fn().mockReturnThis(),
        hdel: jest.fn().mockReturnThis(),
        exec: jest.fn().mockResolvedValue([
          [null, 1],
          [null, 1],
        ]),
      };
      const mockRedisClient = {
        status: 'ready',
        multi: jest.fn(() => multiChain),
      };
      const mockRedisService = {
        getClient: jest.fn(() => mockRedisClient),
      } as unknown as RedisService;

      const queueService = new QueueService(mockRedisService);
      await queueService.enqueue(
        QUEUE_NAMES.STOCK_RESERVATIONS,
        'expire-order-r1',
        { orderId: 'r1' },
        { delayMs: 900_000 },
      );

      expect(multiChain.hset).toHaveBeenCalledWith(
        'ym:queue:stock-reservations:jobs',
        'expire-order-r1',
        expect.any(String),
      );
      expect(multiChain.zadd).toHaveBeenCalledWith(
        'ym:queue:stock-reservations:delayed',
        expect.any(Number),
        'expire-order-r1',
      );

      const removed = await queueService.removeJob(
        QUEUE_NAMES.STOCK_RESERVATIONS,
        'expire-order-r1',
      );
      expect(removed).toBe(true);
      expect(multiChain.zrem).toHaveBeenCalledWith(
        'ym:queue:stock-reservations:delayed',
        'expire-order-r1',
      );
    });
  });

  describe('StockReservationProcessor', () => {
    let processor: StockReservationProcessor;
    let queueService: QueueService;
    let mockPrisma: {
      order: { findUnique: jest.Mock; updateMany: jest.Mock };
      orderStatusHistory: { create: jest.Mock };
      $transaction: jest.Mock;
    };
    let mockInventoryService: { releaseStockBatch: jest.Mock };
    let mockRealtimeService: { emitOrderStatusChanged: jest.Mock };
    let mockNotificationsService: { createAndSend: jest.Mock };

    beforeEach(() => {
      mockPrisma = {
        order: {
          findUnique: jest.fn(),
          updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        },
        orderStatusHistory: {
          create: jest.fn().mockResolvedValue({ id: 'hist-1' }),
        },
        $transaction: jest.fn((cb: (tx: unknown) => Promise<unknown>) =>
          cb(mockPrisma),
        ),
      };
      mockInventoryService = {
        releaseStockBatch: jest.fn().mockResolvedValue(true),
      };
      mockRealtimeService = {
        emitOrderStatusChanged: jest.fn().mockResolvedValue(undefined),
      };
      mockNotificationsService = {
        createAndSend: jest.fn().mockResolvedValue({ id: 'notif-1' }),
      };

      queueService = new QueueService(undefined);
      processor = new StockReservationProcessor(
        mockPrisma as unknown as PrismaService,
        mockInventoryService as unknown as InventoryService,
        queueService,
        mockRealtimeService as unknown as RealtimeService,
        mockNotificationsService as unknown as NotificationsService,
      );
      processor.onModuleInit();
    });

    it('releases stock, cancels unpaid uncommitted PENDING order, and emits events', async () => {
      mockPrisma.order.findUnique.mockResolvedValue({
        id: 'order-1',
        orderNumber: 'YM-2026-0101',
        userId: 'cust-1',
        shopId: 'shop-1',
        status: OrderStatus.PENDING,
        paymentStatus: PaymentStatus.PENDING,
        inventoryCommittedAt: null,
        items: [{ shopProductId: 'sp-1', quantity: 3 }],
        shop: { vendor: { userId: 'vend-user-1' } },
      });

      const result = await processor.handleExpiryJob({
        id: 'expire-order-order-1',
        queue: QUEUE_NAMES.STOCK_RESERVATIONS,
        payload: { orderId: 'order-1' },
        runAt: Date.now(),
        createdAt: Date.now(),
        attempts: 1,
        maxAttempts: 3,
        backoffMs: 2000,
      });

      expect(result).toEqual({
        orderId: 'order-1',
        released: true,
        reason: 'EXPIRED_AND_RELEASED',
      });
      expect(mockPrisma.order.updateMany).toHaveBeenCalledWith({
        where: {
          id: 'order-1',
          status: OrderStatus.PENDING,
          paymentStatus: { not: PaymentStatus.COMPLETED },
          inventoryCommittedAt: null,
        },
        data: { status: OrderStatus.CANCELLED },
      });
      expect(mockInventoryService.releaseStockBatch).toHaveBeenCalledWith(
        [{ shopProductId: 'sp-1', quantity: 3 }],
        mockPrisma,
      );
      expect(mockPrisma.orderStatusHistory.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            orderId: 'order-1',
            status: OrderStatus.CANCELLED,
            actor: 'SYSTEM',
          }),
        }),
      );
      expect(mockRealtimeService.emitOrderStatusChanged).toHaveBeenCalledWith(
        expect.objectContaining({
          orderId: 'order-1',
          status: OrderStatus.CANCELLED,
        }),
      );
      expect(mockNotificationsService.createAndSend).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 'cust-1',
          accountType: UserRole.CUSTOMER,
          type: 'ORDER_RESERVATION_EXPIRED',
        }),
      );
    });

    it('NEVER releases stock for an already paid order', async () => {
      mockPrisma.order.findUnique.mockResolvedValue({
        id: 'order-paid',
        orderNumber: 'YM-2026-0102',
        userId: 'cust-1',
        shopId: 'shop-1',
        status: OrderStatus.PENDING,
        paymentStatus: PaymentStatus.COMPLETED,
        inventoryCommittedAt: null,
        items: [{ shopProductId: 'sp-1', quantity: 2 }],
      });

      const result = await processor.handleExpiryJob({
        id: 'expire-order-order-paid',
        queue: QUEUE_NAMES.STOCK_RESERVATIONS,
        payload: { orderId: 'order-paid' },
        runAt: Date.now(),
        createdAt: Date.now(),
        attempts: 1,
        maxAttempts: 3,
        backoffMs: 2000,
      });

      expect(result.released).toBe(false);
      expect(result.reason).toBe('ORDER_ALREADY_PAID');
      expect(mockInventoryService.releaseStockBatch).not.toHaveBeenCalled();
      expect(mockPrisma.order.updateMany).not.toHaveBeenCalled();
    });

    it('NEVER releases stock for an order whose inventory was already committed', async () => {
      mockPrisma.order.findUnique.mockResolvedValue({
        id: 'order-committed',
        orderNumber: 'YM-2026-0103',
        userId: 'cust-1',
        shopId: 'shop-1',
        status: OrderStatus.PENDING,
        paymentStatus: PaymentStatus.PENDING,
        inventoryCommittedAt: new Date(),
        items: [{ shopProductId: 'sp-1', quantity: 2 }],
      });

      const result = await processor.handleExpiryJob({
        id: 'expire-order-order-committed',
        queue: QUEUE_NAMES.STOCK_RESERVATIONS,
        payload: { orderId: 'order-committed' },
        runAt: Date.now(),
        createdAt: Date.now(),
        attempts: 1,
        maxAttempts: 3,
        backoffMs: 2000,
      });

      expect(result.released).toBe(false);
      expect(result.reason).toBe('INVENTORY_ALREADY_COMMITTED');
      expect(mockInventoryService.releaseStockBatch).not.toHaveBeenCalled();
    });

    it('skips stock release if concurrent update already modified the order', async () => {
      mockPrisma.order.findUnique.mockResolvedValue({
        id: 'order-race',
        orderNumber: 'YM-2026-0104',
        userId: 'cust-1',
        shopId: 'shop-1',
        status: OrderStatus.PENDING,
        paymentStatus: PaymentStatus.PENDING,
        inventoryCommittedAt: null,
        items: [{ shopProductId: 'sp-1', quantity: 1 }],
      });
      mockPrisma.order.updateMany.mockResolvedValue({ count: 0 });

      const result = await processor.handleExpiryJob({
        id: 'expire-order-order-race',
        queue: QUEUE_NAMES.STOCK_RESERVATIONS,
        payload: { orderId: 'order-race' },
        runAt: Date.now(),
        createdAt: Date.now(),
        attempts: 1,
        maxAttempts: 3,
        backoffMs: 2000,
      });

      expect(result.released).toBe(false);
      expect(result.reason).toBe('CONCURRENT_STATE_CHANGE');
      expect(mockInventoryService.releaseStockBatch).not.toHaveBeenCalled();
    });
  });
});
