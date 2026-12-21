import axios from 'axios';
import {
  ApiErrorEnvelope,
  AuthSessionUser,
  DeliveryStatus,
  PaymentMethod,
  PaymentStatus,
  UserRole,
} from '@yourmart/shared-types';
import { YourMartApiClient } from '@yourmart/api-client';
import { getApiClientForAccount } from '../../../services/apiClientFactory';

export type DeliveryVehicleType = 'BIKE' | 'SCOOTER' | 'CYCLE' | 'VAN';

export const DELIVERY_VEHICLE_OPTIONS: ReadonlyArray<{
  type: DeliveryVehicleType;
  label: string;
  subtitle: string;
}> = [
  { type: 'BIKE', label: 'Motorbike', subtitle: 'Fast hyperlocal deliveries up to 15 kg' },
  { type: 'SCOOTER', label: 'Scooter', subtitle: 'Balanced city range with front storage' },
  { type: 'CYCLE', label: 'Bicycle / E-Cycle', subtitle: 'Zero-fuel neighbourhood short drops' },
  { type: 'VAN', label: 'Mini Van', subtitle: 'Bulk grocery crates and large orders' },
];

export interface DeliveryPartnerProfile {
  id: string;
  userId: string;
  vehicleType: string;
  vehicleNumber?: string | null;
  isOnline: boolean;
  isVerified: boolean;
  currentLat?: number | string | null;
  currentLng?: number | string | null;
  lastLocationAt?: string | null;
}

export interface RegisterPartnerPayload {
  vehicleType: DeliveryVehicleType;
  vehicleNumber?: string;
}

export interface UpdateAvailabilityPayload {
  isOnline: boolean;
  latitude?: number;
  longitude?: number;
}

export interface UpdateLocationPayload {
  latitude: number;
  longitude: number;
  heading?: number;
}

export interface VerifyDeliveryOtpPayload {
  otp: string;
}

export interface PendingDeliveryOffer {
  assignmentId: string;
  deliveryId: string;
  orderId: string;
  orderNumber: string;
  shop: {
    name: string;
    street: string;
    city: string;
  };
  dropArea: string;
  estimatedPayout: number;
  itemCount: number;
  expiresAt: string;
  remainingSeconds: number;
}

export interface AvailableDeliveryJob {
  deliveryId: string;
  orderId: string;
  orderNumber: string;
  orderStatus: string;
  shop: {
    name: string;
    street: string;
    city: string;
  };
  dropArea: string;
  distanceToShopKm: number;
  estimatedPayout: number;
  itemCount: number;
  createdAt: string;
}

export interface ActiveDeliveryShop {
  id: string;
  name: string;
  street: string;
  city: string;
  postalCode?: string | null;
  phone?: string | null;
  latitude?: number | string | null;
  longitude?: number | string | null;
}

export interface ActiveDeliveryAddress {
  id?: string;
  label?: string | null;
  street: string;
  landmark?: string | null;
  city: string;
  state?: string | null;
  postalCode: string;
  latitude?: number | string | null;
  longitude?: number | string | null;
}

export interface ActiveDeliveryOrderItem {
  id: string;
  productName?: string | null;
  name?: string | null;
  quantity: number;
  unitPrice?: number | string | null;
  totalPrice?: number | string | null;
}

export interface ActiveDelivery {
  id: string;
  orderId: string;
  mode: string;
  status: DeliveryStatus | string;
  otp?: string | null;
  pickedUpAt?: string | null;
  deliveredAt?: string | null;
  createdAt: string;
  order: {
    id: string;
    orderNumber: string;
    status: string;
    paymentMethod: PaymentMethod | string;
    paymentStatus: PaymentStatus | string;
    totalAmount: number | string;
    shop: ActiveDeliveryShop;
    address: ActiveDeliveryAddress;
    items: ActiveDeliveryOrderItem[];
    user?: {
      name?: string | null;
      phone: string;
    } | null;
  };
}

export interface DeliveryRecordResult {
  id: string;
  orderId: string;
  status: DeliveryStatus | string;
  pickedUpAt?: string | null;
  deliveredAt?: string | null;
  createdAt?: string;
}

export interface DeliveryTrackingEvent {
  id: string;
  deliveryId: string;
  latitude: number | string;
  longitude: number | string;
  heading?: number | string | null;
  createdAt?: string;
}

export interface CompletedDeliveryTrip {
  id: string;
  orderId: string;
  status: DeliveryStatus | string;
  pickedUpAt?: string | null;
  deliveredAt?: string | null;
  createdAt: string;
}

export interface DeliveryEarningsSummary {
  partnerId: string;
  totalTrips: number;
  todayTrips: number;
  totalEarnings: number;
  todayEarnings: number;
  floatingCashBalance?: number;
  floatingCashLimit?: number;
  codLimitExceeded?: boolean;
  recentTrips: CompletedDeliveryTrip[];
}

export const HANDOVER_OTP_REGEX = /^[0-9]{6}$/;

export function validateHandoverOtp(otp: string): string | null {
  const trimmed = otp.trim();
  if (trimmed.length === 0) {
    return 'Enter the 6-digit handover OTP provided by the customer.';
  }
  if (!HANDOVER_OTP_REGEX.test(trimmed)) {
    return 'Handover OTP must be exactly 6 numeric digits.';
  }
  return null;
}

export function getHttpStatusFromError(error: unknown): number | null {
  if (axios.isAxiosError(error)) {
    return error.response?.status ?? null;
  }
  if (
    typeof error === 'object' &&
    error !== null &&
    'response' in error &&
    typeof (error as { response?: { status?: unknown } }).response?.status === 'number'
  ) {
    return (error as { response: { status: number } }).response.status;
  }
  return null;
}

export function isDeliveryConflictError(error: unknown): boolean {
  return getHttpStatusFromError(error) === 409;
}

export function isPartnerUnverifiedError(error: unknown): boolean {
  return getHttpStatusFromError(error) === 403;
}

export function extractDeliveryErrorMessage(error: unknown, fallback: string): string {
  if (isDeliveryConflictError(error)) {
    return 'This job was already claimed by another delivery partner. Refreshing available jobs.';
  }

  if (axios.isAxiosError(error)) {
    const payload = error.response?.data as Partial<ApiErrorEnvelope> | undefined;
    if (payload?.error?.message) {
      return payload.error.message;
    }
    if (error.message) {
      return error.message;
    }
  }

  if (
    typeof error === 'object' &&
    error !== null &&
    'response' in error
  ) {
    const responseData = (error as { response?: { data?: Partial<ApiErrorEnvelope> } })
      .response?.data;
    if (responseData?.error?.message) {
      return responseData.error.message;
    }
  }

  if (error instanceof Error && error.message) {
    return error.message;
  }

  return fallback;
}

export function getDeliveryApiClient(): YourMartApiClient {
  return getApiClientForAccount(UserRole.DELIVERY_PARTNER);
}

export const deliveryApi = {
  async getAuthMe(): Promise<AuthSessionUser> {
    const client = getDeliveryApiClient();
    const response = await client.get<AuthSessionUser>('/auth/me');
    return response.data;
  },

  async registerPartner(payload: RegisterPartnerPayload): Promise<DeliveryPartnerProfile> {
    const client = getDeliveryApiClient();
    const body: RegisterPartnerPayload = {
      vehicleType: payload.vehicleType,
      ...(payload.vehicleNumber?.trim()
        ? { vehicleNumber: payload.vehicleNumber.trim().toUpperCase() }
        : {}),
    };
    const response = await client.post<DeliveryPartnerProfile>('/delivery/register', body);
    return response.data;
  },

  async updateAvailability(
    payload: UpdateAvailabilityPayload,
  ): Promise<DeliveryPartnerProfile> {
    const client = getDeliveryApiClient();
    const response = await client.post<DeliveryPartnerProfile>(
      '/delivery/availability',
      payload,
    );
    return response.data;
  },

  async getAvailableJobs(): Promise<AvailableDeliveryJob[]> {
    const client = getDeliveryApiClient();
    const response = await client.get<AvailableDeliveryJob[]>('/delivery/jobs');
    return Array.isArray(response.data) ? response.data : [];
  },

  async getActiveDelivery(): Promise<ActiveDelivery | null> {
    const client = getDeliveryApiClient();
    const response = await client.get<ActiveDelivery | null>('/delivery/active');
    return response.data ?? null;
  },

  async acceptJob(deliveryId: string): Promise<ActiveDelivery> {
    const client = getDeliveryApiClient();
    const response = await client.post<ActiveDelivery>(
      `/delivery/jobs/${encodeURIComponent(deliveryId)}/accept`,
    );
    return response.data;
  },

  async getPendingOffers(): Promise<PendingDeliveryOffer[]> {
    const client = getDeliveryApiClient();
    const response = await client.get<PendingDeliveryOffer[]>('/delivery/offers');
    return response.data ?? [];
  },

  async rejectJob(deliveryId: string, reason?: string): Promise<{ rejected: boolean }> {
    const client = getDeliveryApiClient();
    const response = await client.post<{ rejected: boolean }>(
      `/delivery/jobs/${encodeURIComponent(deliveryId)}/reject`,
      reason ? { reason } : {},
    );
    return response.data;
  },

  async markPickedUp(deliveryId: string): Promise<DeliveryRecordResult> {
    const client = getDeliveryApiClient();
    const response = await client.post<DeliveryRecordResult>(
      `/delivery/jobs/${encodeURIComponent(deliveryId)}/picked-up`,
    );
    return response.data;
  },

  async markDelivered(
    deliveryId: string,
    payload: VerifyDeliveryOtpPayload,
  ): Promise<DeliveryRecordResult> {
    const validationError = validateHandoverOtp(payload.otp);
    if (validationError) {
      throw new Error(validationError);
    }

    const client = getDeliveryApiClient();
    const response = await client.post<DeliveryRecordResult>(
      `/delivery/jobs/${encodeURIComponent(deliveryId)}/delivered`,
      { otp: payload.otp.trim() },
    );
    return response.data;
  },

  async recordLocation(
    deliveryId: string,
    payload: UpdateLocationPayload,
  ): Promise<DeliveryTrackingEvent> {
    const client = getDeliveryApiClient();
    const response = await client.post<DeliveryTrackingEvent>(
      `/delivery/jobs/${encodeURIComponent(deliveryId)}/location`,
      payload,
    );
    return response.data;
  },

  async getEarnings(): Promise<DeliveryEarningsSummary> {
    const client = getDeliveryApiClient();
    const response = await client.get<DeliveryEarningsSummary>('/delivery/earnings');
    return response.data;
  },

  async getRiderReviews(params?: {
    page?: number;
    limit?: number;
  }): Promise<RiderReviewsResponse> {
    const client = getDeliveryApiClient();
    const response = await client.get<RiderReviewsResponse>('/delivery/reviews', {
      params,
    });
    return response.data;
  },
};

export interface RiderReviewItem {
  id: string;
  orderId: string;
  orderNumber: string;
  rating: number;
  tags: string[];
  comment?: string | null;
  createdAt: string;
  customerName: string;
}

export interface RiderReviewsResponse {
  summary: {
    averageRating: number;
    ratingCount: number;
    distribution: Record<1 | 2 | 3 | 4 | 5, number>;
    topTags: Array<{ tag: string; count: number }>;
  };
  items: RiderReviewItem[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}
