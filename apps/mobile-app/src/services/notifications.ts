import { NativeModules, Platform } from 'react-native';
import { MobileAccountType, UserRole } from '@yourmart/shared-types';
import { getApiClientForAccount } from './apiClientFactory';
import { isMobileAccountType } from './sessionStorage';
import { parseYourMartDeepLink } from '../navigation/linking';
import { useSessionRegistryStore } from '../stores/sessionRegistryStore';
import { PendingDeepLinkRoute, SessionSlots } from '../types/session';

export interface NotificationRoutePayload {
  notificationId?: string;
  type?: string;
  targetAccountType?: string;
  accountType?: string;
  deepLink?: string;
  orderId?: string;
  deliveryId?: string;
  jobId?: string;
  shopId?: string;
  [key: string]: unknown;
}

export type NotificationRouteResolution =
  | {
      action: 'NAVIGATE_DIRECT';
      targetAccountType: MobileAccountType;
      route: PendingDeepLinkRoute;
    }
  | {
      action: 'SWITCH_AND_NAVIGATE';
      targetAccountType: MobileAccountType;
      route: PendingDeepLinkRoute;
      requiresConfirmation: true;
    }
  | {
      action: 'QUEUE_UNTIL_AUTH';
      targetAccountType: MobileAccountType;
      route: PendingDeepLinkRoute;
    }
  | {
      action: 'IGNORE';
      reason: 'MISSING_TARGET_ACCOUNT' | 'INVALID_TARGET_ACCOUNT';
    };

function readString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined;
}

export function extractTargetNotificationRoute(
  payload: NotificationRoutePayload,
): PendingDeepLinkRoute | null {
  const deepLink = readString(payload.deepLink);
  if (deepLink) {
    const parsed = parseYourMartDeepLink(deepLink);
    if (parsed) {
      return {
        targetAccountType: parsed.targetAccountType,
        routeName: parsed.routeName,
        params: parsed.params,
      };
    }
  }

  const rawAccount = readString(payload.targetAccountType) ?? readString(payload.accountType);
  if (!rawAccount || !isMobileAccountType(rawAccount)) {
    return null;
  }

  const targetAccountType: MobileAccountType = rawAccount;
  const orderId = readString(payload.orderId);
  const jobId = readString(payload.jobId) ?? readString(payload.deliveryId);
  const shopId = readString(payload.shopId);
  const notifType = readString(payload.type)?.toUpperCase() ?? '';

  if (targetAccountType === UserRole.CUSTOMER) {
    if (orderId) {
      return {
        targetAccountType,
        routeName: 'OrderTracking',
        params: { orderId },
      };
    }
    return {
      targetAccountType,
      routeName: 'CustomerNotificationsTab',
    };
  }

  if (targetAccountType === UserRole.VENDOR) {
    if (orderId) {
      return {
        targetAccountType,
        routeName: 'VendorOrderDetail',
        params: { orderId },
      };
    }
    if (notifType.includes('INVENTORY') || notifType.includes('STOCK') || shopId) {
      return {
        targetAccountType,
        routeName: 'VendorInventory',
        params: shopId ? { shopId } : undefined,
      };
    }
    return {
      targetAccountType,
      routeName: 'VendorNotifications',
    };
  }

  if (jobId) {
    return {
      targetAccountType,
      routeName: 'DeliveryJobDetail',
      params: { jobId },
    };
  }

  return {
    targetAccountType,
    routeName: 'DeliveryNotifications',
  };
}

/**
 * Strictly guards cross-account push/in-app notification routing:
 * - Routes directly when `targetAccountType === activeAccountType` and that slot has a valid session.
 * - Prompts workspace switch only when a valid session exists for `targetAccountType`.
 * - Otherwise queues the route until the user authenticates into `targetAccountType`.
 */
export function resolveNotificationRoute(
  payload: NotificationRoutePayload,
  activeAccountType: MobileAccountType | null,
  sessions: SessionSlots,
): NotificationRouteResolution {
  const rawAccount = readString(payload.targetAccountType) ?? readString(payload.accountType);
  if (!rawAccount && !readString(payload.deepLink)) {
    return { action: 'IGNORE', reason: 'MISSING_TARGET_ACCOUNT' };
  }

  const targetRoute = extractTargetNotificationRoute(payload);
  if (!targetRoute) {
    return { action: 'IGNORE', reason: 'INVALID_TARGET_ACCOUNT' };
  }

  const targetSession = sessions[targetRoute.targetAccountType] ?? null;

  if (targetRoute.targetAccountType === activeAccountType && targetSession) {
    return {
      action: 'NAVIGATE_DIRECT',
      targetAccountType: targetRoute.targetAccountType,
      route: targetRoute,
    };
  }

  if (targetSession) {
    return {
      action: 'SWITCH_AND_NAVIGATE',
      targetAccountType: targetRoute.targetAccountType,
      route: targetRoute,
      requiresConfirmation: true,
    };
  }

  return {
    action: 'QUEUE_UNTIL_AUTH',
    targetAccountType: targetRoute.targetAccountType,
    route: targetRoute,
  };
}

export function consumePendingNotificationRouteForAccount(
  accountType: MobileAccountType,
): PendingDeepLinkRoute | null {
  const store = useSessionRegistryStore.getState();
  const pending = store.pendingDeepLink;
  if (!pending || pending.targetAccountType !== accountType) {
    return null;
  }
  store.setPendingDeepLink(null);
  return pending;
}

export interface RegisterDeviceTokenResult {
  registered: boolean;
  deviceToken?: string;
  platform: 'ios' | 'android';
}

export async function registerDevicePushToken(
  accountType: MobileAccountType,
  deviceToken: string,
  platform: 'ios' | 'android' = Platform.OS === 'ios' ? 'ios' : 'android',
): Promise<RegisterDeviceTokenResult> {
  const trimmed = deviceToken.trim();
  if (!trimmed) {
    return { registered: false, platform };
  }

  const client = getApiClientForAccount(accountType);
  await client.post<unknown>('/auth/device-token', {
    deviceToken: trimmed,
    platform,
  });

  return {
    registered: true,
    deviceToken: trimmed,
    platform,
  };
}

interface NativeMessagingModule {
  getToken?: () => Promise<string | null>;
}

export async function fetchAndRegisterNativeDeviceToken(
  accountType: MobileAccountType,
): Promise<RegisterDeviceTokenResult> {
  const nativeModules = (NativeModules ?? {}) as Record<
    string,
    NativeMessagingModule | undefined
  >;
  const messagingModule =
    nativeModules.RNFBMessagingModule ?? nativeModules.YMNotifications;

  if (!messagingModule?.getToken) {
    return {
      registered: false,
      platform: Platform.OS === 'ios' ? 'ios' : 'android',
    };
  }

  const token = await messagingModule.getToken();
  if (!token) {
    return {
      registered: false,
      platform: Platform.OS === 'ios' ? 'ios' : 'android',
    };
  }

  return await registerDevicePushToken(accountType, token);
}
