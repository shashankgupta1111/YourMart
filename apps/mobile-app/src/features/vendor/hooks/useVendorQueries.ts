import axios from 'axios';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { OrderStatus, UserRole } from '@yourmart/shared-types';
import {
  CreateShopPayload,
  CreateShopProductPayload,
  PresignUploadRequest,
  RegisterVendorPayload,
  SubscriptionCheckoutPayload,
  SubscriptionVerifyPayload,
  UpdateDeliverySettingsPayload,
  UpdateHoursPayload,
  UpdateShopPayload,
  UpdateShopProductPayload,
  UploadDocumentPayload,
  vendorApi,
  VendorOrder,
  VendorProfile,
} from '../api/vendorApi';

export const vendorQueryKeys = {
  all: [UserRole.VENDOR] as const,
  profile: () => [UserRole.VENDOR, 'profile'] as const,
  shops: () => [UserRole.VENDOR, 'shops'] as const,
  shopProducts: (shopId: string | null, search?: string) =>
    [UserRole.VENDOR, 'shops', shopId, 'products', search ?? ''] as const,
  shopInventory: (shopId: string | null) =>
    [UserRole.VENDOR, 'shops', shopId, 'inventory'] as const,
  lowStock: (shopId: string | null, threshold: number) =>
    [UserRole.VENDOR, 'shops', shopId, 'inventory', 'low-stock', threshold] as const,
  orders: (shopId?: string | null, status?: OrderStatus) =>
    [UserRole.VENDOR, 'orders', shopId ?? 'ALL', status ?? 'ALL'] as const,
  orderDetail: (orderId: string) => [UserRole.VENDOR, 'orders', 'detail', orderId] as const,
  subscriptionPlans: () => [UserRole.VENDOR, 'subscriptions', 'plans'] as const,
  subscriptionCurrent: () => [UserRole.VENDOR, 'subscriptions', 'current'] as const,
  entitlements: () => [UserRole.VENDOR, 'subscriptions', 'entitlements'] as const,
  invoices: () => [UserRole.VENDOR, 'subscriptions', 'invoices'] as const,
  reviews: (shopId?: string | null) =>
    [UserRole.VENDOR, 'reviews', shopId ?? 'ALL'] as const,
};

export function isNotFoundError(error: unknown): boolean {
  return axios.isAxiosError(error) && error.response?.status === 404;
}

export function getApiErrorMessage(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (axios.isAxiosError(error)) {
    const responseData = error.response?.data as
      | { error?: { message?: string }; message?: string | string[] }
      | undefined;
    const nested = responseData?.error?.message;
    if (typeof nested === 'string' && nested.trim().length > 0) {
      return nested;
    }
    const direct = responseData?.message;
    if (typeof direct === 'string' && direct.trim().length > 0) {
      return direct;
    }
    if (Array.isArray(direct) && direct.length > 0) {
      return direct.join(', ');
    }
  }
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return fallback;
}

// --- Profile & KYC Queries ---

export function useVendorProfileQuery() {
  return useQuery<VendorProfile | null>({
    queryKey: vendorQueryKeys.profile(),
    queryFn: async () => {
      try {
        return await vendorApi.getProfile();
      } catch (error: unknown) {
        if (isNotFoundError(error)) {
          return null;
        }
        throw error;
      }
    },
    retry: (failureCount, error) => !isNotFoundError(error) && failureCount < 1,
  });
}

export function useRegisterVendorMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: RegisterVendorPayload) => vendorApi.registerVendor(payload),
    onSuccess: (profile) => {
      queryClient.setQueryData(vendorQueryKeys.profile(), profile);
      void queryClient.invalidateQueries({ queryKey: vendorQueryKeys.profile() });
    },
  });
}

export function useUploadVendorDocumentMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (params: {
      documentType: UploadDocumentPayload['documentType'];
      fileName: string;
      mimeType: string;
      fileBody: Blob | ArrayBuffer | Uint8Array | string;
      sizeBytes: number;
    }) => {
      const presigned = await vendorApi.presignUpload({
        purpose: 'KYC_DOCUMENT',
        mimeType: params.mimeType,
        sizeBytes: params.sizeBytes,
        fileName: params.fileName,
      });
      const publicUrl = await vendorApi.uploadToPresignedUrl(
        presigned,
        params.fileBody,
        params.mimeType,
      );
      return await vendorApi.uploadDocument({
        documentType: params.documentType,
        fileUrl: publicUrl,
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: vendorQueryKeys.profile() });
    },
  });
}

export function usePresignedAssetUploadMutation() {
  return useMutation({
    mutationFn: async (params: {
      request: PresignUploadRequest;
      fileBody: Blob | ArrayBuffer | Uint8Array | string;
    }) => {
      const presigned = await vendorApi.presignUpload(params.request);
      const publicUrl = await vendorApi.uploadToPresignedUrl(
        presigned,
        params.fileBody,
        params.request.mimeType,
      );
      return {
        publicUrl,
        objectKey: presigned.objectKey,
      };
    },
  });
}

// --- Shops Queries & Mutations ---

export function useVendorShopsQuery(enabled = true) {
  return useQuery({
    queryKey: vendorQueryKeys.shops(),
    queryFn: () => vendorApi.getShops(),
    enabled,
  });
}

export function useCreateShopMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateShopPayload) => vendorApi.createShop(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: vendorQueryKeys.shops() });
      void queryClient.invalidateQueries({ queryKey: vendorQueryKeys.entitlements() });
    },
  });
}

export function useUpdateShopMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ shopId, payload }: { shopId: string; payload: UpdateShopPayload }) =>
      vendorApi.updateShop(shopId, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: vendorQueryKeys.shops() });
    },
  });
}

export function useUpdateShopHoursMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ shopId, payload }: { shopId: string; payload: UpdateHoursPayload }) =>
      vendorApi.updateShopHours(shopId, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: vendorQueryKeys.shops() });
    },
  });
}

export function useUpdateDeliverySettingsMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      shopId,
      payload,
    }: {
      shopId: string;
      payload: UpdateDeliverySettingsPayload;
    }) => vendorApi.updateShopDeliverySettings(shopId, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: vendorQueryKeys.shops() });
    },
  });
}

export function useToggleShopOpenMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (shopId: string) => vendorApi.toggleShopOpen(shopId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: vendorQueryKeys.shops() });
    },
  });
}

// --- Catalogue & Inventory ---

export function useShopProductsQuery(shopId: string | null, search?: string) {
  return useQuery({
    queryKey: vendorQueryKeys.shopProducts(shopId, search),
    queryFn: () => vendorApi.getShopProducts(shopId as string, { search: search || undefined, limit: 50 }),
    enabled: Boolean(shopId),
  });
}

export function useCreateShopProductMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ shopId, payload }: { shopId: string; payload: CreateShopProductPayload }) =>
      vendorApi.createShopProduct(shopId, payload),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({
        queryKey: [UserRole.VENDOR, 'shops', variables.shopId, 'products'],
      });
      void queryClient.invalidateQueries({
        queryKey: vendorQueryKeys.shopInventory(variables.shopId),
      });
      void queryClient.invalidateQueries({ queryKey: vendorQueryKeys.entitlements() });
    },
  });
}

export function useUpdateShopProductMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      shopId,
      shopProductId,
      payload,
    }: {
      shopId: string;
      shopProductId: string;
      payload: UpdateShopProductPayload;
    }) => vendorApi.updateShopProduct(shopId, shopProductId, payload),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({
        queryKey: [UserRole.VENDOR, 'shops', variables.shopId, 'products'],
      });
    },
  });
}

export function useShopInventoryQuery(shopId: string | null) {
  return useQuery({
    queryKey: vendorQueryKeys.shopInventory(shopId),
    queryFn: () => vendorApi.getShopInventory(shopId as string),
    enabled: Boolean(shopId),
  });
}

export function useLowStockInventoryQuery(shopId: string | null, threshold = 5) {
  return useQuery({
    queryKey: vendorQueryKeys.lowStock(shopId, threshold),
    queryFn: () => vendorApi.getLowStockInventory(shopId as string, threshold),
    enabled: Boolean(shopId),
  });
}

export function useUpdateInventoryStockMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      shopId,
      shopProductId,
      quantity,
    }: {
      shopId: string;
      shopProductId: string;
      quantity: number;
    }) => vendorApi.updateInventoryStock(shopId, shopProductId, quantity),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({
        queryKey: vendorQueryKeys.shopInventory(variables.shopId),
      });
      void queryClient.invalidateQueries({
        queryKey: [UserRole.VENDOR, 'shops', variables.shopId, 'inventory', 'low-stock'],
      });
      void queryClient.invalidateQueries({
        queryKey: [UserRole.VENDOR, 'shops', variables.shopId, 'products'],
      });
    },
  });
}

// --- Orders ---

export function useVendorOrdersQuery(shopId?: string | null, status?: OrderStatus) {
  return useQuery({
    queryKey: vendorQueryKeys.orders(shopId, status),
    queryFn: () =>
      vendorApi.getVendorOrders({
        shopId: shopId || undefined,
        status,
        limit: 50,
      }),
  });
}

export function useVendorOrderDetailQuery(orderId: string) {
  return useQuery({
    queryKey: vendorQueryKeys.orderDetail(orderId),
    queryFn: () => vendorApi.getVendorOrderById(orderId),
    enabled: Boolean(orderId),
  });
}

function mergeOrderDetailCache(
  prev: VendorOrder | undefined,
  updated: VendorOrder,
): VendorOrder {
  if (!prev) {
    return {
      ...updated,
      items: Array.isArray(updated.items) ? updated.items : [],
    };
  }
  return {
    ...prev,
    ...updated,
    items: Array.isArray(updated.items) ? updated.items : (prev.items ?? []),
    user: updated.user ?? prev.user,
    deliveryAddress: updated.deliveryAddress ?? prev.deliveryAddress,
  };
}

export function useAcceptOrderMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (orderId: string) => vendorApi.acceptOrder(orderId),
    onSuccess: (updated) => {
      queryClient.setQueryData<VendorOrder>(
        vendorQueryKeys.orderDetail(updated.id),
        (prev) => mergeOrderDetailCache(prev, updated),
      );
      void queryClient.invalidateQueries({ queryKey: [UserRole.VENDOR, 'orders'] });
    },
  });
}

export function useRejectOrderMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ orderId, reason }: { orderId: string; reason?: string }) =>
      vendorApi.rejectOrder(orderId, reason),
    onSuccess: (updated) => {
      queryClient.setQueryData<VendorOrder>(
        vendorQueryKeys.orderDetail(updated.id),
        (prev) => mergeOrderDetailCache(prev, updated),
      );
      void queryClient.invalidateQueries({ queryKey: [UserRole.VENDOR, 'orders'] });
      void queryClient.invalidateQueries({ queryKey: [UserRole.VENDOR, 'shops'] });
    },
  });
}

export function useMarkOrderPreparingMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (orderId: string) => vendorApi.markOrderPreparing(orderId),
    onSuccess: (updated) => {
      queryClient.setQueryData<VendorOrder>(
        vendorQueryKeys.orderDetail(updated.id),
        (prev) => mergeOrderDetailCache(prev, updated),
      );
      void queryClient.invalidateQueries({ queryKey: [UserRole.VENDOR, 'orders'] });
    },
  });
}

export function useMarkOrderReadyMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (orderId: string) => vendorApi.markOrderReady(orderId),
    onSuccess: (updated) => {
      queryClient.setQueryData<VendorOrder>(
        vendorQueryKeys.orderDetail(updated.id),
        (prev) => mergeOrderDetailCache(prev, updated),
      );
      void queryClient.invalidateQueries({ queryKey: [UserRole.VENDOR, 'orders'] });
    },
  });
}

// --- Subscriptions ---

export function useSubscriptionPlansQuery() {
  return useQuery({
    queryKey: vendorQueryKeys.subscriptionPlans(),
    queryFn: () => vendorApi.getSubscriptionPlans(),
  });
}

export function useCurrentSubscriptionQuery() {
  return useQuery({
    queryKey: vendorQueryKeys.subscriptionCurrent(),
    queryFn: () => vendorApi.getCurrentSubscription(),
  });
}

export function useVendorEntitlementsQuery(enabled = true) {
  return useQuery({
    queryKey: vendorQueryKeys.entitlements(),
    queryFn: () => vendorApi.getEntitlements(),
    enabled,
  });
}

export function useSubscriptionInvoicesQuery() {
  return useQuery({
    queryKey: vendorQueryKeys.invoices(),
    queryFn: () => vendorApi.getSubscriptionInvoices(),
  });
}

export function useCheckoutSubscriptionMutation() {
  return useMutation({
    mutationFn: (payload: SubscriptionCheckoutPayload) =>
      vendorApi.checkoutSubscription(payload),
  });
}

export function useVerifySubscriptionMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: SubscriptionVerifyPayload) => vendorApi.verifySubscription(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: vendorQueryKeys.subscriptionCurrent() });
      void queryClient.invalidateQueries({ queryKey: vendorQueryKeys.entitlements() });
      void queryClient.invalidateQueries({ queryKey: vendorQueryKeys.invoices() });
    },
  });
}

export function useCancelSubscriptionMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => vendorApi.cancelSubscription(),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: vendorQueryKeys.subscriptionCurrent() });
      void queryClient.invalidateQueries({ queryKey: vendorQueryKeys.entitlements() });
    },
  });
}

// --- Reviews Queries & Mutations ---

export function useVendorReviewsQuery(
  shopId?: string | null,
  page = 1,
  limit = 10,
  enabled = true,
) {
  return useQuery({
    queryKey: [...vendorQueryKeys.reviews(shopId), page, limit],
    queryFn: () =>
      vendorApi.getVendorReviews({
        shopId: shopId || undefined,
        page,
        limit,
      }),
    enabled,
  });
}

export function useReplyToReviewMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: { reviewId: string; reply: string }) =>
      vendorApi.replyToReview(payload.reviewId, payload.reply),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: [UserRole.VENDOR, 'reviews'] });
    },
  });
}
