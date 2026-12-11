import React, { createContext, ReactNode, useContext, useEffect, useMemo, useState } from 'react';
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

function readStringField(data: Record<string, unknown>, key: string): string | null {
  const val = data[key];
  return typeof val === 'string' && val.trim().length > 0 ? val.trim() : null;
}

export function invalidateQueriesOnRealtimeReconnect(
  queryClient: QueryClient,
  accountType: MobileAccountType,
): void {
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
    case REALTIME_EVENTS.ORDER_CREATED:
    case REALTIME_EVENTS.ORDER_STATUS_CHANGED: {
      if (accountType === UserRole.CUSTOMER) {
        void queryClient.invalidateQueries({ queryKey: [UserRole.CUSTOMER, 'orders'] });
        if (orderId) {
          void queryClient.invalidateQueries({
            queryKey: [UserRole.CUSTOMER, 'order-detail', orderId],
          });
        }
      } else if (accountType === UserRole.VENDOR) {
        void queryClient.invalidateQueries({ queryKey: [UserRole.VENDOR, 'orders'] });
        if (orderId) {
          void queryClient.invalidateQueries({
            queryKey: [UserRole.VENDOR, 'orders', 'detail', orderId],
          });
        }
      } else if (accountType === UserRole.DELIVERY_PARTNER) {
        void queryClient.invalidateQueries({ queryKey: [UserRole.DELIVERY_PARTNER, 'jobs'] });
      }
      return;
    }

    case REALTIME_EVENTS.PAYMENT_STATUS_CHANGED: {
      if (accountType === UserRole.CUSTOMER) {
        void queryClient.invalidateQueries({ queryKey: [UserRole.CUSTOMER, 'orders'] });
        if (orderId) {
          void queryClient.invalidateQueries({
            queryKey: [UserRole.CUSTOMER, 'order-detail', orderId],
          });
        }
      } else if (accountType === UserRole.VENDOR) {
        void queryClient.invalidateQueries({ queryKey: [UserRole.VENDOR, 'orders'] });
        void queryClient.invalidateQueries({ queryKey: [UserRole.VENDOR, 'subscriptions'] });
      } else if (accountType === UserRole.DELIVERY_PARTNER) {
        void queryClient.invalidateQueries({ queryKey: [UserRole.DELIVERY_PARTNER, 'earnings'] });
      }
      return;
    }

    case REALTIME_EVENTS.DELIVERY_JOB_AVAILABLE:
    case REALTIME_EVENTS.DELIVERY_ASSIGNED: {
      if (accountType === UserRole.DELIVERY_PARTNER) {
        void queryClient.invalidateQueries({ queryKey: [UserRole.DELIVERY_PARTNER, 'jobs'] });
      } else if (accountType === UserRole.CUSTOMER && orderId) {
        void queryClient.invalidateQueries({
          queryKey: [UserRole.CUSTOMER, 'order-detail', orderId],
        });
      }
      return;
    }

    case REALTIME_EVENTS.DELIVERY_LOCATION_UPDATED: {
      if (accountType === UserRole.CUSTOMER) {
        void queryClient.invalidateQueries({ queryKey: [UserRole.CUSTOMER, 'orders'] });
        if (orderId) {
          void queryClient.invalidateQueries({
            queryKey: [UserRole.CUSTOMER, 'order-detail', orderId],
          });
        }
      } else if (accountType === UserRole.DELIVERY_PARTNER) {
        void queryClient.invalidateQueries({
          queryKey: [UserRole.DELIVERY_PARTNER, 'jobs', 'active'],
        });
      }
      return;
    }

    case REALTIME_EVENTS.INVENTORY_LOW_STOCK: {
      if (accountType === UserRole.VENDOR) {
        if (shopId) {
          void queryClient.invalidateQueries({
            queryKey: [UserRole.VENDOR, 'shops', shopId, 'inventory'],
          });
          void queryClient.invalidateQueries({
            queryKey: [UserRole.VENDOR, 'shops', shopId, 'products'],
          });
        }
        void queryClient.invalidateQueries({ queryKey: [UserRole.VENDOR, 'shops'] });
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

export function RealtimeProvider({
  children,
  client = realtimeClient,
}: RealtimeProviderProps) {
  const activeAccountType = useSessionRegistryStore((state) => state.activeAccountType);
  const sessions = useSessionRegistryStore((state) => state.sessions);
  const workspaceEpoch = useSessionRegistryStore((state) => state.workspaceEpoch);

  const activeShopId = useVendorWorkspaceStore((state) => state.activeShopId);
  const activeDeliveryId = useDriverSessionStore((state) => state.activeDeliveryId);

  const [connectionState, setConnectionState] = useState<RealtimeConnectionState>(
    client.getState(),
  );

  const activeSession = activeAccountType ? sessions[activeAccountType] ?? null : null;

  useEffect(() => {
    const unsubscribeState = client.onStateChange(setConnectionState);

    if (!activeAccountType || !activeSession?.accessToken) {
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

    return () => {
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
    </RealtimeContext.Provider>
  );
}
