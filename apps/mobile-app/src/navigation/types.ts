import { NavigatorScreenParams } from '@react-navigation/native';
import { MobileAccountType } from '@yourmart/shared-types';

export type AuthStackParamList = {
  PhoneEntry: {
    accountType: MobileAccountType;
  };
  OtpVerify: {
    accountType: MobileAccountType;
    phone: string;
    cooldownSeconds?: number;
    devOtp?: string;
  };
};

export type AccountSelectorStackParamList = {
  AccountSelector: undefined;
  Auth: NavigatorScreenParams<AuthStackParamList>;
};

export type CustomerTabParamList = {
  CustomerHomeTab: undefined;
  CustomerOrdersTab: undefined;
  CustomerNotificationsTab: undefined;
  CustomerProfileTab: undefined;
};

export type CustomerStackParamList = {
  CustomerTabs: NavigatorScreenParams<CustomerTabParamList> | undefined;
  ShopDetail: { shopId: string } | undefined;
  Cart: undefined;
  Checkout: undefined;
  OrderTracking: { orderId: string };
  AddressBook: undefined;
  Review: { orderId: string } | undefined;
};

export type VendorTabParamList = {
  VendorDashboardTab: undefined;
  VendorOrdersTab: undefined;
  VendorCatalogueTab: undefined;
  VendorSubscriptionTab: undefined;
  VendorSettingsTab: undefined;
};

export type VendorStackParamList = {
  VendorTabs: NavigatorScreenParams<VendorTabParamList> | undefined;
  VendorOrderDetail: { orderId: string };
  VendorInventory: { shopId?: string } | undefined;
  VendorKyc: undefined;
  VendorNotifications: undefined;
};

export type DeliveryTabParamList = {
  DeliveryJobsTab: undefined;
  DeliveryActiveTripTab: undefined;
  DeliveryEarningsTab: undefined;
  DeliveryProfileTab: undefined;
};

export type DeliveryStackParamList = {
  DeliveryTabs: NavigatorScreenParams<DeliveryTabParamList> | undefined;
  DeliveryJobDetail: { jobId: string };
  DeliveryHistory: undefined;
  DeliveryKyc: undefined;
  DeliveryNotifications: undefined;
};
