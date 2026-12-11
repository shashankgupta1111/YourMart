import { AuthSessionUser, MobileAccountType } from '@yourmart/shared-types';

export interface AccountSession {
  accountType: MobileAccountType;
  accessToken: string;
  refreshToken: string;
  sessionId?: string;
  user: AuthSessionUser;
  updatedAt: string;
}

export type SessionSlots = Record<MobileAccountType, AccountSession | null>;

export type AccountCleanupHook = (accountType: MobileAccountType) => void;

export interface PendingDeepLinkRoute {
  targetAccountType: MobileAccountType;
  routeName: string;
  params?: Record<string, string>;
}
