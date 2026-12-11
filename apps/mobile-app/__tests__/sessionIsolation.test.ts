import AsyncStorage from '@react-native-async-storage/async-storage';
import { MobileAccountType, UserRole } from '@yourmart/shared-types';
import {
  ACTIVE_ACCOUNT_STORAGE_KEY,
  SESSION_STORAGE_KEYS,
  SessionStorageService,
  createMemorySecureStorageAdapter,
  sessionStorage,
} from '../src/services/sessionStorage';
import { useSessionRegistryStore } from '../src/stores/sessionRegistryStore';
import { AccountSession } from '../src/types/session';

function buildSession(
  accountType: MobileAccountType,
  overrides?: Partial<AccountSession>,
): AccountSession {
  const idMap: Record<MobileAccountType, string> = {
    [UserRole.CUSTOMER]: 'user-cust-uuid',
    [UserRole.VENDOR]: 'user-vend-uuid',
    [UserRole.DELIVERY_PARTNER]: 'user-dlv-uuid',
  };

  return {
    accountType,
    accessToken: `access-${accountType.toLowerCase()}-1`,
    refreshToken: `refresh-${accountType.toLowerCase()}-1`,
    sessionId: `sess-${accountType.toLowerCase()}-1`,
    user: {
      id: idMap[accountType],
      phone: '9876543210', // Same phone across all 3 accounts
      role: accountType,
      accountType,
      isActive: true,
      createdAt: '2026-12-11T00:00:00.000Z',
    },
    updatedAt: '2026-12-11T00:00:00.000Z',
    ...overrides,
  };
}

describe('Multi-account session storage and registry isolation', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    useSessionRegistryStore.getState().resetForTests();
  });

  it('namespaces storage keys per MobileAccountType and supports custom SecureStorageAdapter', async () => {
    expect(SESSION_STORAGE_KEYS[UserRole.CUSTOMER]).toBe('ym.session.CUSTOMER');
    expect(SESSION_STORAGE_KEYS[UserRole.VENDOR]).toBe('ym.session.VENDOR');
    expect(SESSION_STORAGE_KEYS[UserRole.DELIVERY_PARTNER]).toBe(
      'ym.session.DELIVERY_PARTNER',
    );

    const memoryService = new SessionStorageService(createMemorySecureStorageAdapter());
    const customerSession = buildSession(UserRole.CUSTOMER);
    await memoryService.saveSession(customerSession);

    const loaded = await memoryService.loadSession(UserRole.CUSTOMER);
    expect(loaded?.user.id).toBe('user-cust-uuid');
    expect(await memoryService.loadSession(UserRole.VENDOR)).toBeNull();
  });

  it('holds separate Customer, Vendor, and Delivery sessions for the same phone number', async () => {
    const store = useSessionRegistryStore.getState();

    const customerSession = buildSession(UserRole.CUSTOMER);
    const vendorSession = buildSession(UserRole.VENDOR);
    const deliverySession = buildSession(UserRole.DELIVERY_PARTNER);

    await store.setSession(customerSession);
    await store.setSession(vendorSession);
    await store.setSession(deliverySession);

    const state = useSessionRegistryStore.getState();
    expect(state.activeAccountType).toBe(UserRole.DELIVERY_PARTNER);
    expect(state.sessions[UserRole.CUSTOMER]?.user.id).toBe('user-cust-uuid');
    expect(state.sessions[UserRole.CUSTOMER]?.accessToken).toBe('access-customer-1');
    expect(state.sessions[UserRole.VENDOR]?.user.id).toBe('user-vend-uuid');
    expect(state.sessions[UserRole.VENDOR]?.accessToken).toBe('access-vendor-1');
    expect(state.sessions[UserRole.DELIVERY_PARTNER]?.user.id).toBe('user-dlv-uuid');
    expect(state.sessions[UserRole.DELIVERY_PARTNER]?.accessToken).toBe(
      'access-delivery_partner-1',
    );

    // Storage holds 3 distinct keys independently
    const rawCustomer = await AsyncStorage.getItem('ym.session.CUSTOMER');
    const rawVendor = await AsyncStorage.getItem('ym.session.VENDOR');
    const rawDelivery = await AsyncStorage.getItem('ym.session.DELIVERY_PARTNER');
    expect(rawCustomer).toContain('user-cust-uuid');
    expect(rawVendor).toContain('user-vend-uuid');
    expect(rawDelivery).toContain('user-dlv-uuid');
  });

  it('switches workspaces without clearing or merging other role sessions', async () => {
    const store = useSessionRegistryStore.getState();
    await store.setSession(buildSession(UserRole.CUSTOMER));
    await store.setSession(buildSession(UserRole.VENDOR));

    const switchedToCustomer = await store.switchWorkspace(UserRole.CUSTOMER);
    expect(switchedToCustomer).toBe(true);
    expect(useSessionRegistryStore.getState().activeAccountType).toBe(UserRole.CUSTOMER);
    expect(useSessionRegistryStore.getState().sessions[UserRole.VENDOR]?.user.id).toBe(
      'user-vend-uuid',
    );

    // Attempting to switch to unauthenticated DELIVERY_PARTNER returns false without clearing others
    const switchedToDelivery = await store.switchWorkspace(UserRole.DELIVERY_PARTNER);
    expect(switchedToDelivery).toBe(false);
    expect(useSessionRegistryStore.getState().activeAccountType).toBe(UserRole.CUSTOMER);
    expect(useSessionRegistryStore.getState().sessions[UserRole.CUSTOMER]).not.toBeNull();
    expect(useSessionRegistryStore.getState().sessions[UserRole.VENDOR]).not.toBeNull();
  });

  it('logout(accountType) clears only that slot and leaves other sessions untouched', async () => {
    const store = useSessionRegistryStore.getState();
    await store.setSession(buildSession(UserRole.CUSTOMER));
    await store.setSession(buildSession(UserRole.VENDOR));
    await store.setSession(buildSession(UserRole.DELIVERY_PARTNER));
    await store.switchWorkspace(UserRole.VENDOR);

    await useSessionRegistryStore.getState().logout(UserRole.VENDOR);

    const state = useSessionRegistryStore.getState();
    expect(state.activeAccountType).toBeNull();
    expect(state.sessions[UserRole.VENDOR]).toBeNull();
    expect(state.sessions[UserRole.CUSTOMER]?.user.id).toBe('user-cust-uuid');
    expect(state.sessions[UserRole.DELIVERY_PARTNER]?.user.id).toBe('user-dlv-uuid');

    expect(await AsyncStorage.getItem('ym.session.VENDOR')).toBeNull();
    expect(await AsyncStorage.getItem('ym.session.CUSTOMER')).not.toBeNull();
    expect(await AsyncStorage.getItem('ym.session.DELIVERY_PARTNER')).not.toBeNull();
  });

  it('rejects saving a session with mismatched user role and accountType', async () => {
    const corrupted = buildSession(UserRole.VENDOR, {
      user: {
        id: 'cust-1',
        phone: '9876543210',
        role: UserRole.CUSTOMER,
        isActive: true,
        createdAt: '2026-12-11T00:00:00.000Z',
      },
    });

    await expect(sessionStorage.saveSession(corrupted)).rejects.toThrow(
      'Session integrity violation',
    );
  });

  it('hydrates all 3 slots independently and ignores stale active pointer if slot is missing', async () => {
    await sessionStorage.saveSession(buildSession(UserRole.CUSTOMER));
    await sessionStorage.saveSession(buildSession(UserRole.DELIVERY_PARTNER));
    await AsyncStorage.setItem(ACTIVE_ACCOUNT_STORAGE_KEY, UserRole.VENDOR);

    await useSessionRegistryStore.getState().hydrate();

    const state = useSessionRegistryStore.getState();
    expect(state.hydrated).toBe(true);
    expect(state.activeAccountType).toBeNull();
    expect(state.sessions[UserRole.CUSTOMER]?.user.id).toBe('user-cust-uuid');
    expect(state.sessions[UserRole.VENDOR]).toBeNull();
    expect(state.sessions[UserRole.DELIVERY_PARTNER]?.user.id).toBe('user-dlv-uuid');
  });
});
