import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { realtimeClient } from '../../../services/realtime';
import { UserRole } from '@yourmart/shared-types';
import {
  ActiveDelivery,
  AvailableDeliveryJob,
  deliveryApi,
  DeliveryEarningsSummary,
  DeliveryPartnerProfile,
  DeliveryRecordResult,
  DeliveryTrackingEvent,
  PendingDeliveryOffer,
  RegisterPartnerPayload,
  RiderReviewsResponse,
  UpdateAvailabilityPayload,
  UpdateLocationPayload,
} from '../api/deliveryApi';
import { useDriverSessionStore } from '../../../stores/delivery/driverSessionStore';

export const DELIVERY_QUERY_KEYS = {
  authMe: [UserRole.DELIVERY_PARTNER, 'auth', 'me'] as const,
  partnerProfile: [UserRole.DELIVERY_PARTNER, 'partner', 'profile'] as const,
  availableJobs: [UserRole.DELIVERY_PARTNER, 'jobs', 'available'] as const,
  pendingOffers: [UserRole.DELIVERY_PARTNER, 'jobs', 'offers'] as const,
  activeDelivery: [UserRole.DELIVERY_PARTNER, 'jobs', 'active'] as const,
  earnings: [UserRole.DELIVERY_PARTNER, 'earnings'] as const,
  reviews: [UserRole.DELIVERY_PARTNER, 'reviews'] as const,
};

export interface DeliveryPartnerBootstrapState {
  user: Awaited<ReturnType<typeof deliveryApi.getAuthMe>>;
  partner: DeliveryPartnerProfile | null;
}

export function useDeliveryAuthMeQuery() {
  return useQuery({
    queryKey: DELIVERY_QUERY_KEYS.authMe,
    queryFn: () => deliveryApi.getAuthMe(),
  });
}

/**
 * Resolves the authenticated DELIVERY_PARTNER user and, when a partner profile
 * already exists (`partnerId`), fetches the partner record idempotently so
 * DeliveryNavigator can gate onboarding vs pending KYC vs active driver tabs.
 */
export function useDeliveryPartnerBootstrapQuery() {
  const query = useQuery<DeliveryPartnerBootstrapState>({
    queryKey: DELIVERY_QUERY_KEYS.partnerProfile,
    queryFn: async () => {
      const user = await deliveryApi.getAuthMe();
      if (!user.partnerId) {
        return { user, partner: null };
      }
      // Backend POST /delivery/register runs getOrCreatePartner(userId), returning
      // the existing partner record without mutating it when partnerId already exists.
      const partner = await deliveryApi.registerPartner({ vehicleType: 'BIKE' });
      return { user, partner };
    },
  });

  useEffect(() => {
    if (query.data?.partner) {
      useDriverSessionStore.getState().syncFromPartner(query.data.partner);
    }
  }, [query.data?.partner]);

  return query;
}

export function useAvailableJobsQuery(enabled = true) {
  return useQuery<AvailableDeliveryJob[]>({
    queryKey: DELIVERY_QUERY_KEYS.availableJobs,
    queryFn: () => deliveryApi.getAvailableJobs(),
    enabled,
    // WebSocket pushes DELIVERY_JOB_AVAILABLE in real time; only poll slowly if socket is disconnected
    refetchInterval: () =>
      enabled && realtimeClient.getState() !== 'connected' ? 60_000 : false,
  });
}

export function usePendingOffersQuery(enabled = true) {
  return useQuery<PendingDeliveryOffer[]>({
    queryKey: DELIVERY_QUERY_KEYS.pendingOffers,
    queryFn: () => deliveryApi.getPendingOffers(),
    enabled,
    refetchInterval: () =>
      enabled && realtimeClient.getState() !== 'connected' ? 15_000 : false,
  });
}

export function useRejectJobMutation() {
  const queryClient = useQueryClient();

  return useMutation<{ rejected: boolean }, unknown, { deliveryId: string; reason?: string }>({
    mutationFn: ({ deliveryId, reason }) => deliveryApi.rejectJob(deliveryId, reason),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: DELIVERY_QUERY_KEYS.pendingOffers });
      void queryClient.invalidateQueries({ queryKey: DELIVERY_QUERY_KEYS.availableJobs });
    },
  });
}

export function useActiveDeliveryQuery(enabled = true) {
  const query = useQuery<ActiveDelivery | null>({
    queryKey: DELIVERY_QUERY_KEYS.activeDelivery,
    queryFn: () => deliveryApi.getActiveDelivery(),
    enabled,
  });

  useEffect(() => {
    if (query.isSuccess) {
      useDriverSessionStore
        .getState()
        .setActiveDeliveryId(query.data ? query.data.id : null);
    }
  }, [query.isSuccess, query.data]);

  return query;
}

export function useDeliveryEarningsQuery(enabled = true) {
  return useQuery<DeliveryEarningsSummary>({
    queryKey: DELIVERY_QUERY_KEYS.earnings,
    queryFn: () => deliveryApi.getEarnings(),
    enabled,
  });
}

export function useRiderReviewsQuery(enabled = true, page = 1, limit = 10) {
  return useQuery<RiderReviewsResponse>({
    queryKey: [...DELIVERY_QUERY_KEYS.reviews, page, limit],
    queryFn: () => deliveryApi.getRiderReviews({ page, limit }),
    enabled,
  });
}

export function useRegisterPartnerMutation() {
  const queryClient = useQueryClient();

  return useMutation<DeliveryPartnerProfile, unknown, RegisterPartnerPayload>({
    mutationFn: (payload) => deliveryApi.registerPartner(payload),
    onSuccess: (partner) => {
      useDriverSessionStore.getState().syncFromPartner(partner);
      void queryClient.invalidateQueries({ queryKey: DELIVERY_QUERY_KEYS.authMe });
      void queryClient.invalidateQueries({ queryKey: DELIVERY_QUERY_KEYS.partnerProfile });
    },
  });
}

export function useUpdateAvailabilityMutation() {
  const queryClient = useQueryClient();

  return useMutation<DeliveryPartnerProfile, unknown, UpdateAvailabilityPayload>({
    mutationFn: (payload) => deliveryApi.updateAvailability(payload),
    onSuccess: (partner, variables) => {
      const store = useDriverSessionStore.getState();
      store.syncFromPartner(partner);
      if (
        typeof variables.latitude === 'number' &&
        typeof variables.longitude === 'number'
      ) {
        store.setLastLocation({
          latitude: variables.latitude,
          longitude: variables.longitude,
          updatedAt: new Date().toISOString(),
        });
      }
      void queryClient.invalidateQueries({ queryKey: DELIVERY_QUERY_KEYS.availableJobs });
      void queryClient.invalidateQueries({ queryKey: DELIVERY_QUERY_KEYS.partnerProfile });
    },
  });
}

export function useAcceptJobMutation() {
  const queryClient = useQueryClient();

  return useMutation<ActiveDelivery, unknown, string>({
    mutationFn: (deliveryId) => deliveryApi.acceptJob(deliveryId),
    onSuccess: (delivery) => {
      useDriverSessionStore.getState().setActiveDeliveryId(delivery.id);
      queryClient.setQueryData(DELIVERY_QUERY_KEYS.activeDelivery, delivery);
      void queryClient.invalidateQueries({ queryKey: DELIVERY_QUERY_KEYS.availableJobs });
    },
    onError: () => {
      // Refresh the dispatch queue on 409 conflict or claim error so stale jobs disappear.
      void queryClient.invalidateQueries({ queryKey: DELIVERY_QUERY_KEYS.availableJobs });
    },
  });
}

export function useMarkPickedUpMutation() {
  const queryClient = useQueryClient();

  return useMutation<DeliveryRecordResult, unknown, string>({
    mutationFn: (deliveryId) => deliveryApi.markPickedUp(deliveryId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: DELIVERY_QUERY_KEYS.activeDelivery });
    },
  });
}

export function useMarkDeliveredMutation() {
  const queryClient = useQueryClient();

  return useMutation<
    DeliveryRecordResult,
    unknown,
    { deliveryId: string; otp: string }
  >({
    mutationFn: ({ deliveryId, otp }) => deliveryApi.markDelivered(deliveryId, { otp }),
    onSuccess: () => {
      useDriverSessionStore.getState().setActiveDeliveryId(null);
      queryClient.setQueryData(DELIVERY_QUERY_KEYS.activeDelivery, null);
      void queryClient.invalidateQueries({ queryKey: DELIVERY_QUERY_KEYS.activeDelivery });
      void queryClient.invalidateQueries({ queryKey: DELIVERY_QUERY_KEYS.availableJobs });
      void queryClient.invalidateQueries({ queryKey: DELIVERY_QUERY_KEYS.earnings });
    },
  });
}

export function useRecordLocationMutation() {
  return useMutation<
    DeliveryTrackingEvent,
    unknown,
    { deliveryId: string; location: UpdateLocationPayload }
  >({
    mutationFn: ({ deliveryId, location }) =>
      deliveryApi.recordLocation(deliveryId, location),
    onSuccess: (_event, variables) => {
      useDriverSessionStore.getState().setLastLocation({
        latitude: variables.location.latitude,
        longitude: variables.location.longitude,
        heading: variables.location.heading,
        updatedAt: new Date().toISOString(),
      });
    },
  });
}
