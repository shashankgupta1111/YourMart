import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  ConflictException,
  Logger,
  Inject,
  Optional,
  forwardRef,
} from '@nestjs/common';
import { PrismaService } from '../../core/database/prisma.service';
import { QUEUE_NAMES, QueueService } from '../../core/queues/queue.service';
import { InventoryService } from '../inventory/inventory.service';
import { CheckoutService } from '../checkout/checkout.service';
import { RealtimeService } from '../realtime/realtime.service';
import { NotificationsService } from '../notifications/notifications.service';
import { CreateOrderDto } from './dto/create-order.dto';
import { STOCK_RESERVATION_TTL_MINUTES } from '@yourmart/shared-constants';
import { generateOrderNumber } from '@yourmart/shared-utils';
import {
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  UserRole,
} from '@yourmart/shared-types';

const ALLOWED_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  [OrderStatus.PENDING]: [OrderStatus.ACCEPTED, OrderStatus.REJECTED, OrderStatus.CANCELLED],
  [OrderStatus.ACCEPTED]: [OrderStatus.PREPARING, OrderStatus.CANCELLED],
  [OrderStatus.PREPARING]: [OrderStatus.READY_FOR_PICKUP, OrderStatus.CANCELLED],
  [OrderStatus.READY_FOR_PICKUP]: [OrderStatus.ASSIGNED, OrderStatus.PICKED_UP, OrderStatus.CANCELLED],
  [OrderStatus.ASSIGNED]: [OrderStatus.PICKED_UP, OrderStatus.CANCELLED],
  [OrderStatus.PICKED_UP]: [OrderStatus.OUT_FOR_DELIVERY],
  [OrderStatus.OUT_FOR_DELIVERY]: [OrderStatus.DELIVERED],
  [OrderStatus.DELIVERED]: [],
  [OrderStatus.CANCELLED]: [],
  [OrderStatus.REJECTED]: [],
};

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly inventoryService: InventoryService,
    @Inject(forwardRef(() => CheckoutService))
    private readonly checkoutService: CheckoutService,
    @Optional() private readonly queueService?: QueueService,
    @Optional() private readonly realtimeService?: RealtimeService,
    @Optional() private readonly notificationsService?: NotificationsService,
  ) {}

  /**
   * Create order from active cart: calculates final fees, atomically reserves inventory, snapshots items, clears cart
   */
  async createOrder(userId: string, dto: CreateOrderDto) {
    // 1. Calculate pricing breakdown and verify stock
    const calc = await this.checkoutService.calculatePreview(userId, {
      addressId: dto.addressId,
      couponCode: dto.couponCode,
    });

    const orderNumber = generateOrderNumber();

    // 2. Perform atomic stock reservation and order creation within a Prisma transaction
    const createdOrder = await this.prisma.$transaction(async (tx) => {
      // Step A: Atomically reserve stock in inventory table
      await this.inventoryService.reserveStockBatch(
        calc.items.map((i) => ({ shopProductId: i.shopProductId, quantity: i.quantity })),
        tx,
      );

      // Step B: Create immutable Order record
      const reservationExpiresAt = new Date(
        Date.now() + STOCK_RESERVATION_TTL_MINUTES * 60_000,
      );
      const order = await tx.order.create({
        data: {
          orderNumber,
          userId,
          shopId: calc.shopId,
          addressId: dto.addressId,
          status: OrderStatus.PENDING,
          deliveryMode: calc.deliveryMode,
          paymentMethod: dto.paymentMethod,
          paymentStatus:
            dto.paymentMethod === PaymentMethod.CASH_ON_DELIVERY
              ? PaymentStatus.PENDING
              : PaymentStatus.PENDING,
          subtotal: calc.subtotal,
          deliveryFee: calc.deliveryFee,
          packagingFee: calc.packagingFee,
          taxAmount: calc.taxAmount,
          discountAmount: calc.discountAmount,
          totalAmount: calc.totalAmount,
          customerNotes: dto.customerNotes,
          reservationExpiresAt,
        },
      });

      // Step C: Create OrderItem historical snapshots
      await tx.orderItem.createMany({
        data: calc.items.map((i) => ({
          orderId: order.id,
          shopProductId: i.shopProductId,
          productName: i.productName,
          unitPrice: i.unitPrice,
          quantity: i.quantity,
          totalPrice: i.totalPrice,
        })),
      });

      // Step D: Create OrderStatusHistory initial entry
      await tx.orderStatusHistory.create({
        data: {
          orderId: order.id,
          status: OrderStatus.PENDING,
          actor: 'CUSTOMER',
          reason: 'Order placed by customer',
        },
      });

      // Step E: Create initial Payment tracking record
      await tx.payment.create({
        data: {
          orderId: order.id,
          provider: dto.paymentMethod === PaymentMethod.ONLINE_RAZORPAY ? 'RAZORPAY' : 'COD',
          amount: calc.totalAmount,
          status: PaymentStatus.PENDING,
        },
      });

      // Step F: Empty the customer's cart
      await tx.cart.deleteMany({
        where: { userId, shopId: calc.shopId },
      });

      this.logger.log(`[ORDER CREATED] Order ${orderNumber} placed by user ${userId} for shop ${calc.shopId}`);

      return await tx.order.findUnique({
        where: { id: order.id },
        include: {
          items: true,
          shop: {
            select: {
              id: true,
              name: true,
              street: true,
              city: true,
              vendorId: true,
              vendor: { select: { userId: true } },
            },
          },
          address: true,
          payments: true,
          statusHistory: { orderBy: { createdAt: 'asc' } },
        },
      });
    });

    if (createdOrder) {
      await this.dispatchOrderCreatedSideEffects(createdOrder, calc.shopId, userId, dto.paymentMethod);
    }

    return createdOrder;
  }

  /**
   * Transition order status adhering to state machine, releasing or committing stock
   */
  async updateStatus(
    orderId: string,
    nextStatus: OrderStatus,
    actorId: string,
    actorRole: string,
    reason?: string,
  ) {
    const order = await this.prisma.order.findUnique({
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
      throw new NotFoundException(`Order with ID ${orderId} not found`);
    }

    const currentStatus = order.status as OrderStatus;

    // Validate state machine rules
    const allowed = ALLOWED_TRANSITIONS[currentStatus];
    if (!allowed || !allowed.includes(nextStatus)) {
      throw new BadRequestException(
        `Invalid status transition from ${currentStatus} to ${nextStatus}. Allowed transitions: [${allowed ? allowed.join(', ') : 'none'}]`,
      );
    }

    // Role authority checks
    if (nextStatus === OrderStatus.CANCELLED) {
      // Customer can cancel only while PENDING or ACCEPTED
      if (actorRole === 'CUSTOMER' && order.userId !== actorId) {
        throw new ForbiddenException('Cannot cancel an order belonging to another customer.');
      }
    } else if (
      nextStatus === OrderStatus.ACCEPTED ||
      nextStatus === OrderStatus.REJECTED ||
      nextStatus === OrderStatus.PREPARING ||
      nextStatus === OrderStatus.READY_FOR_PICKUP
    ) {
      // Vendor actions
      if (actorRole === 'VENDOR' && order.shop.vendorId !== actorId) {
        throw new ForbiddenException('Cannot alter order status for another vendor\'s shop.');
      }
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const stockItems = order.items.map((i) => ({
        shopProductId: i.shopProductId,
        quantity: i.quantity,
      }));

      // On PENDING -> ACCEPTED for COD orders, atomically commit reserved stock once
      if (
        currentStatus === OrderStatus.PENDING &&
        nextStatus === OrderStatus.ACCEPTED &&
        order.paymentMethod === PaymentMethod.CASH_ON_DELIVERY
      ) {
        const rowsAffected: number = await tx.$executeRaw`
          UPDATE orders
          SET inventory_committed_at = NOW()
          WHERE id = ${orderId}::uuid AND inventory_committed_at IS NULL
        `;

        if (rowsAffected > 0) {
          await this.inventoryService.commitStockBatch(stockItems, tx);
          this.logger.log(
            `[STOCK COMMITTED] COD Order ${order.orderNumber} accepted. Reserved stock committed.`,
          );
        }
      }

      // If order is REJECTED or CANCELLED, release reserved stock or restock committed stock
      if (nextStatus === OrderStatus.REJECTED || nextStatus === OrderStatus.CANCELLED) {
        if (order.inventoryCommittedAt) {
          await this.inventoryService.restockCommittedBatch(stockItems, tx);
          this.logger.log(
            `[STOCK RESTOCKED] Order ${order.orderNumber} ${nextStatus} after commit. Shelf stock restored.`,
          );
        } else {
          await this.inventoryService.releaseStockBatch(stockItems, tx);
          this.logger.log(
            `[STOCK RELEASED] Order ${order.orderNumber} ${nextStatus}. Stock returned to shelf.`,
          );
        }
      }

      // Update Order status and return full order relations
      const updatedOrder = await tx.order.update({
        where: { id: orderId },
        data: { status: nextStatus },
        include: {
          items: true,
          shop: { select: { id: true, name: true, street: true, city: true, vendorId: true } },
          user: { select: { id: true, name: true, phone: true } },
          address: true,
          payments: true,
          statusHistory: { orderBy: { createdAt: 'asc' } },
        },
      });

      // Record in status history
      await tx.orderStatusHistory.create({
        data: {
          orderId,
          status: nextStatus,
          actor: actorRole,
          reason: reason || `Status updated to ${nextStatus} by ${actorRole}`,
        },
      });

      return updatedOrder;
    });

    await this.dispatchOrderStatusSideEffects({
      orderId,
      orderNumber: order.orderNumber,
      shopId: order.shopId,
      userId: order.userId,
      vendorUserId: (order.shop as { vendor?: { userId?: string } } | null)?.vendor?.userId,
      previousStatus: currentStatus,
      nextStatus,
      actorRole,
      reason,
    });

    return updated;
  }

  /**
   * Get order by ID with ownership verification
   */
  async getOrderById(orderId: string, userId: string, role: UserRole) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: {
        items: true,
        shop: { select: { id: true, name: true, street: true, city: true, vendorId: true } },
        user: { select: { id: true, name: true, phone: true } },
        address: true,
        payments: true,
        statusHistory: { orderBy: { createdAt: 'asc' } },
      },
    });

    if (!order) {
      throw new NotFoundException(`Order with ID ${orderId} not found`);
    }

    // Check ownership
    if (role === UserRole.CUSTOMER && order.userId !== userId) {
      throw new ForbiddenException('Access denied: You do not own this order');
    }
    if (role === UserRole.VENDOR && order.shop.vendorId !== userId) {
      throw new ForbiddenException('Access denied: This order was not placed with your shop');
    }

    return order;
  }

  /**
   * List customer's historical orders
   */
  async listCustomerOrders(userId: string, page = 1, limit = 20) {
    const skip = (page - 1) * limit;
    const [total, items] = await Promise.all([
      this.prisma.order.count({ where: { userId } }),
      this.prisma.order.findMany({
        where: { userId },
        skip,
        take: limit,
        include: {
          items: true,
          shop: { select: { id: true, name: true, logoUrl: true } },
        },
        orderBy: { createdAt: 'desc' },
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
   * List vendor's incoming orders
   */
  async listVendorOrders(
    vendorId: string,
    query: { shopId?: string; status?: OrderStatus; page?: number; limit?: number },
  ) {
    const page = Math.max(Number(query.page) || 1, 1);
    const limit = Math.min(Math.max(Number(query.limit) || 20, 1), 100);
    const skip = (page - 1) * limit;

    const where: Record<string, unknown> = {
      shop: { vendorId },
    };

    if (query.shopId) {
      where.shopId = query.shopId;
    }

    if (query.status) {
      where.status = query.status;
    }

    const [total, items] = await Promise.all([
      this.prisma.order.count({ where }),
      this.prisma.order.findMany({
        where,
        skip,
        take: limit,
        include: {
          items: true,
          address: true,
          user: { select: { id: true, name: true, phone: true } },
          payments: true,
        },
        orderBy: { createdAt: 'desc' },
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

  private async dispatchOrderCreatedSideEffects(
    order: {
      id: string;
      orderNumber: string;
      totalAmount: unknown;
      status: string;
      shop?: { vendor?: { userId?: string } | null } | null;
    },
    shopId: string,
    userId: string,
    paymentMethod: PaymentMethod,
  ): Promise<void> {
    try {
      await this.queueService?.enqueue(
        QUEUE_NAMES.STOCK_RESERVATIONS,
        `expire-order-${order.id}`,
        { orderId: order.id },
        { delayMs: STOCK_RESERVATION_TTL_MINUTES * 60_000 },
      );
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.warn(`Failed to enqueue stock reservation expiry for order ${order.id}: ${message}`);
    }

    try {
      await this.realtimeService?.emitOrderCreated({
        orderId: order.id,
        orderNumber: order.orderNumber,
        shopId,
        userId,
        status: order.status,
        totalAmount: Number(order.totalAmount),
        paymentMethod,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.warn(`Failed to emit order:created for order ${order.id}: ${message}`);
    }

    const vendorUserId = order.shop?.vendor?.userId;
    if (vendorUserId) {
      try {
        await this.notificationsService?.createAndSend({
          userId: vendorUserId,
          accountType: UserRole.VENDOR,
          title: `New order #${order.orderNumber}`,
          body: `You received a new order worth ₹${Number(order.totalAmount).toFixed(2)}.`,
          type: 'ORDER_CREATED',
          data: {
            orderId: order.id,
            orderNumber: order.orderNumber,
            shopId,
            route: `yourmart://vendor/orders/${order.id}`,
          },
        });
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        this.logger.warn(`Failed to send vendor notification for order ${order.id}: ${message}`);
      }
    }
  }

  private async dispatchOrderStatusSideEffects(params: {
    orderId: string;
    orderNumber: string;
    shopId: string;
    userId: string;
    vendorUserId?: string;
    previousStatus: OrderStatus;
    nextStatus: OrderStatus;
    actorRole: string;
    reason?: string;
  }): Promise<void> {
    if (
      params.nextStatus === OrderStatus.ACCEPTED ||
      params.nextStatus === OrderStatus.REJECTED ||
      params.nextStatus === OrderStatus.CANCELLED
    ) {
      try {
        await this.queueService?.removeJob(
          QUEUE_NAMES.STOCK_RESERVATIONS,
          `expire-order-${params.orderId}`,
        );
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        this.logger.warn(`Failed to remove expiry job for order ${params.orderId}: ${message}`);
      }
    }

    try {
      await this.realtimeService?.emitOrderStatusChanged({
        orderId: params.orderId,
        orderNumber: params.orderNumber,
        shopId: params.shopId,
        userId: params.userId,
        previousStatus: params.previousStatus,
        status: params.nextStatus,
        actor: params.actorRole,
        reason: params.reason,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.warn(`Failed to emit order:status_changed for order ${params.orderId}: ${message}`);
    }

    try {
      await this.notificationsService?.createAndSend({
        userId: params.userId,
        accountType: UserRole.CUSTOMER,
        title: `Order #${params.orderNumber} ${params.nextStatus.toLowerCase().replace(/_/g, ' ')}`,
        body:
          params.reason ||
          `Your order status has been updated to ${params.nextStatus.replace(/_/g, ' ')}.`,
        type: 'ORDER_STATUS_CHANGED',
        data: {
          orderId: params.orderId,
          orderNumber: params.orderNumber,
          status: params.nextStatus,
          route: `yourmart://customer/orders/${params.orderId}`,
        },
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.warn(`Failed to notify customer for order ${params.orderId}: ${message}`);
    }

    if (params.actorRole === 'CUSTOMER' && params.vendorUserId) {
      try {
        await this.notificationsService?.createAndSend({
          userId: params.vendorUserId,
          accountType: UserRole.VENDOR,
          title: `Order #${params.orderNumber} ${params.nextStatus.toLowerCase()}`,
          body: params.reason || `Customer updated order #${params.orderNumber} to ${params.nextStatus}.`,
          type: 'ORDER_STATUS_CHANGED',
          data: {
            orderId: params.orderId,
            orderNumber: params.orderNumber,
            status: params.nextStatus,
            route: `yourmart://vendor/orders/${params.orderId}`,
          },
        });
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        this.logger.warn(`Failed to notify vendor for order ${params.orderId}: ${message}`);
      }
    }
  }
}
