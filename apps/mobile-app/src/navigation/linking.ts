import { LinkingOptions } from '@react-navigation/native';
import { MobileAccountType, UserRole } from '@yourmart/shared-types';
import { isMobileAccountType } from '../services/sessionStorage';
import {
  AccountSelectorStackParamList,
  CustomerStackParamList,
  DeliveryStackParamList,
  VendorStackParamList,
} from './types';

export interface ParsedYourMartDeepLink {
  targetAccountType: MobileAccountType;
  routeName: string;
  params: Record<string, string>;
}

/**
 * Parses deep links of the form:
 * - yourmart://customer/orders/:id
 * - yourmart://vendor/orders/:id
 * - yourmart://delivery/jobs/:id
 */
export function parseYourMartDeepLink(url: string): ParsedYourMartDeepLink | null {
  if (!url.startsWith('yourmart://')) {
    return null;
  }

  const trimmed = url.replace(/^yourmart:\/\//, '').replace(/\/+$/, '');
  const segments = trimmed.split('/').filter(Boolean);
  const scope = segments[0]?.toLowerCase();

  if (scope === 'customer' && segments[1] === 'orders' && segments[2]) {
    return {
      targetAccountType: UserRole.CUSTOMER,
      routeName: 'OrderTracking',
      params: { orderId: segments[2] },
    };
  }

  if (scope === 'vendor' && segments[1] === 'orders' && segments[2]) {
    return {
      targetAccountType: UserRole.VENDOR,
      routeName: 'VendorOrderDetail',
      params: { orderId: segments[2] },
    };
  }

  if (scope === 'delivery' && segments[1] === 'jobs' && segments[2]) {
    return {
      targetAccountType: UserRole.DELIVERY_PARTNER,
      routeName: 'DeliveryJobDetail',
      params: { jobId: segments[2] },
    };
  }

  return null;
}

export type UnifiedRootParamList = CustomerStackParamList &
  VendorStackParamList &
  DeliveryStackParamList &
  AccountSelectorStackParamList;

export function createLinkingConfig(
  activeAccountType: MobileAccountType | null,
): LinkingOptions<UnifiedRootParamList> {
  if (activeAccountType === UserRole.CUSTOMER) {
    const config: LinkingOptions<UnifiedRootParamList> = {
      prefixes: ['yourmart://'],
      config: {
        screens: {
          CustomerTabs: {
            screens: {
              CustomerHomeTab: 'customer/home',
              CustomerOrdersTab: 'customer/orders',
              CustomerNotificationsTab: 'customer/notifications',
              CustomerProfileTab: 'customer/profile',
            },
          },
          OrderTracking: 'customer/orders/:orderId',
          ShopDetail: 'customer/shops/:shopId',
          Cart: 'customer/cart',
          Checkout: 'customer/checkout',
          AddressBook: 'customer/addresses',
        },
      },
    };
    return config;
  }

  if (activeAccountType === UserRole.VENDOR) {
    const config: LinkingOptions<UnifiedRootParamList> = {
      prefixes: ['yourmart://'],
      config: {
        screens: {
          VendorTabs: {
            screens: {
              VendorDashboardTab: 'vendor/dashboard',
              VendorOrdersTab: 'vendor/orders',
              VendorCatalogueTab: 'vendor/catalogue',
              VendorSubscriptionTab: 'vendor/subscription',
              VendorSettingsTab: 'vendor/settings',
            },
          },
          VendorOrderDetail: 'vendor/orders/:orderId',
          VendorInventory: 'vendor/inventory',
          VendorKyc: 'vendor/kyc',
          VendorNotifications: 'vendor/notifications',
        },
      },
    };
    return config;
  }

  if (activeAccountType === UserRole.DELIVERY_PARTNER) {
    const config: LinkingOptions<UnifiedRootParamList> = {
      prefixes: ['yourmart://'],
      config: {
        screens: {
          DeliveryTabs: {
            screens: {
              DeliveryJobsTab: 'delivery/jobs',
              DeliveryActiveTripTab: 'delivery/active-trip',
              DeliveryEarningsTab: 'delivery/earnings',
              DeliveryProfileTab: 'delivery/profile',
            },
          },
          DeliveryJobDetail: 'delivery/jobs/:jobId',
          DeliveryHistory: 'delivery/history',
          DeliveryKyc: 'delivery/kyc',
          DeliveryNotifications: 'delivery/notifications',
        },
      },
    };
    return config;
  }

  const selectorConfig: LinkingOptions<UnifiedRootParamList> = {
    prefixes: ['yourmart://'],
    config: {
      screens: {
        AccountSelector: 'select-account',
        Auth: {
          path: 'auth',
          screens: {
            PhoneEntry: {
              path: ':accountType',
              parse: {
                accountType: (val: string) =>
                  isMobileAccountType(val.toUpperCase())
                    ? (val.toUpperCase() as MobileAccountType)
                    : UserRole.CUSTOMER,
              },
            },
          },
        },
      },
    },
  };
  return selectorConfig;
}
