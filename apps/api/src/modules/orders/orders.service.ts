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
import {
  FEATURE_FLAG_KEYS,
  FeatureFlagsService,
} from '../auth/feature-flags.service';
import { DeliveryService } from '../delivery/delivery.service';
import { DeliveryDispatchService } from '../delivery/delivery-dispatch.service';
import { CreateOrderDto } from './dto/create-order.dto';
import { STOCK_RESERVATION_TTL_MINUTES } from '@yourmart/shared-constants';
import { generateOrderNumber } from '@yourmart/shared-utils';
import {
  DeliveryMode,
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
    @Optional() private readonly featureFlagsService?: FeatureFlagsService,
    @Optional() @Inject(forwardRef(() => DeliveryService))
    private readonly deliveryService?: DeliveryService,
    @Optional() @Inject(forwardRef(() => DeliveryDispatchService))
    private readonly deliveryDispatchService?: DeliveryDispatchService,
  ) {}

  /**
   * Create order from active cart: calculates final fees, atomically reserves inventory, snapshots items, clears cart
   */
  async createOrder(userId: string, dto: CreateOrderDto) {
    await this.featureFlagsService?.assertNotEnabled(
      FEATURE_FLAG_KEYS.MAINTENANCE_MODE,
      'Platform is currently under scheduled maintenance. New orders are temporarily paused.',
      { serviceUnavailable: true },
    );

    if (dto.paymentMethod === PaymentMethod.CASH_ON_DELIVERY) {
      await this.featureFlagsService?.assertEnabled(
        FEATURE_FLAG_KEYS.COD_ENABLED,
        'Cash on Delivery is currently disabled. Please pay online.',
      );
    } else if (dto.paymentMethod === PaymentMethod.ONLINE_RAZORPAY) {
      await this.featureFlagsService?.assertEnabled(
        FEATURE_FLAG_KEYS.ONLINE_PAYMENTS_ENABLED,
        'Online payments are temporarily disabled. Please use Cash on Delivery.',
      );
    }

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

      // Step C: Create OrderItem historical snapshots (including variant snapshot if selected)
      await tx.orderItem.createMany({
        data: calc.items.map((i) => ({
          orderId: order.id,
          shopProductId: i.shopProductId,
          variantId: i.variantId ?? null,
          variantName: i.variantName ?? null,
          productName: i.productName,
          unitPrice: i.unitPrice,
          quantity: i.quantity,
          totalPrice: i.totalPrice,
        })),
      });

      // Step C2: Record coupon redemption if a coupon was applied
      if (calc.appliedCoupon && tx.couponRedemption?.create) {
        await tx.couponRedemption.create({
          data: {
            couponId: calc.appliedCoupon.id,
            userId,
            orderId: order.id,
            discountAmount: calc.appliedCoupon.discountAmount,
          },
        });
      }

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
      if (actorRole === 'CUSTOMER') {
        if (order.userId !== actorId) {
          throw new ForbiddenException('Cannot cancel an order belonging to another customer.');
        }
        if (
          currentStatus !== OrderStatus.PENDING &&
          currentStatus !== OrderStatus.ACCEPTED
        ) {
          throw new ForbiddenException(
            'Orders can only be cancelled while PENDING or ACCEPTED.',
          );
        }
        await this.featureFlagsService?.assertEnabled(
          FEATURE_FLAG_KEYS.ORDER_CANCELLATION_ENABLED,
          'Self-service order cancellation is currently disabled. Please contact support.',
        );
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
      deliveryMode: order.deliveryMode as unknown as DeliveryMode,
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
        shop: {
          select: {
            id: true,
            name: true,
            street: true,
            city: true,
            vendorId: true,
            latitude: true,
            longitude: true,
          },
        },
        user: { select: { id: true, name: true, phone: true } },
        address: true,
        payments: true,
        statusHistory: { orderBy: { createdAt: 'asc' } },
        delivery: {
          select: {
            id: true,
            status: true,
            otp: true,
            pickedUpAt: true,
            deliveredAt: true,
            assignments: {
              where: { status: 'ACCEPTED' },
              select: {
                partner: {
                  select: {
                    id: true,
                    userId: true,
                    vehicleType: true,
                    currentLat: true,
                    currentLng: true,
                    lastLocationAt: true,
                    averageRating: true,
                    user: { select: { name: true } },
                  },
                },
              },
            },
            trackingEvents: {
              orderBy: { createdAt: 'desc' },
              take: 25,
              select: {
                id: true,
                latitude: true,
                longitude: true,
                heading: true,
                createdAt: true,
              },
            },
          },
        },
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
    if (role === UserRole.DELIVERY_PARTNER) {
      const isAssignedDriver = Boolean(
        order.delivery?.assignments?.some((a) => a.partner?.userId === userId),
      );
      if (!isAssignedDriver) {
        throw new ForbiddenException('Access denied: You are not assigned to this delivery');
      }
      // Never expose delivery handover OTP to delivery partners
      if (order.delivery) {
        order.delivery.otp = null;
      }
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
   * One-Tap Reorder: checks current stock & live prices for a past order and repopulates the customer's cart
   */
  async reorderFromOrder(userId: string, orderId: string, replaceExisting = true) {
    await this.featureFlagsService?.assertEnabled(
      FEATURE_FLAG_KEYS.ONE_TAP_REORDER_ENABLED,
      'One-tap reorder is currently disabled by administration.',
    );

    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: {
        shop: true,
        items: {
          include: {
            variant: true,
            shopProduct: {
              include: {
                product: true,
                inventory: true,
              },
            },
          },
        },
      },
    });

    if (!order || order.userId !== userId) {
      throw new NotFoundException(`Order ${orderId} not found`);
    }

    if (!order.shop.isOpen) {
      throw new BadRequestException(
        `"${order.shop.name}" is currently closed and not accepting orders.`,
      );
    }

    const existingCart = await this.prisma.cart.findFirst({
      where: { userId, items: { some: {} } },
      include: { shop: { select: { name: true } } },
    });

    if (existingCart && existingCart.shopId !== order.shopId && !replaceExisting) {
      throw new ConflictException({
        code: 'CART_DIFFERENT_SHOP_CONFLICT',
        message: `Your cart already has items from "${existingCart.shop.name}". Replace cart with items from "${order.shop.name}"?`,
        existingShopName: existingCart.shop.name,
        newShopName: order.shop.name,
      });
    }

    const addedItems: Array<{
      shopProductId: string;
      variantId: string | null;
      productName: string;
      quantity: number;
      currentPrice: number;
    }> = [];
    const skippedItems: Array<{
      productName: string;
      reason: string;
    }> = [];
    const priceChangedItems: Array<{
      productName: string;
      previousPrice: number;
      currentPrice: number;
    }> = [];

    for (const item of order.items) {
      const sp = item.shopProduct;
      if (!sp || !sp.isActive) {
        skippedItems.push({
          productName: item.productName,
          reason: 'No longer available',
        });
        continue;
      }

      const available = sp.inventory ? Math.max(sp.inventory.quantity, 0) : 0;
      if (available <= 0) {
        skippedItems.push({
          productName: item.productName,
          reason: 'Out of stock',
        });
        continue;
      }

      const quantityToAdd = Math.min(item.quantity, available);
      const currentPrice = item.variant ? Number(item.variant.price) : Number(sp.price);
      const previousPrice = Number(item.unitPrice);

      if (Math.abs(currentPrice - previousPrice) >= 0.01) {
        priceChangedItems.push({
          productName: item.productName,
          previousPrice,
          currentPrice,
        });
      }

      addedItems.push({
        shopProductId: item.shopProductId,
        variantId: item.variant ? item.variant.id : null,
        productName: sp.product?.name ?? item.productName,
        quantity: quantityToAdd,
        currentPrice,
      });
    }

    if (addedItems.length === 0) {
      throw new ConflictException(
        'None of the items from this order are currently in stock.',
      );
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.cart.deleteMany({ where: { userId } });
      const cart = await tx.cart.create({
        data: { userId, shopId: order.shopId },
      });
      await tx.cartItem.createMany({
        data: addedItems.map((item) => ({
          cartId: cart.id,
          shopProductId: item.shopProductId,
          variantId: item.variantId,
          quantity: item.quantity,
        })),
      });
    });

    this.logger.log(
      `[REORDER] User ${userId} reordered ${addedItems.length} item(s) from order ${order.orderNumber} (skipped: ${skippedItems.length})`,
    );

    return {
      shopId: order.shopId,
      shopName: order.shop.name,
      addedItems,
      skippedItems,
      priceChangedItems,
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
    deliveryMode?: DeliveryMode;
    actorRole: string;
    reason?: string;
  }): Promise<void> {
    if (
      params.nextStatus === OrderStatus.READY_FOR_PICKUP &&
      params.deliveryMode === DeliveryMode.YOURMART_MANAGED &&
      this.deliveryService &&
      this.deliveryDispatchService
    ) {
      try {
        const delivery = await this.deliveryService.createDeliveryForOrder(
          params.orderId,
          DeliveryMode.YOURMART_MANAGED,
        );
        await this.deliveryDispatchService.dispatchNextPartner(delivery.id);
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        this.logger.warn(
          `Auto-dispatch trigger failed for order ${params.orderId}: ${message}`,
        );
      }
    }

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
