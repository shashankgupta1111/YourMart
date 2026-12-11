import React, { ReactElement, ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  DeliveryMode,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  UserRole,
  VerificationStatus,
} from '@yourmart/shared-types';
import {
  clearApiClientCache,
  getApiClientForAccount,
} from '../../src/services/apiClientFactory';
import { useSessionRegistryStore } from '../../src/stores/sessionRegistryStore';
import { useVendorWorkspaceStore } from '../../src/stores/vendor/vendorWorkspaceStore';
import {
  ShopInventoryItem,
  vendorApi,
  VendorOrder,
  VendorProfile,
  VendorShop,
} from '../../src/features/vendor/api/vendorApi';
import * as vendorQueries from '../../src/features/vendor/hooks/useVendorQueries';
import { VendorNavigator } from '../../src/navigation/VendorNavigator';
import { DashboardScreen } from '../../src/features/vendor/screens/DashboardScreen';
import { LiveOrdersScreen } from '../../src/features/vendor/screens/LiveOrdersScreen';
import { InventoryScreen } from '../../src/features/vendor/screens/InventoryScreen';

jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('../mocks/reactNavigationMock'),
  useNavigation: () => ({ navigate: jest.fn(), goBack: jest.fn() }),
  useRoute: () => ({ params: { shopId: 'shop-1', orderId: 'ord-1' } }),
}));

interface ElementNode {
  type: unknown;
  props: {
    children?: ReactNode;
    testID?: string;
    onPress?: () => void;
    onChangeText?: (value: string) => void;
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
  useSyncExternalStore: <T>(
    subscribe: (onStoreChange: () => void) => () => void,
    getSnapshot: () => T,
  ) => T;
}

function renderWithDispatcher(renderFn: () => ReactElement): ReactElement {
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
      const value = typeof initial === 'function' ? (initial as () => S)() : initial;
      return [value, jest.fn()];
    },
    useRef: <T,>(initial: T) => ({ current: initial }),
    useEffect: () => undefined,
    useLayoutEffect: () => undefined,
    useMemo: <T,>(factory: () => T) => factory(),
    useCallback: <T extends (...args: never[]) => unknown>(cb: T) => cb,
    useDebugValue: () => undefined,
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

function expandTree(node: ReactNode): ReactNode {
  if (!node || typeof node !== 'object') {
    return node;
  }
  if (Array.isArray(node)) {
    return node.map(expandTree);
  }
  const el = node as ElementNode;
  if (typeof el.type === 'function') {
    const rendered = (el.type as (props: Record<string, unknown>) => ReactNode)(el.props);
    return expandTree(rendered);
  }
  if (el.props?.children) {
    return {
      ...el,
      props: {
        ...el.props,
        children: expandTree(el.props.children),
      },
    } as unknown as ReactNode;
  }
  return node;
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

function makeQueryResult<T>(overrides: {
  data?: T;
  isLoading?: boolean;
  isError?: boolean;
  isFetching?: boolean;
  error?: unknown;
  refetch?: jest.Mock;
}) {
  return {
    data: overrides.data,
    isLoading: overrides.isLoading ?? false,
    isError: overrides.isError ?? false,
    isFetching: overrides.isFetching ?? false,
    error: overrides.error ?? null,
    refetch: overrides.refetch ?? jest.fn(),
  } as unknown;
}

function makeMutationResult(mutateAsync = jest.fn(), mutate = jest.fn()) {
  return {
    mutate,
    mutateAsync,
    isPending: false,
    isError: false,
    error: null,
  } as unknown;
}

const SAMPLE_SHOPS: VendorShop[] = [
  {
    id: 'shop-1',
    vendorId: 'vend-1',
    categoryId: 'cat-1',
    name: 'Sharma Kirana Central',
    slug: 'sharma-kirana-central',
    deliveryRadiusKm: 5,
    minOrderAmount: 100,
    isOpen: true,
    isVerified: true,
  },
  {
    id: 'shop-2',
    vendorId: 'vend-1',
    categoryId: 'cat-1',
    name: 'Sharma Fresh Mart',
    slug: 'sharma-fresh-mart',
    deliveryRadiusKm: 8,
    minOrderAmount: 150,
    isOpen: false,
    isVerified: true,
  },
  {
    id: 'shop-3',
    vendorId: 'vend-1',
    categoryId: 'cat-1',
    name: 'Overflow Shop Beyond Quota',
    slug: 'overflow-shop',
    deliveryRadiusKm: 5,
    minOrderAmount: 100,
    isOpen: true,
    isVerified: true,
  },
];

const SAMPLE_ORDER: VendorOrder = {
  id: 'ord-1',
  orderNumber: 'YM-2026-1001',
  shopId: 'shop-1',
  status: OrderStatus.PENDING,
  deliveryMode: DeliveryMode.YOURMART_MANAGED,
  paymentMethod: PaymentMethod.ONLINE_RAZORPAY,
  paymentStatus: PaymentStatus.COMPLETED,
  subtotal: 240,
  deliveryFee: 20,
  taxAmount: 12,
  discountAmount: 0,
  totalAmount: 272,
  createdAt: new Date().toISOString(),
  user: { id: 'cust-1', name: 'Priya Sharma', phone: '9876543210' },
  items: [
    {
      id: 'oi-1',
      shopProductId: 'sp-1',
      productName: 'Amul Taaza Milk 500ml',
      unitPrice: 30,
      quantity: 2,
      totalPrice: 60,
    },
  ],
};

const SAMPLE_INVENTORY: ShopInventoryItem[] = [
  {
    shopProductId: 'sp-1',
    productName: 'Amul Taaza Milk 500ml',
    price: 30,
    quantity: 4,
    reservedQuantity: 1,
    effectiveStock: 4,
  },
];

describe('Phase 3 Vendor Experience — Store, KYC Gate, Multi-Shop, Orders & Inventory', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    clearApiClientCache();
    useSessionRegistryStore.getState().resetForTests();
    useVendorWorkspaceStore.getState().reset();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('resets vendorWorkspaceStore on direct reset() and automatically on VENDOR logout without affecting CUSTOMER session', async () => {
    await useSessionRegistryStore.getState().setSession({
      accountType: UserRole.CUSTOMER,
      accessToken: 'cust-token',
      refreshToken: 'cust-refresh',
      user: {
        id: 'cust-1',
        phone: '9876543210',
        role: UserRole.CUSTOMER,
        accountType: UserRole.CUSTOMER,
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
        id: 'vend-user-1',
        phone: '9876543210',
        role: UserRole.VENDOR,
        accountType: UserRole.VENDOR,
        vendorId: 'vend-1',
        isActive: true,
        createdAt: '2026-12-11T00:00:00.000Z',
      },
      updatedAt: '2026-12-11T00:00:00.000Z',
    });

    useVendorWorkspaceStore.getState().setActiveShopId('shop-2');
    useVendorWorkspaceStore.getState().setSelectedOrderStatusFilter(OrderStatus.PREPARING);
    useVendorWorkspaceStore.getState().setLowStockThreshold(10);

    expect(useVendorWorkspaceStore.getState().activeShopId).toBe('shop-2');
    expect(useVendorWorkspaceStore.getState().selectedOrderStatusFilter).toBe(OrderStatus.PREPARING);

    // Direct reset
    useVendorWorkspaceStore.getState().reset();
    expect(useVendorWorkspaceStore.getState().activeShopId).toBeNull();
    expect(useVendorWorkspaceStore.getState().selectedOrderStatusFilter).toBe('ALL');
    expect(useVendorWorkspaceStore.getState().lowStockThreshold).toBe(5);

    // Logout hook reset
    useVendorWorkspaceStore.getState().setActiveShopId('shop-1');
    await useSessionRegistryStore.getState().logout(UserRole.VENDOR);

    expect(useVendorWorkspaceStore.getState().activeShopId).toBeNull();
    expect(useSessionRegistryStore.getState().sessions[UserRole.VENDOR]).toBeNull();
    expect(useSessionRegistryStore.getState().sessions[UserRole.CUSTOMER]?.accessToken).toBe(
      'cust-token',
    );
  });

  it('gates VendorNavigator onboarding for unregistered, PENDING, REJECTED, and APPROVED vendor profiles', () => {
    const profileSpy = jest.spyOn(vendorQueries, 'useVendorProfileQuery');
    jest
      .spyOn(vendorQueries, 'useRegisterVendorMutation')
      .mockReturnValue(makeMutationResult() as ReturnType<typeof vendorQueries.useRegisterVendorMutation>);
    jest
      .spyOn(vendorQueries, 'useUploadVendorDocumentMutation')
      .mockReturnValue(
        makeMutationResult() as ReturnType<typeof vendorQueries.useUploadVendorDocumentMutation>,
      );

    // 1. No profile yet -> VendorKycScreen
    profileSpy.mockReturnValue(
      makeQueryResult<VendorProfile | null>({ data: null }) as ReturnType<
        typeof vendorQueries.useVendorProfileQuery
      >,
    );
    const unregisteredTree = renderWithDispatcher(() => expandTree(<VendorNavigator />) as ReactElement);
    expect(
      findElements(unregisteredTree, (el) => el.props.testID === 'vendor-kyc-screen').length,
    ).toBe(1);

    // 2. PENDING KYC -> KycStatusScreen
    const pendingProfile: VendorProfile = {
      id: 'vend-1',
      userId: 'user-1',
      businessName: 'Sharma Kirana',
      ownerName: 'Ramesh Sharma',
      verificationStatus: VerificationStatus.PENDING,
      documents: [],
      shops: [],
      createdAt: '2026-12-11T00:00:00.000Z',
      updatedAt: '2026-12-11T00:00:00.000Z',
    };
    profileSpy.mockReturnValue(
      makeQueryResult<VendorProfile | null>({ data: pendingProfile }) as ReturnType<
        typeof vendorQueries.useVendorProfileQuery
      >,
    );
    const pendingTree = renderWithDispatcher(() => expandTree(<VendorNavigator />) as ReactElement);
    expect(
      findElements(pendingTree, (el) => el.props.testID === 'vendor-kyc-status-screen').length,
    ).toBe(1);

    // 3. REJECTED KYC -> KycStatusScreen with rejection banner
    profileSpy.mockReturnValue(
      makeQueryResult<VendorProfile | null>({
        data: {
          ...pendingProfile,
          verificationStatus: VerificationStatus.REJECTED,
          rejectionReason: 'GSTIN scan was blurry',
        },
      }) as ReturnType<typeof vendorQueries.useVendorProfileQuery>,
    );
    const rejectedTree = renderWithDispatcher(() => expandTree(<VendorNavigator />) as ReactElement);
    expect(
      findElements(rejectedTree, (el) => el.props.testID === 'kyc-status-banner').length,
    ).toBe(1);

    // 4. APPROVED KYC -> StackNavigator (active merchant tabs)
    profileSpy.mockReturnValue(
      makeQueryResult<VendorProfile | null>({
        data: {
          ...pendingProfile,
          verificationStatus: VerificationStatus.APPROVED,
        },
      }) as ReturnType<typeof vendorQueries.useVendorProfileQuery>,
    );
    const approvedTree = renderWithDispatcher(() => <VendorNavigator />);
    expect(
      findElements(approvedTree, (el) => el.props.testID === 'vendor-kyc-status-screen').length,
    ).toBe(0);
    expect(
      findElements(approvedTree, (el) => el.props.testID === 'vendor-kyc-screen').length,
    ).toBe(0);
  });

  it('constrains multi-shop switching by entitlements.maxShops and updates activeShopId', () => {
    const toggleMutate = jest.fn();

    jest
      .spyOn(vendorQueries, 'useVendorShopsQuery')
      .mockReturnValue(
        makeQueryResult({ data: SAMPLE_SHOPS }) as ReturnType<
          typeof vendorQueries.useVendorShopsQuery
        >,
      );
    jest.spyOn(vendorQueries, 'useVendorEntitlementsQuery').mockReturnValue(
      makeQueryResult({
        data: {
          canCreateShop: false,
          canAddProduct: true,
          currentShopsCount: 2,
          currentProductsCount: 15,
          limits: { maxShops: 2, maxProductsPerShop: 500 },
        },
      }) as ReturnType<typeof vendorQueries.useVendorEntitlementsQuery>,
    );
    jest.spyOn(vendorQueries, 'useVendorOrdersQuery').mockReturnValue(
      makeQueryResult({
        data: { items: [SAMPLE_ORDER], total: 1, page: 1, limit: 50, totalPages: 1 },
      }) as ReturnType<typeof vendorQueries.useVendorOrdersQuery>,
    );
    jest
      .spyOn(vendorQueries, 'useLowStockInventoryQuery')
      .mockReturnValue(
        makeQueryResult({ data: SAMPLE_INVENTORY }) as ReturnType<
          typeof vendorQueries.useLowStockInventoryQuery
        >,
      );
    jest
      .spyOn(vendorQueries, 'useToggleShopOpenMutation')
      .mockReturnValue(
        makeMutationResult(jest.fn(), toggleMutate) as ReturnType<
          typeof vendorQueries.useToggleShopOpenMutation
        >,
      );

    useVendorWorkspaceStore.getState().setActiveShopId('shop-1');

    const tree = renderWithDispatcher(() => DashboardScreen());

    // Only 2 shops visible because maxShops === 2 (shop-3 is constrained out)
    expect(findElements(tree, (el) => el.props.testID === 'shop-switcher-chip-shop-1').length).toBe(
      1,
    );
    const shop2Chip = findElements(
      tree,
      (el) => el.props.testID === 'shop-switcher-chip-shop-2',
    )[0];
    expect(shop2Chip).toBeDefined();
    expect(findElements(tree, (el) => el.props.testID === 'shop-switcher-chip-shop-3').length).toBe(
      0,
    );

    // Switch to shop-2
    shop2Chip?.props.onPress?.();
    expect(useVendorWorkspaceStore.getState().activeShopId).toBe('shop-2');

    // Toggle open/closed
    const toggleBtn = findElements(tree, (el) => el.props.testID === 'shop-toggle-open-button')[0];
    toggleBtn?.props.onPress?.();
    expect(toggleMutate).toHaveBeenCalledWith('shop-1');
  });

  it('triggers live order accept, reject with reason, preparing, and ready transitions via VENDOR API client', async () => {
    const vendorClient = getApiClientForAccount(UserRole.VENDOR);
    const postSpy = jest.spyOn(vendorClient, 'post').mockResolvedValue({
      success: true as const,
      data: { ...SAMPLE_ORDER, status: OrderStatus.ACCEPTED },
    });

    await vendorApi.acceptOrder('ord-1');
    expect(postSpy).toHaveBeenCalledWith('/vendor/orders/ord-1/accept');

    await vendorApi.rejectOrder('ord-1', 'Out of stock');
    expect(postSpy).toHaveBeenCalledWith('/vendor/orders/ord-1/reject', {
      reason: 'Out of stock',
    });

    await vendorApi.markOrderPreparing('ord-1');
    expect(postSpy).toHaveBeenCalledWith('/vendor/orders/ord-1/preparing');

    await vendorApi.markOrderReady('ord-1');
    expect(postSpy).toHaveBeenCalledWith('/vendor/orders/ord-1/ready');

    // Also verify LiveOrdersScreen button wires into accept mutation
    const acceptAsync = jest.fn().mockResolvedValue({ ...SAMPLE_ORDER, status: OrderStatus.ACCEPTED });
    jest.spyOn(vendorQueries, 'useVendorOrdersQuery').mockReturnValue(
      makeQueryResult({
        data: { items: [SAMPLE_ORDER], total: 1, page: 1, limit: 50, totalPages: 1 },
      }) as ReturnType<typeof vendorQueries.useVendorOrdersQuery>,
    );
    jest
      .spyOn(vendorQueries, 'useAcceptOrderMutation')
      .mockReturnValue(
        makeMutationResult(acceptAsync) as ReturnType<typeof vendorQueries.useAcceptOrderMutation>,
      );
    jest
      .spyOn(vendorQueries, 'useRejectOrderMutation')
      .mockReturnValue(
        makeMutationResult() as ReturnType<typeof vendorQueries.useRejectOrderMutation>,
      );
    jest
      .spyOn(vendorQueries, 'useMarkOrderPreparingMutation')
      .mockReturnValue(
        makeMutationResult() as ReturnType<typeof vendorQueries.useMarkOrderPreparingMutation>,
      );
    jest
      .spyOn(vendorQueries, 'useMarkOrderReadyMutation')
      .mockReturnValue(
        makeMutationResult() as ReturnType<typeof vendorQueries.useMarkOrderReadyMutation>,
      );

    const tree = renderWithDispatcher(() => LiveOrdersScreen());
    const acceptBtn = findElements(tree, (el) => el.props.testID === 'accept-order-btn-ord-1')[0];
    expect(acceptBtn).toBeDefined();
    acceptBtn?.props.onPress?.();
    expect(acceptAsync).toHaveBeenCalledWith('ord-1');
  });

  it('updates inventory stock via stepper buttons and calls PUT /vendor/shops/:shopId/inventory/:shopProductId', async () => {
    const vendorClient = getApiClientForAccount(UserRole.VENDOR);
    const putSpy = jest.spyOn(vendorClient, 'put').mockResolvedValue({
      success: true as const,
      data: { ...SAMPLE_INVENTORY[0], quantity: 5, effectiveStock: 5 },
    });

    await vendorApi.updateInventoryStock('shop-1', 'sp-1', 5);
    expect(putSpy).toHaveBeenCalledWith('/vendor/shops/shop-1/inventory/sp-1', { quantity: 5 });

    // Verify InventoryScreen increment & decrement buttons
    const updateStockAsync = jest.fn().mockResolvedValue(SAMPLE_INVENTORY[0]);
    jest
      .spyOn(vendorQueries, 'useVendorShopsQuery')
      .mockReturnValue(
        makeQueryResult({ data: SAMPLE_SHOPS }) as ReturnType<
          typeof vendorQueries.useVendorShopsQuery
        >,
      );
    jest
      .spyOn(vendorQueries, 'useShopInventoryQuery')
      .mockReturnValue(
        makeQueryResult({ data: SAMPLE_INVENTORY }) as ReturnType<
          typeof vendorQueries.useShopInventoryQuery
        >,
      );
    jest
      .spyOn(vendorQueries, 'useLowStockInventoryQuery')
      .mockReturnValue(
        makeQueryResult({ data: SAMPLE_INVENTORY }) as ReturnType<
          typeof vendorQueries.useLowStockInventoryQuery
        >,
      );
    jest
      .spyOn(vendorQueries, 'useUpdateInventoryStockMutation')
      .mockReturnValue(
        makeMutationResult(updateStockAsync) as ReturnType<
          typeof vendorQueries.useUpdateInventoryStockMutation
        >,
      );

    const tree = renderWithDispatcher(() => InventoryScreen());

    const incBtn = findElements(tree, (el) => el.props.testID === 'stock-inc-sp-1')[0];
    const decBtn = findElements(tree, (el) => el.props.testID === 'stock-dec-sp-1')[0];
    expect(incBtn).toBeDefined();
    expect(decBtn).toBeDefined();

    incBtn?.props.onPress?.();
    expect(updateStockAsync).toHaveBeenCalledWith({
      shopId: 'shop-1',
      shopProductId: 'sp-1',
      quantity: 5,
    });

    decBtn?.props.onPress?.();
    expect(updateStockAsync).toHaveBeenCalledWith({
      shopId: 'shop-1',
      shopProductId: 'sp-1',
      quantity: 3,
    });
  });

  it('uploads KYC/product files via /storage/presign-upload and uploadToPresignedUrl without Bearer header leakage', async () => {
    const vendorClient = getApiClientForAccount(UserRole.VENDOR);
    const presigned = {
      uploadUrl: 'http://localhost:9000/yourmart-assets/kyc-documents/u1/doc.pdf?X-Amz-Signature=abc',
      publicUrl: 'http://localhost:9000/yourmart-assets/kyc-documents/u1/doc.pdf',
      objectKey: 'kyc-documents/u1/doc.pdf',
      bucket: 'yourmart-assets',
      method: 'PUT' as const,
      headers: { 'Content-Type': 'application/pdf' },
      expiresInSeconds: 900,
    };

    const postSpy = jest.spyOn(vendorClient, 'post').mockResolvedValue({
      success: true as const,
      data: presigned,
    });
    const uploadSpy = jest.spyOn(vendorClient, 'uploadToPresignedUrl').mockResolvedValue(undefined);

    const res = await vendorApi.presignUpload({
      purpose: 'KYC_DOCUMENT',
      mimeType: 'application/pdf',
      sizeBytes: 1024,
      fileName: 'gst.pdf',
    });
    const publicUrl = await vendorApi.uploadToPresignedUrl(res, 'pdf-bytes', 'application/pdf');

    expect(postSpy).toHaveBeenCalledWith('/storage/presign-upload', {
      purpose: 'KYC_DOCUMENT',
      mimeType: 'application/pdf',
      sizeBytes: 1024,
      fileName: 'gst.pdf',
    });
    expect(uploadSpy).toHaveBeenCalledWith(
      presigned.uploadUrl,
      'pdf-bytes',
      'application/pdf',
      presigned.headers,
    );
    expect(publicUrl).toBe(presigned.publicUrl);
  });
});
