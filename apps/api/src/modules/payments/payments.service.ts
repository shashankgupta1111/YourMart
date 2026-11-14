import {
  Injectable,
  NotFoundException,
  BadRequestException,
  UnauthorizedException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../../core/database/prisma.service';
import { RazorpayService } from './razorpay.service';
import { VerifyPaymentDto, CreateRefundDto } from './dto';
import { PaymentStatus, OrderStatus } from '@yourmart/shared-types';

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly razorpayService: RazorpayService,
  ) {}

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
      include: { payments: true },
    });

    if (!order) {
      throw new NotFoundException(`Order with ID ${dto.orderId} not found`);
    }

    if (order.userId !== userId) {
      throw new UnauthorizedException('You do not own this order');
    }

    return await this.prisma.$transaction(async (tx) => {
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

      this.logger.log(`[PAYMENT VERIFIED] Order ${order.orderNumber} successfully paid (Payment: ${dto.razorpayPaymentId})`);

      return {
        success: true,
        message: 'Payment successfully verified',
        orderId: order.id,
        orderNumber: order.orderNumber,
        paymentStatus: PaymentStatus.COMPLETED,
      };
    });
  }

  /**
   * Process incoming Razorpay webhook event with idempotency guarantees
   */
  async processWebhook(rawBody: string, signature: string, payload: any) {
    // 1. Verify webhook HMAC signature
    const isValid = this.razorpayService.verifyWebhookSignature(rawBody, signature);
    if (!isValid) {
      this.logger.warn('[WEBHOOK REJECTED] Invalid Razorpay webhook signature');
      throw new UnauthorizedException('Invalid webhook signature');
    }

    const eventId = payload.event_id || payload.id || `evt_${Date.now()}`;

    // 2. Enforce idempotency: check if event already recorded
    const existing = await this.prisma.paymentWebhookEvent.findUnique({
      where: { eventId },
    });

    if (existing) {
      this.logger.log(`[WEBHOOK DUPLICATE] Event ${eventId} already processed. Returning 200 OK.`);
      return { status: 'already_processed', eventId };
    }

    // 3. Process business event payload
    const eventType = payload.event;
    this.logger.log(`[WEBHOOK RECEIVED] Processing event: ${eventType} (${eventId})`);

    await this.prisma.$transaction(async (tx) => {
      if (eventType === 'order.paid' || eventType === 'payment.captured') {
        const paymentEntity = payload.payload?.payment?.entity;
        const rzpOrderId = paymentEntity?.order_id;
        const rzpPaymentId = paymentEntity?.id;

        if (rzpOrderId) {
          const payment = await tx.payment.findFirst({
            where: { razorpayOrderId: rzpOrderId },
          });

          if (payment) {
            await tx.payment.update({
              where: { id: payment.id },
              data: {
                status: PaymentStatus.COMPLETED,
                razorpayPaymentId: rzpPaymentId || payment.razorpayPaymentId,
              },
            });

            await tx.order.update({
              where: { id: payment.orderId },
              data: { paymentStatus: PaymentStatus.COMPLETED },
            });

            this.logger.log(`[WEBHOOK APPLIED] Order payment marked COMPLETED for Razorpay Order ${rzpOrderId}`);
          }
        }
      } else if (eventType === 'payment.failed') {
        const paymentEntity = payload.payload?.payment?.entity;
        const rzpOrderId = paymentEntity?.order_id;

        if (rzpOrderId) {
          await tx.payment.updateMany({
            where: { razorpayOrderId: rzpOrderId },
            data: { status: PaymentStatus.FAILED },
          });
          this.logger.warn(`[WEBHOOK APPLIED] Payment marked FAILED for Razorpay Order ${rzpOrderId}`);
        }
      }

      // Record in idempotency table
      await tx.paymentWebhookEvent.create({
        data: {
          eventId,
          provider: 'RAZORPAY',
          payload,
        },
      });
    });

    return { status: 'ok', eventId };
  }

  /**
   * Admin: Issue refund with auditable log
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
      .filter((r) => r.status === 'COMPLETED')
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

    return await this.prisma.$transaction(async (tx) => {
      const refund = await tx.refund.create({
        data: {
          paymentId: payment.id,
          amount: refundAmount,
          reason: dto.reason,
          status: 'COMPLETED',
          razorpayRefundId: `rfnd_${Date.now().toString().slice(-8)}`,
        },
      });

      // Update payment status to REFUNDED if fully refunded
      if (existingRefunded + refundAmount >= paymentAmount) {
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
            amount: refundAmount,
            reason: dto.reason,
          },
        },
      });

      this.logger.log(`[REFUND ISSUED] Admin ${adminId} refunded ₹${refundAmount} for Payment ${payment.id}`);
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
}
