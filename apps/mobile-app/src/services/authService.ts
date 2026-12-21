import axios from 'axios';
import { Platform } from 'react-native';
import {
  ApiErrorEnvelope,
  AuthSessionResponse,
  AuthSessionUser,
  MobileAccountType,
  SendOtpRequest,
  SendOtpResponse,
  VerifyOtpRequest,
} from '@yourmart/shared-types';
import { sendOtpSchema, verifyOtpSchema } from '@yourmart/validation';
import { getApiClientForAccount } from './apiClientFactory';
import { toMobileAccountType } from './sessionStorage';
import { useSessionRegistryStore } from '../stores/sessionRegistryStore';
import { AccountSession } from '../types/session';

export function extractApiErrorMessage(error: unknown, fallback: string): string {
  if (axios.isAxiosError(error)) {
    const payload = error.response?.data as Partial<ApiErrorEnvelope> | undefined;
    if (payload?.error?.message) {
      return payload.error.message;
    }
    if (error.message) {
      return error.message;
    }
  }

  if (error instanceof Error && error.message) {
    return error.message;
  }

  return fallback;
}

export function getMobilePlatform(): 'ios' | 'android' {
  return Platform.OS === 'ios' ? 'ios' : 'android';
}

export interface PublicAuthConfig {
  googleLoginEnabled: boolean;
  googleClientId: string | null;
  devGoogleAuthAvailable: boolean;
  ratingsReviewsEnabled?: boolean;
  shopDiscoveryRadiusKm?: number;
  codEnabled?: boolean;
  onlinePaymentsEnabled?: boolean;
  couponsEnabled?: boolean;
  orderCancellationEnabled?: boolean;
  maintenanceMode?: boolean;
  vendorSelfRegistrationEnabled?: boolean;
  deliveryPartnerRegistrationEnabled?: boolean;
  liveTrackingEnabled?: boolean;
  oneTapReorderEnabled?: boolean;
  productVariantsEnabled?: boolean;
  autoDispatchEnabled?: boolean;
  codFloatingCashLimitEnabled?: boolean;
}

export interface GoogleSignInInput {
  idToken: string;
  accountType: MobileAccountType;
}

export const mobileAuthService = {
  async getAuthConfig(accountType: MobileAccountType): Promise<PublicAuthConfig> {
    const client = getApiClientForAccount(accountType);
    const response = await client.get<PublicAuthConfig>('/auth/config');
    return response.data;
  },

  async signInWithGoogle(input: GoogleSignInInput): Promise<AccountSession> {
    const accountType = toMobileAccountType(input.accountType);
    const client = getApiClientForAccount(accountType);
    const response = await client.post<AuthSessionResponse>('/auth/google', {
      idToken: input.idToken,
      accountType,
      platform: getMobilePlatform(),
    });
    const payload = response.data;

    const session: AccountSession = {
      accountType,
      accessToken: payload.accessToken,
      refreshToken: payload.refreshToken,
      sessionId: payload.sessionId,
      user: {
        ...payload.user,
        accountType: payload.accountType ?? payload.user.accountType ?? accountType,
      },
      updatedAt: new Date().toISOString(),
    };

    await useSessionRegistryStore.getState().setSession(session);
    client.setTokens(session.accessToken);
    return session;
  },

  async sendOtp(input: SendOtpRequest): Promise<SendOtpResponse> {
    const parsed = sendOtpSchema.parse(input);
    const accountType = toMobileAccountType(parsed.accountType);
    const client = getApiClientForAccount(accountType);
    const response = await client.post<SendOtpResponse>('/auth/send-otp', parsed);
    return response.data;
  },

  async verifyOtpAndSignIn(input: VerifyOtpRequest): Promise<AccountSession> {
    const parsed = verifyOtpSchema.parse({
      ...input,
      platform: input.platform ?? getMobilePlatform(),
    });
    const accountType = toMobileAccountType(parsed.accountType);

    const client = getApiClientForAccount(accountType);
    const response = await client.post<AuthSessionResponse>('/auth/verify-otp', parsed);
    const payload = response.data;

    const session: AccountSession = {
      accountType,
      accessToken: payload.accessToken,
      refreshToken: payload.refreshToken,
      sessionId: payload.sessionId,
      user: {
        ...payload.user,
        accountType: payload.accountType ?? payload.user.accountType ?? accountType,
      },
      updatedAt: new Date().toISOString(),
    };

    await useSessionRegistryStore.getState().setSession(session);
    client.setTokens(session.accessToken);
    return session;
  },

  async fetchProfile(accountType: MobileAccountType): Promise<AuthSessionUser> {
    const client = getApiClientForAccount(accountType);
    const response = await client.get<AuthSessionUser>('/auth/me');
    return response.data;
  },

  async logoutAccount(accountType: MobileAccountType): Promise<void> {
    const session = useSessionRegistryStore.getState().sessions[accountType] ?? null;
    if (session) {
      try {
        const client = getApiClientForAccount(accountType);
        await client.post<{ success: boolean }>('/auth/logout', {
          refreshToken: session.refreshToken,
        });
      } catch {
        // Proceed with local session destruction even when offline or token already expired.
      }
    }

    await useSessionRegistryStore.getState().logout(accountType);
  },
};
