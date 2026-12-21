import { MobileAccountType } from '@yourmart/shared-types';
import { getApiBaseUrl } from './apiClientFactory';
import { registerAccountCleanupHook } from '../stores/sessionRegistryStore';

export const REALTIME_EVENTS = {
  CONNECTED: 'connected',
  ORDER_CREATED: 'order:created',
  ORDER_STATUS_CHANGED: 'order:status_changed',
  PAYMENT_STATUS_CHANGED: 'payment:status_changed',
  DELIVERY_JOB_AVAILABLE: 'delivery:job_available',
  DELIVERY_OFFER_RECEIVED: 'delivery:offer_received',
  DELIVERY_OFFER_EXPIRED: 'delivery:offer_expired',
  DELIVERY_ASSIGNED: 'delivery:assigned',
  DELIVERY_LOCATION_UPDATED: 'delivery:location_updated',
  INVENTORY_LOW_STOCK: 'inventory:low_stock',
  ROOM_JOINED: 'room:joined',
  ROOM_LEFT: 'room:left',
  ROOM_ERROR: 'room:error',
  PONG: 'pong',
  ERROR: 'error',
} as const;

export type RealtimeEventName = (typeof REALTIME_EVENTS)[keyof typeof REALTIME_EVENTS] | string;

export interface OrderCreatedPayload {
  orderId: string;
  orderNumber: string;
  shopId: string;
  userId: string;
  status: string;
  totalAmount: number;
  paymentMethod?: string;
  createdAt?: string;
}

export interface OrderStatusChangedPayload {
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

export interface PaymentStatusChangedPayload {
  orderId: string;
  orderNumber?: string;
  shopId?: string;
  userId?: string;
  paymentId?: string;
  paymentStatus: string;
  provider?: string;
  updatedAt?: string;
}

export interface DeliveryLocationUpdatedPayload {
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

export interface InventoryLowStockPayload {
  shopId: string;
  shopProductId: string;
  productName?: string;
  quantity: number;
  threshold?: number;
}

export interface RealtimeIncomingMessage {
  accountType: MobileAccountType;
  event: RealtimeEventName;
  data: Record<string, unknown>;
}

export type RealtimeConnectionState =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'reconnecting';

export interface RealtimeSessionBinding {
  accountType: MobileAccountType;
  accessToken: string;
  userId: string;
}

export interface WebSocketLike {
  readyState: number;
  onopen: ((event: unknown) => void) | null;
  onmessage: ((event: { data: unknown }) => void) | null;
  onerror: ((event: unknown) => void) | null;
  onclose: ((event: unknown) => void) | null;
  send(data: string): void;
  close(code?: number, reason?: string): void;
}

export type WebSocketFactory = (
  url: string,
  protocols?: string | string[],
  options?: { headers?: Record<string, string> },
) => WebSocketLike;

export interface RealtimeClientOptions {
  wsFactory?: WebSocketFactory;
  baseReconnectDelayMs?: number;
  maxReconnectDelayMs?: number;
  heartbeatIntervalMs?: number;
}

type EventListener = (message: RealtimeIncomingMessage) => void;
type ReconnectListener = (accountType: MobileAccountType) => void;
type StateListener = (state: RealtimeConnectionState) => void;

const WS_READY_STATE_OPEN = 1;
const DEFAULT_BASE_RECONNECT_DELAY_MS = 1_000;
const DEFAULT_MAX_RECONNECT_DELAY_MS = 30_000;
const DEFAULT_HEARTBEAT_INTERVAL_MS = 25_000;

export function buildRealtimeWsUrl(
  apiBaseUrl: string = getApiBaseUrl(),
  accessToken?: string,
): string {
  const withoutApiPrefix = apiBaseUrl
    .replace(/\/+$/, '')
    .replace(/\/api\/v\d+$/i, '');
  const wsBase = withoutApiPrefix
    .replace(/^https:\/\//i, 'wss://')
    .replace(/^http:\/\//i, 'ws://');

  const endpoint = `${wsBase}/realtime`;
  if (!accessToken) {
    return endpoint;
  }

  return `${endpoint}?token=${encodeURIComponent(accessToken)}`;
}

function defaultWebSocketFactory(
  url: string,
  protocols?: string | string[],
  options?: { headers?: Record<string, string> },
): WebSocketLike {
  const GlobalWs = (
    globalThis as unknown as {
      WebSocket?: new (
        url: string,
        protocols?: string | string[],
        options?: { headers?: Record<string, string> },
      ) => WebSocketLike;
    }
  ).WebSocket;

  if (!GlobalWs) {
    throw new Error('Global WebSocket implementation is not available in this runtime.');
  }

  return new GlobalWs(url, protocols, options);
}

export class RealtimeClient {
  private readonly wsFactory: WebSocketFactory;
  private readonly baseReconnectDelayMs: number;
  private readonly maxReconnectDelayMs: number;
  private readonly heartbeatIntervalMs: number;

  private ws: WebSocketLike | null = null;
  private state: RealtimeConnectionState = 'disconnected';
  private binding: RealtimeSessionBinding | null = null;
  private desiredRooms = new Set<string>();
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private reconnectAttempt = 0;
  private hasConnectedOnce = false;
  private manuallyDisconnected = true;

  private readonly eventListeners = new Set<EventListener>();
  private readonly reconnectListeners = new Set<ReconnectListener>();
  private readonly stateListeners = new Set<StateListener>();

  constructor(options: RealtimeClientOptions = {}) {
    this.wsFactory = options.wsFactory ?? defaultWebSocketFactory;
    this.baseReconnectDelayMs =
      options.baseReconnectDelayMs ?? DEFAULT_BASE_RECONNECT_DELAY_MS;
    this.maxReconnectDelayMs =
      options.maxReconnectDelayMs ?? DEFAULT_MAX_RECONNECT_DELAY_MS;
    this.heartbeatIntervalMs =
      options.heartbeatIntervalMs ?? DEFAULT_HEARTBEAT_INTERVAL_MS;
  }

  getState(): RealtimeConnectionState {
    return this.state;
  }

  getActiveAccountType(): MobileAccountType | null {
    return this.binding?.accountType ?? null;
  }

  getDesiredRooms(): string[] {
    return Array.from(this.desiredRooms);
  }

  getReconnectAttempt(): number {
    return this.reconnectAttempt;
  }

  connect(session: RealtimeSessionBinding, initialRooms: string[] = []): void {
    const isSameBinding =
      this.binding &&
      this.binding.accountType === session.accountType &&
      this.binding.userId === session.userId &&
      this.binding.accessToken === session.accessToken;

    if (isSameBinding && this.ws && this.state !== 'disconnected') {
      for (const room of initialRooms) {
        this.subscribeRoom(room);
      }
      return;
    }

    // Strict isolation: tear down any prior account socket or pending timers before binding.
    this.disconnect();

    this.binding = { ...session };
    this.manuallyDisconnected = false;
    this.hasConnectedOnce = false;
    this.reconnectAttempt = 0;

    this.desiredRooms.add(`user:${session.userId}`);
    for (const room of initialRooms) {
      if (room.trim().length > 0) {
        this.desiredRooms.add(room.trim());
      }
    }

    this.openSocket();
  }

  disconnect(): void {
    this.manuallyDisconnected = true;
    this.clearReconnectTimer();
    this.clearHeartbeatTimer();
    this.hasConnectedOnce = false;
    this.reconnectAttempt = 0;
    this.binding = null;
    this.desiredRooms.clear();

    const currentWs = this.ws;
    this.ws = null;
    if (currentWs) {
      currentWs.onopen = null;
      currentWs.onmessage = null;
      currentWs.onerror = null;
      currentWs.onclose = null;
      try {
        currentWs.close(1000, 'Client disconnected');
      } catch {
        // Ignore socket close failures during teardown
      }
    }

    this.setState('disconnected');
  }

  subscribeRoom(room: string): void {
    const trimmed = room.trim();
    if (!trimmed || !this.binding) {
      return;
    }
    const alreadyTracked = this.desiredRooms.has(trimmed);
    this.desiredRooms.add(trimmed);
    if (!alreadyTracked && this.isSocketOpen()) {
      this.sendJson('room:join', { room: trimmed });
    }
  }

  unsubscribeRoom(room: string): void {
    const trimmed = room.trim();
    if (!trimmed) {
      return;
    }
    if (this.desiredRooms.delete(trimmed) && this.isSocketOpen()) {
      this.sendJson('room:leave', { room: trimmed });
    }
  }

  subscribeOrder(orderId: string): void {
    if (orderId.trim().length > 0) {
      this.subscribeRoom(`order:${orderId.trim()}`);
    }
  }

  unsubscribeOrder(orderId: string): void {
    if (orderId.trim().length > 0) {
      this.unsubscribeRoom(`order:${orderId.trim()}`);
    }
  }

  subscribeShop(shopId: string): void {
    if (shopId.trim().length > 0) {
      this.subscribeRoom(`shop:${shopId.trim()}`);
    }
  }

  unsubscribeShop(shopId: string): void {
    if (shopId.trim().length > 0) {
      this.unsubscribeRoom(`shop:${shopId.trim()}`);
    }
  }

  subscribeDelivery(deliveryId: string): void {
    if (deliveryId.trim().length > 0) {
      this.subscribeRoom(`delivery:${deliveryId.trim()}`);
    }
  }

  unsubscribeDelivery(deliveryId: string): void {
    if (deliveryId.trim().length > 0) {
      this.unsubscribeRoom(`delivery:${deliveryId.trim()}`);
    }
  }

  syncScopedRooms(prefix: 'shop:' | 'delivery:' | 'order:', activeIds: string[]): void {
    const targetRooms = new Set(
      activeIds.filter((id) => id.trim().length > 0).map((id) => `${prefix}${id.trim()}`),
    );

    for (const existing of Array.from(this.desiredRooms)) {
      if (existing.startsWith(prefix) && !targetRooms.has(existing)) {
        this.unsubscribeRoom(existing);
      }
    }
    for (const target of targetRooms) {
      this.subscribeRoom(target);
    }
  }

  onEvent(listener: EventListener): () => void {
    this.eventListeners.add(listener);
    return () => {
      this.eventListeners.delete(listener);
    };
  }

  onReconnect(listener: ReconnectListener): () => void {
    this.reconnectListeners.add(listener);
    return () => {
      this.reconnectListeners.delete(listener);
    };
  }

  onStateChange(listener: StateListener): () => void {
    this.stateListeners.add(listener);
    return () => {
      this.stateListeners.delete(listener);
    };
  }

  private openSocket(): void {
    if (this.manuallyDisconnected || !this.binding) {
      return;
    }

    const currentBinding = this.binding;
    this.clearReconnectTimer();
    this.setState(this.hasConnectedOnce ? 'reconnecting' : 'connecting');

    const url = buildRealtimeWsUrl(getApiBaseUrl(), currentBinding.accessToken);
    const socket = this.wsFactory(url, undefined, {
      headers: {
        Authorization: `Bearer ${currentBinding.accessToken}`,
        'X-YourMart-Account-Type': currentBinding.accountType,
      },
    });
    this.ws = socket;

    socket.onopen = () => {
      if (this.manuallyDisconnected || this.ws !== socket || !this.binding) {
        return;
      }

      const isReconnect = this.hasConnectedOnce;
      this.hasConnectedOnce = true;
      this.reconnectAttempt = 0;
      this.setState('connected');

      for (const room of this.desiredRooms) {
        this.sendJson('room:join', { room });
      }

      this.startHeartbeat();

      if (isReconnect) {
        for (const listener of this.reconnectListeners) {
          listener(this.binding.accountType);
        }
      }
    };

    socket.onmessage = (rawEvent) => {
      if (this.manuallyDisconnected || this.ws !== socket || !this.binding) {
        return;
      }

      const parsed = this.parseIncomingMessage(rawEvent.data);
      if (!parsed) {
        return;
      }

      const envelope: RealtimeIncomingMessage = {
        accountType: this.binding.accountType,
        event: parsed.event,
        data: parsed.data,
      };
      for (const listener of this.eventListeners) {
        listener(envelope);
      }
    };

    socket.onerror = () => {
      // Errors are followed by onclose in WebSocket lifecycle; reconnect is handled there.
    };

    socket.onclose = () => {
      this.clearHeartbeatTimer();
      if (this.ws === socket) {
        this.ws = null;
      }
      if (this.manuallyDisconnected || !this.binding) {
        this.setState('disconnected');
        return;
      }

      this.scheduleReconnect();
    };
  }

  private scheduleReconnect(): void {
    if (this.manuallyDisconnected || !this.binding || this.reconnectTimer !== null) {
      return;
    }

    const delayMs = Math.min(
      this.maxReconnectDelayMs,
      this.baseReconnectDelayMs * Math.pow(2, this.reconnectAttempt),
    );
    this.reconnectAttempt += 1;
    this.setState('reconnecting');

    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.openSocket();
    }, delayMs);
  }

  private startHeartbeat(): void {
    this.clearHeartbeatTimer();
    if (this.heartbeatIntervalMs <= 0) {
      return;
    }

    this.heartbeatTimer = setInterval(() => {
      if (this.isSocketOpen()) {
        this.sendJson('ping', {});
      }
    }, this.heartbeatIntervalMs);
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private clearHeartbeatTimer(): void {
    if (this.heartbeatTimer !== null) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private isSocketOpen(): boolean {
    return this.ws !== null && this.ws.readyState === WS_READY_STATE_OPEN;
  }

  private sendJson(event: string, data: Record<string, unknown>): void {
    if (!this.isSocketOpen() || !this.ws) {
      return;
    }
    this.ws.send(JSON.stringify({ event, data }));
  }

  private parseIncomingMessage(
    rawData: unknown,
  ): { event: string; data: Record<string, unknown> } | null {
    if (typeof rawData !== 'string' || rawData.trim().length === 0) {
      return null;
    }

    try {
      const parsed = JSON.parse(rawData) as {
        event?: unknown;
        data?: unknown;
      };
      if (typeof parsed.event !== 'string' || parsed.event.length === 0) {
        return null;
      }
      const data =
        typeof parsed.data === 'object' && parsed.data !== null && !Array.isArray(parsed.data)
          ? (parsed.data as Record<string, unknown>)
          : {};
      return { event: parsed.event, data };
    } catch {
      return null;
    }
  }

  private setState(nextState: RealtimeConnectionState): void {
    if (this.state === nextState) {
      return;
    }
    this.state = nextState;
    for (const listener of this.stateListeners) {
      listener(nextState);
    }
  }
}

export const realtimeClient = new RealtimeClient();

export function handleRealtimeAccountCleanup(accountType: MobileAccountType): void {
  if (realtimeClient.getActiveAccountType() === accountType) {
    realtimeClient.disconnect();
  }
}

registerAccountCleanupHook(handleRealtimeAccountCleanup);
