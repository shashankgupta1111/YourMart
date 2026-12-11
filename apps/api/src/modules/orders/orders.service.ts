import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  ConflictException,
  Logger,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { PrismaService } from '../../core/database/prisma.service';
import { InventoryService } from '../inventory/inventory.service';
import { CheckoutService } from '../checkout/checkout.service';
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
    return await this.prisma.$transaction(async (tx) => {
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
          shop: { select: { id: true, name: true, street: true, city: true } },
          address: true,
          payments: true,
          statusHistory: { orderBy: { createdAt: 'asc' } },
        },
      });
    });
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
        shop: true,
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

    return await this.prisma.$transaction(async (tx) => {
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

      // Update Order status
      const updated = await tx.order.update({
        where: { id: orderId },
        data: { status: nextStatus },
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

      return updated;
    });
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
}
