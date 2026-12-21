import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { UserRole } from '@yourmart/shared-types';
import {
  AddCartItemPayload,
  CancelOrderPayload,
  CheckoutPreviewPayload,
  CreateAddressPayload,
  CreateOrderPayload,
  customerApi,
  extractCartShopConflict,
  NearbyShopsParams,
  RazorpayOrderPayload,
  ShopProductsParams,
  SubmitOrderReviewPayload,
  UpdateAddressPayload,
  UpdateCartItemPayload,
  VerifyRazorpayPaymentPayload,
} from '../api/customerApi';
import { useCustomerCartStore } from '../../../stores/customer/cartStore';
import { useCustomerAddressStore } from '../../../stores/customer/addressStore';

export const customerQueryKeys = {
  all: [UserRole.CUSTOMER] as const,
  me: () => [UserRole.CUSTOMER, 'me'] as const,
  home: (lat?: number, lng?: number) =>
    [UserRole.CUSTOMER, 'home', lat ?? null, lng ?? null] as const,
  nearbyShops: (params: NearbyShopsParams) =>
    [
      UserRole.CUSTOMER,
      'nearby-shops',
      params.lat,
      params.lng,
      params.radiusKm ?? 10,
      params.categoryId ?? null,
      params.search ?? '',
      params.page ?? 1,
      params.limit ?? 20,
    ] as const,
  shopProducts: (shopId: string, params?: ShopProductsParams) =>
    [UserRole.CUSTOMER, 'shop-products', shopId, params ?? {}] as const,
  productDetail: (productId: string) =>
    [UserRole.CUSTOMER, 'product-detail', productId] as const,
  catalogueSearch: (query: string, categoryId?: string) =>
    [UserRole.CUSTOMER, 'catalogue-search', query, categoryId ?? null] as const,
  cart: () => [UserRole.CUSTOMER, 'cart'] as const,
  addresses: () => [UserRole.CUSTOMER, 'addresses'] as const,
  checkoutPreview: (addressId: string, couponCode?: string) =>
    [UserRole.CUSTOMER, 'checkout-preview', addressId, couponCode ?? ''] as const,
  orders: (page = 1, limit = 20) =>
    [UserRole.CUSTOMER, 'orders', page, limit] as const,
  orderDetail: (orderId: string) =>
    [UserRole.CUSTOMER, 'order-detail', orderId] as const,
  orderReview: (orderId: string) =>
    [UserRole.CUSTOMER, 'order-review', orderId] as const,
  shopReviews: (shopId: string, page = 1, limit = 10) =>
    [UserRole.CUSTOMER, 'shop-reviews', shopId, page, limit] as const,
  productReviews: (shopProductId: string, page = 1, limit = 10) =>
    [UserRole.CUSTOMER, 'product-reviews', shopProductId, page, limit] as const,
};

// ---------------------------------------------------------------------------
// Profile & Auth
// ---------------------------------------------------------------------------

export function useCustomerMeQuery() {
  return useQuery({
    queryKey: customerQueryKeys.me(),
    queryFn: () => customerApi.getMe(),
  });
}

// ---------------------------------------------------------------------------
// Discovery & Catalogue
// ---------------------------------------------------------------------------

export function useCustomerHomeQuery(params?: { lat?: number; lng?: number }) {
  return useQuery({
    queryKey: customerQueryKeys.home(params?.lat, params?.lng),
    queryFn: () => customerApi.getHomeFeed(params),
  });
}

export function useNearbyShopsQuery(params: NearbyShopsParams | null) {
  return useQuery({
    queryKey: params
      ? customerQueryKeys.nearbyShops(params)
      : [UserRole.CUSTOMER, 'nearby-shops', 'disabled'],
    queryFn: () => {
      if (!params) {
        return Promise.resolve([]);
      }
      return customerApi.getNearbyShops(params);
    },
    enabled: Boolean(params),
  });
}

export function useShopProductsQuery(shopId: string, params?: ShopProductsParams) {
  return useQuery({
    queryKey: customerQueryKeys.shopProducts(shopId, params),
    queryFn: () => customerApi.getShopProducts(shopId, params),
    enabled: Boolean(shopId),
  });
}

export function useProductDetailQuery(productId: string) {
  return useQuery({
    queryKey: customerQueryKeys.productDetail(productId),
    queryFn: () => customerApi.getProductById(productId),
    enabled: Boolean(productId),
  });
}

export function useCatalogueSearchQuery(query: string, categoryId?: string) {
  const trimmed = query.trim();
  return useQuery({
    queryKey: customerQueryKeys.catalogueSearch(trimmed, categoryId),
    queryFn: () => customerApi.searchCatalogue(trimmed, categoryId),
    enabled: trimmed.length >= 2,
  });
}

// ---------------------------------------------------------------------------
// Cart (Local-First in Phone AsyncStorage; Synced to Server ONLY at Checkout)
// ---------------------------------------------------------------------------

export function useCartQuery() {
  const cartId = useCustomerCartStore((state) => state.cartId);
  const shop = useCustomerCartStore((state) => state.shop);
  const items = useCustomerCartStore((state) => state.items);
  const itemCount = useCustomerCartStore((state) => state.itemCount);
  const subtotal = useCustomerCartStore((state) => state.subtotal);
  const hydrate = useCustomerCartStore((state) => state.hydrate);

  const data = {
    cartId,
    shop,
    items,
    itemCount,
    subtotal,
  };

  return {
    data,
    isLoading: false,
    isFetching: false,
    error: null as Error | null,
    refetch: async () => {
      await hydrate();
      return { data: useCustomerCartStore.getState() };
    },
  };
}

export function useSyncCartToServerMutation() {
  const queryClient = useQueryClient();
  const syncFromServer = useCustomerCartStore((state) => state.syncFromServer);

  return useMutation({
    mutationFn: async () => {
      const localItems = useCustomerCartStore.getState().items;
      if (localItems.length === 0) {
        await customerApi.clearCart();
        return {
          cartId: null,
          shop: null,
          items: [],
          itemCount: 0,
          subtotal: 0,
        };
      }

      // Replace any stale server cart with the exact local phone basket in one checkout sync
      const [firstItem, ...restItems] = localItems;
      if (!firstItem) {
        await customerApi.clearCart();
        return {
          cartId: null,
          shop: null,
          items: [],
          itemCount: 0,
          subtotal: 0,
        };
      }

      await customerApi.clearCart();
      let latestCart = await customerApi.addCartItem({
        shopProductId: firstItem.shopProductId,
        ...(firstItem.variantId ? { variantId: firstItem.variantId } : {}),
        quantity: firstItem.quantity,
        replaceExisting: true,
      });

      for (const nextItem of restItems) {
        latestCart = await customerApi.addCartItem({
          shopProductId: nextItem.shopProductId,
          ...(nextItem.variantId ? { variantId: nextItem.variantId } : {}),
          quantity: nextItem.quantity,
        });
      }

      return latestCart;
    },
    onSuccess: (cart) => {
      syncFromServer(cart);
      queryClient.setQueryData(customerQueryKeys.cart(), cart);
    },
  });
}

export function useAddCartItemMutation() {
  const queryClient = useQueryClient();
  const syncFromServer = useCustomerCartStore((state) => state.syncFromServer);
  const setPendingConflict = useCustomerCartStore((state) => state.setPendingConflict);

  return useMutation({
    mutationFn: (payload: AddCartItemPayload) => customerApi.addCartItem(payload),
    onSuccess: (cart) => {
      syncFromServer(cart);
      queryClient.setQueryData(customerQueryKeys.cart(), cart);
    },
    onError: (error, variables) => {
      const conflict = extractCartShopConflict(
        error,
        variables.shopProductId,
        variables.quantity ?? 1,
      );
      if (conflict) {
        setPendingConflict(conflict);
      }
    },
  });
}

export function useUpdateCartItemMutation() {
  const queryClient = useQueryClient();
  const syncFromServer = useCustomerCartStore((state) => state.syncFromServer);

  return useMutation({
    mutationFn: (payload: UpdateCartItemPayload) => customerApi.updateCartItem(payload),
    onSuccess: (cart) => {
      syncFromServer(cart);
      queryClient.setQueryData(customerQueryKeys.cart(), cart);
    },
  });
}

export function useRemoveCartItemMutation() {
  const queryClient = useQueryClient();
  const syncFromServer = useCustomerCartStore((state) => state.syncFromServer);

  return useMutation({
    mutationFn: (cartItemId: string) => customerApi.removeCartItem(cartItemId),
    onSuccess: (cart) => {
      syncFromServer(cart);
      queryClient.setQueryData(customerQueryKeys.cart(), cart);
    },
  });
}

export function useClearCartMutation() {
  const queryClient = useQueryClient();
  const resetCart = useCustomerCartStore((state) => state.reset);

  return useMutation({
    mutationFn: () => customerApi.clearCart(),
    onSuccess: () => {
      resetCart();
      queryClient.setQueryData(customerQueryKeys.cart(), {
        cartId: null,
        shop: null,
        items: [],
        itemCount: 0,
        subtotal: 0,
      });
    },
  });
}

// ---------------------------------------------------------------------------
// Addresses (Synced with useCustomerAddressStore)
// ---------------------------------------------------------------------------

export function useCustomerAddressesQuery() {
  const setAddresses = useCustomerAddressStore((state) => state.setAddresses);
  const query = useQuery({
    queryKey: customerQueryKeys.addresses(),
    queryFn: () => customerApi.listAddresses(),
  });

  useEffect(() => {
    if (query.data) {
      setAddresses(query.data);
    }
  }, [query.data, setAddresses]);

  return query;
}

export function useCreateAddressMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: CreateAddressPayload) => customerApi.createAddress(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: customerQueryKeys.addresses() });
    },
  });
}

export function useUpdateAddressMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      addressId,
      payload,
    }: {
      addressId: string;
      payload: UpdateAddressPayload;
    }) => customerApi.updateAddress(addressId, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: customerQueryKeys.addresses() });
    },
  });
}

export function useDeleteAddressMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (addressId: string) => customerApi.deleteAddress(addressId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: customerQueryKeys.addresses() });
    },
  });
}

// ---------------------------------------------------------------------------
// Checkout & Payments
// ---------------------------------------------------------------------------

export function useCheckoutPreviewQuery(payload: CheckoutPreviewPayload | null) {
  return useQuery({
    queryKey: payload
      ? customerQueryKeys.checkoutPreview(payload.addressId, payload.couponCode)
      : [UserRole.CUSTOMER, 'checkout-preview', 'disabled'],
    queryFn: () => {
      if (!payload) {
        return Promise.reject(new Error('Select an address to preview checkout'));
      }
      return customerApi.previewCheckout(payload);
    },
    enabled: Boolean(payload?.addressId),
    retry: false,
  });
}

export function useCreateOrderMutation() {
  const queryClient = useQueryClient();
  const resetCart = useCustomerCartStore((state) => state.reset);

  return useMutation({
    mutationFn: (payload: CreateOrderPayload) => customerApi.createOrder(payload),
    onSuccess: (order) => {
      resetCart();
      queryClient.setQueryData(customerQueryKeys.cart(), {
        cartId: null,
        shop: null,
        items: [],
        itemCount: 0,
        subtotal: 0,
      });
      queryClient.setQueryData(customerQueryKeys.orderDetail(order.id), order);
      void queryClient.invalidateQueries({ queryKey: [UserRole.CUSTOMER, 'orders'] });
    },
  });
}

export function useCreateRazorpayOrderMutation() {
  return useMutation({
    mutationFn: (payload: RazorpayOrderPayload) => customerApi.createRazorpayOrder(payload),
  });
}

export function useVerifyRazorpayPaymentMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: VerifyRazorpayPaymentPayload) =>
      customerApi.verifyRazorpayPayment(payload),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({
        queryKey: customerQueryKeys.orderDetail(variables.orderId),
      });
      void queryClient.invalidateQueries({ queryKey: [UserRole.CUSTOMER, 'orders'] });
    },
  });
}

// ---------------------------------------------------------------------------
// Orders
// ---------------------------------------------------------------------------

export function useCustomerOrdersQuery(page = 1, limit = 20) {
  return useQuery({
    queryKey: customerQueryKeys.orders(page, limit),
    queryFn: () => customerApi.listOrders({ page, limit }),
  });
}

export function useOrderDetailQuery(orderId: string) {
  return useQuery({
    queryKey: customerQueryKeys.orderDetail(orderId),
    queryFn: () => customerApi.getOrderById(orderId),
    enabled: Boolean(orderId),
  });
}

export function useCancelOrderMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: CancelOrderPayload) => customerApi.cancelOrder(payload),
    onSuccess: (updatedOrder, variables) => {
      queryClient.setQueryData(
        customerQueryKeys.orderDetail(variables.orderId),
        updatedOrder,
      );
      void queryClient.invalidateQueries({
        queryKey: customerQueryKeys.orderDetail(variables.orderId),
      });
      void queryClient.invalidateQueries({ queryKey: [UserRole.CUSTOMER, 'orders'] });
    },
  });
}

// ---------------------------------------------------------------------------
// Ratings & Reviews
// ---------------------------------------------------------------------------

export function useOrderReviewQuery(orderId: string, enabled = true) {
  return useQuery({
    queryKey: customerQueryKeys.orderReview(orderId),
    queryFn: () => customerApi.getOrderReview(orderId),
    enabled: Boolean(orderId) && enabled,
  });
}

export function useSubmitOrderReviewMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: SubmitOrderReviewPayload) =>
      customerApi.submitOrderReview(payload),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({
        queryKey: customerQueryKeys.orderReview(variables.orderId),
      });
      void queryClient.invalidateQueries({
        queryKey: [UserRole.CUSTOMER, 'shop-reviews'],
      });
      void queryClient.invalidateQueries({
        queryKey: [UserRole.CUSTOMER, 'product-reviews'],
      });
      void queryClient.invalidateQueries({
        queryKey: [UserRole.CUSTOMER, 'home'],
      });
      void queryClient.invalidateQueries({
        queryKey: [UserRole.CUSTOMER, 'nearby-shops'],
      });
    },
  });
}

export function useShopReviewsQuery(
  shopId: string,
  page = 1,
  limit = 10,
  enabled = true,
) {
  return useQuery({
    queryKey: customerQueryKeys.shopReviews(shopId, page, limit),
    queryFn: () => customerApi.listShopReviews(shopId, { page, limit }),
    enabled: Boolean(shopId) && enabled,
  });
}

export function useProductReviewsQuery(
  shopProductId: string,
  page = 1,
  limit = 10,
  enabled = true,
) {
  return useQuery({
    queryKey: customerQueryKeys.productReviews(shopProductId, page, limit),
    queryFn: () => customerApi.listProductReviews(shopProductId, { page, limit }),
    enabled: Boolean(shopProductId) && enabled,
  });
}

export function useAvailableCouponsQuery(
  params?: { shopId?: string; subtotal?: number },
  enabled = true,
) {
  return useQuery({
    queryKey: [UserRole.CUSTOMER, 'available-coupons', params?.shopId ?? 'all', params?.subtotal ?? 0],
    queryFn: () => customerApi.getAvailableCoupons(params),
    enabled,
  });
}

export function useReorderMutation() {
  const queryClient = useQueryClient();
  const syncFromServer = useCustomerCartStore((state) => state.syncFromServer);

  return useMutation({
    mutationFn: ({ orderId, replaceExisting = true }: { orderId: string; replaceExisting?: boolean }) =>
      customerApi.reorderOrder(orderId, replaceExisting),
    onSuccess: async () => {
      try {
        const freshCart = await customerApi.getCart();
        syncFromServer(freshCart);
        queryClient.setQueryData(customerQueryKeys.cart(), freshCart);
      } catch {
        void queryClient.invalidateQueries({ queryKey: customerQueryKeys.cart() });
      }
    },
  });
}
