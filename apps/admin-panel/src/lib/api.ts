const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1';

export interface ApiMeta {
  timestamp?: string;
  page?: number;
  limit?: number;
  total?: number;
  totalPages?: number;
}

export interface ApiResponseEnvelope<T = unknown> {
  success: boolean;
  data: T;
  message?: string;
  meta?: ApiMeta;
}

export interface ApiErrorEnvelope {
  success?: false;
  message?: string;
  error?: {
    code?: string;
    message?: string;
    details?: unknown[];
  };
}

export interface AdminUserProfile {
  id: string;
  email: string | null;
  name: string | null;
  phone: string;
  role: string;
  subRoles: string[];
  permissions: string[];
}

export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

let activeRefreshPromise: Promise<boolean> | null = null;
let redirectingToLogin = false;

async function attemptAdminRefresh(): Promise<boolean> {
  if (activeRefreshPromise) {
    return activeRefreshPromise;
  }

  activeRefreshPromise = (async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/admin/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
      });
      return res.ok;
    } catch {
      return false;
    } finally {
      activeRefreshPromise = null;
    }
  })();

  return activeRefreshPromise;
}

function redirectToLogin(): void {
  if (
    typeof window !== 'undefined' &&
    !redirectingToLogin &&
    !window.location.pathname.startsWith('/login')
  ) {
    redirectingToLogin = true;
    const nextPath = `${window.location.pathname}${window.location.search}`;
    const params = new URLSearchParams();
    params.set('expired', '1');
    if (nextPath && nextPath !== '/') {
      params.set('next', nextPath);
    }
    window.location.assign(`/login?${params.toString()}`);
  }
}

function isAuthLifecycleEndpoint(endpoint: string): boolean {
  const normalized = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  return (
    normalized.startsWith('/admin/auth/login') ||
    normalized.startsWith('/admin/auth/google') ||
    normalized.startsWith('/admin/auth/refresh') ||
    normalized.startsWith('/admin/auth/logout') ||
    normalized.startsWith('/auth/config')
  );
}

function extractErrorDetails(body: unknown, status: number): { message: string; code?: string } {
  if (body && typeof body === 'object') {
    const errBody = body as ApiErrorEnvelope;
    if (errBody.error && typeof errBody.error.message === 'string') {
      return { message: errBody.error.message, code: errBody.error.code };
    }
    if (typeof errBody.message === 'string') {
      return { message: errBody.message };
    }
  }
  return { message: `Request failed with status ${status}` };
}

function unwrapEnvelope<T>(payload: unknown): T {
  if (
    payload &&
    typeof payload === 'object' &&
    'success' in payload &&
    (payload as ApiResponseEnvelope<T>).success === true &&
    'data' in payload
  ) {
    return (payload as ApiResponseEnvelope<T>).data;
  }
  return payload as T;
}

export async function fetchWithAuth<T>(
  endpoint: string,
  options: RequestInit = {},
  allowRefreshRetry = true,
): Promise<T> {
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }

  const url = `${API_BASE_URL}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;

  const res = await fetch(url, {
    ...options,
    credentials: 'include',
    headers,
  });

  if (res.status === 401 && allowRefreshRetry && !isAuthLifecycleEndpoint(endpoint)) {
    const refreshed = await attemptAdminRefresh();
    if (refreshed) {
      return fetchWithAuth<T>(endpoint, options, false);
    }
    redirectToLogin();
    throw new ApiError('Your admin session has expired. Please sign in again.', 401, 'UNAUTHORIZED');
  }

  const rawJson: unknown = await res.json().catch(() => null);

  if (!res.ok) {
    if (res.status === 401 && !isAuthLifecycleEndpoint(endpoint)) {
      redirectToLogin();
    }
    const { message, code } = extractErrorDetails(rawJson, res.status);
    throw new ApiError(message, res.status, code);
  }

  return unwrapEnvelope<T>(rawJson);
}

export async function adminLogin(
  email: string,
  password: string,
): Promise<{ user: AdminUserProfile }> {
  return fetchWithAuth<{ user: AdminUserProfile }>(
    '/admin/auth/login',
    {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    },
    false,
  );
}

export async function adminLogout(): Promise<{ loggedOut: boolean }> {
  return fetchWithAuth<{ loggedOut: boolean }>(
    '/admin/auth/logout',
    { method: 'POST' },
    false,
  );
}

export interface PublicAuthConfig {
  googleLoginEnabled: boolean;
  googleClientId: string | null;
  devGoogleAuthAvailable: boolean;
}

export interface FeatureFlagRecord {
  id: string;
  key: string;
  name: string;
  description: string | null;
  enabled: boolean;
  value?: string | null;
  updatedById: string | null;
  createdAt: string;
  updatedAt: string;
}

export type MobilePlatform = 'android' | 'ios';

export interface MobileAppVersionPolicyRecord {
  id: string;
  platform: MobilePlatform;
  latestVersion: string;
  minSupportedVersion: string;
  softUpdateEnabled: boolean;
  forceUpdateEnabled: boolean;
  storeUrl: string | null;
  updateTitle: string | null;
  updateMessage: string | null;
  updatedById: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface UpdateAppVersionPolicyPayload {
  latestVersion: string;
  minSupportedVersion: string;
  softUpdateEnabled: boolean;
  forceUpdateEnabled: boolean;
  storeUrl?: string | null;
  updateTitle?: string | null;
  updateMessage?: string | null;
}

export async function getPublicAuthConfig(): Promise<PublicAuthConfig> {
  return fetchWithAuth<PublicAuthConfig>('/auth/config', { method: 'GET' }, false);
}

export async function adminGoogleLogin(
  idToken: string,
): Promise<{ user: AdminUserProfile }> {
  return fetchWithAuth<{ user: AdminUserProfile }>(
    '/admin/auth/google',
    {
      method: 'POST',
      body: JSON.stringify({ idToken }),
    },
    false,
  );
}

export async function listFeatureFlags(): Promise<FeatureFlagRecord[]> {
  return fetchWithAuth<FeatureFlagRecord[]>('/admin/feature-flags');
}

export async function updateFeatureFlag(
  key: string,
  enabled: boolean,
  value?: string,
): Promise<FeatureFlagRecord> {
  return fetchWithAuth<FeatureFlagRecord>(`/admin/feature-flags/${encodeURIComponent(key)}`, {
    method: 'PUT',
    body: JSON.stringify(value !== undefined ? { enabled, value } : { enabled }),
  });
}

export async function listAppVersionPolicies(): Promise<MobileAppVersionPolicyRecord[]> {
  return fetchWithAuth<MobileAppVersionPolicyRecord[]>('/admin/app-versions');
}

export async function updateAppVersionPolicy(
  platform: MobilePlatform,
  payload: UpdateAppVersionPolicyPayload,
): Promise<MobileAppVersionPolicyRecord> {
  return fetchWithAuth<MobileAppVersionPolicyRecord>(
    `/admin/app-versions/${encodeURIComponent(platform)}`,
    {
      method: 'PUT',
      body: JSON.stringify(payload),
    },
  );
}

export async function adminGetMe(): Promise<{ user: AdminUserProfile }> {
  return fetchWithAuth<{ user: AdminUserProfile }>('/admin/auth/me');
}

export interface AdminPayoutLedgerEntry {
  id: string;
  recipientType: 'VENDOR' | 'DELIVERY_PARTNER';
  vendorId?: string | null;
  partnerId?: string | null;
  orderId: string;
  grossAmount: string | number;
  commissionAmount: string | number;
  taxWithheld: string | number;
  netPayout: string | number;
  status: 'PENDING' | 'PROCESSING' | 'PAID' | 'FAILED';
  settlementRef?: string | null;
  settledAt?: string | null;
  createdAt: string;
  vendor?: { id: string; businessName: string; ownerName: string } | null;
  partner?: {
    id: string;
    vehicleType?: string | null;
    user?: { name?: string | null; phone?: string | null } | null;
  } | null;
  order?: { id: string; orderNumber: string; totalAmount: string | number } | null;
}

export interface AdminPayoutsListResponse {
  summary: {
    pendingTotal: number;
    paidTotal: number;
    commissionTotal: number;
  };
  items: AdminPayoutLedgerEntry[];
  meta: ApiMeta;
}

export interface AdminCodFloatingPartner {
  partnerId: string;
  name: string;
  phone: string;
  vehicleType?: string | null;
  isOnline: boolean;
  floatingCashBalance: number;
  floatingCashLimit: number;
  codLimitExceeded: boolean;
}

export interface AdminCodFloatingResponse {
  summary: {
    totalFloatingCash: number;
    overLimitCount: number;
    partnerCount: number;
  };
  items: AdminCodFloatingPartner[];
}

export async function listAdminPayouts(params?: {
  recipientType?: string;
  status?: string;
  page?: number;
  limit?: number;
}): Promise<AdminPayoutsListResponse> {
  const qs = new URLSearchParams();
  if (params?.recipientType) qs.set('recipientType', params.recipientType);
  if (params?.status) qs.set('status', params.status);
  if (params?.page) qs.set('page', String(params.page));
  if (params?.limit) qs.set('limit', String(params.limit));
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return fetchWithAuth<AdminPayoutsListResponse>(`/admin/payouts${suffix}`);
}

export async function settleAdminPayouts(
  entryIds: string[],
  settlementRef: string,
): Promise<{ settledCount: number; settlementRef: string; settledAt: string }> {
  return fetchWithAuth('/admin/payouts/settle', {
    method: 'POST',
    body: JSON.stringify({ entryIds, settlementRef }),
  });
}

export async function listAdminCodFloatingCash(): Promise<AdminCodFloatingResponse> {
  return fetchWithAuth<AdminCodFloatingResponse>('/admin/payouts/cod-floating');
}

export async function recordAdminCodDeposit(payload: {
  partnerId: string;
  amount: number;
  reference: string;
  notes?: string;
}): Promise<{ floatingCashBalance: number }> {
  return fetchWithAuth('/admin/payouts/cod-deposit', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
