import {
  DeliveryMode,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  SubscriptionPlanTier,
  SubscriptionStatus,
  UserRole,
  VerificationStatus,
} from '@yourmart/shared-types';
import { getApiClientForAccount } from '../../../services/apiClientFactory';

export type VendorDocumentType =
  | 'GSTIN_CERTIFICATE'
  | 'PAN_CARD'
  | 'FSSAI_LICENSE'
  | 'SHOP_ESTABLISHMENT_LICENSE'
  | 'DRUG_LICENSE'
  | 'BANK_PASSBOOK'
  | 'OTHER';

export type UploadPurpose = 'KYC_DOCUMENT' | 'PRODUCT_IMAGE' | 'SHOP_IMAGE';

export type BillingCycle = 'MONTHLY' | 'ANNUAL';

export interface VendorDocument {
  id: string;
  vendorId: string;
  documentType: VendorDocumentType;
  fileUrl: string;
  verifiedAt?: string | null;
  createdAt: string;
}

export interface ShopOperatingHour {
  id?: string;
  dayOfWeek: number;
  openTime: string;
  closeTime: string;
  isClosed: boolean;
}

export interface ShopDeliverySettings {
  id?: string;
  mode: DeliveryMode;
  baseDeliveryFee: number | string;
  freeDeliveryThreshold: number | string;
  perKmRate: number | string;
}

export interface VendorShop {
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
  state?: string | null;
  postalCode?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  deliveryRadiusKm: number;
  minOrderAmount: number | string;
  isOpen: boolean;
  isVerified: boolean;
  rating?: number | null;
  category?: {
    id: string;
    name: string;
  } | null;
  hours?: ShopOperatingHour[];
  deliverySettings?: ShopDeliverySettings | null;
}

export interface VendorProfile {
  id: string;
  userId: string;
  businessName: string;
  ownerName: string;
  gstin?: string | null;
  pan?: string | null;
  verificationStatus: VerificationStatus;
  rejectionReason?: string | null;
  documents: VendorDocument[];
  shops: VendorShop[];
  subscriptions?: Array<{
    id: string;
    status: SubscriptionStatus;
    plan?: SubscriptionPlanItem | null;
  }>;
  createdAt: string;
  updatedAt: string;
}

export interface RegisterVendorPayload {
  businessName: string;
  ownerName: string;
  gstin?: string;
  pan?: string;
}

export interface UploadDocumentPayload {
  documentType: VendorDocumentType;
  fileUrl: string;
}

export interface PresignUploadRequest {
  purpose: UploadPurpose;
  mimeType: string;
  sizeBytes: number;
  fileName?: string;
}

export interface PresignedUploadResponse {
  uploadUrl: string;
  publicUrl: string;
  objectKey: string;
  bucket: string;
  method: 'PUT';
  headers: Record<string, string>;
  expiresInSeconds: number;
}

export interface CreateShopPayload {
  name: string;
  categoryId: string;
  description?: string;
  street: string;
  city: string;
  state: string;
  postalCode: string;
  latitude: number;
  longitude: number;
  deliveryRadiusKm: number;
  minOrderAmount?: number;
}

export interface UpdateShopPayload {
  name?: string;
  description?: string;
  street?: string;
  city?: string;
  state?: string;
  deliveryRadiusKm?: number;
  minOrderAmount?: number;
  logoUrl?: string;
  coverImageUrl?: string;
}

export interface UpdateHoursPayload {
  schedules: ShopOperatingHour[];
}

export interface UpdateDeliverySettingsPayload {
  mode: DeliveryMode;
  baseDeliveryFee: number;
  freeDeliveryThreshold: number;
  perKmRate: number;
}

export interface ProductVariantInput {
  name: string;
  value: string;
  priceDelta?: number;
  sku?: string;
}

export interface ShopProductVariant {
  id: string;
  name: string;
  value: string;
  priceDelta?: number | string;
  sku?: string | null;
}

export interface ShopProductListing {
  id: string;
  shopId: string;
  productId: string;
  price: number | string;
  mrp?: number | string | null;
  isActive: boolean;
  product: {
    id: string;
    name: string;
    brand?: string | null;
    description?: string | null;
    baseImage?: string | null;
    category?: {
      id: string;
      name: string;
    } | null;
  };
  inventory?: {
    quantity: number;
    reservedQuantity: number;
  } | null;
  variants?: ShopProductVariant[];
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface CreateShopProductPayload {
  productId?: string;
  newProductName?: string;
  newProductCategoryId?: string;
  brand?: string;
  description?: string;
  baseImage?: string;
  price: number;
  mrp?: number;
  initialStock?: number;
  isActive?: boolean;
  variants?: ProductVariantInput[];
}

export interface UpdateShopProductPayload {
  price?: number;
  mrp?: number;
  isActive?: boolean;
}

export interface ShopInventoryItem {
  shopProductId: string;
  productName: string;
  brand?: string | null;
  image?: string | null;
  price: number | string;
  quantity: number;
  reservedQuantity: number;
  effectiveStock: number;
  isActive?: boolean;
  updatedAt?: string;
}

export interface VendorOrderItem {
  id: string;
  shopProductId: string;
  productName: string;
  unitPrice: number | string;
  quantity: number;
  totalPrice: number | string;
}

export interface VendorOrder {
  id: string;
  orderNumber: string;
  shopId: string;
  status: OrderStatus;
  deliveryMode: DeliveryMode;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  subtotal: number | string;
  deliveryFee: number | string;
  taxAmount: number | string;
  discountAmount: number | string;
  totalAmount: number | string;
  rejectionReason?: string | null;
  createdAt: string;
  updatedAt?: string;
  shop?: {
    id: string;
    name: string;
  } | null;
  user?: {
    id: string;
    name?: string | null;
    phone?: string | null;
  } | null;
  deliveryAddress?: {
    street?: string | null;
    landmark?: string | null;
    city?: string | null;
    postalCode?: string | null;
  } | null;
  items: VendorOrderItem[];
}

export interface SubscriptionPlanItem {
  id: string;
  tier: SubscriptionPlanTier;
  name: string;
  description?: string | null;
  monthlyPrice: number | string;
  annualPrice: number | string;
  maxShops: number;
  maxProductsPerShop: number;
  features?: string[] | Record<string, unknown>;
}

export interface CurrentSubscriptionResponse {
  status: SubscriptionStatus | 'NONE';
  plan: SubscriptionPlanItem | null;
  subscription?: {
    id: string;
    status: SubscriptionStatus;
    billingCycle?: BillingCycle;
    startAt?: string;
    endAt?: string;
    autoRenew?: boolean;
  } | null;
  limits: {
    maxShops: number;
    maxProductsPerShop: number;
  };
  daysRemaining?: number;
}

export interface VendorEntitlementsResponse {
  canCreateShop: boolean;
  canAddProduct: boolean;
  currentShopsCount: number;
  currentProductsCount: number;
  limits: {
    maxShops: number;
    maxProductsPerShop: number;
  };
}

export interface SubscriptionCheckoutPayload {
  planId: string;
  billingCycle: BillingCycle;
}

export interface SubscriptionCheckoutResponse {
  subscriptionId: string;
  razorpayOrderId: string;
  amountPaise: number;
  currency: string;
  keyId?: string;
  planName?: string;
}

export interface SubscriptionVerifyPayload {
  subscriptionId: string;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
}

export interface SubscriptionInvoice {
  id: string;
  invoiceNumber: string;
  amount: number | string;
  status: string;
  billingCycle?: BillingCycle;
  planName?: string;
  issuedAt: string;
  paidAt?: string | null;
}

function getVendorClient() {
  return getApiClientForAccount(UserRole.VENDOR);
}

export function toNumber(value: number | string | null | undefined, fallback = 0): number {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : fallback;
  }
  if (typeof value === 'string') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : fallback;
  }
  return fallback;
}

export function extractPaginatedItems<T>(
  payload: PaginatedResult<T> | T[] | null | undefined,
): PaginatedResult<T> {
  if (!payload) {
    return { items: [], total: 0, page: 1, limit: 20, totalPages: 1 };
  }
  if (Array.isArray(payload)) {
    return {
      items: payload,
      total: payload.length,
      page: 1,
      limit: payload.length || 20,
      totalPages: 1,
    };
  }
  const items = Array.isArray(payload.items) ? payload.items : [];
  return {
    items,
    total: payload.total ?? items.length,
    page: payload.page ?? 1,
    limit: payload.limit ?? 20,
    totalPages: payload.totalPages ?? 1,
  };
}

export const vendorApi = {
  // Vendor Profile & KYC
  async registerVendor(payload: RegisterVendorPayload): Promise<VendorProfile> {
    const res = await getVendorClient().post<VendorProfile>('/vendor/register', payload);
    return res.data;
  },

  async getProfile(): Promise<VendorProfile> {
    const res = await getVendorClient().get<VendorProfile>('/vendor/profile');
    return res.data;
  },

  async uploadDocument(payload: UploadDocumentPayload): Promise<VendorDocument> {
    const res = await getVendorClient().post<VendorDocument>('/vendor/documents', payload);
    return res.data;
  },

  async presignUpload(payload: PresignUploadRequest): Promise<PresignedUploadResponse> {
    const res = await getVendorClient().post<PresignedUploadResponse>(
      '/storage/presign-upload',
      payload,
    );
    return res.data;
  },

  async uploadToPresignedUrl(
    presigned: PresignedUploadResponse,
    body: Blob | ArrayBuffer | Uint8Array | string,
    contentType: string,
  ): Promise<string> {
    await getVendorClient().uploadToPresignedUrl(
      presigned.uploadUrl,
      body,
      contentType,
      presigned.headers,
    );
    return presigned.publicUrl;
  },

  // Shops
  async getShops(): Promise<VendorShop[]> {
    const res = await getVendorClient().get<VendorShop[]>('/vendor/shops');
    return Array.isArray(res.data) ? res.data : [];
  },

  async createShop(payload: CreateShopPayload): Promise<VendorShop> {
    const res = await getVendorClient().post<VendorShop>('/vendor/shops', payload);
    return res.data;
  },

  async updateShop(shopId: string, payload: UpdateShopPayload): Promise<VendorShop> {
    const res = await getVendorClient().put<VendorShop>(`/vendor/shops/${shopId}`, payload);
    return res.data;
  },

  async updateShopHours(shopId: string, payload: UpdateHoursPayload): Promise<ShopOperatingHour[]> {
    const res = await getVendorClient().put<ShopOperatingHour[]>(
      `/vendor/shops/${shopId}/hours`,
      payload,
    );
    return res.data;
  },

  async updateShopDeliverySettings(
    shopId: string,
    payload: UpdateDeliverySettingsPayload,
  ): Promise<ShopDeliverySettings> {
    const res = await getVendorClient().put<ShopDeliverySettings>(
      `/vendor/shops/${shopId}/delivery-settings`,
      payload,
    );
    return res.data;
  },

  async toggleShopOpen(shopId: string): Promise<VendorShop> {
    const res = await getVendorClient().put<VendorShop>(`/vendor/shops/${shopId}/toggle-open`);
    return res.data;
  },

  // Products & Catalogue
  async getShopProducts(
    shopId: string,
    params?: { page?: number; limit?: number; search?: string },
  ): Promise<PaginatedResult<ShopProductListing>> {
    const res = await getVendorClient().get<PaginatedResult<ShopProductListing> | ShopProductListing[]>(
      `/vendor/shops/${shopId}/products`,
      { params },
    );
    return extractPaginatedItems(res.data);
  },

  async createShopProduct(
    shopId: string,
    payload: CreateShopProductPayload,
  ): Promise<ShopProductListing> {
    const res = await getVendorClient().post<ShopProductListing>(
      `/vendor/shops/${shopId}/products`,
      payload,
    );
    return res.data;
  },

  async updateShopProduct(
    shopId: string,
    shopProductId: string,
    payload: UpdateShopProductPayload,
  ): Promise<ShopProductListing> {
    const res = await getVendorClient().put<ShopProductListing>(
      `/vendor/shops/${shopId}/products/${shopProductId}`,
      payload,
    );
    return res.data;
  },

  async deleteShopProduct(shopId: string, shopProductId: string): Promise<void> {
    await getVendorClient().delete<unknown>(`/vendor/shops/${shopId}/products/${shopProductId}`);
  },

  // Inventory
  async getShopInventory(shopId: string): Promise<ShopInventoryItem[]> {
    const res = await getVendorClient().get<ShopInventoryItem[]>(
      `/vendor/shops/${shopId}/inventory`,
    );
    return Array.isArray(res.data) ? res.data : [];
  },

  async getLowStockInventory(shopId: string, threshold = 5): Promise<ShopInventoryItem[]> {
    const res = await getVendorClient().get<ShopInventoryItem[]>(
      `/vendor/shops/${shopId}/inventory/low-stock`,
      { params: { threshold } },
    );
    return Array.isArray(res.data) ? res.data : [];
  },

  async updateInventoryStock(
    shopId: string,
    shopProductId: string,
    quantity: number,
  ): Promise<ShopInventoryItem> {
    const res = await getVendorClient().put<ShopInventoryItem>(
      `/vendor/shops/${shopId}/inventory/${shopProductId}`,
      { quantity },
    );
    return res.data;
  },

  // Orders
  async getVendorOrders(params?: {
    shopId?: string;
    status?: OrderStatus;
    page?: number;
    limit?: number;
  }): Promise<PaginatedResult<VendorOrder>> {
    const res = await getVendorClient().get<PaginatedResult<VendorOrder> | VendorOrder[]>(
      '/vendor/orders',
      { params },
    );
    return extractPaginatedItems(res.data);
  },

  async getVendorOrderById(orderId: string): Promise<VendorOrder> {
    const res = await getVendorClient().get<VendorOrder>(`/vendor/orders/${orderId}`);
    return res.data;
  },

  async acceptOrder(orderId: string): Promise<VendorOrder> {
    const res = await getVendorClient().post<VendorOrder>(`/vendor/orders/${orderId}/accept`);
    return res.data;
  },

  async rejectOrder(orderId: string, reason?: string): Promise<VendorOrder> {
    const res = await getVendorClient().post<VendorOrder>(`/vendor/orders/${orderId}/reject`, {
      reason,
    });
    return res.data;
  },

  async markOrderPreparing(orderId: string): Promise<VendorOrder> {
    const res = await getVendorClient().post<VendorOrder>(`/vendor/orders/${orderId}/preparing`);
    return res.data;
  },

  async markOrderReady(orderId: string): Promise<VendorOrder> {
    const res = await getVendorClient().post<VendorOrder>(`/vendor/orders/${orderId}/ready`);
    return res.data;
  },

  // Subscriptions
  async getSubscriptionPlans(): Promise<SubscriptionPlanItem[]> {
    const res = await getVendorClient().get<SubscriptionPlanItem[]>('/subscriptions/plans');
    return Array.isArray(res.data) ? res.data : [];
  },

  async getCurrentSubscription(): Promise<CurrentSubscriptionResponse> {
    const res = await getVendorClient().get<CurrentSubscriptionResponse>('/subscriptions/current');
    return res.data;
  },

  async getEntitlements(): Promise<VendorEntitlementsResponse> {
    const res = await getVendorClient().get<VendorEntitlementsResponse>(
      '/subscriptions/entitlements',
    );
    return res.data;
  },

  async checkoutSubscription(
    payload: SubscriptionCheckoutPayload,
  ): Promise<SubscriptionCheckoutResponse> {
    const res = await getVendorClient().post<SubscriptionCheckoutResponse>(
      '/subscriptions/checkout',
      payload,
    );
    return res.data;
  },

  async verifySubscription(payload: SubscriptionVerifyPayload): Promise<CurrentSubscriptionResponse> {
    const res = await getVendorClient().post<CurrentSubscriptionResponse>(
      '/subscriptions/verify',
      payload,
    );
    return res.data;
  },

  async cancelSubscription(): Promise<CurrentSubscriptionResponse> {
    const res = await getVendorClient().post<CurrentSubscriptionResponse>('/subscriptions/cancel');
    return res.data;
  },

  async getSubscriptionInvoices(): Promise<SubscriptionInvoice[]> {
    const res = await getVendorClient().get<SubscriptionInvoice[]>('/subscriptions/invoices');
    return Array.isArray(res.data) ? res.data : [];
  },

  // Reviews
  async getVendorReviews(params?: {
    shopId?: string;
    rating?: number;
    replied?: boolean;
    page?: number;
    limit?: number;
  }): Promise<VendorReviewsResponse> {
    const res = await getVendorClient().get<VendorReviewsResponse>('/vendor/reviews', {
      params,
    });
    return res.data;
  },

  async replyToReview(reviewId: string, reply: string): Promise<VendorReviewItem> {
    const res = await getVendorClient().post<VendorReviewItem>(
      `/vendor/reviews/${reviewId}/reply`,
      { reply },
    );
    return res.data;
  },
};

export interface VendorReviewItem {
  id: string;
  orderId?: string | null;
  orderNumber?: string | null;
  shopId: string;
  shopName: string;
  rating: number;
  comment?: string | null;
  photoUrls?: string[];
  vendorReply?: string | null;
  vendorRepliedAt?: string | null;
  createdAt: string;
  customerName: string;
}

export interface VendorReviewsResponse {
  summary: {
    averageRating: number;
    ratingCount: number;
    distribution: Record<1 | 2 | 3 | 4 | 5, number>;
  };
  items: VendorReviewItem[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}
