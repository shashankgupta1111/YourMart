import React, { ReactElement, ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios, { AxiosError, AxiosHeaders } from 'axios';
import { QueryClient } from '@tanstack/react-query';
import {
  DeliveryMode,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  UserRole,
} from '@yourmart/shared-types';
import {
  clearApiClientCache,
  getApiClientForAccount,
} from '../../src/services/apiClientFactory';
import { useSessionRegistryStore } from '../../src/stores/sessionRegistryStore';
import { useCustomerCartStore } from '../../src/stores/customer/cartStore';
import { useCustomerAddressStore } from '../../src/stores/customer/addressStore';
import {
  customerApi,
  CustomerHomeFeed,
  CustomerOrderDetail,
  extractCartShopConflict,
  ServerCartResponse,
} from '../../src/features/customer/api/customerApi';
import { HomeScreen } from '../../src/features/customer/screens/HomeScreen';
import { OrderTrackingScreen } from '../../src/features/customer/screens/OrderTrackingScreen';
import { CustomerNavigator } from '../../src/navigation/CustomerNavigator';
import * as customerQueries from '../../src/features/customer/hooks/useCustomerQueries';

interface ElementNode {
  type: unknown;
  props: {
    children?: ReactNode;
    testID?: string;
    onPress?: () => void;
    [key: string]: unknown;
  };
}

interface DispatcherLike {
  useState: <S>(initial: S | (() => S)) => [S, (next: S | ((prev: S) => S)) => void];
  useRef: <T>(initial: T) => { current: T };
  useEffect: (effect: () => void | (() => void), deps?: readonly unknown[]) => void;
  useLayoutEffect: (effect: () => void | (() => void), deps?: readonly unknown[]) => void;
  useMemo: <T>(factory: () => T, deps?: readonly unknown[]) => T;
  useCallback: <T extends (...args: never[]) => unknown>(
    cb: T,
    deps?: readonly unknown[],
  ) => T;
  useDebugValue: <T>(value: T) => void;
  useContext: <T>(ctx: React.Context<T>) => T;
  useSyncExternalStore: <T>(
    subscribe: (onStoreChange: () => void) => () => void,
    getSnapshot: () => T,
  ) => T;
}

function renderWithTestDispatcher(renderFn: () => ReactElement): ReactElement {
  const internals = (
    React as unknown as {
      __SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED: {
        ReactCurrentDispatcher: { current: DispatcherLike | null };
      };
    }
  ).__SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED;

  const previous = internals.ReactCurrentDispatcher.current;
  const mockDispatcher: DispatcherLike = {
    useState: <S,>(initial: S | (() => S)) => {
      const value =
        typeof initial === 'function' ? (initial as () => S)() : initial;
      return [value, jest.fn()];
    },
    useRef: <T,>(initial: T) => ({ current: initial }),
    useEffect: () => undefined,
    useLayoutEffect: () => undefined,
    useMemo: <T,>(factory: () => T) => factory(),
    useCallback: <T extends (...args: never[]) => unknown>(cb: T) => cb,
    useDebugValue: () => undefined,
    useContext: <T,>(ctx: React.Context<T>) =>
      (ctx as unknown as { _currentValue: T })._currentValue,
    useSyncExternalStore: <T,>(
      _subscribe: (onStoreChange: () => void) => () => void,
      getSnapshot: () => T,
    ) => getSnapshot(),
  };

  internals.ReactCurrentDispatcher.current = mockDispatcher;
  try {
    return renderFn();
  } finally {
    internals.ReactCurrentDispatcher.current = previous;
  }
}

function findElements(
  node: ReactNode,
  predicate: (el: ElementNode) => boolean,
): ElementNode[] {
  const matches: ElementNode[] = [];
  if (!node || typeof node !== 'object') {
    return matches;
  }
  if (Array.isArray(node)) {
    node.forEach((child) => {
      matches.push(...findElements(child, predicate));
    });
    return matches;
  }
  const element = node as ElementNode;
  if (predicate(element)) {
    matches.push(element);
  }
  if (element.props?.children) {
    matches.push(...findElements(element.props.children, predicate));
  }
  return matches;
}

const SAMPLE_ADDRESS = {
  id: 'addr-1',
  userId: 'cust-1',
  label: 'Home',
  street: '100 Feet Road, Indiranagar',
  city: 'Bengaluru',
  state: 'Karnataka',
  postalCode: '560038',
  latitude: 12.9716,
  longitude: 77.5946,
  isDefault: true,
};

const SAMPLE_HOME_FEED: CustomerHomeFeed = {
  categories: [
    { id: 'cat-1', name: 'Groceries', slug: 'groceries', isActive: true },
    { id: 'cat-2', name: 'Dairy & Milk', slug: 'dairy-milk', isActive: true },
  ],
  nearbyShops: [
    {
      id: 'shop-1',
      vendorId: 'vend-1',
      categoryId: 'cat-1',
      name: 'Fresh Greens Superstore',
      slug: 'fresh-greens-superstore',
      latitude: 12.972,
      longitude: 77.595,
      deliveryRadiusKm: 5,
      minOrderAmount: 150,
      isOpen: true,
      isVerified: true,
      distanceKm: 0.9,
      isDeliverable: true,
      category: { id: 'cat-1', name: 'Groceries', slug: 'groceries' },
    },
  ],
};

const SAMPLE_CART: ServerCartResponse = {
  cartId: 'cart-1',
  shop: {
    id: 'shop-1',
    name: 'Fresh Greens Superstore',
    isOpen: true,
    minOrderAmount: 150,
  },
  items: [
    {
      id: 'ci-1',
      shopProductId: 'sp-1',
      productName: 'Organic Whole Milk 1L',
      unitPrice: 75,
      quantity: 2,
      totalItemPrice: 150,
      inStock: true,
      availableStock: 10,
    },
  ],
  itemCount: 2,
  subtotal: 150,
};

describe('Phase 3 Customer Experience (YM-019, YM-020)', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    clearApiClientCache();
    useSessionRegistryStore.getState().resetForTests();
    useCustomerCartStore.getState().reset();
    useCustomerAddressStore.getState().reset();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('fetches Home discovery & PostGIS nearby shops and renders HomeScreen with live data', async () => {
    const client = getApiClientForAccount(UserRole.CUSTOMER);
    const getSpy = jest.spyOn(client, 'get').mockImplementation(async (url: string) => {
      if (url === '/customer/home') {
        return { success: true as const, data: SAMPLE_HOME_FEED };
      }
      if (url === '/customer/shops/nearby') {
        return { success: true as const, data: SAMPLE_HOME_FEED.nearbyShops };
      }
      return { success: true as const, data: [] };
    });

    const homeData = await customerApi.getHomeFeed({ lat: 12.9716, lng: 77.5946 });
    expect(homeData.categories).toHaveLength(2);
    expect(homeData.nearbyShops[0]?.name).toBe('Fresh Greens Superstore');

    const nearbyData = await customerApi.getNearbyShops({
      lat: 12.9716,
      lng: 77.5946,
      radiusKm: 5,
      search: 'Fresh',
    });
    expect(nearbyData).toHaveLength(1);
    expect(getSpy).toHaveBeenCalledWith('/customer/home', {
      params: { lat: 12.9716, lng: 77.5946 },
    });

    // Render HomeScreen with mocked query hooks and verify shop card renders
    useCustomerAddressStore.getState().setAddresses([SAMPLE_ADDRESS]);
    useCustomerCartStore.getState().syncFromServer(SAMPLE_CART);

    jest.spyOn(customerQueries, 'useCustomerAddressesQuery').mockReturnValue({
      data: [SAMPLE_ADDRESS],
      isLoading: false,
      error: null,
      refetch: jest.fn(),
    } as unknown as ReturnType<typeof customerQueries.useCustomerAddressesQuery>);

    jest.spyOn(customerQueries, 'useCartQuery').mockReturnValue({
      data: SAMPLE_CART,
      isLoading: false,
      error: null,
      refetch: jest.fn(),
    } as unknown as ReturnType<typeof customerQueries.useCartQuery>);

    jest.spyOn(customerQueries, 'useCustomerHomeQuery').mockReturnValue({
      data: SAMPLE_HOME_FEED,
      isLoading: false,
      error: null,
      refetch: jest.fn(),
    } as unknown as ReturnType<typeof customerQueries.useCustomerHomeQuery>);

    jest.spyOn(customerQueries, 'useNearbyShopsQuery').mockReturnValue({
      data: SAMPLE_HOME_FEED.nearbyShops,
      isLoading: false,
      error: null,
      refetch: jest.fn(),
    } as unknown as ReturnType<typeof customerQueries.useNearbyShopsQuery>);

    jest.spyOn(customerQueries, 'useCatalogueSearchQuery').mockReturnValue({
      data: [],
      isLoading: false,
      error: null,
      refetch: jest.fn(),
    } as unknown as ReturnType<typeof customerQueries.useCatalogueSearchQuery>);

    const navigateMock = jest.fn();
    const tree = renderWithTestDispatcher(
      () =>
        HomeScreen({
          navigation: { navigate: navigateMock } as unknown as Parameters<
            typeof HomeScreen
          >[0]['navigation'],
        }) as ReactElement,
    );

    const shopCards = findElements(
      tree,
      (el) => el.props?.testID === 'shop-card-shop-1',
    );
    expect(shopCards).toHaveLength(1);

    shopCards[0]?.props.onPress?.();
    expect(navigateMock).toHaveBeenCalledWith('ShopDetail', { shopId: 'shop-1' });
  });

  it('handles single-shop cart 409 conflict and syncs server cart on replaceExisting: true', async () => {
    const client = getApiClientForAccount(UserRole.CUSTOMER);
    useCustomerCartStore.getState().syncFromServer(SAMPLE_CART);

    const conflictResponse = {
      status: 409,
      statusText: 'Conflict',
      headers: {},
      config: { headers: new AxiosHeaders() },
      data: {
        success: false,
        error: {
          code: 'CART_DIFFERENT_SHOP_CONFLICT',
          message:
            'Your cart already contains items from "Fresh Greens Superstore". Clear it for "Dairy Express"?',
          existingShopName: 'Fresh Greens Superstore',
          newShopName: 'Dairy Express',
        },
      },
    };

    const conflictError = new AxiosError(
      'Request failed with status code 409',
      'ERR_BAD_REQUEST',
      { headers: new AxiosHeaders() },
      null,
      conflictResponse,
    );
    expect(axios.isAxiosError(conflictError)).toBe(true);

    const replacedCart: ServerCartResponse = {
      cartId: 'cart-2',
      shop: {
        id: 'shop-2',
        name: 'Dairy Express',
        isOpen: true,
        minOrderAmount: 99,
      },
      items: [
        {
          id: 'ci-99',
          shopProductId: 'sp-other-shop',
          productName: 'Farm Paneer 200g',
          unitPrice: 120,
          quantity: 1,
          totalItemPrice: 120,
          inStock: true,
          availableStock: 8,
        },
      ],
      itemCount: 1,
      subtotal: 120,
    };

    jest.spyOn(client, 'post').mockImplementation(async (_url, body) => {
      const payload = body as { replaceExisting?: boolean };
      if (!payload.replaceExisting) {
        throw conflictError;
      }
      return { success: true as const, data: replacedCart };
    });

    // Attempt adding from another shop without replaceExisting
    let caught: unknown;
    try {
      await customerApi.addCartItem({ shopProductId: 'sp-other-shop', quantity: 1 });
    } catch (err) {
      caught = err;
    }

    const parsedConflict = extractCartShopConflict(caught, 'sp-other-shop', 1);
    expect(parsedConflict).not.toBeNull();
    expect(parsedConflict?.code).toBe('CART_DIFFERENT_SHOP_CONFLICT');
    expect(parsedConflict?.existingShopName).toBe('Fresh Greens Superstore');
    expect(parsedConflict?.newShopName).toBe('Dairy Express');

    useCustomerCartStore.getState().setPendingConflict(parsedConflict);
    expect(useCustomerCartStore.getState().pendingConflict?.shopProductId).toBe(
      'sp-other-shop',
    );

    // User confirms replaceExisting: true
    const updatedCart = await customerApi.addCartItem({
      shopProductId: 'sp-other-shop',
      quantity: 1,
      replaceExisting: true,
    });
    useCustomerCartStore.getState().syncFromServer(updatedCart);

    const storeState = useCustomerCartStore.getState();
    expect(storeState.pendingConflict).toBeNull();
    expect(storeState.shop?.id).toBe('shop-2');
    expect(storeState.itemCount).toBe(1);
    expect(storeState.subtotal).toBe(120);
  });

  it('calculates checkout preview, creates order, initializes Razorpay order, and verifies payment', async () => {
    const client = getApiClientForAccount(UserRole.CUSTOMER);
    const postSpy = jest.spyOn(client, 'post').mockImplementation(async (url: string) => {
      if (url === '/checkout/preview') {
        return {
          success: true as const,
          data: {
            shopId: 'shop-1',
            shopName: 'Fresh Greens Superstore',
            addressId: 'addr-1',
            deliveryMode: DeliveryMode.YOURMART_MANAGED,
            distanceKm: 1.1,
            items: [
              {
                shopProductId: 'sp-1',
                productName: 'Organic Whole Milk 1L',
                unitPrice: 75,
                quantity: 2,
                totalPrice: 150,
              },
            ],
            subtotal: 150,
            deliveryFee: 25,
            packagingFee: 10,
            taxAmount: 7.5,
            discountAmount: 20,
            totalAmount: 172.5,
            totalPaise: 17250,
          },
        };
      }
      if (url === '/checkout/create-order') {
        return {
          success: true as const,
          data: {
            id: 'ord-1',
            orderNumber: 'YM-20261211-1001',
            userId: 'cust-1',
            shopId: 'shop-1',
            status: OrderStatus.PENDING,
            deliveryMode: DeliveryMode.YOURMART_MANAGED,
            subtotal: 150,
            deliveryFee: 25,
            packagingFee: 10,
            taxAmount: 7.5,
            discountAmount: 20,
            totalAmount: 172.5,
            paymentMethod: PaymentMethod.ONLINE_RAZORPAY,
            paymentStatus: PaymentStatus.PENDING,
            createdAt: '2026-12-11T12:00:00.000Z',
            items: [],
          },
        };
      }
      if (url === '/payments/razorpay/order') {
        return {
          success: true as const,
          data: {
            razorpayOrderId: 'order_rzp_123',
            amountPaise: 17250,
            amount: 172.5,
            currency: 'INR',
            keyId: 'rzp_test_key',
            orderNumber: 'YM-20261211-1001',
            orderId: 'ord-1',
          },
        };
      }
      if (url === '/payments/razorpay/verify') {
        return {
          success: true as const,
          data: {
            success: true,
            orderId: 'ord-1',
            paymentStatus: PaymentStatus.COMPLETED,
          },
        };
      }
      throw new Error(`Unexpected POST ${url}`);
    });

    const preview = await customerApi.previewCheckout({
      addressId: 'addr-1',
      couponCode: 'SAVE20',
    });
    expect(preview.totalAmount).toBe(172.5);
    expect(preview.totalPaise).toBe(17250);
    expect(preview.packagingFee).toBe(10);

    const createdOrder = await customerApi.createOrder({
      addressId: 'addr-1',
      paymentMethod: PaymentMethod.ONLINE_RAZORPAY,
      couponCode: 'SAVE20',
    });
    expect(createdOrder.id).toBe('ord-1');
    expect(createdOrder.status).toBe(OrderStatus.PENDING);

    const rzpOrder = await customerApi.createRazorpayOrder({ orderId: 'ord-1' });
    expect(rzpOrder.razorpayOrderId).toBe('order_rzp_123');
    expect(rzpOrder.amountPaise).toBe(17250);

    const verified = await customerApi.verifyRazorpayPayment({
      orderId: 'ord-1',
      razorpayOrderId: 'order_rzp_123',
      razorpayPaymentId: 'pay_rzp_456',
      razorpaySignature: 'sig_valid_hmac',
    });
    expect(verified.paymentStatus).toBe(PaymentStatus.COMPLETED);
    expect(postSpy).toHaveBeenCalledTimes(4);
  });

  it('cancels PENDING/ACCEPTED order and renders 6-digit handover OTP & cancel controls on OrderTrackingScreen', async () => {
    const client = getApiClientForAccount(UserRole.CUSTOMER);
    const pendingOrder: CustomerOrderDetail = {
      id: 'ord-cancel-1',
      orderNumber: 'YM-20261211-2020',
      userId: 'cust-1',
      shopId: 'shop-1',
      status: OrderStatus.PENDING,
      deliveryMode: DeliveryMode.YOURMART_MANAGED,
      subtotal: 150,
      deliveryFee: 20,
      taxAmount: 7.5,
      discountAmount: 0,
      totalAmount: 177.5,
      paymentMethod: PaymentMethod.CASH_ON_DELIVERY,
      paymentStatus: PaymentStatus.PENDING,
      deliveryOtp: '654321',
      createdAt: '2026-12-11T12:00:00.000Z',
      shop: { id: 'shop-1', name: 'Fresh Greens Superstore' },
      items: [
        {
          id: 'oi-1',
          shopProductId: 'sp-1',
          productName: 'Organic Whole Milk 1L',
          unitPrice: 75,
          quantity: 2,
          totalPrice: 150,
        },
      ],
    };

    jest.spyOn(client, 'post').mockResolvedValueOnce({
      success: true as const,
      data: {
        ...pendingOrder,
        status: OrderStatus.CANCELLED,
      },
    });

    // Render OrderTrackingScreen in PENDING state: OTP card and Cancel button must appear
    jest.spyOn(customerQueries, 'useOrderDetailQuery').mockReturnValue({
      data: pendingOrder,
      isLoading: false,
      error: null,
      refetch: jest.fn(),
    } as unknown as ReturnType<typeof customerQueries.useOrderDetailQuery>);

    jest.spyOn(customerQueries, 'useCancelOrderMutation').mockReturnValue({
      mutateAsync: jest.fn(),
      isPending: false,
    } as unknown as ReturnType<typeof customerQueries.useCancelOrderMutation>);

    const pendingTree = renderWithTestDispatcher(
      () =>
        OrderTrackingScreen({
          route: {
            key: 'OrderTracking',
            name: 'OrderTracking',
            params: { orderId: 'ord-cancel-1' },
          },
          navigation: { navigate: jest.fn() } as unknown as Parameters<
            typeof OrderTrackingScreen
          >[0]['navigation'],
        }) as ReactElement,
    );

    expect(
      findElements(pendingTree, (el) => el.props?.testID === 'tracking-otp-code'),
    ).toHaveLength(1);
    expect(
      findElements(pendingTree, (el) => el.props?.testID === 'tracking-cancel-button'),
    ).toHaveLength(1);

    // Execute cancel API call
    const cancelled = await customerApi.cancelOrder({
      orderId: 'ord-cancel-1',
      reason: 'Ordered by mistake',
    });
    expect(cancelled.status).toBe(OrderStatus.CANCELLED);

    // Render OrderTrackingScreen in DELIVERED state: Cancel button must NOT appear
    jest.spyOn(customerQueries, 'useOrderDetailQuery').mockReturnValue({
      data: { ...pendingOrder, status: OrderStatus.DELIVERED },
      isLoading: false,
      error: null,
      refetch: jest.fn(),
    } as unknown as ReturnType<typeof customerQueries.useOrderDetailQuery>);

    const deliveredTree = renderWithTestDispatcher(
      () =>
        OrderTrackingScreen({
          route: {
            key: 'OrderTracking',
            name: 'OrderTracking',
            params: { orderId: 'ord-cancel-1' },
          },
          navigation: { navigate: jest.fn() } as unknown as Parameters<
            typeof OrderTrackingScreen
          >[0]['navigation'],
        }) as ReactElement,
    );

    expect(
      findElements(deliveredTree, (el) => el.props?.testID === 'tracking-cancel-button'),
    ).toHaveLength(0);
  });

  it('resets cartStore and addressStore on CUSTOMER logout without disturbing VENDOR logout', async () => {
    await useSessionRegistryStore.getState().setSession({
      accountType: UserRole.CUSTOMER,
      accessToken: 'cust-token',
      refreshToken: 'cust-refresh',
      user: {
        id: 'cust-1',
        phone: '9876543210',
        role: UserRole.CUSTOMER,
        isActive: true,
        createdAt: '2026-12-11T00:00:00.000Z',
      },
      updatedAt: '2026-12-11T00:00:00.000Z',
    });

    await useSessionRegistryStore.getState().setSession({
      accountType: UserRole.VENDOR,
      accessToken: 'vend-token',
      refreshToken: 'vend-refresh',
      user: {
        id: 'vend-1',
        phone: '9876543210',
        role: UserRole.VENDOR,
        vendorId: 'vendor-1',
        isActive: true,
        createdAt: '2026-12-11T00:00:00.000Z',
      },
      updatedAt: '2026-12-11T00:00:00.000Z',
    });

    useCustomerCartStore.getState().syncFromServer(SAMPLE_CART);
    useCustomerAddressStore.getState().setAddresses([SAMPLE_ADDRESS]);
    expect(useCustomerCartStore.getState().itemCount).toBe(2);
    expect(useCustomerAddressStore.getState().selectedAddressId).toBe('addr-1');

    // Logging out VENDOR must NOT clear CUSTOMER cart or address stores
    await useSessionRegistryStore.getState().logout(UserRole.VENDOR);
    expect(useCustomerCartStore.getState().itemCount).toBe(2);
    expect(useCustomerAddressStore.getState().selectedAddressId).toBe('addr-1');

    // Logging out CUSTOMER MUST automatically reset cartStore & addressStore
    await useSessionRegistryStore.getState().logout(UserRole.CUSTOMER);
    expect(useCustomerCartStore.getState().cartId).toBeNull();
    expect(useCustomerCartStore.getState().items).toEqual([]);
    expect(useCustomerCartStore.getState().itemCount).toBe(0);
    expect(useCustomerCartStore.getState().subtotal).toBe(0);
    expect(useCustomerAddressStore.getState().addresses).toEqual([]);
    expect(useCustomerAddressStore.getState().selectedAddressId).toBeNull();

    // Sanity check CustomerNavigator & QueryClient instantiation
    const qc = new QueryClient();
    expect(qc).toBeDefined();
    expect(typeof CustomerNavigator).toBe('function');
  });
});
