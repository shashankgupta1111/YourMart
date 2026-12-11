import axios, {
  AxiosError,
  AxiosRequestConfig,
  AxiosResponse,
  InternalAxiosRequestConfig,
} from 'axios';
import { Platform } from 'react-native';
import {
  ApiResponseEnvelope,
  AuthTokensResponse,
  MobileAccountType,
  UserRole,
} from '@yourmart/shared-types';
import { createApiClient, YourMartApiClient } from '@yourmart/api-client';
import { useSessionRegistryStore } from '../stores/sessionRegistryStore';

const DEFAULT_ANDROID_API_URL = 'http://10.0.2.2:4000/api/v1';
const DEFAULT_IOS_API_URL = 'http://localhost:4000/api/v1';

let configuredApiBaseUrl: string =
  Platform.OS === 'android' ? DEFAULT_ANDROID_API_URL : DEFAULT_IOS_API_URL;

export function getApiBaseUrl(): string {
  return configuredApiBaseUrl;
}

export function setApiBaseUrl(baseUrl: string): void {
  const normalized = baseUrl.replace(/\/+$/, '');
  configuredApiBaseUrl = normalized;
  clientCache.clear();
}

export class StaleWorkspaceError extends Error {
  readonly code = 'STALE_WORKSPACE_RESPONSE';
  readonly requestAccountType: MobileAccountType;
  readonly currentAccountType: MobileAccountType | null;

  constructor(
    requestAccountType: MobileAccountType,
    currentAccountType: MobileAccountType | null,
  ) {
    super(
      `Discarded stale ${requestAccountType} response because workspace switched to ${currentAccountType ?? 'ACCOUNT_SELECTOR'}`,
    );
    this.name = 'StaleWorkspaceError';
    this.requestAccountType = requestAccountType;
    this.currentAccountType = currentAccountType;
  }
}

export function isStaleWorkspaceError(error: unknown): error is StaleWorkspaceError {
  return error instanceof StaleWorkspaceError;
}

interface WorkspaceRequestContext {
  boundAccountType: MobileAccountType;
  activeAtStart: MobileAccountType | null;
  epochAtStart: number;
  allowBackground?: boolean;
}

interface ContextBearingRequestConfig extends InternalAxiosRequestConfig {
  _ymContext?: WorkspaceRequestContext;
}

export interface WorkspaceRequestConfig extends AxiosRequestConfig {
  allowBackground?: boolean;
}

const clientCache = new Map<MobileAccountType, YourMartApiClient>();
const refreshInFlight = new Map<MobileAccountType, Promise<string | null>>();

function hasWorkspaceContextSwitched(ctx: WorkspaceRequestContext): boolean {
  if (ctx.allowBackground) {
    return false;
  }

  const state = useSessionRegistryStore.getState();

  // If the request started while an active workspace was mounted, switching away
  // or incrementing the epoch (including logout or switch-and-return) invalidates it.
  if (ctx.activeAtStart !== null) {
    return (
      state.activeAccountType !== ctx.boundAccountType ||
      state.workspaceEpoch !== ctx.epochAtStart
    );
  }

  // If the request started before a workspace was active (e.g. OTP login flow),
  // reject if the user switched into a *different* workspace mid-flight.
  return (
    state.activeAccountType !== null &&
    state.activeAccountType !== ctx.boundAccountType
  );
}

async function performSingleFlightRefresh(
  accountType: MobileAccountType,
  baseURL: string,
): Promise<string | null> {
  const existing = refreshInFlight.get(accountType);
  if (existing) {
    return await existing;
  }

  const refreshTask = (async (): Promise<string | null> => {
    const store = useSessionRegistryStore.getState();
    const session = store.sessions[accountType] ?? null;

    if (!session?.refreshToken) {
      return null;
    }

    try {
      const response = await axios.post<ApiResponseEnvelope<AuthTokensResponse>>(
        `${baseURL}/auth/refresh`,
        { refreshToken: session.refreshToken },
        {
          headers: {
            'Content-Type': 'application/json',
            'X-YourMart-Account-Type': accountType,
          },
          timeout: 15_000,
        },
      );

      const tokens = response.data?.data;
      if (!tokens?.accessToken || !tokens.refreshToken) {
        await useSessionRegistryStore.getState().logout(accountType);
        return null;
      }

      if (tokens.accountType && tokens.accountType !== accountType) {
        await useSessionRegistryStore.getState().logout(accountType);
        return null;
      }

      await useSessionRegistryStore.getState().updateTokens(accountType, {
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
        sessionId: tokens.sessionId,
      });

      const cachedClient = clientCache.get(accountType);
      if (cachedClient) {
        cachedClient.setTokens(tokens.accessToken);
      }

      return tokens.accessToken;
    } catch {
      await useSessionRegistryStore.getState().logout(accountType);
      return null;
    }
  })().finally(() => {
    refreshInFlight.delete(accountType);
  });

  refreshInFlight.set(accountType, refreshTask);
  return await refreshTask;
}

export function createAccountApiClient(
  accountType: MobileAccountType,
  baseURL: string = configuredApiBaseUrl,
): YourMartApiClient {
  const client = createApiClient({
    baseURL,
    timeoutMs: 30_000,
    getAccessToken: () => {
      const session = useSessionRegistryStore.getState().sessions[accountType] ?? null;
      return session?.accessToken ?? null;
    },
    refreshTokens: async () => {
      return await performSingleFlightRefresh(accountType, baseURL);
    },
    onUnauthorized: () => {
      const currentSession = useSessionRegistryStore.getState().sessions[accountType] ?? null;
      if (currentSession) {
        void useSessionRegistryStore.getState().logout(accountType);
      }
    },
  });

  client.rawInstance.interceptors.request.use((rawConfig) => {
    const config = rawConfig as ContextBearingRequestConfig & { allowBackground?: boolean };
    const state = useSessionRegistryStore.getState();

    if (!config._ymContext) {
      config._ymContext = {
        boundAccountType: accountType,
        activeAtStart: state.activeAccountType,
        epochAtStart: state.workspaceEpoch,
        allowBackground: config.allowBackground,
      };
    }

    if (config.headers && typeof config.headers.set === 'function') {
      config.headers.set('X-YourMart-Account-Type', accountType);
    } else if (config.headers) {
      (config.headers as Record<string, string>)['X-YourMart-Account-Type'] = accountType;
    }
    return config;
  });

  client.rawInstance.interceptors.response.use(
    (response: AxiosResponse) => {
      const config = response.config as ContextBearingRequestConfig | undefined;
      if (config?._ymContext && hasWorkspaceContextSwitched(config._ymContext)) {
        const current = useSessionRegistryStore.getState().activeAccountType;
        return Promise.reject(
          new StaleWorkspaceError(config._ymContext.boundAccountType, current),
        );
      }
      return response;
    },
    (error: unknown) => {
      if (axios.isAxiosError(error)) {
        const axiosError = error as AxiosError;
        const config = axiosError.config as ContextBearingRequestConfig | undefined;
        if (config?._ymContext && hasWorkspaceContextSwitched(config._ymContext)) {
          const current = useSessionRegistryStore.getState().activeAccountType;
          return Promise.reject(
            new StaleWorkspaceError(config._ymContext.boundAccountType, current),
          );
        }
      }
      return Promise.reject(error);
    },
  );

  return client;
}

export function getApiClientForAccount(accountType: MobileAccountType): YourMartApiClient {
  const existing = clientCache.get(accountType);
  if (existing) {
    return existing;
  }

  const created = createAccountApiClient(accountType, configuredApiBaseUrl);
  clientCache.set(accountType, created);
  return created;
}

export function clearApiClientCache(accountType?: MobileAccountType): void {
  if (accountType) {
    clientCache.delete(accountType);
    refreshInFlight.delete(accountType);
    return;
  }

  clientCache.clear();
  refreshInFlight.clear();
}

export function getActiveApiClient(): YourMartApiClient {
  const activeType =
    useSessionRegistryStore.getState().activeAccountType ?? UserRole.CUSTOMER;
  return getApiClientForAccount(activeType);
}
