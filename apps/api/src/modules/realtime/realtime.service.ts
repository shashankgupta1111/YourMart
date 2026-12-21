import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
  Optional,
} from '@nestjs/common';
import * as crypto from 'crypto';
import type Redis from 'ioredis';
import { UserRole } from '@yourmart/shared-types';
import { PrismaService } from '../../core/database/prisma.service';
import { RedisService } from '../../core/redis/redis.service';
import { AuthenticatedUser } from '../auth/decorators/current-user.decorator';

export const REALTIME_CHANNEL = 'ym:realtime:events';

export const REALTIME_EVENTS = {
  ORDER_CREATED: 'order:created',
  ORDER_STATUS_CHANGED: 'order:status_changed',
  PAYMENT_STATUS_CHANGED: 'payment:status_changed',
  DELIVERY_JOB_AVAILABLE: 'delivery:job_available',
  DELIVERY_OFFER_RECEIVED: 'delivery:offer_received',
  DELIVERY_OFFER_EXPIRED: 'delivery:offer_expired',
  DELIVERY_ASSIGNED: 'delivery:assigned',
  DELIVERY_LOCATION_UPDATED: 'delivery:location_updated',
  INVENTORY_LOW_STOCK: 'inventory:low_stock',
} as const;

export interface RealtimeClient {
  id: string;
  user: AuthenticatedUser;
  rooms: Set<string>;
  send(event: string, data: unknown): void;
  close(code?: number, reason?: string): void;
}

export interface RoomAuthorizationResult {
  allowed: boolean;
  reason?: string;
}

export interface OrderCreatedEventPayload {
  orderId: string;
  orderNumber: string;
  shopId: string;
  userId: string;
  status: string;
  totalAmount: number;
  paymentMethod?: string;
  createdAt?: string;
}

export interface OrderStatusChangedEventPayload {
  orderId: string;
  orderNumber?: string;
  shopId: string;
  userId: string;
  previousStatus?: string;
  status: string;
  deliveryId?: string;
  actor?: string;
  reason?: string;
  updatedAt?: string;
}

export interface PaymentStatusChangedEventPayload {
  orderId: string;
  orderNumber?: string;
  shopId?: string;
  userId?: string;
  paymentId?: string;
  paymentStatus: string;
  provider?: string;
  updatedAt?: string;
}

export interface DeliveryLocationUpdatedEventPayload {
  deliveryId: string;
  orderId?: string;
  partnerId?: string;
  latitude: number;
  longitude: number;
  heading?: number | null;
  distanceRemainingKm?: number | null;
  etaMinutes?: number | null;
  recordedAt?: string;
}

export interface DeliveryOfferEventPayload {
  assignmentId: string;
  deliveryId: string;
  orderId: string;
  orderNumber: string;
  shopName: string;
  shopStreet: string;
  dropArea: string;
  distanceToShopKm: number;
  estimatedPayout: number;
  itemCount: number;
  expiresAt: string;
}

export interface InventoryLowStockEventPayload {
  shopId: string;
  shopProductId: string;
  productName?: string;
  quantity: number;
  threshold?: number;
}

interface PubSubEnvelope {
  instanceId: string;
  rooms: string[];
  event: string;
  data: unknown;
}

@Injectable()
export class RealtimeService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RealtimeService.name);
  private readonly instanceId = crypto.randomUUID();
  private readonly clients = new Map<string, RealtimeClient>();
  private readonly rooms = new Map<string, Set<string>>();
  private subscriber: Redis | null = null;
  private hasLoggedPubSubError = false;

  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly redisService?: RedisService,
  ) {}

  async onModuleInit(): Promise<void> {
    if (process.env.NODE_ENV === 'test' || process.env.VERCEL) {
      return;
    }
    const baseClient = this.redisService?.getClient() ?? null;
    if (!baseClient) {
      return;
    }
    if (baseClient.status === 'ready') {
      await this.initPubSubSubscriber();
    } else {
      // Wait until the primary Redis client connects before creating a Pub/Sub duplicate
      baseClient.once('ready', () => {
        void this.initPubSubSubscriber();
      });
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.subscriber) {
      try {
        await this.subscriber.unsubscribe(REALTIME_CHANNEL);
        await this.subscriber.quit();
      } catch {
        // ignore shutdown errors
      }
      this.subscriber = null;
    }
    for (const client of this.clients.values()) {
      client.close(1001, 'Server shutting down');
    }
    this.clients.clear();
    this.rooms.clear();
  }

  private async initPubSubSubscriber(): Promise<void> {
    const baseClient = this.redisService?.getClient() ?? null;
    if (!baseClient) {
      return;
    }
    try {
      this.subscriber = baseClient.duplicate();
      this.subscriber.on('ready', () => {
        this.hasLoggedPubSubError = false;
      });
      this.subscriber.on('error', (err: Error) => {
        if (!this.hasLoggedPubSubError) {
          this.hasLoggedPubSubError = true;
          const detail = err.message || (err as Error & { code?: string }).code || err.name;
          this.logger.warn(`Realtime Redis Pub/Sub unavailable (${detail}); using local delivery until reconnected.`);
        }
      });
      this.subscriber.on('message', (channel: string, rawMessage: string) => {
        if (channel !== REALTIME_CHANNEL) {
          return;
        }
        try {
          const envelope = JSON.parse(rawMessage) as PubSubEnvelope;
          if (envelope.instanceId === this.instanceId) {
            return; // Already delivered locally
          }
          this.deliverLocally(envelope.rooms, envelope.event, envelope.data);
        } catch (err: unknown) {
          const message = err instanceof Error ? err.message : String(err);
          this.logger.warn(`Failed to parse Pub/Sub realtime message: ${message}`);
        }
      });
      await this.subscriber.subscribe(REALTIME_CHANNEL);
      this.logger.log(`Subscribed to Redis Pub/Sub channel "${REALTIME_CHANNEL}"`);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.warn(
        `Realtime Redis Pub/Sub unavailable, using single-instance fan-out: ${message}`,
      );
      this.subscriber = null;
    }
  }

  registerClient(client: RealtimeClient): string[] {
    this.clients.set(client.id, client);
    const autoRooms: string[] = [`user:${client.user.sub}`];
    if (client.user.role === UserRole.ADMIN) {
      autoRooms.push('admin:ops');
    }

    for (const room of autoRooms) {
      this.addClientToRoom(client, room);
    }

    return autoRooms;
  }

  unregisterClient(clientId: string): void {
    const client = this.clients.get(clientId);
    if (!client) {
      return;
    }
    for (const room of Array.from(client.rooms)) {
      this.removeClientFromRoom(client, room);
    }
    this.clients.delete(clientId);
  }

  getClientCount(): number {
    return this.clients.size;
  }

  getRoomMemberCount(room: string): number {
    return this.rooms.get(room)?.size ?? 0;
  }

  /**
   * Authorize whether an authenticated user is permitted to join a given realtime room.
   */
  async authorizeRoomJoin(
    user: AuthenticatedUser,
    room: string,
  ): Promise<RoomAuthorizationResult> {
    const trimmed = room.trim();
    if (!trimmed) {
      return { allowed: false, reason: 'INVALID_ROOM' };
    }

    if (trimmed === 'admin:ops') {
      if (user.role === UserRole.ADMIN) {
        return { allowed: true };
      }
      return { allowed: false, reason: 'ADMIN_ROLE_REQUIRED' };
    }

    if (trimmed.startsWith('user:')) {
      const targetUserId = trimmed.slice('user:'.length);
      if (targetUserId && (user.sub === targetUserId || user.role === UserRole.ADMIN)) {
        return { allowed: true };
      }
      return { allowed: false, reason: 'USER_ROOM_FORBIDDEN' };
    }

    if (trimmed.startsWith('shop:')) {
      const shopId = trimmed.slice('shop:'.length);
      if (!shopId) {
        return { allowed: false, reason: 'INVALID_SHOP_ID' };
      }
      if (user.role === UserRole.ADMIN) {
        return { allowed: true };
      }
      if (user.role !== UserRole.VENDOR) {
        return { allowed: false, reason: 'VENDOR_ROLE_REQUIRED' };
      }

      const shop = await this.prisma.shop.findUnique({
        where: { id: shopId },
        select: {
          id: true,
          vendorId: true,
          vendor: { select: { userId: true } },
        },
      });
      if (!shop) {
        return { allowed: false, reason: 'SHOP_NOT_FOUND' };
      }

      const ownsShop =
        (Boolean(user.vendorId) && shop.vendorId === user.vendorId) ||
        shop.vendor?.userId === user.sub;
      return ownsShop
        ? { allowed: true }
        : { allowed: false, reason: 'SHOP_OWNERSHIP_MISMATCH' };
    }

    if (trimmed.startsWith('order:')) {
      const orderId = trimmed.slice('order:'.length);
      if (!orderId) {
        return { allowed: false, reason: 'INVALID_ORDER_ID' };
      }
      if (user.role === UserRole.ADMIN) {
        return { allowed: true };
      }

      const order = await this.prisma.order.findUnique({
        where: { id: orderId },
        select: {
          id: true,
          userId: true,
          shop: {
            select: {
              vendorId: true,
              vendor: { select: { userId: true } },
            },
          },
          delivery: {
            select: {
              assignments: {
                where: { status: 'ACCEPTED' },
                select: {
                  partnerId: true,
                  partner: { select: { userId: true } },
                },
              },
            },
          },
        },
      });

      if (!order) {
        return { allowed: false, reason: 'ORDER_NOT_FOUND' };
      }

      if (order.userId === user.sub) {
        return { allowed: true };
      }

      if (
        user.role === UserRole.VENDOR &&
        ((Boolean(user.vendorId) && order.shop?.vendorId === user.vendorId) ||
          order.shop?.vendor?.userId === user.sub)
      ) {
        return { allowed: true };
      }

      if (user.role === UserRole.DELIVERY_PARTNER) {
        const assignments = order.delivery?.assignments ?? [];
        const isAssignedDriver = assignments.some(
          (a) =>
            (Boolean(user.partnerId) && a.partnerId === user.partnerId) ||
            a.partner?.userId === user.sub,
        );
        if (isAssignedDriver) {
          return { allowed: true };
        }
      }

      return { allowed: false, reason: 'ORDER_ACCESS_FORBIDDEN' };
    }

    if (trimmed.startsWith('delivery:')) {
      const deliveryId = trimmed.slice('delivery:'.length);
      if (!deliveryId) {
        return { allowed: false, reason: 'INVALID_DELIVERY_ID' };
      }
      if (user.role === UserRole.ADMIN) {
        return { allowed: true };
      }

      const delivery = await this.prisma.delivery.findUnique({
        where: { id: deliveryId },
        select: {
          id: true,
          order: {
            select: {
              userId: true,
              shop: {
                select: {
                  vendorId: true,
                  vendor: { select: { userId: true } },
                },
              },
            },
          },
          assignments: {
            where: { status: 'ACCEPTED' },
            select: {
              partnerId: true,
              partner: { select: { userId: true } },
            },
          },
        },
      });

      if (!delivery) {
        return { allowed: false, reason: 'DELIVERY_NOT_FOUND' };
      }

      if (delivery.order?.userId === user.sub) {
        return { allowed: true };
      }

      if (
        user.role === UserRole.VENDOR &&
        ((Boolean(user.vendorId) &&
          delivery.order?.shop?.vendorId === user.vendorId) ||
          delivery.order?.shop?.vendor?.userId === user.sub)
      ) {
        return { allowed: true };
      }

      if (user.role === UserRole.DELIVERY_PARTNER) {
        const isAssignedDriver = (delivery.assignments ?? []).some(
          (a) =>
            (Boolean(user.partnerId) && a.partnerId === user.partnerId) ||
            a.partner?.userId === user.sub,
        );
        if (isAssignedDriver) {
          return { allowed: true };
        }
      }

      return { allowed: false, reason: 'DELIVERY_ACCESS_FORBIDDEN' };
    }

    if (trimmed.startsWith('fleet:city:')) {
      const city = trimmed.slice('fleet:city:'.length).trim();
      if (!city) {
        return { allowed: false, reason: 'INVALID_CITY' };
      }
      if (user.role === UserRole.ADMIN) {
        return { allowed: true };
      }
      if (user.role !== UserRole.DELIVERY_PARTNER) {
        return { allowed: false, reason: 'DELIVERY_PARTNER_ROLE_REQUIRED' };
      }

      const partner = await this.prisma.deliveryPartner.findUnique({
        where: { userId: user.sub },
        select: { id: true, isVerified: true },
      });
      if (partner?.isVerified) {
        return { allowed: true };
      }
      return { allowed: false, reason: 'DELIVERY_PARTNER_NOT_VERIFIED' };
    }

    return { allowed: false, reason: 'UNKNOWN_ROOM_PATTERN' };
  }

  async joinRoom(
    clientId: string,
    room: string,
  ): Promise<{ joined: boolean; room: string; reason?: string }> {
    const client = this.clients.get(clientId);
    if (!client) {
      return { joined: false, room, reason: 'CLIENT_NOT_FOUND' };
    }

    const auth = await this.authorizeRoomJoin(client.user, room);
    if (!auth.allowed) {
      return { joined: false, room, reason: auth.reason };
    }

    this.addClientToRoom(client, room.trim());
    return { joined: true, room: room.trim() };
  }

  leaveRoom(clientId: string, room: string): boolean {
    const client = this.clients.get(clientId);
    if (!client) {
      return false;
    }
    return this.removeClientFromRoom(client, room.trim());
  }

  async emitToRooms(
    targetRooms: string[],
    event: string,
    data: unknown,
  ): Promise<void> {
    const uniqueRooms = Array.from(
      new Set(targetRooms.map((r) => r.trim()).filter((r) => r.length > 0)),
    );
    if (uniqueRooms.length === 0) {
      return;
    }

    this.deliverLocally(uniqueRooms, event, data);

    const publisher = this.redisService?.getClient() ?? null;
    if (publisher && (!publisher.status || publisher.status === 'ready')) {
      const envelope: PubSubEnvelope = {
        instanceId: this.instanceId,
        rooms: uniqueRooms,
        event,
        data,
      };
      try {
        await publisher.publish(REALTIME_CHANNEL, JSON.stringify(envelope));
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        this.logger.warn(
          `Redis Pub/Sub publish failed for event "${event}": ${message}`,
        );
      }
    }
  }

  async emitOrderCreated(payload: OrderCreatedEventPayload): Promise<void> {
    await this.emitToRooms(
      [`shop:${payload.shopId}`, `user:${payload.userId}`, 'admin:ops'],
      REALTIME_EVENTS.ORDER_CREATED,
      {
        ...payload,
        createdAt: payload.createdAt ?? new Date().toISOString(),
      },
    );
  }

  async emitOrderStatusChanged(
    payload: OrderStatusChangedEventPayload,
  ): Promise<void> {
    const rooms = [
      `order:${payload.orderId}`,
      `shop:${payload.shopId}`,
      `user:${payload.userId}`,
      'admin:ops',
    ];
    if (payload.deliveryId) {
      rooms.push(`delivery:${payload.deliveryId}`);
    }
    await this.emitToRooms(rooms, REALTIME_EVENTS.ORDER_STATUS_CHANGED, {
      ...payload,
      updatedAt: payload.updatedAt ?? new Date().toISOString(),
    });
  }

  async emitPaymentStatusChanged(
    payload: PaymentStatusChangedEventPayload,
  ): Promise<void> {
    const rooms = [`order:${payload.orderId}`, 'admin:ops'];
    if (payload.shopId) {
      rooms.push(`shop:${payload.shopId}`);
    }
    if (payload.userId) {
      rooms.push(`user:${payload.userId}`);
    }
    await this.emitToRooms(rooms, REALTIME_EVENTS.PAYMENT_STATUS_CHANGED, {
      ...payload,
      updatedAt: payload.updatedAt ?? new Date().toISOString(),
    });
  }

  async emitDeliveryLocationUpdated(
    payload: DeliveryLocationUpdatedEventPayload,
  ): Promise<void> {
    const rooms = [`delivery:${payload.deliveryId}`];
    if (payload.orderId) {
      rooms.push(`order:${payload.orderId}`);
    }
    await this.emitToRooms(rooms, REALTIME_EVENTS.DELIVERY_LOCATION_UPDATED, {
      ...payload,
      recordedAt: payload.recordedAt ?? new Date().toISOString(),
    });
  }

  async emitInventoryLowStock(
    payload: InventoryLowStockEventPayload,
  ): Promise<void> {
    await this.emitToRooms(
      [`shop:${payload.shopId}`, 'admin:ops'],
      REALTIME_EVENTS.INVENTORY_LOW_STOCK,
      payload,
    );
  }

  private deliverLocally(
    targetRooms: string[],
    event: string,
    data: unknown,
  ): void {
    const deliveredClientIds = new Set<string>();
    for (const room of targetRooms) {
      const members = this.rooms.get(room);
      if (!members) {
        continue;
      }
      for (const clientId of members) {
        if (deliveredClientIds.has(clientId)) {
          continue;
        }
        const client = this.clients.get(clientId);
        if (!client) {
          continue;
        }
        deliveredClientIds.add(clientId);
        try {
          client.send(event, data);
        } catch (err: unknown) {
          const message = err instanceof Error ? err.message : String(err);
          this.logger.warn(
            `Failed to send event "${event}" to client ${clientId}: ${message}`,
          );
        }
      }
    }
  }

  private addClientToRoom(client: RealtimeClient, room: string): void {
    client.rooms.add(room);
    let members = this.rooms.get(room);
    if (!members) {
      members = new Set<string>();
      this.rooms.set(room, members);
    }
    members.add(client.id);
  }

  private removeClientFromRoom(client: RealtimeClient, room: string): boolean {
    const removed = client.rooms.delete(room);
    const members = this.rooms.get(room);
    if (members) {
      members.delete(client.id);
      if (members.size === 0) {
        this.rooms.delete(room);
      }
    }
    return removed;
  }
}
