import { NativeModules } from 'react-native';

export interface RazorpayPrefillOptions {
  name?: string;
  email?: string;
  contact?: string;
}

export interface RazorpayCheckoutOptions {
  key: string;
  amount: number;
  currency: string;
  order_id: string;
  name: string;
  description?: string;
  prefill?: RazorpayPrefillOptions;
  theme?: {
    color?: string;
  };
  notes?: Record<string, string>;
}

export interface RazorpayCheckoutResult {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
}

export interface NativeRazorpayBridge {
  open: (options: RazorpayCheckoutOptions) => Promise<RazorpayCheckoutResult>;
}

export type RazorpayErrorCode =
  | 'PAYMENT_CANCELLED'
  | 'NATIVE_BRIDGE_UNAVAILABLE'
  | 'PAYMENT_FAILED'
  | 'INVALID_OPTIONS'
  | 'INVALID_RESPONSE';

export class RazorpayCheckoutError extends Error {
  readonly code: RazorpayErrorCode;
  readonly cancelled: boolean;
  readonly retryable: boolean;
  readonly nativeCode?: number | string;
  readonly description?: string;

  constructor(params: {
    code: RazorpayErrorCode;
    message: string;
    cancelled: boolean;
    retryable: boolean;
    nativeCode?: number | string;
    description?: string;
  }) {
    super(params.message);
    this.name = 'RazorpayCheckoutError';
    this.code = params.code;
    this.cancelled = params.cancelled;
    this.retryable = params.retryable;
    this.nativeCode = params.nativeCode;
    this.description = params.description;
  }
}

export function isRazorpayCheckoutError(error: unknown): error is RazorpayCheckoutError {
  return error instanceof RazorpayCheckoutError;
}

export function isRazorpayCancelledError(error: unknown): boolean {
  return error instanceof RazorpayCheckoutError && error.cancelled;
}

export function getNativeRazorpayBridge(): NativeRazorpayBridge | null {
  const modules = (NativeModules ?? {}) as Record<string, unknown>;
  const candidate = modules.RNRazorpayCheckout as Partial<NativeRazorpayBridge> | undefined;
  if (candidate && typeof candidate.open === 'function') {
    return candidate as NativeRazorpayBridge;
  }
  return null;
}

export function isRazorpayBridgeAvailable(): boolean {
  return getNativeRazorpayBridge() !== null;
}

interface RawRazorpayErrorShape {
  code?: number | string;
  description?: string;
  message?: string;
  error?: {
    code?: string;
    description?: string;
    reason?: string;
  };
}

export function normalizeRazorpayError(error: unknown): RazorpayCheckoutError {
  if (error instanceof RazorpayCheckoutError) {
    return error;
  }

  const raw: RawRazorpayErrorShape =
    typeof error === 'object' && error !== null ? (error as RawRazorpayErrorShape) : {};
  const rawCode = raw.code ?? raw.error?.code;
  const rawDescription =
    raw.description ??
    raw.error?.description ??
    raw.message ??
    (error instanceof Error ? error.message : '');

  const normalizedDesc = rawDescription.toLowerCase();
  const isCancelled =
    rawCode === 0 ||
    rawCode === '0' ||
    rawCode === 'PAYMENT_CANCELLED' ||
    raw.error?.reason === 'payment_cancelled' ||
    normalizedDesc.includes('cancel') ||
    normalizedDesc.includes('user pressed back');

  if (isCancelled) {
    return new RazorpayCheckoutError({
      code: 'PAYMENT_CANCELLED',
      message: 'Payment was cancelled before completion. You can retry anytime.',
      cancelled: true,
      retryable: true,
      nativeCode: rawCode,
      description: rawDescription || undefined,
    });
  }

  return new RazorpayCheckoutError({
    code: 'PAYMENT_FAILED',
    message:
      rawDescription && rawDescription.trim().length > 0
        ? rawDescription
        : 'Razorpay checkout failed. Please retry payment.',
    cancelled: false,
    retryable: true,
    nativeCode: rawCode,
    description: rawDescription || undefined,
  });
}

function validateCheckoutOptions(options: RazorpayCheckoutOptions): void {
  if (!options.key?.trim()) {
    throw new RazorpayCheckoutError({
      code: 'INVALID_OPTIONS',
      message: 'Razorpay key ID is missing.',
      cancelled: false,
      retryable: false,
    });
  }
  if (!options.order_id?.trim()) {
    throw new RazorpayCheckoutError({
      code: 'INVALID_OPTIONS',
      message: 'Razorpay order ID is missing.',
      cancelled: false,
      retryable: false,
    });
  }
  if (!Number.isFinite(options.amount) || options.amount <= 0) {
    throw new RazorpayCheckoutError({
      code: 'INVALID_OPTIONS',
      message: 'Razorpay payment amount must be greater than zero paise.',
      cancelled: false,
      retryable: false,
    });
  }
}

export async function openRazorpayCheckout(
  options: RazorpayCheckoutOptions,
  bridgeOverride?: NativeRazorpayBridge | null,
): Promise<RazorpayCheckoutResult> {
  validateCheckoutOptions(options);

  const bridge = bridgeOverride !== undefined ? bridgeOverride : getNativeRazorpayBridge();
  if (!bridge) {
    throw new RazorpayCheckoutError({
      code: 'NATIVE_BRIDGE_UNAVAILABLE',
      message: 'Native Razorpay checkout bridge is unavailable on this build.',
      cancelled: false,
      retryable: true,
    });
  }

  let rawResult: RazorpayCheckoutResult;
  try {
    rawResult = await bridge.open({
      ...options,
      currency: options.currency || 'INR',
      amount: Math.round(options.amount),
    });
  } catch (error: unknown) {
    throw normalizeRazorpayError(error);
  }

  if (
    !rawResult?.razorpay_payment_id?.trim() ||
    !rawResult?.razorpay_order_id?.trim() ||
    !rawResult?.razorpay_signature?.trim()
  ) {
    throw new RazorpayCheckoutError({
      code: 'INVALID_RESPONSE',
      message: 'Razorpay returned an incomplete payment confirmation.',
      cancelled: false,
      retryable: true,
    });
  }

  return {
    razorpay_payment_id: rawResult.razorpay_payment_id.trim(),
    razorpay_order_id: rawResult.razorpay_order_id.trim(),
    razorpay_signature: rawResult.razorpay_signature.trim(),
  };
}
