import React, {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { QueryClient } from '@tanstack/react-query';
import { MobileAccountType, UserRole } from '@yourmart/shared-types';
import {
  REALTIME_EVENTS,
  realtimeClient,
  RealtimeClient,
  RealtimeConnectionState,
  RealtimeIncomingMessage,
} from '../../services/realtime';
import { getQueryClientForAccount } from './QueryProvider';
import { useSessionRegistryStore } from '../../stores/sessionRegistryStore';
import { useVendorWorkspaceStore } from '../../stores/vendor/vendorWorkspaceStore';
import { useDriverSessionStore } from '../../stores/delivery/driverSessionStore';
import {
  buildInAppNotificationFromEvent,
  InAppNotificationBannerData,
  NotificationToastBanner,
} from '../../components/NotificationToastBanner';
import { IncomingOrderRingModal } from '../../components/IncomingOrderRingModal';
import {
  buildIncomingRingAlert,
  IncomingRingAlertData,
  startOrderRing,
  stopOrderRing,
} from '../../services/orderRingtone';
import { fetchAndRegisterNativeDeviceToken } from '../../services/notifications';

function readStringField(data: Record<string, unknown>, key: string): string | null {
  const val = data[key];
  return typeof val === 'string' && val.trim().length > 0 ? val.trim() : null;
}

function readNumberField(data: Record<string, unknown>, key: string): number | null {
  const val = data[key];
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string' && val.trim().length > 0) {
    const parsed = Number(val);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function patchOrderRecord(
  record: unknown,
  orderId: string,
  patch: Record<string, unknown>,
): unknown {
  if (!record || typeof record !== 'object') return record;
  const obj = record as Record<string, unknown>;
  if (obj.id === orderId) {
    return { ...obj, ...patch };
  }
  return record;
}

function patchPaginatedOrders(
  cached: unknown,
  orderId: string,
  patch: Record<string, unknown>,
): unknown {
  if (!cached || typeof cached !== 'object') return cached;
  if (Array.isArray(cached)) {
    return cached.map((item) => patchOrderRecord(item, orderId, patch));
  }
  const container = cached as Record<string, unknown>;
  if (Array.isArray(container.items)) {
    return {
      ...container,
      items: container.items.map((item) => patchOrderRecord(item, orderId, patch)),
    };
  }
  return cached;
}

export function invalidateQueriesOnRealtimeReconnect(
  queryClient: QueryClient,
  accountType: MobileAccountType,
): void {
  // Only refresh active queries currently mounted on screen instead of refetching everything
  void queryClient.invalidateQueries({ queryKey: [accountType] });
  void queryClient.invalidateQueries({ queryKey: ['notifications', accountType] });
}

export function invalidateQueriesForRealtimeEvent(
  queryClient: QueryClient,
  accountType: MobileAccountType,
  event: string,
  data: Record<string, unknown>,
): void {
  const orderId = readStringField(data, 'orderId');
  const shopId = readStringField(data, 'shopId');

  switch (event) {
    case REALTIME_EVENTS.ORDER_CREATED: {
      if (accountType === UserRole.CUSTOMER) {
        void queryClient.invalidateQueries({
          queryKey: [UserRole.CUSTOMER, 'orders'],
        });
      } else if (accountType === UserRole.VENDOR) {
        void queryClient.invalidateQueries({
          queryKey: [UserRole.VENDOR, 'orders'],
        });
      } else if (accountType === UserRole.DELIVERY_PARTNER) {
        void queryClient.invalidateQueries({
          queryKey: [UserRole.DELIVERY_PARTNER, 'jobs'],
        });
      }
      return;
    }

    case REALTIME_EVENTS.ORDER_STATUS_CHANGED: {
      const nextStatus = readStringField(data, 'status');
      const reason = readStringField(data, 'reason');
      const updatedAt = readStringField(data, 'updatedAt') ?? new Date().toISOString();

      if (orderId && nextStatus) {
        const orderPatch: Record<string, unknown> = {
          status: nextStatus,
          updatedAt,
          ...(reason ? { rejectionReason: reason } : {}),
        };

        if (accountType === UserRole.CUSTOMER) {
          // 0ms instant UI update on OrderTrackingScreen & OrdersHistoryScreen
          queryClient.setQueryData([UserRole.CUSTOMER, 'order-detail', orderId], (prev: unknown) =>
            patchOrderRecord(prev, orderId, orderPatch),
          );
          queryClient.setQueriesData({ queryKey: [UserRole.CUSTOMER, 'orders'] }, (prev: unknown) =>
            patchPaginatedOrders(prev, orderId, orderPatch),
          );
        } else if (accountType === UserRole.VENDOR) {
          queryClient.setQueryData(
            [UserRole.VENDOR, 'orders', 'detail', orderId],
            (prev: unknown) => patchOrderRecord(prev, orderId, orderPatch),
          );
          queryClient.setQueriesData({ queryKey: [UserRole.VENDOR, 'orders'] }, (prev: unknown) =>
            patchPaginatedOrders(prev, orderId, orderPatch),
          );
        }
      }

      // Sync only active queries in background (e.g., statusHistory or newly assigned delivery)
      if (accountType === UserRole.CUSTOMER) {
        void queryClient.invalidateQueries({
          queryKey: [UserRole.CUSTOMER, 'orders'],
        });
        if (orderId) {
          void queryClient.invalidateQueries({
            queryKey: [UserRole.CUSTOMER, 'order-detail', orderId],
            refetchType: undefined,
          });
        }
      } else if (accountType === UserRole.VENDOR) {
        void queryClient.invalidateQueries({
          queryKey: [UserRole.VENDOR, 'orders'],
        });
        if (orderId) {
          void queryClient.invalidateQueries({
            queryKey: [UserRole.VENDOR, 'orders', 'detail', orderId],
            refetchType: undefined,
          });
        }
      } else if (accountType === UserRole.DELIVERY_PARTNER) {
        void queryClient.invalidateQueries({
          queryKey: [UserRole.DELIVERY_PARTNER, 'jobs'],
        });
      }
      return;
    }

    case REALTIME_EVENTS.PAYMENT_STATUS_CHANGED: {
      const paymentStatus = readStringField(data, 'paymentStatus');
      if (orderId && paymentStatus) {
        const patch = { paymentStatus };
        if (accountType === UserRole.CUSTOMER) {
          queryClient.setQueryData([UserRole.CUSTOMER, 'order-detail', orderId], (prev: unknown) =>
            patchOrderRecord(prev, orderId, patch),
          );
          queryClient.setQueriesData({ queryKey: [UserRole.CUSTOMER, 'orders'] }, (prev: unknown) =>
            patchPaginatedOrders(prev, orderId, patch),
          );
        } else if (accountType === UserRole.VENDOR) {
          queryClient.setQueryData(
            [UserRole.VENDOR, 'orders', 'detail', orderId],
            (prev: unknown) => patchOrderRecord(prev, orderId, patch),
          );
        }
      }

      if (accountType === UserRole.CUSTOMER) {
        void queryClient.invalidateQueries({
          queryKey: [UserRole.CUSTOMER, 'orders'],
        });
        if (orderId) {
          void queryClient.invalidateQueries({
            queryKey: [UserRole.CUSTOMER, 'order-detail', orderId],
            refetchType: undefined,
          });
        }
      } else if (accountType === UserRole.VENDOR) {
        void queryClient.invalidateQueries({
          queryKey: [UserRole.VENDOR, 'orders'],
        });
        void queryClient.invalidateQueries({
          queryKey: [UserRole.VENDOR, 'subscriptions'],
        });
      } else if (accountType === UserRole.DELIVERY_PARTNER) {
        void queryClient.invalidateQueries({
          queryKey: [UserRole.DELIVERY_PARTNER, 'earnings'],
        });
      }
      return;
    }

    case REALTIME_EVENTS.DELIVERY_JOB_AVAILABLE:
    case REALTIME_EVENTS.DELIVERY_ASSIGNED: {
      if (accountType === UserRole.DELIVERY_PARTNER) {
        void queryClient.invalidateQueries({
          queryKey: [UserRole.DELIVERY_PARTNER, 'jobs'],
        });
      } else if (accountType === UserRole.CUSTOMER && orderId) {
        void queryClient.invalidateQueries({
          queryKey: [UserRole.CUSTOMER, 'order-detail', orderId],
        });
      }
      return;
    }

    case REALTIME_EVENTS.DELIVERY_LOCATION_UPDATED: {
      // Patch live GPS coordinates directly in cache — ZERO unnecessary HTTP/DB refetches!
      const latitude = readNumberField(data, 'latitude');
      const longitude = readNumberField(data, 'longitude');
      const recordedAt = readStringField(data, 'recordedAt') ?? new Date().toISOString();

      if (accountType === UserRole.CUSTOMER && orderId && latitude !== null && longitude !== null) {
        queryClient.setQueryData([UserRole.CUSTOMER, 'order-detail', orderId], (prev: unknown) => {
          if (!prev || typeof prev !== 'object') return prev;
          const order = prev as Record<string, unknown>;
          const existingDelivery =
            order.delivery && typeof order.delivery === 'object'
              ? (order.delivery as Record<string, unknown>)
              : {};
          return {
            ...order,
            delivery: {
              ...existingDelivery,
              currentLat: latitude,
              currentLng: longitude,
              lastLocationAt: recordedAt,
            },
          };
        });
      } else if (
        accountType === UserRole.DELIVERY_PARTNER &&
        latitude !== null &&
        longitude !== null
      ) {
        queryClient.setQueryData([UserRole.DELIVERY_PARTNER, 'jobs', 'active'], (prev: unknown) => {
          if (!prev || typeof prev !== 'object') return prev;
          return {
            ...(prev as Record<string, unknown>),
            currentLat: latitude,
            currentLng: longitude,
            lastLocationAt: recordedAt,
          };
        });
      }
      return;
    }

    case REALTIME_EVENTS.INVENTORY_LOW_STOCK: {
      const shopProductId = readStringField(data, 'shopProductId');
      const quantity = readNumberField(data, 'quantity');

      if (accountType === UserRole.VENDOR && shopId) {
        if (shopProductId && quantity !== null) {
          queryClient.setQueryData(
            [UserRole.VENDOR, 'shops', shopId, 'inventory'],
            (prev: unknown) => {
              if (!Array.isArray(prev)) return prev;
              return prev.map((item) => {
                if (
                  item &&
                  typeof item === 'object' &&
                  (item as Record<string, unknown>).shopProductId === shopProductId
                ) {
                  return { ...(item as Record<string, unknown>), quantity };
                }
                return item;
              });
            },
          );
        }
        void queryClient.invalidateQueries({
          queryKey: [UserRole.VENDOR, 'shops', shopId, 'inventory'],
        });
      }
      return;
    }

    default:
      return;
  }
}

export interface RealtimeContextValue {
  client: RealtimeClient;
  connectionState: RealtimeConnectionState;
  subscribeOrder: (orderId: string) => void;
  unsubscribeOrder: (orderId: string) => void;
  subscribeShop: (shopId: string) => void;
  subscribeDelivery: (deliveryId: string) => void;
}

const RealtimeContext = createContext<RealtimeContextValue>({
  client: realtimeClient,
  connectionState: 'disconnected',
  subscribeOrder: (orderId) => realtimeClient.subscribeOrder(orderId),
  unsubscribeOrder: (orderId) => realtimeClient.unsubscribeOrder(orderId),
  subscribeShop: (shopId) => realtimeClient.subscribeShop(shopId),
  subscribeDelivery: (deliveryId) => realtimeClient.subscribeDelivery(deliveryId),
});

export function useRealtime(): RealtimeContextValue {
  return useContext(RealtimeContext);
}

export interface RealtimeProviderProps {
  children: ReactNode;
  client?: RealtimeClient;
}

export function RealtimeProvider({ children, client = realtimeClient }: RealtimeProviderProps) {
  const activeAccountType = useSessionRegistryStore((state) => state.activeAccountType);
  const sessions = useSessionRegistryStore((state) => state.sessions);
  const workspaceEpoch = useSessionRegistryStore((state) => state.workspaceEpoch);

  const activeShopId = useVendorWorkspaceStore((state) => state.activeShopId);
  const activeDeliveryId = useDriverSessionStore((state) => state.activeDeliveryId);

  const [connectionState, setConnectionState] = useState<RealtimeConnectionState>(
    client.getState(),
  );
  const [bannerNotification, setBannerNotification] = useState<InAppNotificationBannerData | null>(
    null,
  );
  const [incomingRingAlert, setIncomingRingAlert] = useState<IncomingRingAlertData | null>(null);

  const dismissBanner = useCallback(() => {
    setBannerNotification(null);
  }, []);

  const dismissIncomingRing = useCallback(() => {
    stopOrderRing();
    setIncomingRingAlert(null);
  }, []);

  const activeSession = activeAccountType ? (sessions[activeAccountType] ?? null) : null;

  useEffect(() => {
    const unsubscribeState = client.onStateChange(setConnectionState);

    if (!activeAccountType || !activeSession?.accessToken) {
      stopOrderRing();
      setIncomingRingAlert(null);
      client.disconnect();
      return () => {
        unsubscribeState();
      };
    }

    const queryClient = getQueryClientForAccount(activeAccountType);

    const unsubscribeEvent = client.onEvent((msg: RealtimeIncomingMessage) => {
      if (msg.accountType !== activeAccountType) {
        return;
      }
      invalidateQueriesForRealtimeEvent(queryClient, activeAccountType, msg.event, msg.data);

      // Ring the phone loudly for incoming Vendor orders & Delivery Partner jobs
      const ringAlert = buildIncomingRingAlert(activeAccountType, msg.event, msg.data);
      if (ringAlert) {
        setIncomingRingAlert(ringAlert);
        startOrderRing();
        return;
      }

      // Pop up live in-app notification banner for order, payment, delivery & stock alerts
      const banner = buildInAppNotificationFromEvent(activeAccountType, msg.event, msg.data);
      if (banner) {
        setBannerNotification(banner);
      }
    });

    const unsubscribeReconnect = client.onReconnect((reconnectedAccount) => {
      if (reconnectedAccount !== activeAccountType) {
        return;
      }
      invalidateQueriesOnRealtimeReconnect(queryClient, reconnectedAccount);
    });

    const initialRooms: string[] = [`user:${activeSession.user.id}`];
    if (activeAccountType === UserRole.VENDOR && activeShopId) {
      initialRooms.push(`shop:${activeShopId}`);
    }
    if (activeAccountType === UserRole.DELIVERY_PARTNER && activeDeliveryId) {
      initialRooms.push(`delivery:${activeDeliveryId}`);
    }

    client.connect(
      {
        accountType: activeAccountType,
        accessToken: activeSession.accessToken,
        userId: activeSession.user.id,
      },
      initialRooms,
    );

    // Automatically register native FCM push token for this isolated workspace session
    void fetchAndRegisterNativeDeviceToken(activeAccountType).catch(() => undefined);

    return () => {
      stopOrderRing();
      unsubscribeEvent();
      unsubscribeReconnect();
      unsubscribeState();
      client.disconnect();
    };
  }, [
    client,
    activeAccountType,
    activeSession?.accessToken,
    activeSession?.user.id,
    workspaceEpoch,
  ]);

  useEffect(() => {
    if (activeAccountType === UserRole.VENDOR) {
      client.syncScopedRooms('shop:', activeShopId ? [activeShopId] : []);
    }
  }, [client, activeAccountType, activeShopId]);

  useEffect(() => {
    if (activeAccountType === UserRole.DELIVERY_PARTNER) {
      client.syncScopedRooms('delivery:', activeDeliveryId ? [activeDeliveryId] : []);
    }
  }, [client, activeAccountType, activeDeliveryId]);

  const contextValue = useMemo<RealtimeContextValue>(
    () => ({
      client,
      connectionState,
      subscribeOrder: (orderId: string) => client.subscribeOrder(orderId),
      unsubscribeOrder: (orderId: string) => client.unsubscribeOrder(orderId),
      subscribeShop: (shopId: string) => client.subscribeShop(shopId),
      subscribeDelivery: (deliveryId: string) => client.subscribeDelivery(deliveryId),
    }),
    [client, connectionState],
  );

  return (
    <RealtimeContext.Provider value={contextValue}>
      {children}
      <NotificationToastBanner notification={bannerNotification} onDismiss={dismissBanner} />
      <IncomingOrderRingModal
        alert={incomingRingAlert}
        onAcknowledge={dismissIncomingRing}
        onSilence={dismissIncomingRing}
      />
    </RealtimeContext.Provider>
  );
}
