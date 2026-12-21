import axios from 'axios';
import {
  Address,
  ApiErrorEnvelope,
  AuthSessionUser,
  DeliveryMode,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  UserRole,
} from '@yourmart/shared-types';
import { getApiClientForAccount } from '../../../services/apiClientFactory';

// ---------------------------------------------------------------------------
// Customer API DTOs & Response Models
// ---------------------------------------------------------------------------

export interface VendorCategoryItem {
  id: string;
  name: string;
  slug: string;
  iconUrl?: string | null;
  sortOrder?: number;
  isActive?: boolean;
}

export interface ShopDeliverySettingsDto {
  id?: string;
  mode?: DeliveryMode;
  baseDeliveryFee?: number | string;
  perKmRate?: number | string;
  freeDeliveryThreshold?: number | string;
}

export interface NearbyShopItem {
  id: string;
  vendorId: string;
  categoryId: string;
  name: string;
  slug: string;
  description?: string | null;
  logoUrl?: string | null;
  coverImageUrl?: string | null;
  street?: string | null;
  city?: string | null;
  latitude: number | string;
  longitude: number | string;
  deliveryRadiusKm: number | string;
  minOrderAmount: number | string;
  isOpen: boolean;
  isVerified: boolean;
  averageRating?: number | string;
  ratingCount?: number;
  distanceKm: number;
  isDeliverable?: boolean;
  category?: VendorCategoryItem | null;
  deliverySettings?: ShopDeliverySettingsDto | null;
  _count?: {
    shopProducts?: number;
  };
}

export interface CustomerHomeFeed {
  categories: VendorCategoryItem[];
  nearbyShops: NearbyShopItem[];
}

export interface NearbyShopsParams {
  lat: number;
  lng: number;
  radiusKm?: number;
  categoryId?: string;
  search?: string;
  page?: number;
  limit?: number;
}

export interface ProductCategoryRef {
  id: string;
  name: string;
  slug: string;
}

export interface MasterProductOfferRef {
  id: string;
  shopId: string;
  price: number | string;
  mrp?: number | string | null;
  shop?: {
    id: string;
    name: string;
    isOpen: boolean;
  };
}

export interface MasterProductDto {
  id: string;
  categoryId: string;
  name: string;
  brand?: string | null;
  description?: string | null;
  baseImage?: string | null;
  category?: ProductCategoryRef | null;
  shopOffers?: MasterProductOfferRef[];
}

export interface ProductVariantDto {
  id: string;
  shopProductId: string;
  name: string;
  sku?: string | null;
  price: number | string;
  attributes?: Record<string, unknown> | null;
}

export interface ProductInventoryDto {
  quantity: number;
  reservedQuantity: number;
}

export interface ShopProductListing {
  id: string;
  shopId: string;
  productId: string;
  price: number | string;
  mrp?: number | string | null;
  isActive: boolean;
  averageRating?: number | string;
  ratingCount?: number;
  product: MasterProductDto;
  inventory?: ProductInventoryDto | null;
  variants?: ProductVariantDto[];
  shop?: {
    id: string;
    name: string;
    vendorId?: string;
    isOpen: boolean;
  };
}

export interface RatingDistribution {
  1: number;
  2: number;
  3: number;
  4: number;
  5: number;
}

export interface RatingSummaryDto {
  averageRating: number;
  ratingCount: number;
  distribution: RatingDistribution;
}

export interface ShopReviewItemDto {
  id: string;
  orderId?: string | null;
  rating: number;
  comment?: string | null;
  photoUrls?: string[];
  vendorReply?: string | null;
  vendorRepliedAt?: string | null;
  createdAt: string;
  customerName: string;
}

export interface ProductReviewItemDto {
  id: string;
  orderId: string;
  rating: number;
  comment?: string | null;
  createdAt: string;
  customerName: string;
}

export interface ShopReviewsResponse {
  summary: RatingSummaryDto;
  items: ShopReviewItemDto[];
  meta: PaginatedMeta;
}

export interface ProductReviewsResponse {
  summary: RatingSummaryDto;
  items: ProductReviewItemDto[];
  meta: PaginatedMeta;
}

export interface OrderReviewStateDto {
  orderId: string;
  canReview: boolean;
  canRateRider: boolean;
  riderName?: string | null;
  shopReview?: {
    id: string;
    rating: number;
    comment?: string | null;
    vendorReply?: string | null;
    vendorRepliedAt?: string | null;
    createdAt: string;
  } | null;
  itemReviews: Array<{
    id: string;
    orderItemId: string;
    shopProductId: string;
    rating: number;
    comment?: string | null;
  }>;
  riderReview?: {
    id: string;
    rating: number;
    tags: string[];
    comment?: string | null;
  } | null;
}

export interface SubmitOrderReviewPayload {
  orderId: string;
  shop?: {
    rating: number;
    comment?: string;
    photoUrls?: string[];
  };
  items?: Array<{
    orderItemId: string;
    rating: number;
    comment?: string;
  }>;
  rider?: {
    rating: number;
    tags?: string[];
    comment?: string;
  };
}

export interface PaginatedMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ShopProductsResponse {
  items: ShopProductListing[];
  meta: PaginatedMeta;
}

export interface ShopProductsParams {
  page?: number;
  limit?: number;
  search?: string;
  categoryId?: string;
  minPrice?: number;
  maxPrice?: number;
  inStockOnly?: boolean;
  sortBy?: 'price' | 'name' | 'createdAt';
  sortOrder?: 'asc' | 'desc';
}

export interface CartShopSummary {
  id: string;
  name: string;
  slug?: string;
  isOpen: boolean;
  minOrderAmount: number | string;
  deliveryRadiusKm?: number | string;
  deliverySettings?: ShopDeliverySettingsDto | null;
}

export interface ServerCartItem {
  id: string;
  shopProductId: string;
  variantId?: string | null;
  variantName?: string | null;
  productName: string;
  brand?: string | null;
  image?: string | null;
  unitPrice: number;
  mrp?: number | null;
  quantity: number;
  totalItemPrice: number;
  inStock: boolean;
  availableStock: number;
}

export interface ServerCartResponse {
  cartId: string | null;
  shop: CartShopSummary | null;
  items: ServerCartItem[];
  itemCount: number;
  subtotal: number;
}

export interface AddCartItemPayload {
  shopProductId: string;
  variantId?: string;
  quantity?: number;
  replaceExisting?: boolean;
}

export interface UpdateCartItemPayload {
  cartItemId: string;
  quantity: number;
}

export interface CartShopConflictInfo {
  code: 'CART_DIFFERENT_SHOP_CONFLICT';
  message: string;
  existingShopName: string;
  newShopName: string;
  shopProductId: string;
  quantity: number;
}

export type CustomerAddress = Address;

export interface CreateAddressPayload {
  label?: string;
  street: string;
  landmark?: string;
  city: string;
  state: string;
  postalCode: string;
  latitude: number;
  longitude: number;
  isDefault?: boolean;
}

export type UpdateAddressPayload = Partial<CreateAddressPayload>;

export interface CheckoutPreviewPayload {
  addressId: string;
  couponCode?: string;
}

export interface CheckoutPreviewItem {
  shopProductId: string;
  variantId?: string | null;
  variantName?: string | null;
  productName: string;
  unitPrice: number;
  quantity: number;
  totalPrice: number;
}

export interface AvailableCouponItem {
  id: string;
  code: string;
  description?: string | null;
  discountType: string;
  discountValue: number;
  minOrderValue: number;
  maxDiscount?: number | null;
  maxUsesPerUser?: number | null;
  firstOrderOnly?: boolean;
  shopId?: string | null;
  validUntil: string;
  eligible: boolean;
  ineligibleReason?: string | null;
  estimatedSavings: number;
  remainingUsesForUser?: number | null;
}

export interface ReorderResponse {
  shopId: string;
  shopName: string;
  addedItems: Array<{
    shopProductId: string;
    variantId?: string | null;
    productName: string;
    quantity: number;
    currentPrice: number;
  }>;
  skippedItems: Array<{
    productName: string;
    reason: string;
  }>;
  priceChangedItems: Array<{
    productName: string;
    previousPrice: number;
    currentPrice: number;
  }>;
}

export interface CheckoutPreviewResponse {
  shopId: string;
  shopName: string;
  addressId: string;
  deliveryMode: DeliveryMode;
  distanceKm: number;
  items: CheckoutPreviewItem[];
  subtotal: number;
  deliveryFee: number;
  packagingFee: number;
  taxAmount: number;
  discountAmount: number;
  totalAmount: number;
  totalPaise: number;
}

export interface CreateOrderPayload {
  addressId: string;
  paymentMethod: PaymentMethod;
  customerNotes?: string;
  couponCode?: string;
}

export interface RazorpayOrderPayload {
  orderId: string;
}

export interface RazorpayOrderResponse {
  razorpayOrderId: string;
  amountPaise: number;
  amount: number;
  currency: string;
  keyId: string;
  orderNumber: string;
  orderId: string;
}

export interface VerifyRazorpayPaymentPayload {
  orderId: string;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
}

export interface VerifyRazorpayPaymentResponse {
  success?: boolean;
  orderId?: string;
  paymentStatus?: PaymentStatus;
  message?: string;
}

export interface OrderItemDto {
  id: string;
  shopProductId: string;
  variantId?: string | null;
  variantName?: string | null;
  productName: string;
  unitPrice: number | string;
  quantity: number;
  totalPrice: number | string;
}

export interface OrderStatusHistoryEntry {
  id: string;
  orderId: string;
  status: OrderStatus;
  actor: string;
  reason?: string | null;
  createdAt: string;
}

export interface OrderPaymentDto {
  id: string;
  provider: string;
  razorpayOrderId?: string | null;
  razorpayPaymentId?: string | null;
  amount: number | string;
  status: PaymentStatus;
}

export interface OrderDeliveryAssignmentDto {
  id?: string;
  status?: string;
  deliveryOtp?: string | null;
  otpCode?: string | null;
  partner?: {
    id?: string;
    name?: string | null;
    vehicleNumber?: string | null;
    vehicleType?: string | null;
  } | null;
}

export interface OrderDeliveryTrackingPoint {
  id: string;
  latitude: number | string;
  longitude: number | string;
  heading?: number | null;
  createdAt: string;
}

export interface OrderDeliveryPartnerSnapshot {
  id: string;
  userId?: string;
  vehicleType?: string | null;
  currentLat?: number | string | null;
  currentLng?: number | string | null;
  lastLocationAt?: string | null;
  averageRating?: number | string | null;
  user?: {
    name?: string | null;
  } | null;
}

export interface OrderDeliveryDetailDto {
  id: string;
  status: string;
  otp?: string | null;
  pickedUpAt?: string | null;
  deliveredAt?: string | null;
  assignments?: Array<{
    partner?: OrderDeliveryPartnerSnapshot | null;
  }>;
  trackingEvents?: OrderDeliveryTrackingPoint[];
}

export interface CustomerOrderDetail {
  id: string;
  orderNumber: string;
  userId: string;
  shopId: string;
  status: OrderStatus;
  deliveryMode: DeliveryMode;
  subtotal: number | string;
  deliveryFee: number | string;
  packagingFee?: number | string;
  taxAmount: number | string;
  discountAmount: number | string;
  totalAmount: number | string;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  deliveryOtp?: string | null;
  customerNotes?: string | null;
  createdAt: string;
  updatedAt?: string;
  shop?: {
    id: string;
    name: string;
    logoUrl?: string | null;
    street?: string | null;
    city?: string | null;
    latitude?: number | string | null;
    longitude?: number | string | null;
  };
  address?: CustomerAddress | null;
  items: OrderItemDto[];
  payments?: OrderPaymentDto[];
  statusHistory?: OrderStatusHistoryEntry[];
  delivery?: OrderDeliveryDetailDto | null;
  deliveryAssignment?: OrderDeliveryAssignmentDto | null;
}

export interface CustomerOrdersListResponse {
  items: CustomerOrderDetail[];
  meta: PaginatedMeta;
}

export interface CancelOrderPayload {
  orderId: string;
  reason?: string;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

export function getCustomerApiClient() {
  return getApiClientForAccount(UserRole.CUSTOMER);
}

interface RawConflictPayload {
  code?: string;
  message?: string;
  existingShopName?: string;
  newShopName?: string;
  error?: {
    code?: string;
    message?: string;
    existingShopName?: string;
    newShopName?: string;
    details?: Array<{ field?: string; issue?: string }>;
  };
}

export function extractCartShopConflict(
  error: unknown,
  shopProductId: string,
  quantity: number,
): CartShopConflictInfo | null {
  if (!axios.isAxiosError(error)) {
    return null;
  }

  const status = error.response?.status;
  const data = error.response?.data as RawConflictPayload | undefined;
  const code = data?.error?.code ?? data?.code;

  if (status !== 409 && code !== 'CART_DIFFERENT_SHOP_CONFLICT') {
    return null;
  }

  const message =
    data?.error?.message ??
    data?.message ??
    'Your basket contains items from another shop. Clear it and add this item instead?';

  const existingShopName =
    data?.error?.existingShopName ?? data?.existingShopName ?? 'your previous shop';
  const newShopName = data?.error?.newShopName ?? data?.newShopName ?? 'this shop';

  return {
    code: 'CART_DIFFERENT_SHOP_CONFLICT',
    message,
    existingShopName,
    newShopName,
    shopProductId,
    quantity,
  };
}

export function extractCustomerErrorMessage(error: unknown, fallback: string): string {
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

// ---------------------------------------------------------------------------
// Customer API Service
// ---------------------------------------------------------------------------

export const customerApi = {
  async getHomeFeed(params?: { lat?: number; lng?: number }): Promise<CustomerHomeFeed> {
    const client = getCustomerApiClient();
    const response = await client.get<CustomerHomeFeed>('/customer/home', {
      params:
        params?.lat !== undefined && params?.lng !== undefined
          ? { lat: params.lat, lng: params.lng }
          : undefined,
    });
    return response.data;
  },

  async getNearbyShops(params: NearbyShopsParams): Promise<NearbyShopItem[]> {
    const client = getCustomerApiClient();
    const response = await client.get<NearbyShopItem[]>('/customer/shops/nearby', {
      params,
    });
    return response.data;
  },

  async getShopProducts(
    shopId: string,
    params?: ShopProductsParams,
  ): Promise<ShopProductsResponse> {
    const client = getCustomerApiClient();
    const response = await client.get<ShopProductsResponse>(`/shops/${shopId}/products`, {
      params,
    });
    return response.data;
  },

  async getProductById(productId: string): Promise<ShopProductListing> {
    const client = getCustomerApiClient();
    const response = await client.get<ShopProductListing>(`/products/${productId}`);
    return response.data;
  },

  async searchCatalogue(query: string, categoryId?: string): Promise<MasterProductDto[]> {
    const client = getCustomerApiClient();
    const response = await client.get<MasterProductDto[]>('/catalogue/search', {
      params: {
        q: query,
        ...(categoryId ? { categoryId } : {}),
      },
    });
    return response.data;
  },

  async getCart(): Promise<ServerCartResponse> {
    const client = getCustomerApiClient();
    const response = await client.get<ServerCartResponse>('/cart');
    return response.data;
  },

  async addCartItem(payload: AddCartItemPayload): Promise<ServerCartResponse> {
    const client = getCustomerApiClient();
    const response = await client.post<ServerCartResponse>('/cart/items', payload);
    return response.data;
  },

  async updateCartItem(payload: UpdateCartItemPayload): Promise<ServerCartResponse> {
    const client = getCustomerApiClient();
    const response = await client.put<ServerCartResponse>(
      `/cart/items/${payload.cartItemId}`,
      { quantity: payload.quantity },
    );
    return response.data;
  },

  async removeCartItem(cartItemId: string): Promise<ServerCartResponse> {
    const client = getCustomerApiClient();
    const response = await client.delete<ServerCartResponse>(`/cart/items/${cartItemId}`);
    return response.data;
  },

  async clearCart(): Promise<{ success: boolean; message?: string }> {
    const client = getCustomerApiClient();
    const response = await client.delete<{ success: boolean; message?: string }>('/cart');
    return response.data;
  },

  async listAddresses(): Promise<CustomerAddress[]> {
    const client = getCustomerApiClient();
    const response = await client.get<CustomerAddress[]>('/customer/addresses');
    return response.data;
  },

  async createAddress(payload: CreateAddressPayload): Promise<CustomerAddress> {
    const client = getCustomerApiClient();
    const response = await client.post<CustomerAddress>('/customer/addresses', payload);
    return response.data;
  },

  async updateAddress(
    addressId: string,
    payload: UpdateAddressPayload,
  ): Promise<CustomerAddress> {
    const client = getCustomerApiClient();
    const response = await client.put<CustomerAddress>(
      `/customer/addresses/${addressId}`,
      payload,
    );
    return response.data;
  },

  async deleteAddress(addressId: string): Promise<{ success: boolean }> {
    const client = getCustomerApiClient();
    const response = await client.delete<{ success: boolean }>(
      `/customer/addresses/${addressId}`,
    );
    return response.data;
  },

  async previewCheckout(
    payload: CheckoutPreviewPayload,
  ): Promise<CheckoutPreviewResponse> {
    const client = getCustomerApiClient();
    const response = await client.post<CheckoutPreviewResponse>(
      '/checkout/preview',
      payload,
    );
    return response.data;
  },

  async createOrder(payload: CreateOrderPayload): Promise<CustomerOrderDetail> {
    const client = getCustomerApiClient();
    const response = await client.post<CustomerOrderDetail>(
      '/checkout/create-order',
      payload,
    );
    return response.data;
  },

  async createRazorpayOrder(
    payload: RazorpayOrderPayload,
  ): Promise<RazorpayOrderResponse> {
    const client = getCustomerApiClient();
    const response = await client.post<RazorpayOrderResponse>(
      '/payments/razorpay/order',
      payload,
    );
    return response.data;
  },

  async verifyRazorpayPayment(
    payload: VerifyRazorpayPaymentPayload,
  ): Promise<VerifyRazorpayPaymentResponse> {
    const client = getCustomerApiClient();
    const response = await client.post<VerifyRazorpayPaymentResponse>(
      '/payments/razorpay/verify',
      payload,
    );
    return response.data;
  },

  async listOrders(params?: {
    page?: number;
    limit?: number;
  }): Promise<CustomerOrdersListResponse> {
    const client = getCustomerApiClient();
    const response = await client.get<CustomerOrdersListResponse>('/orders', {
      params,
    });
    return response.data;
  },

  async getOrderById(orderId: string): Promise<CustomerOrderDetail> {
    const client = getCustomerApiClient();
    const response = await client.get<CustomerOrderDetail>(`/orders/${orderId}`);
    return response.data;
  },

  async cancelOrder(payload: CancelOrderPayload): Promise<CustomerOrderDetail> {
    const client = getCustomerApiClient();
    const response = await client.post<CustomerOrderDetail>(
      `/orders/${payload.orderId}/cancel`,
      payload.reason ? { reason: payload.reason } : {},
    );
    return response.data;
  },

  async reorderOrder(orderId: string, replaceExisting = true): Promise<ReorderResponse> {
    const client = getCustomerApiClient();
    const response = await client.post<ReorderResponse>(`/orders/${orderId}/reorder`, {
      replaceExisting,
    });
    return response.data;
  },

  async getAvailableCoupons(params?: {
    shopId?: string;
    subtotal?: number;
  }): Promise<AvailableCouponItem[]> {
    const client = getCustomerApiClient();
    const response = await client.get<AvailableCouponItem[]>('/coupons/available', {
      params,
    });
    return response.data;
  },

  async getMe(): Promise<AuthSessionUser> {
    const client = getCustomerApiClient();
    const response = await client.get<AuthSessionUser>('/auth/me');
    return response.data;
  },

  async getOrderReview(orderId: string): Promise<OrderReviewStateDto> {
    const client = getCustomerApiClient();
    const response = await client.get<OrderReviewStateDto>(
      `/reviews/orders/${orderId}`,
    );
    return response.data;
  },

  async submitOrderReview(
    payload: SubmitOrderReviewPayload,
  ): Promise<OrderReviewStateDto> {
    const client = getCustomerApiClient();
    const { orderId, ...body } = payload;
    const response = await client.post<OrderReviewStateDto>(
      `/reviews/orders/${orderId}`,
      body,
    );
    return response.data;
  },

  async listShopReviews(
    shopId: string,
    params?: { page?: number; limit?: number },
  ): Promise<ShopReviewsResponse> {
    const client = getCustomerApiClient();
    const response = await client.get<ShopReviewsResponse>(
      `/reviews/shops/${shopId}`,
      { params },
    );
    return response.data;
  },

  async listProductReviews(
    shopProductId: string,
    params?: { page?: number; limit?: number },
  ): Promise<ProductReviewsResponse> {
    const client = getCustomerApiClient();
    const response = await client.get<ProductReviewsResponse>(
      `/reviews/products/${shopProductId}`,
      { params },
    );
    return response.data;
  },
};
