import React, { ReactNode, useEffect } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MobileAccountType, UserRole } from '@yourmart/shared-types';
import {
  registerAccountCleanupHook,
  useSessionRegistryStore,
} from '../../stores/sessionRegistryStore';

function createIsolatedQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: 1,
        staleTime: 30_000,
        gcTime: 5 * 60_000,
        refetchOnWindowFocus: false,
      },
      mutations: {
        retry: 0,
      },
    },
  });
}

const accountQueryClients = new Map<MobileAccountType, QueryClient>([
  [UserRole.CUSTOMER, createIsolatedQueryClient()],
  [UserRole.VENDOR, createIsolatedQueryClient()],
  [UserRole.DELIVERY_PARTNER, createIsolatedQueryClient()],
]);

const unauthenticatedQueryClient = createIsolatedQueryClient();

export function getQueryClientForAccount(accountType: MobileAccountType): QueryClient {
  const existing = accountQueryClients.get(accountType);
  if (existing) {
    return existing;
  }

  const created = createIsolatedQueryClient();
  accountQueryClients.set(accountType, created);
  return created;
}

export function clearAccountQueryCache(accountType: MobileAccountType): void {
  const client = accountQueryClients.get(accountType);
  if (!client) {
    return;
  }
  void client.cancelQueries();
  client.clear();
}

export function clearAllQueryCaches(): void {
  clearAccountQueryCache(UserRole.CUSTOMER);
  clearAccountQueryCache(UserRole.VENDOR);
  clearAccountQueryCache(UserRole.DELIVERY_PARTNER);
  unauthenticatedQueryClient.clear();
}

export function getQueryClientRegistry(): ReadonlyMap<MobileAccountType, QueryClient> {
  return accountQueryClients;
}

// Register cache cleanup at module load so logout(accountType) clears that role's QueryClient
// even when triggered outside React components.
registerAccountCleanupHook(clearAccountQueryCache);

export interface QueryProviderProps {
  children: ReactNode;
}

export function QueryProvider({ children }: QueryProviderProps) {
  const activeAccountType = useSessionRegistryStore((state) => state.activeAccountType);

  useEffect(() => {
    return registerAccountCleanupHook(clearAccountQueryCache);
  }, []);

  const activeClient = activeAccountType
    ? getQueryClientForAccount(activeAccountType)
    : unauthenticatedQueryClient;

  return (
    <QueryClientProvider client={activeClient}>{children}</QueryClientProvider>
  );
}
