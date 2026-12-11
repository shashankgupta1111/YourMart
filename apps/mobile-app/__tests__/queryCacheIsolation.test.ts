import AsyncStorage from '@react-native-async-storage/async-storage';
import { MobileAccountType, UserRole } from '@yourmart/shared-types';
import {
  clearAllQueryCaches,
  getQueryClientForAccount,
  getQueryClientRegistry,
} from '../src/app/providers/QueryProvider';
import { useSessionRegistryStore } from '../src/stores/sessionRegistryStore';
import { AccountSession } from '../src/types/session';

function makeSession(accountType: MobileAccountType): AccountSession {
  return {
    accountType,
    accessToken: `tok-${accountType}`,
    refreshToken: `ref-${accountType}`,
    user: {
      id: `id-${accountType}`,
      phone: '9876543210',
      role: accountType,
      accountType,
      isActive: true,
      createdAt: '2026-12-11T00:00:00.000Z',
    },
    updatedAt: '2026-12-11T00:00:00.000Z',
  };
}

describe('QueryProvider per-account QueryClient cache isolation', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    clearAllQueryCaches();
    useSessionRegistryStore.getState().resetForTests();
  });

  afterEach(() => {
    clearAllQueryCaches();
  });

  it('maintains separate QueryClient instances per MobileAccountType with zero cache bleed', () => {
    const customerClient = getQueryClientForAccount(UserRole.CUSTOMER);
    const vendorClient = getQueryClientForAccount(UserRole.VENDOR);
    const deliveryClient = getQueryClientForAccount(UserRole.DELIVERY_PARTNER);

    expect(customerClient).not.toBe(vendorClient);
    expect(vendorClient).not.toBe(deliveryClient);
    expect(customerClient).not.toBe(deliveryClient);
    expect(getQueryClientRegistry().size).toBe(3);

    customerClient.setQueryData(['orders'], [{ id: 'cust-order-1' }]);
    vendorClient.setQueryData(['orders'], [{ id: 'vend-order-99' }]);
    deliveryClient.setQueryData(['orders'], [{ id: 'dlv-job-7' }]);

    expect(customerClient.getQueryData(['orders'])).toEqual([{ id: 'cust-order-1' }]);
    expect(vendorClient.getQueryData(['orders'])).toEqual([{ id: 'vend-order-99' }]);
    expect(deliveryClient.getQueryData(['orders'])).toEqual([{ id: 'dlv-job-7' }]);
  });

  it('clears ONLY the logged-out role QueryClient on logout(accountType)', async () => {
    const store = useSessionRegistryStore.getState();
    await store.setSession(makeSession(UserRole.CUSTOMER));
    await store.setSession(makeSession(UserRole.VENDOR));
    await store.setSession(makeSession(UserRole.DELIVERY_PARTNER));

    const customerClient = getQueryClientForAccount(UserRole.CUSTOMER);
    const vendorClient = getQueryClientForAccount(UserRole.VENDOR);
    const deliveryClient = getQueryClientForAccount(UserRole.DELIVERY_PARTNER);

    customerClient.setQueryData(['cart'], { items: ['apple'] });
    vendorClient.setQueryData(['inventory'], [{ sku: 'SKU-1', qty: 10 }]);
    deliveryClient.setQueryData(['active-trip'], { jobId: 'job-42' });

    await useSessionRegistryStore.getState().logout(UserRole.VENDOR);

    // Vendor cache is wiped
    expect(vendorClient.getQueryData(['inventory'])).toBeUndefined();

    // Customer & Delivery caches stay intact
    expect(customerClient.getQueryData(['cart'])).toEqual({ items: ['apple'] });
    expect(deliveryClient.getQueryData(['active-trip'])).toEqual({ jobId: 'job-42' });
  });
});
