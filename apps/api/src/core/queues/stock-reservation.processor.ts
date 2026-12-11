import { Injectable, Logger, OnModuleInit, Optional } from '@nestjs/common';
import { OrderStatus, PaymentStatus, UserRole } from '@yourmart/shared-types';
import { PrismaService } from '../database/prisma.service';
import { InventoryService } from '../../modules/inventory/inventory.service';
import { RealtimeService } from '../../modules/realtime/realtime.service';
import { NotificationsService } from '../../modules/notifications/notifications.service';
import { QUEUE_NAMES, QueuedJob, QueueService } from './queue.service';

export interface StockReservationExpiryPayload {
  orderId: string;
  reason?: string;
}

export interface StockReservationExpiryResult {
  orderId: string;
  released: boolean;
  reason: string;
}

interface ExpiryTxOutcome {
  released: boolean;
  reason: string;
  orderNumber?: string;
  shopId?: string;
  userId?: string;
  vendorUserId?: string;
}

@Injectable()
export class StockReservationProcessor implements OnModuleInit {
  private readonly logger = new Logger(StockReservationProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly inventoryService: InventoryService,
    private readonly queueService: QueueService,
    @Optional() private readonly realtimeService?: RealtimeService,
    @Optional() private readonly notificationsService?: NotificationsService,
  ) {}

  onModuleInit(): void {
    this.queueService.registerProcessor<StockReservationExpiryPayload>(
      QUEUE_NAMES.STOCK_RESERVATIONS,
      (job) => this.handleExpiryJob(job),
    );
    this.queueService.registerProcessor<StockReservationExpiryPayload>(
      QUEUE_NAMES.ORDER_TIMEOUTS,
      (job) => this.handleExpiryJob(job),
    );
  }

  async handleExpiryJob(
    job: QueuedJob<StockReservationExpiryPayload>,
  ): Promise<StockReservationExpiryResult> {
    const { orderId } = job.payload;
    const expiryReason =
      job.payload.reason ??
      'Stock reservation expired after 15 minutes without payment';

    const outcome = await this.prisma.$transaction<ExpiryTxOutcome>(
      async (tx) => {
        const order = await tx.order.findUnique({
          where: { id: orderId },
          include: {
            items: true,
            shop: {
              include: {
                vendor: { select: { userId: true } },
              },
            },
          },
        });

        if (!order) {
          return { released: false, reason: 'ORDER_NOT_FOUND' };
        }

        if (order.status !== OrderStatus.PENDING) {
          return {
            released: false,
            reason: `ORDER_STATUS_${order.status}`,
          };
        }

        if (order.paymentStatus === PaymentStatus.COMPLETED) {
          return { released: false, reason: 'ORDER_ALREADY_PAID' };
        }

        if (order.inventoryCommittedAt !== null && order.inventoryCommittedAt !== undefined) {
          return { released: false, reason: 'INVENTORY_ALREADY_COMMITTED' };
        }

        // Atomic conditional status transition prevents race with concurrent payment/acceptance
        const updated = await tx.order.updateMany({
          where: {
            id: order.id,
            status: OrderStatus.PENDING,
            paymentStatus: { not: PaymentStatus.COMPLETED },
            inventoryCommittedAt: null,
          },
          data: {
            status: OrderStatus.CANCELLED,
          },
        });

        if (updated.count === 0) {
          return { released: false, reason: 'CONCURRENT_STATE_CHANGE' };
        }

        const stockItems = (order.items ?? []).map((item) => ({
          shopProductId: item.shopProductId,
          quantity: item.quantity,
        }));

        if (stockItems.length > 0) {
          await this.inventoryService.releaseStockBatch(stockItems, tx);
        }

        await tx.orderStatusHistory.create({
          data: {
            orderId: order.id,
            status: OrderStatus.CANCELLED,
            actor: 'SYSTEM',
            reason: expiryReason,
          },
        });

        this.logger.log(
          `[RESERVATION EXPIRED] Order ${order.orderNumber} (${order.id}) auto-cancelled and ${stockItems.length} stock item(s) released.`,
        );

        return {
          released: true,
          reason: 'EXPIRED_AND_RELEASED',
          orderNumber: order.orderNumber,
          shopId: order.shopId,
          userId: order.userId,
          vendorUserId: order.shop?.vendor?.userId,
        };
      },
    );

    if (outcome.released && outcome.shopId && outcome.userId) {
      await this.dispatchPostExpiryEvents({
        orderId,
        orderNumber: outcome.orderNumber ?? orderId,
        shopId: outcome.shopId,
        userId: outcome.userId,
        vendorUserId: outcome.vendorUserId,
        reason: expiryReason,
      });
    }

    return {
      orderId,
      released: outcome.released,
      reason: outcome.reason,
    };
  }

  private async dispatchPostExpiryEvents(params: {
    orderId: string;
    orderNumber: string;
    shopId: string;
    userId: string;
    vendorUserId?: string;
    reason: string;
  }): Promise<void> {
    try {
      await this.realtimeService?.emitOrderStatusChanged({
        orderId: params.orderId,
        orderNumber: params.orderNumber,
        shopId: params.shopId,
        userId: params.userId,
        previousStatus: OrderStatus.PENDING,
        status: OrderStatus.CANCELLED,
        actor: 'SYSTEM',
        reason: params.reason,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.warn(
        `Failed to emit realtime expiry event for order ${params.orderId}: ${message}`,
      );
    }

    try {
      await this.notificationsService?.createAndSend({
        userId: params.userId,
        accountType: UserRole.CUSTOMER,
        title: `Order #${params.orderNumber} expired`,
        body: 'Your order was cancelled because payment was not completed within 15 minutes.',
        type: 'ORDER_RESERVATION_EXPIRED',
        data: {
          orderId: params.orderId,
          orderNumber: params.orderNumber,
          route: `yourmart://customer/orders/${params.orderId}`,
        },
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.warn(
        `Failed to send expiry notification for order ${params.orderId}: ${message}`,
      );
    }
  }
}
