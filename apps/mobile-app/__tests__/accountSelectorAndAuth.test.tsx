import React, { ReactElement, ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { UserRole } from '@yourmart/shared-types';
import {
  sanitizeIndianPhoneInput,
  validateIndianPhoneInput,
} from '@yourmart/shared-utils';
import { mobileAuthService } from '../src/services/authService';
import {
  clearApiClientCache,
  getApiClientForAccount,
} from '../src/services/apiClientFactory';
import { useSessionRegistryStore } from '../src/stores/sessionRegistryStore';
import {
  createLinkingConfig,
  parseYourMartDeepLink,
} from '../src/navigation/linking';
import { AccountSelectorScreen } from '../src/features/account-selector/AccountSelectorScreen';
import { PhoneEntryScreen } from '../src/features/authentication/PhoneEntryScreen';
import { OtpVerifyScreen } from '../src/features/authentication/OtpVerifyScreen';
import { EmptyState } from '../src/components/EmptyState';
import { ErrorState } from '../src/components/ErrorState';
import { LoadingState } from '../src/components/LoadingState';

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

describe('AccountSelector, Deep Linking & OTP Auth Service Flows', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    clearApiClientCache();
    useSessionRegistryStore.getState().resetForTests();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('validates sendOtp & verifyOtp against @yourmart/validation and signs into distinct slots', async () => {
    const customerClient = getApiClientForAccount(UserRole.CUSTOMER);
    const vendorClient = getApiClientForAccount(UserRole.VENDOR);

    const custPostSpy = jest.spyOn(customerClient, 'post').mockImplementation(
      async (url: string) => {
        if (url === '/auth/send-otp') {
          return {
            success: true as const,
            data: { cooldownSeconds: 60 },
          };
        }
        return {
          success: true as const,
          data: {
            accessToken: 'cust-jwt',
            refreshToken: 'cust-ref',
            accountType: UserRole.CUSTOMER,
            sessionId: 'cust-sess',
            user: {
              id: 'cust-1',
              phone: '9876543210',
              role: UserRole.CUSTOMER,
              accountType: UserRole.CUSTOMER,
              isActive: true,
              createdAt: '2026-12-11T00:00:00.000Z',
            },
          },
        };
      },
    );

    const vendPostSpy = jest.spyOn(vendorClient, 'post').mockImplementation(
      async (url: string) => {
        if (url === '/auth/send-otp') {
          return {
            success: true as const,
            data: { cooldownSeconds: 45 },
          };
        }
        return {
          success: true as const,
          data: {
            accessToken: 'vend-jwt',
            refreshToken: 'vend-ref',
            accountType: UserRole.VENDOR,
            sessionId: 'vend-sess',
            user: {
              id: 'vend-1',
              phone: '9876543210',
              role: UserRole.VENDOR,
              accountType: UserRole.VENDOR,
              vendorId: 'vendor-profile-1',
              isActive: true,
              createdAt: '2026-12-11T00:00:00.000Z',
            },
          },
        };
      },
    );

    // Invalid phone number rejected before HTTP call
    await expect(
      mobileAuthService.sendOtp({ phone: '12345', accountType: UserRole.CUSTOMER }),
    ).rejects.toBeDefined();

    // Send & verify OTP for CUSTOMER
    const otpRes = await mobileAuthService.sendOtp({
      phone: '9876543210',
      accountType: UserRole.CUSTOMER,
    });
    expect(otpRes.cooldownSeconds).toBe(60);

    const custSession = await mobileAuthService.verifyOtpAndSignIn({
      phone: '9876543210',
      otp: '123456',
      accountType: UserRole.CUSTOMER,
    });
    expect(custSession.user.id).toBe('cust-1');

    // Send & verify OTP for VENDOR with the same phone
    await mobileAuthService.sendOtp({
      phone: '9876543210',
      accountType: UserRole.VENDOR,
    });
    const vendSession = await mobileAuthService.verifyOtpAndSignIn({
      phone: '9876543210',
      otp: '654321',
      accountType: UserRole.VENDOR,
    });
    expect(vendSession.user.id).toBe('vend-1');
    expect(vendSession.user.vendorId).toBe('vendor-profile-1');

    expect(custPostSpy).toHaveBeenCalledTimes(2);
    expect(vendPostSpy).toHaveBeenCalledTimes(2);

    const state = useSessionRegistryStore.getState();
    expect(state.activeAccountType).toBe(UserRole.VENDOR);
    expect(state.sessions[UserRole.CUSTOMER]?.accessToken).toBe('cust-jwt');
    expect(state.sessions[UserRole.VENDOR]?.accessToken).toBe('vend-jwt');
  });

  it('parses yourmart:// deep links and generates workspace-scoped linking configs', () => {
    expect(parseYourMartDeepLink('yourmart://customer/orders/ord-123')).toEqual({
      targetAccountType: UserRole.CUSTOMER,
      routeName: 'OrderTracking',
      params: { orderId: 'ord-123' },
    });

    expect(parseYourMartDeepLink('yourmart://vendor/orders/ord-456')).toEqual({
      targetAccountType: UserRole.VENDOR,
      routeName: 'VendorOrderDetail',
      params: { orderId: 'ord-456' },
    });

    expect(parseYourMartDeepLink('yourmart://delivery/jobs/job-789')).toEqual({
      targetAccountType: UserRole.DELIVERY_PARTNER,
      routeName: 'DeliveryJobDetail',
      params: { jobId: 'job-789' },
    });

    expect(parseYourMartDeepLink('https://example.com/other')).toBeNull();

    const customerConfig = createLinkingConfig(UserRole.CUSTOMER);
    expect(customerConfig.prefixes).toContain('yourmart://');
    expect(createLinkingConfig(UserRole.VENDOR).prefixes).toContain('yourmart://');
    expect(createLinkingConfig(UserRole.DELIVERY_PARTNER).prefixes).toContain(
      'yourmart://',
    );
    expect(createLinkingConfig(null).prefixes).toContain('yourmart://');
  });

  it('renders AccountSelectorScreen with signed-in badges and routes unauthenticated roles to AuthNavigator', async () => {
    await useSessionRegistryStore.getState().setSession({
      accountType: UserRole.CUSTOMER,
      accessToken: 'tok-c',
      refreshToken: 'ref-c',
      user: {
        id: 'cust-1',
        phone: '9876543210',
        role: UserRole.CUSTOMER,
        isActive: true,
        createdAt: '2026-12-11T00:00:00.000Z',
      },
      updatedAt: '2026-12-11T00:00:00.000Z',
    });
    await useSessionRegistryStore.getState().openAccountSelector();

    const navigateMock = jest.fn();
    const fakeProps = {
      navigation: { navigate: navigateMock },
      route: { key: 'AccountSelector', name: 'AccountSelector' as const },
    };

    const tree = renderWithTestDispatcher(
      () =>
        AccountSelectorScreen(
          fakeProps as unknown as Parameters<typeof AccountSelectorScreen>[0],
        ) as ReactElement,
    );

    const customerBadge = findElements(
      tree,
      (el) => el.props?.testID === 'signed-in-badge-CUSTOMER',
    );
    const vendorCard = findElements(
      tree,
      (el) => el.props?.testID === 'workspace-card-VENDOR',
    );
    const deliveryCard = findElements(
      tree,
      (el) => el.props?.testID === 'workspace-card-DELIVERY_PARTNER',
    )[0];
    expect(customerBadge.length).toBe(1);
    expect(vendorCard.length).toBe(1);
    expect(deliveryCard).toBeDefined();

    // Tapping unauthenticated DELIVERY_PARTNER card navigates to Auth -> PhoneEntry
    const deliveryTouchable = findElements(
      deliveryCard as unknown as ReactNode,
      (el) => typeof el.props?.onPress === 'function',
    )[0];
    expect(deliveryTouchable).toBeDefined();
    await deliveryTouchable?.props.onPress?.();

    expect(navigateMock).toHaveBeenCalledWith('Auth', {
      screen: 'PhoneEntry',
      params: { accountType: UserRole.DELIVERY_PARTNER },
    });
  });

  it('renders PhoneEntryScreen and OtpVerifyScreen scoped to accountType', () => {
    const phoneTree = renderWithTestDispatcher(
      () =>
        PhoneEntryScreen({
          navigation: { navigate: jest.fn() },
          route: {
            key: 'PhoneEntry',
            name: 'PhoneEntry',
            params: { accountType: UserRole.DELIVERY_PARTNER },
          },
        } as unknown as Parameters<typeof PhoneEntryScreen>[0]) as ReactElement,
    );

    expect(
      findElements(phoneTree, (el) => el.props?.testID === 'phone-input').length,
    ).toBe(1);
    expect(
      findElements(phoneTree, (el) => el.props?.testID === 'phone-digit-counter').length,
    ).toBe(1);
    expect(
      findElements(phoneTree, (el) => el.props?.testID === 'send-otp-button').length,
    ).toBe(1);

    const otpTree = renderWithTestDispatcher(
      () =>
        OtpVerifyScreen({
          navigation: { navigate: jest.fn() },
          route: {
            key: 'OtpVerify',
            name: 'OtpVerify',
            params: {
              accountType: UserRole.DELIVERY_PARTNER,
              phone: '9876543210',
              cooldownSeconds: 60,
              devOtp: '123456',
            },
          },
        } as unknown as Parameters<typeof OtpVerifyScreen>[0]) as ReactElement,
    );

    expect(
      findElements(otpTree, (el) => el.props?.testID === 'otp-input').length,
    ).toBe(1);
    expect(
      findElements(otpTree, (el) => el.props?.testID === 'verify-otp-button').length,
    ).toBe(1);
    expect(
      findElements(otpTree, (el) => el.props?.testID === 'dev-otp-banner').length,
    ).toBe(1);
  });

  it('sanitizes and validates Indian phone numbers during entry and submission', () => {
    expect(sanitizeIndianPhoneInput('+91 98765-43210')).toBe('9876543210');
    expect(sanitizeIndianPhoneInput('09876543210')).toBe('9876543210');
    expect(sanitizeIndianPhoneInput('98765abc43210999')).toBe('9876543210');

    // Empty: silent while typing, error on submit
    expect(validateIndianPhoneInput('', { live: true })).toEqual({
      normalized: '',
      isValid: false,
      error: null,
    });
    expect(validateIndianPhoneInput('', { live: false }).error).toMatch(/10-digit/);

    // Invalid starting digit (0-5): immediate error even in live mode
    expect(validateIndianPhoneInput('5123', { live: true }).error).toMatch(/start with 6, 7, 8, or 9/);

    // Incomplete valid prefix: silent while typing, error on submit
    expect(validateIndianPhoneInput('98765', { live: true })).toEqual({
      normalized: '98765',
      isValid: false,
      error: null,
    });
    expect(validateIndianPhoneInput('98765', { live: false }).error).toMatch(/10 digits/);

    // Valid 10-digit Indian mobile number
    expect(validateIndianPhoneInput('+91 9876543210', { live: false })).toEqual({
      normalized: '9876543210',
      isValid: true,
      error: null,
    });
  });

  it('renders reusable LoadingState, ErrorState, and EmptyState components cleanly', () => {
    const loadingEl = LoadingState({ variant: 'skeleton', skeletonCount: 2 });
    const retryMock = jest.fn();
    const errorEl = ErrorState({ onRetry: retryMock, message: 'Network offline' });
    const actionMock = jest.fn();
    const emptyEl = EmptyState({
      title: 'No orders yet',
      description: 'Place an order to track it here',
      actionLabel: 'Browse Shops',
      onAction: actionMock,
    });

    expect(
      findElements(loadingEl, (el) => el.props?.testID === 'loading-state-skeleton').length,
    ).toBe(1);
    expect(
      findElements(errorEl, (el) => el.props?.testID === 'error-state').length,
    ).toBe(1);
    expect(
      findElements(emptyEl, (el) => el.props?.testID === 'empty-state').length,
    ).toBe(1);
  });
});
