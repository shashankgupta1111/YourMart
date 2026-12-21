import { useQuery } from '@tanstack/react-query';
import { MobileAccountType, UserRole } from '@yourmart/shared-types';
import { mobileAuthService, PublicAuthConfig } from '../services/authService';

export function useFeatureFlags(
  accountType: MobileAccountType = UserRole.CUSTOMER,
) {
  const query = useQuery<PublicAuthConfig>({
    queryKey: ['platform', 'feature-flags', accountType],
    queryFn: () => mobileAuthService.getAuthConfig(accountType),
    staleTime: 60_000,
    retry: 1,
  });

  return {
    ...query,
    googleLoginEnabled: query.data?.googleLoginEnabled ?? false,
    ratingsReviewsEnabled: query.data?.ratingsReviewsEnabled ?? true,
    shopDiscoveryRadiusKm: query.data?.shopDiscoveryRadiusKm ?? 10,
    codEnabled: query.data?.codEnabled ?? true,
    onlinePaymentsEnabled: query.data?.onlinePaymentsEnabled ?? true,
    couponsEnabled: query.data?.couponsEnabled ?? true,
    orderCancellationEnabled: query.data?.orderCancellationEnabled ?? true,
    maintenanceMode: query.data?.maintenanceMode ?? false,
    vendorSelfRegistrationEnabled: query.data?.vendorSelfRegistrationEnabled ?? true,
    deliveryPartnerRegistrationEnabled: query.data?.deliveryPartnerRegistrationEnabled ?? true,
    liveTrackingEnabled: query.data?.liveTrackingEnabled ?? true,
    oneTapReorderEnabled: query.data?.oneTapReorderEnabled ?? true,
    productVariantsEnabled: query.data?.productVariantsEnabled ?? true,
    autoDispatchEnabled: query.data?.autoDispatchEnabled ?? true,
    codFloatingCashLimitEnabled: query.data?.codFloatingCashLimitEnabled ?? true,
  };
}
