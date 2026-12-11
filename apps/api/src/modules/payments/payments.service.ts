import {
  Injectable,
  NotFoundException,
  BadRequestException,
  UnauthorizedException,
  Logger,
  Optional,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../core/database/prisma.service';
import { QUEUE_NAMES, QueueService } from '../../core/queues/queue.service';
import { InventoryService } from '../inventory/inventory.service';
import { RealtimeService } from '../realtime/realtime.service';
import { NotificationsService } from '../notifications/notifications.service';
import { RazorpayService } from './razorpay.service';
import { VerifyPaymentDto, CreateRefundDto } from './dto';
import { PaymentStatus, OrderStatus, UserRole } from '@yourmart/shared-types';

export interface RazorpayWebhookPaymentEntity {
  id?: string;
  order_id?: string;
  amount?: number;
  currency?: string;
  status?: string;
  error_description?: string;
}

export interface RazorpayWebhookOrderEntity {
  id?: string;
  amount?: number;
  status?: string;
}

export interface RazorpayWebhookRefundEntity {
  id?: string;
  payment_id?: string;
  amount?: number;
  currency?: string;
  status?: string;
}

export interface RazorpayWebhookPayload {
  id?: string;
  event_id?: string;
  event: string;
  payload?: {
    payment?: {
      entity?: RazorpayWebhookPaymentEntity;
    };
    order?: {
      entity?: RazorpayWebhookOrderEntity;
    };
    refund?: {
      entity?: RazorpayWebhookRefundEntity;
    };
  };
}

function isUniqueConstraintError(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code?: unknown }).code === 'P2002'
  );
}

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly razorpayService: RazorpayService,
    private readonly inventoryService: InventoryService,
    @Optional() private readonly queueService?: QueueService,
    @Optional() private readonly realtimeService?: RealtimeService,
    @Optional() private readonly notificationsService?: NotificationsService,
  ) {}

  /**
   * Atomically claim inventory commit ownership for an order inside a transaction.
   * Ensures concurrent verifyOrderPayment() + processWebhook() calls commit stock at most once.
   */
  private async commitOrderInventoryOnce(
    tx: Prisma.TransactionClient,
    orderId: string,
    items: { shopProductId: string; quantity: number }[],
  ): Promise<boolean> {
    const rowsAffected: number = await tx.$executeRaw`
      UPDATE orders
      SET inventory_committed_at = NOW()
      WHERE id = ${orderId}::uuid AND inventory_committed_at IS NULL
    `;

    if (rowsAffected > 0 && items.length > 0) {
      await this.inventoryService.commitStockBatch(items, tx);
      return true;
    }

    return false;
  }

  /**
   * Initiate Razorpay checkout order for a customer order
   */
  async createOrderPayment(userId: string, orderId: string) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: { payments: true },
    });

    if (!order) {
      throw new NotFoundException(`Order with ID ${orderId} not found`);
    }

    if (order.userId !== userId) {
      throw new UnauthorizedException('You do not have permission to pay for this order');
    }

    if (order.paymentStatus === PaymentStatus.COMPLETED) {
      throw new BadRequestException('This order has already been paid for');
    }

    if (order.status === OrderStatus.CANCELLED || order.status === OrderStatus.REJECTED) {
      throw new BadRequestException('Cannot pay for a cancelled or rejected order');
    }

    const amountInRupees = Number(order.totalAmount);
    const amountPaise = Math.round(amountInRupees * 100);

    const rzpOrder = await this.razorpayService.createOrder(amountPaise, order.orderNumber, {
      orderId: order.id,
      userId,
    });

    // Find existing pending payment or create new
    const existingPayment = order.payments.find((p) => p.status === PaymentStatus.PENDING);

    if (existingPayment) {
      await this.prisma.payment.update({
        where: { id: existingPayment.id },
        data: {
          razorpayOrderId: rzpOrder.id,
          amount: order.totalAmount,
        },
      });
    } else {
      await this.prisma.payment.create({
        data: {
          orderId: order.id,
          provider: 'RAZORPAY',
          razorpayOrderId: rzpOrder.id,
          amount: order.totalAmount,
          status: PaymentStatus.PENDING,
        },
      });
    }

    return {
      razorpayOrderId: rzpOrder.id,
      amountPaise,
      amount: amountInRupees,
      currency: 'INR',
      keyId: rzpOrder.keyId,
      orderNumber: order.orderNumber,
      orderId: order.id,
    };
  }

  /**
   * Cryptographically verify payment signature returned by Razorpay client SDK
   */
  async verifyOrderPayment(userId: string, dto: VerifyPaymentDto) {
    const isValid = this.razorpayService.verifyPaymentSignature(
      dto.razorpayOrderId,
      dto.razorpayPaymentId,
      dto.razorpaySignature,
    );

    if (!isValid) {
      throw new UnauthorizedException('Cryptographic payment signature verification failed');
    }

    const order = await this.prisma.order.findUnique({
      where: { id: dto.orderId },
      include: { payments: true, items: true },
    });

    if (!order) {
      throw new NotFoundException(`Order with ID ${dto.orderId} not found`);
    }

    if (order.userId !== userId) {
      throw new UnauthorizedException('You do not own this order');
    }

    const verifiedResult = await this.prisma.$transaction(async (tx) => {
      // Find matching payment record
      const payment = await tx.payment.findFirst({
        where: {
          orderId: order.id,
          razorpayOrderId: dto.razorpayOrderId,
        },
      });

      if (payment) {
        await tx.payment.update({
          where: { id: payment.id },
          data: {
            status: PaymentStatus.COMPLETED,
            razorpayPaymentId: dto.razorpayPaymentId,
          },
        });
      } else {
        await tx.payment.create({
          data: {
            orderId: order.id,
            provider: 'RAZORPAY',
            razorpayOrderId: dto.razorpayOrderId,
            razorpayPaymentId: dto.razorpayPaymentId,
            amount: order.totalAmount,
            status: PaymentStatus.COMPLETED,
          },
        });
      }

      // Atomically commit reserved stock at most once across verify + webhook
      const stockItems = (order.items ?? []).map((item) => ({
        shopProductId: item.shopProductId,
        quantity: item.quantity,
      }));
      await this.commitOrderInventoryOnce(tx, order.id, stockItems);

      // Mark order payment status completed
      await tx.order.update({
        where: { id: order.id },
        data: { paymentStatus: PaymentStatus.COMPLETED },
      });

      // Add status history
      await tx.orderStatusHistory.create({
        data: {
          orderId: order.id,
          status: order.status,
          actor: 'PAYMENT_GATEWAY',
          reason: `Payment verified via Razorpay ID: ${dto.razorpayPaymentId}`,
        },
      });

      this.logger.log(
        `[PAYMENT VERIFIED] Order ${order.orderNumber} successfully paid (Payment: ${dto.razorpayPaymentId})`,
      );

      return {
        success: true,
        message: 'Payment successfully verified',
        orderId: order.id,
        orderNumber: order.orderNumber,
        paymentStatus: PaymentStatus.COMPLETED,
      };
    });

    await this.dispatchPaymentSettledSideEffects({
      orderId: order.id,
      orderNumber: order.orderNumber,
      shopId: order.shopId,
      userId: order.userId,
      paymentStatus: PaymentStatus.COMPLETED,
      provider: 'RAZORPAY',
    });

    return verifiedResult;
  }

  /**
   * Process incoming Razorpay webhook event with strict signature verification and idempotency guarantees
   */
  async processWebhook(
    rawBody: string,
    signature: string,
    payload: RazorpayWebhookPayload,
    eventIdHeader?: string,
  ) {
    // 1. Verify webhook HMAC signature
    const isValid = this.razorpayService.verifyWebhookSignature(rawBody, signature);
    if (!isValid) {
      this.logger.warn('[WEBHOOK REJECTED] Invalid Razorpay webhook signature');
      throw new UnauthorizedException('Invalid webhook signature');
    }

    // 2. Require a deterministic event ID (no unsafe timestamp fallback)
    const eventId =
      eventIdHeader?.trim() || payload?.event_id?.trim() || payload?.id?.trim();

    if (!eventId) {
      this.logger.warn('[WEBHOOK REJECTED] Missing Razorpay webhook event ID');
      throw new BadRequestException(
        'Missing Razorpay webhook event ID (x-razorpay-event-id header or payload.event_id/id required)',
      );
    }

    // 3. Enforce idempotency: check if event already recorded
    const existing = await this.prisma.paymentWebhookEvent.findUnique({
      where: { eventId },
    });

    if (existing) {
      this.logger.log(
        `[WEBHOOK DUPLICATE] Event ${eventId} already processed. Returning 200 OK.`,
      );
      return { status: 'already_processed', eventId };
    }

    // 4. Process business event payload
    const eventType = payload.event;
    this.logger.log(`[WEBHOOK RECEIVED] Processing event: ${eventType} (${eventId})`);

    let settledPaymentEvent: {
      orderId: string;
      orderNumber?: string;
      shopId?: string;
      userId?: string;
      paymentId?: string;
      paymentStatus: PaymentStatus;
    } | null = null;

    try {
      await this.prisma.$transaction(async (tx) => {
        if (eventType === 'order.paid' || eventType === 'payment.captured') {
          const paymentEntity = payload.payload?.payment?.entity;
          const orderEntity = payload.payload?.order?.entity;
          const rzpOrderId = paymentEntity?.order_id || orderEntity?.id;
          const rzpPaymentId = paymentEntity?.id;

          if (rzpOrderId) {
            const payment = await tx.payment.findFirst({
              where: { razorpayOrderId: rzpOrderId },
              include: {
                order: {
                  include: { items: true },
                },
              },
            });

            if (payment) {
              await tx.payment.update({
                where: { id: payment.id },
                data: {
                  status: PaymentStatus.COMPLETED,
                  razorpayPaymentId: rzpPaymentId || payment.razorpayPaymentId,
                },
              });

              const stockItems = (payment.order?.items ?? []).map((item) => ({
                shopProductId: item.shopProductId,
                quantity: item.quantity,
              }));
              await this.commitOrderInventoryOnce(tx, payment.orderId, stockItems);

              await tx.order.update({
                where: { id: payment.orderId },
                data: { paymentStatus: PaymentStatus.COMPLETED },
              });

              settledPaymentEvent = {
                orderId: payment.orderId,
                orderNumber: payment.order?.orderNumber,
                shopId: payment.order?.shopId,
                userId: payment.order?.userId,
                paymentId: payment.id,
                paymentStatus: PaymentStatus.COMPLETED,
              };

              this.logger.log(
                `[WEBHOOK APPLIED] Order payment marked COMPLETED for Razorpay Order ${rzpOrderId}`,
              );
            }
          }
        } else if (eventType === 'payment.failed') {
          const paymentEntity = payload.payload?.payment?.entity;
          const rzpOrderId = paymentEntity?.order_id;

          if (rzpOrderId) {
            await tx.payment.updateMany({
              where: {
                razorpayOrderId: rzpOrderId,
                status: { not: PaymentStatus.COMPLETED },
              },
              data: { status: PaymentStatus.FAILED },
            });
            this.logger.warn(
              `[WEBHOOK APPLIED] Payment marked FAILED for Razorpay Order ${rzpOrderId}`,
            );
          }
        } else if (eventType === 'refund.processed') {
          await this.handleRefundProcessedWebhook(tx, payload);
        } else if (eventType === 'refund.failed') {
          await this.handleRefundFailedWebhook(tx, payload);
        }

        // Record in idempotency table
        await tx.paymentWebhookEvent.create({
          data: {
            eventId,
            provider: 'RAZORPAY',
            payload: payload as unknown as Prisma.InputJsonValue,
          },
        });
      });
    } catch (err) {
      if (isUniqueConstraintError(err)) {
        this.logger.log(
          `[WEBHOOK DUPLICATE RACE] Event ${eventId} recorded concurrently. Returning 200 OK.`,
        );
        return { status: 'already_processed', eventId };
      }
      throw err;
    }

    if (settledPaymentEvent) {
      await this.dispatchPaymentSettledSideEffects({
        ...(settledPaymentEvent as {
          orderId: string;
          orderNumber?: string;
          shopId?: string;
          userId?: string;
          paymentId?: string;
          paymentStatus: PaymentStatus;
        }),
        provider: 'RAZORPAY',
      });
    }

    return { status: 'ok', eventId };
  }

  private async handleRefundProcessedWebhook(
    tx: Prisma.TransactionClient,
    payload: RazorpayWebhookPayload,
  ) {
    const refundEntity = payload.payload?.refund?.entity;
    const rzpRefundId = refundEntity?.id;
    const rzpPaymentId = refundEntity?.payment_id;

    if (!rzpRefundId) {
      return;
    }

    const existingRefund = await tx.refund.findUnique({
      where: { razorpayRefundId: rzpRefundId },
      include: {
        payment: {
          include: { refunds: true },
        },
      },
    });

    if (existingRefund) {
      await tx.refund.update({
        where: { id: existingRefund.id },
        data: { status: PaymentStatus.COMPLETED },
      });

      const totalCompletedRefunded = existingRefund.payment.refunds.reduce((sum, r) => {
        if (r.id === existingRefund.id || r.status === PaymentStatus.COMPLETED) {
          return sum + Number(r.amount);
        }
        return sum;
      }, 0);

      if (totalCompletedRefunded >= Number(existingRefund.payment.amount)) {
        await tx.payment.update({
          where: { id: existingRefund.paymentId },
          data: { status: PaymentStatus.REFUNDED },
        });
        await tx.order.update({
          where: { id: existingRefund.payment.orderId },
          data: { paymentStatus: PaymentStatus.REFUNDED },
        });
      }

      this.logger.log(
        `[WEBHOOK APPLIED] Refund ${rzpRefundId} marked COMPLETED for Payment ${existingRefund.paymentId}`,
      );
      return;
    }

    // Reconcile dashboard-initiated refunds not yet recorded locally
    if (rzpPaymentId) {
      const payment = await tx.payment.findUnique({
        where: { razorpayPaymentId: rzpPaymentId },
        include: { refunds: true },
      });

      if (payment) {
        const refundAmountRupees =
          typeof refundEntity.amount === 'number' ? refundEntity.amount / 100 : 0;

        await tx.refund.create({
          data: {
            paymentId: payment.id,
            razorpayRefundId: rzpRefundId,
            amount: refundAmountRupees,
            reason: 'Reconciled from Razorpay refund.processed webhook',
            status: PaymentStatus.COMPLETED,
          },
        });

        const totalCompletedRefunded =
          payment.refunds
            .filter((r) => r.status === PaymentStatus.COMPLETED)
            .reduce((sum, r) => sum + Number(r.amount), 0) + refundAmountRupees;

        if (totalCompletedRefunded >= Number(payment.amount)) {
          await tx.payment.update({
            where: { id: payment.id },
            data: { status: PaymentStatus.REFUNDED },
          });
          await tx.order.update({
            where: { id: payment.orderId },
            data: { paymentStatus: PaymentStatus.REFUNDED },
          });
        }

        this.logger.log(
          `[WEBHOOK RECONCILED] Created Refund ${rzpRefundId} for Payment ${payment.id}`,
        );
      }
    }
  }

  private async handleRefundFailedWebhook(
    tx: Prisma.TransactionClient,
    payload: RazorpayWebhookPayload,
  ) {
    const refundEntity = payload.payload?.refund?.entity;
    const rzpRefundId = refundEntity?.id;

    if (!rzpRefundId) {
      return;
    }

    const existingRefund = await tx.refund.findUnique({
      where: { razorpayRefundId: rzpRefundId },
      include: {
        payment: {
          include: { refunds: true },
        },
      },
    });

    if (!existingRefund) {
      return;
    }

    await tx.refund.update({
      where: { id: existingRefund.id },
      data: { status: PaymentStatus.FAILED },
    });

    // If payment was optimistically marked REFUNDED, revert if remaining completed refunds are less than total
    if (existingRefund.payment.status === PaymentStatus.REFUNDED) {
      const remainingCompletedRefunded = existingRefund.payment.refunds
        .filter((r) => r.id !== existingRefund.id && r.status === PaymentStatus.COMPLETED)
        .reduce((sum, r) => sum + Number(r.amount), 0);

      if (remainingCompletedRefunded < Number(existingRefund.payment.amount)) {
        await tx.payment.update({
          where: { id: existingRefund.paymentId },
          data: { status: PaymentStatus.COMPLETED },
        });
        await tx.order.update({
          where: { id: existingRefund.payment.orderId },
          data: { paymentStatus: PaymentStatus.COMPLETED },
        });
      }
    }

    this.logger.warn(
      `[WEBHOOK APPLIED] Refund ${rzpRefundId} marked FAILED for Payment ${existingRefund.paymentId}`,
    );
  }

  /**
   * Admin: Issue refund via Razorpay Refunds API (for online payments) with auditable log
   */
  async issueRefund(adminId: string, dto: CreateRefundDto) {
    const payment = await this.prisma.payment.findUnique({
      where: { id: dto.paymentId },
      include: {
        order: true,
        refunds: true,
      },
    });

    if (!payment) {
      throw new NotFoundException(`Payment with ID ${dto.paymentId} not found`);
    }

    if (payment.status !== PaymentStatus.COMPLETED) {
      throw new BadRequestException('Can only refund completed payments');
    }

    const existingRefunded = payment.refunds
      .filter(
        (r) =>
          r.status === PaymentStatus.COMPLETED || r.status === PaymentStatus.PENDING,
      )
      .reduce((sum, r) => sum + Number(r.amount), 0);

    const paymentAmount = Number(payment.amount);
    const refundAmount = dto.amount ? Number(dto.amount) : paymentAmount - existingRefunded;

    if (refundAmount <= 0) {
      throw new BadRequestException('Refund amount must be greater than zero');
    }

    if (existingRefunded + refundAmount > paymentAmount) {
      throw new BadRequestException(
        `Refund exceeds total captured amount. Total: ₹${paymentAmount}, Already refunded: ₹${existingRefunded}, Attempted: ₹${refundAmount}`,
      );
    }

    let razorpayRefundId: string | null = null;
    let refundStatus: PaymentStatus = PaymentStatus.COMPLETED;

    const isOnlineRazorpay =
      payment.provider === 'RAZORPAY' || Boolean(payment.razorpayPaymentId);

    if (isOnlineRazorpay) {
      if (!payment.razorpayPaymentId) {
        throw new BadRequestException(
          'Cannot refund Razorpay payment without a captured razorpayPaymentId',
        );
      }

      const refundAmountPaise = Math.round(refundAmount * 100);
      const rzpRefund = await this.razorpayService.createRefund(
        payment.razorpayPaymentId,
        refundAmountPaise,
        {
          paymentId: payment.id,
          orderId: payment.orderId,
          ...(dto.reason ? { reason: dto.reason } : {}),
        },
      );

      razorpayRefundId = rzpRefund.id;
      if (rzpRefund.status === 'processed') {
        refundStatus = PaymentStatus.COMPLETED;
      } else if (rzpRefund.status === 'failed') {
        refundStatus = PaymentStatus.FAILED;
      } else {
        refundStatus = PaymentStatus.PENDING;
      }
    }

    return await this.prisma.$transaction(async (tx) => {
      const refund = await tx.refund.create({
        data: {
          paymentId: payment.id,
          razorpayRefundId,
          amount: refundAmount,
          reason: dto.reason,
          status: refundStatus,
        },
      });

      // Update payment and order status to REFUNDED if fully refunded and settled
      if (
        refundStatus === PaymentStatus.COMPLETED &&
        existingRefunded + refundAmount >= paymentAmount
      ) {
        await tx.payment.update({
          where: { id: payment.id },
          data: { status: PaymentStatus.REFUNDED },
        });

        await tx.order.update({
          where: { id: payment.orderId },
          data: { paymentStatus: PaymentStatus.REFUNDED },
        });
      }

      await tx.auditLog.create({
        data: {
          actorId: adminId,
          action: 'PAYMENT_REFUND_ISSUED',
          entityType: 'PAYMENT',
          entityId: payment.id,
          metadata: {
            orderId: payment.orderId,
            refundId: refund.id,
            razorpayRefundId,
            amount: refundAmount,
            reason: dto.reason,
            status: refundStatus,
          },
        },
      });

      this.logger.log(
        `[REFUND ISSUED] Admin ${adminId} refunded ₹${refundAmount} for Payment ${payment.id} (Razorpay Refund: ${razorpayRefundId ?? 'N/A'})`,
      );
      return refund;
    });
  }

  /**
   * Get payment details by ID
   */
  async getPaymentById(paymentId: string) {
    const payment = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: {
        order: { select: { id: true, orderNumber: true, totalAmount: true, status: true } },
        refunds: true,
      },
    });

    if (!payment) {
      throw new NotFoundException(`Payment with ID ${paymentId} not found`);
    }

    return payment;
  }

  private async dispatchPaymentSettledSideEffects(params: {
    orderId: string;
    orderNumber?: string;
    shopId?: string;
    userId?: string;
    paymentId?: string;
    paymentStatus: PaymentStatus;
    provider?: string;
  }): Promise<void> {
    if (params.paymentStatus === PaymentStatus.COMPLETED) {
      try {
        await this.queueService?.removeJob(
          QUEUE_NAMES.STOCK_RESERVATIONS,
          `expire-order-${params.orderId}`,
        );
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        this.logger.warn(
          `Failed to cancel reservation expiry job for order ${params.orderId}: ${message}`,
        );
      }
    }

    try {
      await this.realtimeService?.emitPaymentStatusChanged({
        orderId: params.orderId,
        orderNumber: params.orderNumber,
        shopId: params.shopId,
        userId: params.userId,
        paymentId: params.paymentId,
        paymentStatus: params.paymentStatus,
        provider: params.provider,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.warn(
        `Failed to emit payment:status_changed for order ${params.orderId}: ${message}`,
      );
    }

    if (params.userId && params.paymentStatus === PaymentStatus.COMPLETED) {
      try {
        await this.notificationsService?.createAndSend({
          userId: params.userId,
          accountType: UserRole.CUSTOMER,
          title: `Payment confirmed for #${params.orderNumber ?? params.orderId}`,
          body: 'Your payment has been received and your order is confirmed.',
          type: 'PAYMENT_COMPLETED',
          data: {
            orderId: params.orderId,
            orderNumber: params.orderNumber,
            paymentStatus: params.paymentStatus,
            route: `yourmart://customer/orders/${params.orderId}`,
          },
        });
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        this.logger.warn(
          `Failed to send payment notification for order ${params.orderId}: ${message}`,
        );
      }
    }
  }
}
