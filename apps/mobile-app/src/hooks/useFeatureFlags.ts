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
  };
}
