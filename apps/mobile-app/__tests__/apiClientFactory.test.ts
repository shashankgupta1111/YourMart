import AsyncStorage from '@react-native-async-storage/async-storage';
import axios, { AxiosAdapter, AxiosHeaders, AxiosResponse, InternalAxiosRequestConfig } from 'axios';
import { MobileAccountType, UserRole } from '@yourmart/shared-types';
import {
  StaleWorkspaceError,
  clearApiClientCache,
  createAccountApiClient,
  isStaleWorkspaceError,
} from '../src/services/apiClientFactory';
import { useSessionRegistryStore } from '../src/stores/sessionRegistryStore';
import { AccountSession } from '../src/types/session';

function createSession(accountType: MobileAccountType, suffix = '1'): AccountSession {
  return {
    accountType,
    accessToken: `access-${accountType}-${suffix}`,
    refreshToken: `refresh-${accountType}-${suffix}`,
    sessionId: `sess-${accountType}-${suffix}`,
    user: {
      id: `user-${accountType}`,
      phone: '9876543210',
      role: accountType,
      accountType,
      isActive: true,
      createdAt: '2026-12-11T00:00:00.000Z',
    },
    updatedAt: '2026-12-11T00:00:00.000Z',
  };
}

function buildAxiosResponse<T>(
  config: InternalAxiosRequestConfig,
  data: T,
  status = 200,
): AxiosResponse<T> {
  return {
    data,
    status,
    statusText: status === 200 ? 'OK' : 'Error',
    headers: {},
    config,
  };
}

describe('apiClientFactory multi-account binding, refresh & stale response rejection', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    clearApiClientCache();
    useSessionRegistryStore.getState().resetForTests();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('binds X-YourMart-Account-Type and Bearer token per accountType', async () => {
    const store = useSessionRegistryStore.getState();
    await store.setSession(createSession(UserRole.CUSTOMER));
    await store.setSession(createSession(UserRole.VENDOR));
    await store.switchWorkspace(UserRole.CUSTOMER);

    const customerClient = createAccountApiClient(UserRole.CUSTOMER, 'http://api.test/api/v1');
    const seenHeaders: Array<{ auth?: string; accountType?: string }> = [];

    const adapter: AxiosAdapter = async (config) => {
      seenHeaders.push({
        auth: String(config.headers?.Authorization ?? ''),
        accountType: String(config.headers?.['X-YourMart-Account-Type'] ?? ''),
      });
      return buildAxiosResponse(config, { success: true, data: { ok: true } });
    };

    customerClient.rawInstance.defaults.adapter = adapter;

    const res = await customerClient.get<{ ok: boolean }>('/customer/home');
    expect(res.data.ok).toBe(true);
    expect(seenHeaders).toEqual([
      {
        auth: 'Bearer access-CUSTOMER-1',
        accountType: 'CUSTOMER',
      },
    ]);
  });

  it('performs single-flight token refresh for VENDOR without disturbing CUSTOMER or DELIVERY sessions', async () => {
    const store = useSessionRegistryStore.getState();
    await store.setSession(createSession(UserRole.CUSTOMER));
    await store.setSession(createSession(UserRole.VENDOR));
    await store.setSession(createSession(UserRole.DELIVERY_PARTNER));
    await store.switchWorkspace(UserRole.VENDOR);

    const refreshSpy = jest.spyOn(axios, 'post').mockResolvedValue({
      data: {
        success: true,
        data: {
          accessToken: 'access-VENDOR-2',
          refreshToken: 'refresh-VENDOR-2',
          accountType: UserRole.VENDOR,
          sessionId: 'sess-VENDOR-2',
        },
      },
    });

    const vendorClient = createAccountApiClient(UserRole.VENDOR, 'http://api.test/api/v1');
    let attemptCount = 0;

    const adapter: AxiosAdapter = async (config) => {
      attemptCount += 1;
      const auth = String(config.headers?.Authorization ?? '');
      if (auth === 'Bearer access-VENDOR-1') {
        const err = new axios.AxiosError(
          'Unauthorized',
          'ERR_BAD_REQUEST',
          config,
          undefined,
          buildAxiosResponse(
            config,
            { success: false, error: { code: 'UNAUTHORIZED', message: 'Expired' } },
            401,
          ),
        );
        throw err;
      }

      return buildAxiosResponse(config, {
        success: true,
        data: { vendorTokenUsed: auth },
      });
    };

    vendorClient.rawInstance.defaults.adapter = adapter;

    const [r1, r2] = await Promise.all([
      vendorClient.get<{ vendorTokenUsed: string }>('/vendor/orders'),
      vendorClient.get<{ vendorTokenUsed: string }>('/vendor/shops'),
    ]);

    expect(r1.data.vendorTokenUsed).toBe('Bearer access-VENDOR-2');
    expect(r2.data.vendorTokenUsed).toBe('Bearer access-VENDOR-2');
    expect(attemptCount).toBe(4);
    expect(refreshSpy).toHaveBeenCalledTimes(1);
    expect(refreshSpy).toHaveBeenCalledWith(
      'http://api.test/api/v1/auth/refresh',
      { refreshToken: 'refresh-VENDOR-1' },
      expect.objectContaining({
        headers: expect.objectContaining({
          'X-YourMart-Account-Type': UserRole.VENDOR,
        }),
      }),
    );

    const updatedState = useSessionRegistryStore.getState();
    expect(updatedState.sessions[UserRole.VENDOR]?.accessToken).toBe('access-VENDOR-2');
    expect(updatedState.sessions[UserRole.VENDOR]?.refreshToken).toBe('refresh-VENDOR-2');
    // Customer and Delivery sessions remain untouched
    expect(updatedState.sessions[UserRole.CUSTOMER]?.accessToken).toBe('access-CUSTOMER-1');
    expect(updatedState.sessions[UserRole.DELIVERY_PARTNER]?.accessToken).toBe(
      'access-DELIVERY_PARTNER-1',
    );
  });

  it('rejects stale responses if active workspace switched mid-flight', async () => {
    const store = useSessionRegistryStore.getState();
    await store.setSession(createSession(UserRole.CUSTOMER));
    await store.setSession(createSession(UserRole.VENDOR));
    await store.switchWorkspace(UserRole.CUSTOMER);

    const customerClient = createAccountApiClient(UserRole.CUSTOMER, 'http://api.test/api/v1');

    const adapter: AxiosAdapter = async (config) => {
      // Simulate user switching workspace to VENDOR while CUSTOMER request is in flight
      await useSessionRegistryStore.getState().switchWorkspace(UserRole.VENDOR);
      return buildAxiosResponse(config, {
        success: true,
        data: { shops: ['stale-shop'] },
      });
    };

    customerClient.rawInstance.defaults.adapter = adapter;

    let caughtError: unknown = null;
    try {
      await customerClient.get<{ shops: string[] }>('/customer/shops/nearby');
    } catch (error: unknown) {
      caughtError = error;
    }

    expect(isStaleWorkspaceError(caughtError)).toBe(true);
    expect(caughtError).toBeInstanceOf(StaleWorkspaceError);
    if (isStaleWorkspaceError(caughtError)) {
      expect(caughtError.requestAccountType).toBe(UserRole.CUSTOMER);
      expect(caughtError.currentAccountType).toBe(UserRole.VENDOR);
    }
  });

  it('logs out ONLY the failing accountType if refresh token is rejected', async () => {
    const store = useSessionRegistryStore.getState();
    await store.setSession(createSession(UserRole.CUSTOMER));
    await store.setSession(createSession(UserRole.VENDOR));
    await store.switchWorkspace(UserRole.VENDOR);

    jest.spyOn(axios, 'post').mockRejectedValue(new Error('Refresh revoked'));

    const vendorClient = createAccountApiClient(UserRole.VENDOR, 'http://api.test/api/v1');
    vendorClient.rawInstance.defaults.adapter = async (config) => {
      throw new axios.AxiosError(
        'Unauthorized',
        'ERR_BAD_REQUEST',
        { ...config, headers: new AxiosHeaders(config.headers) },
        undefined,
        buildAxiosResponse(config, { success: false }, 401),
      );
    };

    await expect(vendorClient.get('/vendor/dashboard')).rejects.toBeDefined();

    const state = useSessionRegistryStore.getState();
    expect(state.sessions[UserRole.VENDOR]).toBeNull();
    expect(state.activeAccountType).toBeNull();
    expect(state.sessions[UserRole.CUSTOMER]?.accessToken).toBe('access-CUSTOMER-1');
  });
});
