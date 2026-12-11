import React, { ReactElement, ReactNode } from 'react';
import { NativeModules } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  OrderStatus,
  PaymentStatus,
  SubscriptionPlanTier,
  SubscriptionStatus,
  UserRole,
} from '@yourmart/shared-types';
import {
  clearApiClientCache,
  getApiClientForAccount,
} from '../src/services/apiClientFactory';
import {
  buildRealtimeWsUrl,
  handleRealtimeAccountCleanup,
  REALTIME_EVENTS,
  RealtimeClient,
  WebSocketLike,
} from '../src/services/realtime';
import {
  invalidateQueriesForRealtimeEvent,
  invalidateQueriesOnRealtimeReconnect,
} from '../src/app/providers/RealtimeProvider';
import {
  clearAllQueryCaches,
  getQueryClientForAccount,
} from '../src/app/providers/QueryProvider';
import {
  consumePendingNotificationRouteForAccount,
  registerDevicePushToken,
  resolveNotificationRoute,
} from '../src/services/notifications';
import { notificationsApi } from '../src/features/notifications/notificationsApi';
import * as notificationQueries from '../src/features/notifications/useNotificationQueries';
import { NotificationsScreen } from '../src/features/notifications/NotificationsScreen';
import {
  isRazorpayCancelledError,
  isRazorpayCheckoutError,
  openRazorpayCheckout,
  RazorpayCheckoutError,
} from '../src/services/razorpay';
import { CheckoutScreen } from '../src/features/customer/screens/CheckoutScreen';
import * as customerQueries from '../src/features/customer/hooks/useCustomerQueries';
import { SubscriptionScreen } from '../src/features/vendor/screens/SubscriptionScreen';
import * as vendorQueries from '../src/features/vendor/hooks/useVendorQueries';
import { useSessionRegistryStore } from '../src/stores/sessionRegistryStore';
import { useCustomerAddressStore } from '../src/stores/customer/addressStore';
import { AccountSession, SessionSlots } from '../src/types/session';

const mockNavigate = jest.fn();
const mockReplace = jest.fn();

jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('./mocks/reactNavigationMock'),
  useNavigation: () => ({
    navigate: mockNavigate,
    replace: mockReplace,
    goBack: jest.fn(),
  }),
}));

class MockWebSocket implements WebSocketLike {
  readyState = 0;
  onopen: ((event: unknown) => void) | null = null;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onerror: ((event: unknown) => void) | null = null;
  onclose: ((event: unknown) => void) | null = null;
  sentMessages: string[] = [];
  closeCalls: Array<{ code?: number; reason?: string }> = [];

  constructor(
    public readonly url: string,
    public readonly protocols?: string | string[],
    public readonly options?: { headers?: Record<string, string> },
  ) {}

  send(data: string): void {
    this.sentMessages.push(data);
  }

  close(code?: number, reason?: string): void {
    this.readyState = 3;
    this.closeCalls.push({ code, reason });
  }

  simulateOpen(): void {
    this.readyState = 1;
    this.onopen?.({});
  }

  simulateMessage(event: string, data: Record<string, unknown>): void {
    this.onmessage?.({ data: JSON.stringify({ event, data }) });
  }

  simulateClose(): void {
    this.readyState = 3;
    this.onclose?.({});
  }
}

function makeSession(accountType: UserRole.CUSTOMER | UserRole.VENDOR | UserRole.DELIVERY_PARTNER, id: string): AccountSession {
  return {
    accountType,
    accessToken: `jwt-${accountType.toLowerCase()}-${id}`,
    refreshToken: `refresh-${accountType.toLowerCase()}-${id}`,
    user: {
      id,
      phone: '9876543210',
      name: `${accountType} User`,
      role: accountType,
      accountType,
      isActive: true,
      createdAt: '2026-12-11T00:00:00.000Z',
    },
    updatedAt: '2026-12-11T00:00:00.000Z',
  };
}

interface ElementNode {
  type: unknown;
  props: {
    children?: ReactNode;
    testID?: string;
    onPress?: () => void | Promise<void>;
    [key: string]: unknown;
  };
}

interface DispatcherLike {
  useState: <S>(initial: S | (() => S)) => [S, (next: S | ((prev: S) => S)) => void];
  useRef: <T>(initial: T) => { current: T };
  useEffect: (effect: () => void | (() => void), deps?: readonly unknown[]) => void;
  useLayoutEffect: (effect: () => void | (() => void), deps?: readonly unknown[]) => void;
  useMemo: <T>(factory: () => T, deps?: readonly unknown[]) => T;
  useCallback: <T extends (...args: never[]) => unknown>(
    cb: T,
    deps?: readonly unknown[],
  ) => T;
  useDebugValue: <T>(value: T) => void;
  useContext: <T>(ctx: React.Context<T>) => T;
  useSyncExternalStore: <T>(
    subscribe: (onStoreChange: () => void) => () => void,
    getSnapshot: () => T,
  ) => T;
}

function createStatefulRenderer(renderFn: () => ReactElement) {
  const states: unknown[] = [];
  const refs: Array<{ current: unknown }> = [];

  return function render(): ReactElement {
    let stateIdx = 0;
    let refIdx = 0;

    const internals = (
      React as unknown as {
        __SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED: {
          ReactCurrentDispatcher: { current: DispatcherLike | null };
        };
      }
    ).__SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED;

    const previous = internals.ReactCurrentDispatcher.current;
    internals.ReactCurrentDispatcher.current = {
      useState: <S,>(initial: S | (() => S)) => {
        const idx = stateIdx++;
        if (!(idx in states)) {
          states[idx] =
            typeof initial === 'function' ? (initial as () => S)() : initial;
        }
        const setState = (next: S | ((prev: S) => S)) => {
          states[idx] =
            typeof next === 'function'
              ? (next as (prev: S) => S)(states[idx] as S)
              : next;
        };
        return [states[idx] as S, setState];
      },
      useRef: <T,>(initial: T) => {
        const idx = refIdx++;
        if (!refs[idx]) {
          refs[idx] = { current: initial };
        }
        return refs[idx] as { current: T };
      },
      useEffect: () => undefined,
      useLayoutEffect: () => undefined,
      useMemo: <T,>(factory: () => T) => factory(),
      useCallback: <T extends (...args: never[]) => unknown>(cb: T) => cb,
      useDebugValue: () => undefined,
      useContext: <T,>(ctx: React.Context<T>) =>
        (ctx as unknown as { _currentValue: T })._currentValue,
      useSyncExternalStore: <T,>(
        _subscribe: (onStoreChange: () => void) => () => void,
        getSnapshot: () => T,
      ) => getSnapshot(),
    };

    try {
      return renderFn();
    } finally {
      internals.ReactCurrentDispatcher.current = previous;
    }
  };
}

function findElements(
  node: ReactNode,
  predicate: (el: ElementNode) => boolean,
): ElementNode[] {
  const matches: ElementNode[] = [];
  if (!node || typeof node !== 'object') {
    return matches;
  }
  if (Array.isArray(node)) {
    for (const child of node) {
      matches.push(...findElements(child, predicate));
    }
    return matches;
  }
  const el = node as ElementNode;
  if (predicate(el)) {
    matches.push(el);
  }
  if (el.props?.children) {
    matches.push(...findElements(el.props.children, predicate));
  }
  return matches;
}

async function flushMicrotasks(ticks = 12): Promise<void> {
  for (let i = 0; i < ticks; i += 1) {
    await Promise.resolve();
  }
}

describe('YM-029 & YM-033 — Realtime WebSockets, Notifications & Razorpay Wiring', () => {
  beforeEach(async () => {
    jest.useFakeTimers();
    await AsyncStorage.clear();
    clearApiClientCache();
    clearAllQueryCaches();
    useSessionRegistryStore.getState().resetForTests();
    useCustomerAddressStore.getState().reset();
    mockNavigate.mockReset();
    mockReplace.mockReset();
    delete (NativeModules as Record<string, unknown>).RNRazorpayCheckout;
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  describe('1. Realtime WebSocket client, exponential backoff reconnect & query invalidation', () => {
    it('connects to /realtime with Bearer JWT, joins user/order/shop/delivery rooms, reconnects with exponential backoff, and invalidates TanStack queries', () => {
      const sockets: MockWebSocket[] = [];
      const client = new RealtimeClient({
        wsFactory: (url, protocols, options) => {
          const ws = new MockWebSocket(url, protocols, options);
          sockets.push(ws);
          return ws;
        },
        baseReconnectDelayMs: 1_000,
        maxReconnectDelayMs: 8_000,
        heartbeatIntervalMs: 0,
      });

      const customerQueryClient = getQueryClientForAccount(UserRole.CUSTOMER);
      const invalidateSpy = jest
        .spyOn(customerQueryClient, 'invalidateQueries')
        .mockResolvedValue(undefined);

      const reconnectSpy = jest.fn();
      client.onReconnect((accountType) => {
        reconnectSpy(accountType);
        invalidateQueriesOnRealtimeReconnect(customerQueryClient, accountType);
      });
      client.onEvent((msg) => {
        invalidateQueriesForRealtimeEvent(
          customerQueryClient,
          msg.accountType,
          msg.event,
          msg.data,
        );
      });

      client.connect(
        {
          accountType: UserRole.CUSTOMER,
          accessToken: 'cust-jwt-123',
          userId: 'cust-1',
        },
        ['order:ord-1', 'shop:shop-1', 'delivery:del-1'],
      );

      expect(sockets).toHaveLength(1);
      const ws0 = sockets[0]!;
      expect(ws0.url).toBe(buildRealtimeWsUrl(undefined, 'cust-jwt-123'));
      expect(ws0.url).toContain('/realtime?token=cust-jwt-123');
      expect(ws0.options?.headers?.Authorization).toBe('Bearer cust-jwt-123');

      ws0.simulateOpen();
      expect(client.getState()).toBe('connected');
      expect(reconnectSpy).not.toHaveBeenCalled();

      const joinedRooms = ws0.sentMessages.map(
        (raw) => (JSON.parse(raw) as { event: string; data: { room: string } }).data.room,
      );
      expect(joinedRooms).toEqual(
        expect.arrayContaining([
          'user:cust-1',
          'order:ord-1',
          'shop:shop-1',
          'delivery:del-1',
        ]),
      );

      // Incoming order:status_changed, payment:status_changed, delivery:location_updated
      ws0.simulateMessage(REALTIME_EVENTS.ORDER_STATUS_CHANGED, {
        orderId: 'ord-1',
        status: OrderStatus.OUT_FOR_DELIVERY,
      });
      ws0.simulateMessage(REALTIME_EVENTS.PAYMENT_STATUS_CHANGED, {
        orderId: 'ord-1',
        paymentStatus: PaymentStatus.COMPLETED,
      });
      ws0.simulateMessage(REALTIME_EVENTS.DELIVERY_LOCATION_UPDATED, {
        deliveryId: 'del-1',
        orderId: 'ord-1',
        latitude: 12.97,
        longitude: 77.59,
      });

      expect(invalidateSpy).toHaveBeenCalledWith({
        queryKey: [UserRole.CUSTOMER, 'order-detail', 'ord-1'],
      });
      expect(invalidateSpy).toHaveBeenCalledWith({
        queryKey: [UserRole.CUSTOMER, 'orders'],
      });

      // Vendor inventory:low_stock invalidation check
      const vendorQueryClient = getQueryClientForAccount(UserRole.VENDOR);
      const vendorInvalidateSpy = jest
        .spyOn(vendorQueryClient, 'invalidateQueries')
        .mockResolvedValue(undefined);
      invalidateQueriesForRealtimeEvent(
        vendorQueryClient,
        UserRole.VENDOR,
        REALTIME_EVENTS.INVENTORY_LOW_STOCK,
        { shopId: 'shop-9', shopProductId: 'sp-4', quantity: 2 },
      );
      expect(vendorInvalidateSpy).toHaveBeenCalledWith({
        queryKey: [UserRole.VENDOR, 'shops', 'shop-9', 'inventory'],
      });

      // Unexpected drop triggers exponential backoff: 1000ms -> 2000ms
      ws0.simulateClose();
      expect(client.getState()).toBe('reconnecting');
      expect(client.getReconnectAttempt()).toBe(1);

      jest.advanceTimersByTime(999);
      expect(sockets).toHaveLength(1);
      jest.advanceTimersByTime(1);
      expect(sockets).toHaveLength(2);

      // Second drop without opening uses 2000ms backoff
      sockets[1]!.simulateClose();
      expect(client.getReconnectAttempt()).toBe(2);
      jest.advanceTimersByTime(1999);
      expect(sockets).toHaveLength(2);
      jest.advanceTimersByTime(1);
      expect(sockets).toHaveLength(3);

      // Reconnect succeeds: resets attempt counter, re-joins rooms, invalidates queries
      sockets[2]!.simulateOpen();
      expect(client.getState()).toBe('connected');
      expect(client.getReconnectAttempt()).toBe(0);
      expect(reconnectSpy).toHaveBeenCalledWith(UserRole.CUSTOMER);
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: [UserRole.CUSTOMER] });
      expect(invalidateSpy).toHaveBeenCalledWith({
        queryKey: ['notifications', UserRole.CUSTOMER],
      });
    });

    it('strictly disconnects and cancels pending reconnect timers when switching account or logging out', async () => {
      const sockets: MockWebSocket[] = [];
      const client = new RealtimeClient({
        wsFactory: (url, protocols, options) => {
          const ws = new MockWebSocket(url, protocols, options);
          sockets.push(ws);
          return ws;
        },
        baseReconnectDelayMs: 1_000,
        heartbeatIntervalMs: 0,
      });

      client.connect(
        {
          accountType: UserRole.CUSTOMER,
          accessToken: 'cust-token',
          userId: 'cust-1',
        },
        ['order:ord-1'],
      );
      sockets[0]!.simulateOpen();
      sockets[0]!.simulateClose();
      expect(client.getState()).toBe('reconnecting');

      // Disconnect must cancel the pending 1000ms reconnect timer and clear rooms
      client.disconnect();
      expect(client.getState()).toBe('disconnected');
      expect(client.getDesiredRooms()).toEqual([]);

      jest.advanceTimersByTime(30_000);
      expect(sockets).toHaveLength(1);

      // Verify logout cleanup hook isolates active account
      await useSessionRegistryStore
        .getState()
        .setSession(makeSession(UserRole.CUSTOMER, 'cust-1'));
      await useSessionRegistryStore
        .getState()
        .setSession(makeSession(UserRole.VENDOR, 'vend-1'));

      // Switch to VENDOR and verify handleRealtimeAccountCleanup ignores non-matching role
      const { realtimeClient } = await import('../src/services/realtime');
      const disconnectSpy = jest.spyOn(realtimeClient, 'disconnect');
      jest
        .spyOn(realtimeClient, 'getActiveAccountType')
        .mockReturnValue(UserRole.VENDOR);

      handleRealtimeAccountCleanup(UserRole.CUSTOMER);
      expect(disconnectSpy).not.toHaveBeenCalled();

      handleRealtimeAccountCleanup(UserRole.VENDOR);
      expect(disconnectSpy).toHaveBeenCalledTimes(1);
    });
  });

  describe('2. Cross-account notification routing guard & /notifications APIs', () => {
    it('routes directly only when targetAccountType === activeAccountType, prompts switch when target session exists, and queues when unauthenticated', () => {
      const custSession = makeSession(UserRole.CUSTOMER, 'cust-1');
      const vendSession = makeSession(UserRole.VENDOR, 'vend-1');

      const bothSessions: SessionSlots = {
        [UserRole.CUSTOMER]: custSession,
        [UserRole.VENDOR]: vendSession,
        [UserRole.DELIVERY_PARTNER]: null,
      };

      // Same account -> direct navigation
      const directRes = resolveNotificationRoute(
        {
          targetAccountType: UserRole.CUSTOMER,
          type: 'ORDER_OUT_FOR_DELIVERY',
          orderId: 'ord-42',
        },
        UserRole.CUSTOMER,
        bothSessions,
      );
      expect(directRes).toEqual({
        action: 'NAVIGATE_DIRECT',
        targetAccountType: UserRole.CUSTOMER,
        route: {
          targetAccountType: UserRole.CUSTOMER,
          routeName: 'OrderTracking',
          params: { orderId: 'ord-42' },
        },
      });

      // Cross-account with valid VENDOR session while active is CUSTOMER -> prompt/switch
      const switchRes = resolveNotificationRoute(
        {
          targetAccountType: UserRole.VENDOR,
          type: 'NEW_ORDER',
          orderId: 'ord-99',
        },
        UserRole.CUSTOMER,
        bothSessions,
      );
      expect(switchRes).toEqual({
        action: 'SWITCH_AND_NAVIGATE',
        targetAccountType: UserRole.VENDOR,
        requiresConfirmation: true,
        route: {
          targetAccountType: UserRole.VENDOR,
          routeName: 'VendorOrderDetail',
          params: { orderId: 'ord-99' },
        },
      });

      // Cross-account with NO DELIVERY_PARTNER session -> queue until auth (never leak)
      const queueRes = resolveNotificationRoute(
        {
          targetAccountType: UserRole.DELIVERY_PARTNER,
          type: 'DELIVERY_ASSIGNED',
          deliveryId: 'del-77',
        },
        UserRole.CUSTOMER,
        bothSessions,
      );
      expect(queueRes).toEqual({
        action: 'QUEUE_UNTIL_AUTH',
        targetAccountType: UserRole.DELIVERY_PARTNER,
        route: {
          targetAccountType: UserRole.DELIVERY_PARTNER,
          routeName: 'DeliveryJobDetail',
          params: { jobId: 'del-77' },
        },
      });

      // Queued route can only be consumed by DELIVERY_PARTNER, never CUSTOMER
      if (queueRes.action === 'QUEUE_UNTIL_AUTH') {
        useSessionRegistryStore.getState().setPendingDeepLink(queueRes.route);
      }
      expect(consumePendingNotificationRouteForAccount(UserRole.CUSTOMER)).toBeNull();
      expect(consumePendingNotificationRouteForAccount(UserRole.DELIVERY_PARTNER)).toEqual({
        targetAccountType: UserRole.DELIVERY_PARTNER,
        routeName: 'DeliveryJobDetail',
        params: { jobId: 'del-77' },
      });
    });

    it('wires GET /notifications, GET /notifications/unread-count, PATCH /:id/read, PATCH /read-all, and POST /auth/device-token via active account client', async () => {
      const vendorClient = getApiClientForAccount(UserRole.VENDOR);
      const getSpy = jest.spyOn(vendorClient, 'get').mockImplementation(async (url: string) => {
        if (url === '/notifications') {
          return {
            success: true as const,
            data: {
              items: [
                {
                  id: 'notif-1',
                  userId: 'vend-1',
                  accountType: UserRole.VENDOR,
                  title: 'New Order Received',
                  body: 'Order #YM-101 is waiting for acceptance',
                  type: 'ORDER_CREATED',
                  data: { orderId: 'ord-101', targetAccountType: UserRole.VENDOR },
                  isRead: false,
                  createdAt: '2026-12-11T12:00:00.000Z',
                },
              ],
              meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
            },
          };
        }
        if (url === '/notifications/unread-count') {
          return {
            success: true as const,
            data: { unreadCount: 3 },
          };
        }
        throw new Error(`Unexpected GET ${url}`);
      });

      const patchSpy = jest.spyOn(vendorClient, 'patch').mockImplementation(async (url: string) => {
        if (url === '/notifications/notif-1/read') {
          return {
            success: true as const,
            data: { id: 'notif-1', isRead: true },
          };
        }
        if (url === '/notifications/read-all') {
          return {
            success: true as const,
            data: { updatedCount: 3 },
          };
        }
        throw new Error(`Unexpected PATCH ${url}`);
      });

      const postSpy = jest.spyOn(vendorClient, 'post').mockResolvedValue({
        success: true as const,
        data: { registered: true },
      });

      const list = await notificationsApi.listNotifications(UserRole.VENDOR, {
        page: 1,
        limit: 20,
        unreadOnly: false,
      });
      expect(list.items).toHaveLength(1);
      expect(getSpy).toHaveBeenCalledWith('/notifications', {
        params: { page: 1, limit: 20, unreadOnly: false },
      });

      const unread = await notificationsApi.getUnreadCount(UserRole.VENDOR);
      expect(unread.unreadCount).toBe(3);

      await notificationsApi.markAsRead(UserRole.VENDOR, 'notif-1');
      expect(patchSpy).toHaveBeenCalledWith('/notifications/notif-1/read');

      const readAll = await notificationsApi.markAllAsRead(UserRole.VENDOR);
      expect(readAll.updatedCount).toBe(3);
      expect(patchSpy).toHaveBeenCalledWith('/notifications/read-all');

      const tokenRes = await registerDevicePushToken(
        UserRole.VENDOR,
        'fcm-vendor-token-123',
        'android',
      );
      expect(tokenRes.registered).toBe(true);
      expect(postSpy).toHaveBeenCalledWith('/auth/device-token', {
        deviceToken: 'fcm-vendor-token-123',
        platform: 'android',
      });
    });

    it('renders NotificationsScreen, marks notifications read, and prompts workspace switch on cross-account tap', async () => {
      await useSessionRegistryStore
        .getState()
        .setSession(makeSession(UserRole.VENDOR, 'vend-1'));
      await useSessionRegistryStore
        .getState()
        .setSession(makeSession(UserRole.CUSTOMER, 'cust-1'));

      const markReadAsync = jest.fn().mockResolvedValue({ id: 'notif-cross-1', isRead: true });
      const markAllAsync = jest.fn().mockResolvedValue({ updatedCount: 1 });

      jest.spyOn(notificationQueries, 'useNotificationsQuery').mockReturnValue({
        data: {
          items: [
            {
              id: 'notif-cross-1',
              userId: 'vend-1',
              accountType: UserRole.VENDOR,
              title: 'New Store Order',
              body: 'Order #YM-505 awaits confirmation',
              type: 'ORDER_CREATED',
              data: { orderId: 'ord-505', targetAccountType: UserRole.VENDOR },
              isRead: false,
              createdAt: '2026-12-11T12:00:00.000Z',
            },
          ],
          meta: { page: 1, limit: 30, total: 1, totalPages: 1 },
        },
        isLoading: false,
        isError: false,
        refetch: jest.fn(),
      } as unknown as ReturnType<typeof notificationQueries.useNotificationsQuery>);

      jest.spyOn(notificationQueries, 'useUnreadNotificationCountQuery').mockReturnValue({
        data: { unreadCount: 1 },
      } as unknown as ReturnType<typeof notificationQueries.useUnreadNotificationCountQuery>);

      jest.spyOn(notificationQueries, 'useMarkNotificationReadMutation').mockReturnValue({
        mutateAsync: markReadAsync,
        isPending: false,
      } as unknown as ReturnType<typeof notificationQueries.useMarkNotificationReadMutation>);

      jest.spyOn(notificationQueries, 'useMarkAllNotificationsReadMutation').mockReturnValue({
        mutateAsync: markAllAsync,
        isPending: false,
      } as unknown as ReturnType<typeof notificationQueries.useMarkAllNotificationsReadMutation>);

      const render = createStatefulRenderer(() => NotificationsScreen());
      let tree = render();

      const markAllBtn = findElements(
        tree,
        (el) => el.props.testID === 'notifications-mark-all-read',
      )[0];
      expect(markAllBtn).toBeDefined();
      await markAllBtn?.props.onPress?.();
      await flushMicrotasks();
      expect(markAllAsync).toHaveBeenCalledTimes(1);

      const notifCard = findElements(
        tree,
        (el) => el.props.testID === 'notification-item-notif-cross-1',
      )[0];
      expect(notifCard).toBeDefined();
      await notifCard?.props.onPress?.();
      await flushMicrotasks();

      expect(markReadAsync).toHaveBeenCalledWith('notif-cross-1');
      // Must NOT silently navigate into VENDOR route while CUSTOMER is active
      expect(mockNavigate).not.toHaveBeenCalled();

      tree = render();
      const switchPrompt = findElements(
        tree,
        (el) => el.props.testID === 'notification-switch-prompt',
      )[0];
      expect(switchPrompt).toBeDefined();

      const confirmSwitchBtn = findElements(
        tree,
        (el) => el.props.testID === 'notification-switch-confirm',
      )[0];
      await confirmSwitchBtn?.props.onPress?.();
      await flushMicrotasks();
      expect(useSessionRegistryStore.getState().activeAccountType).toBe(UserRole.VENDOR);
      expect(useSessionRegistryStore.getState().pendingDeepLink).toEqual({
        targetAccountType: UserRole.VENDOR,
        routeName: 'VendorOrderDetail',
        params: { orderId: 'ord-505' },
      });
    });
  });

  describe('3. Razorpay adapter & CheckoutScreen / SubscriptionScreen wiring', () => {
    it('handles native Razorpay success, user cancellation, and retryable failures', async () => {
      const openMock = jest
        .fn()
        .mockRejectedValueOnce({
          code: 0,
          description: 'Payment cancelled by user',
        })
        .mockRejectedValueOnce({
          code: 2,
          description: 'Network error during payment',
        })
        .mockResolvedValueOnce({
          razorpay_payment_id: 'pay_rzp_999',
          razorpay_order_id: 'order_rzp_123',
          razorpay_signature: 'sig_hmac_valid',
        });

      (NativeModules as Record<string, unknown>).RNRazorpayCheckout = {
        open: openMock,
      };

      const options = {
        key: 'rzp_test_123',
        amount: 17250,
        currency: 'INR',
        order_id: 'order_rzp_123',
        name: 'YourMart',
        description: 'Order YM-1001',
      };

      // 1. User cancellation
      let cancelErr: unknown;
      try {
        await openRazorpayCheckout(options);
      } catch (err) {
        cancelErr = err;
      }
      expect(isRazorpayCheckoutError(cancelErr)).toBe(true);
      expect(isRazorpayCancelledError(cancelErr)).toBe(true);
      expect((cancelErr as RazorpayCheckoutError).retryable).toBe(true);

      // 2. Network failure (not cancelled, retryable)
      let failErr: unknown;
      try {
        await openRazorpayCheckout(options);
      } catch (err) {
        failErr = err;
      }
      expect(isRazorpayCheckoutError(failErr)).toBe(true);
      expect(isRazorpayCancelledError(failErr)).toBe(false);
      expect((failErr as RazorpayCheckoutError).code).toBe('PAYMENT_FAILED');
      expect((failErr as RazorpayCheckoutError).retryable).toBe(true);

      // 3. Retry succeeds
      const success = await openRazorpayCheckout(options);
      expect(success).toEqual({
        razorpay_payment_id: 'pay_rzp_999',
        razorpay_order_id: 'order_rzp_123',
        razorpay_signature: 'sig_hmac_valid',
      });

      // 4. Bridge missing throws NATIVE_BRIDGE_UNAVAILABLE
      delete (NativeModules as Record<string, unknown>).RNRazorpayCheckout;
      await expect(openRazorpayCheckout(options)).rejects.toMatchObject({
        code: 'NATIVE_BRIDGE_UNAVAILABLE',
        retryable: true,
      });
    });

    it('wires native Razorpay checkout and verification into CheckoutScreen and SubscriptionScreen', async () => {
      const openMock = jest.fn().mockResolvedValue({
        razorpay_payment_id: 'pay_native_001',
        razorpay_order_id: 'order_rzp_chk_1',
        razorpay_signature: 'sig_native_001',
      });
      (NativeModules as Record<string, unknown>).RNRazorpayCheckout = {
        open: openMock,
      };

      useCustomerAddressStore.getState().setAddresses([
        {
          id: 'addr-1',
          userId: 'cust-1',
          label: 'Home',
          street: '12 MG Road',
          city: 'Bengaluru',
          state: 'Karnataka',
          postalCode: '560001',
          latitude: 12.97,
          longitude: 77.59,
          isDefault: true,
        },
      ]);

      jest.spyOn(customerQueries, 'useCustomerAddressesQuery').mockReturnValue({
        data: useCustomerAddressStore.getState().addresses,
        isLoading: false,
        error: null,
        refetch: jest.fn(),
      } as unknown as ReturnType<typeof customerQueries.useCustomerAddressesQuery>);

      jest.spyOn(customerQueries, 'useCheckoutPreviewQuery').mockReturnValue({
        data: {
          shopId: 'shop-1',
          shopName: 'Fresh Greens',
          addressId: 'addr-1',
          deliveryMode: 'YOURMART_MANAGED',
          distanceKm: 1.2,
          items: [],
          subtotal: 200,
          deliveryFee: 20,
          packagingFee: 5,
          taxAmount: 10,
          discountAmount: 0,
          totalAmount: 235,
          totalPaise: 23500,
        },
        isLoading: false,
        error: null,
      } as unknown as ReturnType<typeof customerQueries.useCheckoutPreviewQuery>);

      const createOrderAsync = jest.fn().mockResolvedValue({ id: 'ord-chk-1' });
      const createRzpAsync = jest.fn().mockResolvedValue({
        razorpayOrderId: 'order_rzp_chk_1',
        amountPaise: 23500,
        amount: 235,
        currency: 'INR',
        keyId: 'rzp_test_key',
        orderNumber: 'YM-2026-900',
        orderId: 'ord-chk-1',
      });
      const verifyRzpAsync = jest.fn().mockResolvedValue({
        success: true,
        orderId: 'ord-chk-1',
        paymentStatus: PaymentStatus.COMPLETED,
      });

      jest.spyOn(customerQueries, 'useCreateOrderMutation').mockReturnValue({
        mutateAsync: createOrderAsync,
        isPending: false,
      } as unknown as ReturnType<typeof customerQueries.useCreateOrderMutation>);
      jest.spyOn(customerQueries, 'useCreateRazorpayOrderMutation').mockReturnValue({
        mutateAsync: createRzpAsync,
        isPending: false,
      } as unknown as ReturnType<typeof customerQueries.useCreateRazorpayOrderMutation>);
      jest.spyOn(customerQueries, 'useVerifyRazorpayPaymentMutation').mockReturnValue({
        mutateAsync: verifyRzpAsync,
        isPending: false,
      } as unknown as ReturnType<typeof customerQueries.useVerifyRazorpayPaymentMutation>);

      const checkoutTree = createStatefulRenderer(() =>
        CheckoutScreen({
          navigation: { navigate: mockNavigate, replace: mockReplace } as unknown as Parameters<
            typeof CheckoutScreen
          >[0]['navigation'],
        }),
      )();

      const placeOrderBtn = findElements(
        checkoutTree,
        (el) => el.props.testID === 'checkout-place-order-button',
      )[0];
      expect(placeOrderBtn).toBeDefined();
      await placeOrderBtn?.props.onPress?.();
      await flushMicrotasks();

      expect(openMock).toHaveBeenCalledWith(
        expect.objectContaining({
          key: 'rzp_test_key',
          amount: 23500,
          order_id: 'order_rzp_chk_1',
        }),
      );
      expect(verifyRzpAsync).toHaveBeenCalledWith({
        orderId: 'ord-chk-1',
        razorpayOrderId: 'order_rzp_chk_1',
        razorpayPaymentId: 'pay_native_001',
        razorpaySignature: 'sig_native_001',
      });
      expect(mockReplace).toHaveBeenCalledWith('OrderTracking', { orderId: 'ord-chk-1' });

      // SubscriptionScreen native checkout
      openMock.mockResolvedValueOnce({
        razorpay_payment_id: 'pay_sub_001',
        razorpay_order_id: 'order_rzp_sub_1',
        razorpay_signature: 'sig_sub_001',
      });

      jest.spyOn(vendorQueries, 'useSubscriptionPlansQuery').mockReturnValue({
        data: [
          {
            id: 'plan-growth',
            tier: SubscriptionPlanTier.GROWTH,
            name: 'Growth',
            monthlyPrice: 999,
            annualPrice: 9990,
            maxShops: 3,
            maxProductsPerShop: 500,
          },
        ],
        isLoading: false,
        isError: false,
        refetch: jest.fn(),
      } as unknown as ReturnType<typeof vendorQueries.useSubscriptionPlansQuery>);
      jest.spyOn(vendorQueries, 'useCurrentSubscriptionQuery').mockReturnValue({
        data: { status: SubscriptionStatus.EXPIRED, plan: null, limits: { maxShops: 1, maxProductsPerShop: 50 } },
        isLoading: false,
        isError: false,
        refetch: jest.fn(),
      } as unknown as ReturnType<typeof vendorQueries.useCurrentSubscriptionQuery>);
      jest.spyOn(vendorQueries, 'useVendorEntitlementsQuery').mockReturnValue({
        data: {
          canCreateShop: true,
          canAddProduct: true,
          currentShopsCount: 1,
          currentProductsCount: 10,
          limits: { maxShops: 1, maxProductsPerShop: 50 },
        },
      } as unknown as ReturnType<typeof vendorQueries.useVendorEntitlementsQuery>);
      jest.spyOn(vendorQueries, 'useSubscriptionInvoicesQuery').mockReturnValue({
        data: [],
      } as unknown as ReturnType<typeof vendorQueries.useSubscriptionInvoicesQuery>);

      const subCheckoutAsync = jest.fn().mockResolvedValue({
        subscriptionId: 'sub-1',
        razorpayOrderId: 'order_rzp_sub_1',
        amountPaise: 99900,
        currency: 'INR',
        keyId: 'rzp_test_key',
        planName: 'Growth',
      });
      const subVerifyAsync = jest.fn().mockResolvedValue({ status: SubscriptionStatus.ACTIVE });

      jest.spyOn(vendorQueries, 'useCheckoutSubscriptionMutation').mockReturnValue({
        mutateAsync: subCheckoutAsync,
        isPending: false,
      } as unknown as ReturnType<typeof vendorQueries.useCheckoutSubscriptionMutation>);
      jest.spyOn(vendorQueries, 'useVerifySubscriptionMutation').mockReturnValue({
        mutateAsync: subVerifyAsync,
        isPending: false,
      } as unknown as ReturnType<typeof vendorQueries.useVerifySubscriptionMutation>);
      jest.spyOn(vendorQueries, 'useCancelSubscriptionMutation').mockReturnValue({
        mutateAsync: jest.fn(),
        isPending: false,
      } as unknown as ReturnType<typeof vendorQueries.useCancelSubscriptionMutation>);

      const subTree = createStatefulRenderer(() => SubscriptionScreen())();
      const choosePlanBtn = findElements(
        subTree,
        (el) => el.props.testID === 'checkout-plan-GROWTH',
      )[0];
      expect(choosePlanBtn).toBeDefined();
      await choosePlanBtn?.props.onPress?.();
      await flushMicrotasks();

      expect(subVerifyAsync).toHaveBeenCalledWith({
        subscriptionId: 'sub-1',
        razorpayOrderId: 'order_rzp_sub_1',
        razorpayPaymentId: 'pay_sub_001',
        razorpaySignature: 'sig_sub_001',
      });
    });
  });
});
