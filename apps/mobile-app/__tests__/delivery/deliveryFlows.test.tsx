import React, { ReactElement, ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  DeliveryStatus,
  PaymentMethod,
  PaymentStatus,
  UserRole,
} from '@yourmart/shared-types';
import {
  clearApiClientCache,
  getApiClientForAccount,
} from '../../src/services/apiClientFactory';
import { useSessionRegistryStore } from '../../src/stores/sessionRegistryStore';
import { useDriverSessionStore } from '../../src/stores/delivery/driverSessionStore';
import {
  ActiveDelivery,
  AvailableDeliveryJob,
  deliveryApi,
  extractDeliveryErrorMessage,
  isDeliveryConflictError,
  validateHandoverOtp,
} from '../../src/features/delivery/api/deliveryApi';
import * as deliveryQueries from '../../src/features/delivery/hooks/useDeliveryQueries';
import { JobsFeedScreen } from '../../src/features/delivery/screens/JobsFeedScreen';
import { ActiveTripScreen } from '../../src/features/delivery/screens/ActiveTripScreen';
import { EarningsScreen } from '../../src/features/delivery/screens/EarningsScreen';
import { DriverProfileScreen } from '../../src/features/delivery/screens/DriverProfileScreen';
import { DeliveryNavigator } from '../../src/navigation/DeliveryNavigator';

interface ElementNode {
  type: unknown;
  props: {
    children?: ReactNode;
    testID?: string;
    onPress?: () => void | Promise<void>;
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

/**
 * Stateful hook harness allowing multi-step screen interactions (onChangeText, onPress,
 * re-renders) in Jest node environment without adding extra test-renderer dependencies.
 */
function createStatefulHarness(renderFn: () => ReactElement) {
  const states: unknown[] = [];
  const refs: Array<{ current: unknown }> = [];

  function render(): ReactElement {
    let stateIdx = 0;
    let refIdx = 0;

    const internals = (
      React as unknown as {
        __SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED: {
          ReactCurrentDispatcher: { current: DispatcherLike | null };
        };
      }
    ).__SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED;

    const previous = internals.ReactCurrentDispatcher.current;
    const dispatcher: DispatcherLike = {
      useState: <S,>(initial: S | (() => S)) => {
        const idx = stateIdx++;
        if (!(idx in states)) {
          states[idx] =
            typeof initial === 'function' ? (initial as () => S)() : initial;
        }
        const setState = (next: S | ((prev: S) => S)) => {
          states[idx] =
            typeof next === 'function'
              ? (next as (prev: S) => S)(states[idx] as S)
              : next;
        };
        return [states[idx] as S, setState];
      },
      useRef: <T,>(initial: T) => {
        const idx = refIdx++;
        if (!refs[idx]) {
          refs[idx] = { current: initial };
        }
        return refs[idx] as { current: T };
      },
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

    internals.ReactCurrentDispatcher.current = dispatcher;
    try {
      return renderFn();
    } finally {
      internals.ReactCurrentDispatcher.current = previous;
    }
  }

  return { render };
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

function flushMicrotasks(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve));
}

function collectText(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') {
    return String(node);
  }
  if (!node || typeof node !== 'object') {
    return '';
  }
  if (Array.isArray(node)) {
    return node.map(collectText).join(' ');
  }
  const el = node as ElementNode;
  return collectText(el.props?.children);
}

const SAMPLE_JOB: AvailableDeliveryJob = {
  deliveryId: 'del-101',
  orderId: 'ord-101',
  orderNumber: 'YM-2026-1001',
  orderStatus: 'READY_FOR_PICKUP',
  shop: {
    name: 'Indiranagar Fresh Mart',
    street: '100 Feet Road, Indiranagar',
    city: 'Bengaluru',
  },
  dropArea: 'Bengaluru, 560038',
  distanceToShopKm: 1.4,
  estimatedPayout: 49,
  itemCount: 3,
  createdAt: '2026-12-11T10:00:00.000Z',
};

const SAMPLE_COD_DELIVERY: ActiveDelivery = {
  id: 'del-101',
  orderId: 'ord-101',
  mode: 'YOURMART_MANAGED',
  status: DeliveryStatus.PICKED_UP,
  pickedUpAt: '2026-12-11T10:15:00.000Z',
  deliveredAt: null,
  createdAt: '2026-12-11T10:00:00.000Z',
  order: {
    id: 'ord-101',
    orderNumber: 'YM-2026-1001',
    status: 'OUT_FOR_DELIVERY',
    paymentMethod: PaymentMethod.CASH_ON_DELIVERY,
    paymentStatus: PaymentStatus.PENDING,
    totalAmount: 425.5,
    shop: {
      id: 'shop-1',
      name: 'Indiranagar Fresh Mart',
      street: '100 Feet Road, Indiranagar',
      city: 'Bengaluru',
      latitude: 12.9716,
      longitude: 77.5946,
    },
    address: {
      street: 'Flat 402, Palm Grove Apartments',
      landmark: 'Near CMH Road Metro',
      city: 'Bengaluru',
      postalCode: '560038',
    },
    items: [
      { id: 'item-1', productName: 'Organic Milk 1L', quantity: 2 },
      { id: 'item-2', productName: 'Brown Bread', quantity: 1 },
    ],
    user: {
      name: 'Ananya Rao',
      phone: '9876543210',
    },
  },
};

describe('Delivery Partner Store, API & Screen Flows', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    clearApiClientCache();
    useSessionRegistryStore.getState().resetForTests();
    useDriverSessionStore.getState().reset();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('resets driverSessionStore directly and automatically on DELIVERY_PARTNER logout without affecting CUSTOMER', async () => {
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
      accountType: UserRole.DELIVERY_PARTNER,
      accessToken: 'drv-token',
      refreshToken: 'drv-refresh',
      user: {
        id: 'drv-1',
        phone: '9876543210',
        role: UserRole.DELIVERY_PARTNER,
        partnerId: 'partner-1',
        isActive: true,
        createdAt: '2026-12-11T00:00:00.000Z',
      },
      updatedAt: '2026-12-11T00:00:00.000Z',
    });

    useDriverSessionStore.getState().setOnline(true);
    useDriverSessionStore.getState().setActiveDeliveryId('del-101');
    useDriverSessionStore.getState().setLastLocation({
      latitude: 12.9716,
      longitude: 77.5946,
      updatedAt: '2026-12-11T10:00:00.000Z',
    });

    // Logging out CUSTOMER must NOT reset driverSessionStore
    await useSessionRegistryStore.getState().logout(UserRole.CUSTOMER);
    expect(useDriverSessionStore.getState().isOnline).toBe(true);
    expect(useDriverSessionStore.getState().activeDeliveryId).toBe('del-101');

    // Logging out DELIVERY_PARTNER must automatically reset driverSessionStore
    await useSessionRegistryStore.getState().logout(UserRole.DELIVERY_PARTNER);
    expect(useDriverSessionStore.getState().isOnline).toBe(false);
    expect(useDriverSessionStore.getState().activeDeliveryId).toBeNull();
    expect(useDriverSessionStore.getState().lastLocation).toBeNull();

    // Direct reset() also clears state cleanly
    useDriverSessionStore.getState().setOnline(true);
    useDriverSessionStore.getState().setActiveDeliveryId('del-999');
    useDriverSessionStore.getState().reset();
    expect(useDriverSessionStore.getState().isOnline).toBe(false);
    expect(useDriverSessionStore.getState().activeDeliveryId).toBeNull();
  });

  it('toggles driver online availability with GPS coordinates via /delivery/availability', async () => {
    const client = getApiClientForAccount(UserRole.DELIVERY_PARTNER);
    const postSpy = jest.spyOn(client, 'post').mockResolvedValue({
      success: true as const,
      data: {
        id: 'partner-1',
        userId: 'drv-1',
        vehicleType: 'BIKE',
        isOnline: true,
        isVerified: true,
        currentLat: 12.9716,
        currentLng: 77.5946,
        lastLocationAt: '2026-12-11T10:05:00.000Z',
      },
    });

    const mutateAsync = jest.fn(async (payload) => {
      const res = await deliveryApi.updateAvailability(payload);
      useDriverSessionStore.getState().syncFromPartner(res);
      return res;
    });

    jest.spyOn(deliveryQueries, 'useUpdateAvailabilityMutation').mockReturnValue({
      mutateAsync,
      isPending: false,
    } as unknown as ReturnType<typeof deliveryQueries.useUpdateAvailabilityMutation>);
    jest.spyOn(deliveryQueries, 'useAcceptJobMutation').mockReturnValue({
      mutateAsync: jest.fn(),
      isPending: false,
    } as unknown as ReturnType<typeof deliveryQueries.useAcceptJobMutation>);
    jest.spyOn(deliveryQueries, 'useAvailableJobsQuery').mockReturnValue({
      data: [],
      isLoading: false,
      isError: false,
      isFetching: false,
      refetch: jest.fn(),
    } as unknown as ReturnType<typeof deliveryQueries.useAvailableJobsQuery>);
    jest.spyOn(deliveryQueries, 'usePendingOffersQuery').mockReturnValue({
      data: [],
      isLoading: false,
      isError: false,
      isFetching: false,
      refetch: jest.fn(),
    } as unknown as ReturnType<typeof deliveryQueries.usePendingOffersQuery>);
    jest.spyOn(deliveryQueries, 'useRejectJobMutation').mockReturnValue({
      mutateAsync: jest.fn(),
      isPending: false,
    } as unknown as ReturnType<typeof deliveryQueries.useRejectJobMutation>);

    const harness = createStatefulHarness(() =>
      JobsFeedScreen({
        navigation: { navigate: jest.fn() },
        route: { key: 'DeliveryJobsTab', name: 'DeliveryJobsTab' },
      } as unknown as Parameters<typeof JobsFeedScreen>[0]),
    );

    const tree = harness.render();
    const toggleBtn = findElements(
      tree,
      (el) => el.props?.testID === 'availability-toggle-button',
    )[0];
    expect(toggleBtn).toBeDefined();

    await toggleBtn?.props.onPress?.();
    await flushMicrotasks();

    expect(postSpy).toHaveBeenCalledWith('/delivery/availability', {
      isOnline: true,
      latitude: 12.9716,
      longitude: 77.5946,
    });
    expect(useDriverSessionStore.getState().isOnline).toBe(true);
    expect(useDriverSessionStore.getState().lastLocation?.latitude).toBe(12.9716);
  });

  it('handles atomic job claim and surfaces 409 conflict error banner when another driver claims first', async () => {
    useDriverSessionStore.getState().setOnline(true);

    const navigateMock = jest.fn();
    const conflictError = {
      isAxiosError: true,
      response: {
        status: 409,
        data: {
          success: false,
          error: {
            code: 'CONFLICT',
            message: 'This delivery job has already been claimed by another delivery partner.',
          },
        },
      },
    };

    expect(isDeliveryConflictError(conflictError)).toBe(true);
    expect(extractDeliveryErrorMessage(conflictError, 'fallback')).toContain(
      'already claimed',
    );

    const acceptMutate = jest
      .fn()
      .mockRejectedValueOnce(conflictError)
      .mockResolvedValueOnce(SAMPLE_COD_DELIVERY);

    jest.spyOn(deliveryQueries, 'useUpdateAvailabilityMutation').mockReturnValue({
      mutateAsync: jest.fn(),
      isPending: false,
    } as unknown as ReturnType<typeof deliveryQueries.useUpdateAvailabilityMutation>);
    jest.spyOn(deliveryQueries, 'useAcceptJobMutation').mockReturnValue({
      mutateAsync: acceptMutate,
      isPending: false,
    } as unknown as ReturnType<typeof deliveryQueries.useAcceptJobMutation>);
    jest.spyOn(deliveryQueries, 'useAvailableJobsQuery').mockReturnValue({
      data: [SAMPLE_JOB],
      isLoading: false,
      isError: false,
      isFetching: false,
      refetch: jest.fn(),
    } as unknown as ReturnType<typeof deliveryQueries.useAvailableJobsQuery>);
    jest.spyOn(deliveryQueries, 'usePendingOffersQuery').mockReturnValue({
      data: [],
      isLoading: false,
      isError: false,
      isFetching: false,
      refetch: jest.fn(),
    } as unknown as ReturnType<typeof deliveryQueries.usePendingOffersQuery>);
    jest.spyOn(deliveryQueries, 'useRejectJobMutation').mockReturnValue({
      mutateAsync: jest.fn(),
      isPending: false,
    } as unknown as ReturnType<typeof deliveryQueries.useRejectJobMutation>);

    const harness = createStatefulHarness(() =>
      JobsFeedScreen({
        navigation: { navigate: navigateMock },
        route: { key: 'DeliveryJobsTab', name: 'DeliveryJobsTab' },
      } as unknown as Parameters<typeof JobsFeedScreen>[0]),
    );

    // 1. First claim attempt receives 409 conflict
    let tree = harness.render();
    const acceptBtn = findElements(
      tree,
      (el) => el.props?.testID === `accept-job-button-${SAMPLE_JOB.deliveryId}`,
    )[0];
    expect(acceptBtn).toBeDefined();

    await acceptBtn?.props.onPress?.();
    await flushMicrotasks();
    tree = harness.render();

    const conflictBanner = findElements(
      tree,
      (el) => el.props?.testID === 'job-claim-conflict-banner',
    );
    expect(conflictBanner.length).toBe(1);
    expect(navigateMock).not.toHaveBeenCalled();

    // 2. Second claim attempt succeeds and routes to Active Trip tab
    const retryAcceptBtn = findElements(
      tree,
      (el) => el.props?.testID === `accept-job-button-${SAMPLE_JOB.deliveryId}`,
    )[0];
    await retryAcceptBtn?.props.onPress?.();
    await flushMicrotasks();

    expect(acceptMutate).toHaveBeenCalledWith(SAMPLE_JOB.deliveryId);
    expect(navigateMock).toHaveBeenCalledWith('DeliveryActiveTripTab');
  });

  it('rejects invalid 6-digit OTPs before network call and requires COD confirmation before completion', async () => {
    // Unit-level OTP validation
    expect(validateHandoverOtp('')).not.toBeNull();
    expect(validateHandoverOtp('12345')).not.toBeNull();
    expect(validateHandoverOtp('12ab56')).not.toBeNull();
    expect(validateHandoverOtp('482910')).toBeNull();

    const client = getApiClientForAccount(UserRole.DELIVERY_PARTNER);
    const postSpy = jest.spyOn(client, 'post').mockResolvedValue({
      success: true as const,
      data: {
        id: 'del-101',
        orderId: 'ord-101',
        status: DeliveryStatus.DELIVERED,
        deliveredAt: '2026-12-11T10:30:00.000Z',
      },
    });

    await expect(
      deliveryApi.markDelivered('del-101', { otp: '123' }),
    ).rejects.toThrow('6 numeric digits');
    expect(postSpy).not.toHaveBeenCalled();

    const navigateMock = jest.fn();
    const markDeliveredMutate = jest.fn(async (args: { deliveryId: string; otp: string }) => {
      const res = await deliveryApi.markDelivered(args.deliveryId, { otp: args.otp });
      useDriverSessionStore.getState().setActiveDeliveryId(null);
      return res;
    });

    useDriverSessionStore.getState().setActiveDeliveryId('del-101');

    jest.spyOn(deliveryQueries, 'useActiveDeliveryQuery').mockReturnValue({
      data: SAMPLE_COD_DELIVERY,
      isLoading: false,
      isError: false,
      refetch: jest.fn(),
    } as unknown as ReturnType<typeof deliveryQueries.useActiveDeliveryQuery>);
    jest.spyOn(deliveryQueries, 'useMarkPickedUpMutation').mockReturnValue({
      mutateAsync: jest.fn(),
      isPending: false,
    } as unknown as ReturnType<typeof deliveryQueries.useMarkPickedUpMutation>);
    jest.spyOn(deliveryQueries, 'useMarkDeliveredMutation').mockReturnValue({
      mutateAsync: markDeliveredMutate,
      isPending: false,
    } as unknown as ReturnType<typeof deliveryQueries.useMarkDeliveredMutation>);
    jest.spyOn(deliveryQueries, 'useRecordLocationMutation').mockReturnValue({
      mutateAsync: jest.fn(),
      isPending: false,
    } as unknown as ReturnType<typeof deliveryQueries.useRecordLocationMutation>);

    const harness = createStatefulHarness(() =>
      ActiveTripScreen({
        navigation: { navigate: navigateMock },
      }),
    );

    let tree = harness.render();

    // Post-claim customer PII + COD badge are rendered
    expect(
      findElements(tree, (el) => el.props?.testID === 'cod-collection-badge').length,
    ).toBe(1);
    expect(collectText(tree)).toContain('Ananya Rao');
    expect(collectText(tree)).toContain('9876543210');
    expect(collectText(tree)).toContain('Flat 402, Palm Grove Apartments');

    // Attempt with invalid 4-digit OTP -> rejected locally
    const otpInput = findElements(
      tree,
      (el) => el.props?.testID === 'handover-otp-input',
    )[0];
    otpInput?.props.onChangeText?.('1234');
    tree = harness.render();

    const completeBtn = findElements(
      tree,
      (el) => el.props?.testID === 'complete-delivery-button',
    )[0];
    await completeBtn?.props.onPress?.();
    await flushMicrotasks();
    tree = harness.render();

    expect(
      findElements(tree, (el) => el.props?.testID === 'handover-otp-error').length,
    ).toBe(1);
    expect(markDeliveredMutate).not.toHaveBeenCalled();

    // Enter valid 6-digit OTP without confirming COD cash collection -> blocked
    findElements(tree, (el) => el.props?.testID === 'handover-otp-input')[0]?.props.onChangeText?.(
      '482910',
    );
    tree = harness.render();
    await findElements(
      tree,
      (el) => el.props?.testID === 'complete-delivery-button',
    )[0]?.props.onPress?.();
    await flushMicrotasks();
    tree = harness.render();

    expect(collectText(tree)).toContain('Cash on Delivery collection');
    expect(markDeliveredMutate).not.toHaveBeenCalled();

    // Confirm COD cash collected and complete delivery
    findElements(
      tree,
      (el) => el.props?.testID === 'cod-confirm-checkbox',
    )[0]?.props.onPress?.();
    tree = harness.render();
    await findElements(
      tree,
      (el) => el.props?.testID === 'complete-delivery-button',
    )[0]?.props.onPress?.();
    await flushMicrotasks();

    expect(postSpy).toHaveBeenCalledWith('/delivery/jobs/del-101/delivered', {
      otp: '482910',
    });
    expect(useDriverSessionStore.getState().activeDeliveryId).toBeNull();
    expect(navigateMock).toHaveBeenCalledWith('DeliveryJobsTab');
  });

  it('gates unverified partners in DeliveryNavigator and renders Earnings & DriverProfile from live queries', () => {
    // 1. Unregistered partner -> Partner Onboarding gate
    jest.spyOn(deliveryQueries, 'useDeliveryPartnerBootstrapQuery').mockReturnValue({
      data: {
        user: {
          id: 'drv-1',
          phone: '9876543210',
          role: UserRole.DELIVERY_PARTNER,
          isActive: true,
          createdAt: '2026-12-11T00:00:00.000Z',
        },
        partner: null,
      },
      isLoading: false,
      isError: false,
      isFetching: false,
      refetch: jest.fn(),
    } as unknown as ReturnType<typeof deliveryQueries.useDeliveryPartnerBootstrapQuery>);

    const onboardingTree = createStatefulHarness(() => DeliveryNavigator()).render();
    const kycScreens = findElements(
      onboardingTree,
      (el) => el.props?.name === 'DeliveryKyc',
    );
    expect(kycScreens.length).toBe(1);

    // 2. EarningsScreen renders live API summary
    jest.spyOn(deliveryQueries, 'useDeliveryEarningsQuery').mockReturnValue({
      data: {
        partnerId: 'partner-1',
        totalTrips: 14,
        todayTrips: 3,
        totalEarnings: 560,
        todayEarnings: 120,
        recentTrips: [
          {
            id: 'del-501',
            orderId: 'ord-501',
            status: DeliveryStatus.DELIVERED,
            deliveredAt: '2026-12-11T09:00:00.000Z',
            createdAt: '2026-12-11T08:40:00.000Z',
          },
        ],
      },
      isLoading: false,
      isError: false,
      isFetching: false,
      refetch: jest.fn(),
    } as unknown as ReturnType<typeof deliveryQueries.useDeliveryEarningsQuery>);

    const earningsTree = createStatefulHarness(() => EarningsScreen()).render();
    expect(collectText(earningsTree)).toContain('₹120.00');
    expect(collectText(earningsTree)).toContain('₹560.00');
    expect(
      findElements(earningsTree, (el) => el.props?.testID === 'recent-trip-del-501').length,
    ).toBe(1);

    // 3. DriverProfileScreen renders verification status & isolated logout button
    const profileTree = createStatefulHarness(() => DriverProfileScreen()).render();
    expect(
      findElements(profileTree, (el) => el.props?.testID === 'driver-logout-button').length,
    ).toBe(1);
    expect(
      findElements(profileTree, (el) => el.props?.testID === 'driver-switch-workspace-button')
        .length,
    ).toBe(1);
  });
});
