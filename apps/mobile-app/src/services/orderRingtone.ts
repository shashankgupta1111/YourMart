import { NativeModules, Platform, Vibration } from 'react-native';
import { MobileAccountType, UserRole } from '@yourmart/shared-types';
import { formatCurrency } from '@yourmart/shared-utils';
import { REALTIME_EVENTS } from './realtime';

export type IncomingRingKind = 'VENDOR_NEW_ORDER' | 'DELIVERY_NEW_JOB' | 'DELIVERY_ASSIGNED';

export interface IncomingRingAlertData {
  id: string;
  accountType: MobileAccountType;
  kind: IncomingRingKind;
  title: string;
  subtitle: string;
  orderId?: string;
  orderNumber?: string;
  deliveryId?: string;
  amountLabel?: string;
}

interface OrderRingtoneNativeModule {
  startRinging?: () => void;
  stopRinging?: () => void;
}

const DEFAULT_MAX_RING_MS = 30_000;
const RING_VIBRATION_PATTERN_ANDROID = [0, 700, 350, 700, 650];
const RING_VIBRATION_PATTERN_IOS = [400, 800];

let activeRingTimeout: ReturnType<typeof setTimeout> | null = null;
let ringingState = false;

function getNativeRingtoneModule(): OrderRingtoneNativeModule | null {
  const mod = (NativeModules as Record<string, OrderRingtoneNativeModule | undefined>)
    .OrderRingtone;
  return mod ?? null;
}

function readStr(data: Record<string, unknown>, key: string): string | undefined {
  const v = data[key];
  return typeof v === 'string' && v.trim().length > 0 ? v.trim() : undefined;
}

function readNum(data: Record<string, unknown>, key: string): number | undefined {
  const v = data[key];
  if (typeof v === 'number' && Number.isFinite(v)) {
    return v;
  }
  if (typeof v === 'string' && v.trim().length > 0) {
    const parsed = Number(v);
    return Number.isFinite(parsed) ? parsed : undefined;
  }
  return undefined;
}

export function buildIncomingRingAlert(
  accountType: MobileAccountType,
  event: string,
  data: Record<string, unknown>,
): IncomingRingAlertData | null {
  const orderId = readStr(data, 'orderId');
  const orderNumber = readStr(data, 'orderNumber');
  const deliveryId = readStr(data, 'deliveryId') ?? readStr(data, 'jobId');
  const totalAmount = readNum(data, 'totalAmount');
  const deliveryFee = readNum(data, 'deliveryFee') ?? readNum(data, 'payoutAmount');
  const shopName = readStr(data, 'shopName');

  if (accountType === UserRole.VENDOR && event === REALTIME_EVENTS.ORDER_CREATED) {
    const amountLabel = totalAmount !== undefined ? formatCurrency(totalAmount) : undefined;
    return {
      id: `ring-${event}-${orderId ?? Date.now()}`,
      accountType,
      kind: 'VENDOR_NEW_ORDER',
      title: 'Incoming New Order!',
      subtitle: orderNumber
        ? `Order ${orderNumber} is waiting for your confirmation.`
        : 'A customer just placed an order at your store.',
      orderId,
      orderNumber,
      amountLabel,
    };
  }

  if (
    accountType === UserRole.DELIVERY_PARTNER &&
    event === REALTIME_EVENTS.DELIVERY_JOB_AVAILABLE
  ) {
    const amountLabel = deliveryFee !== undefined ? formatCurrency(deliveryFee) : undefined;
    return {
      id: `ring-${event}-${deliveryId ?? orderId ?? Date.now()}`,
      accountType,
      kind: 'DELIVERY_NEW_JOB',
      title: 'New Delivery Request!',
      subtitle: shopName
        ? `Pickup ready at ${shopName}. Claim this delivery now.`
        : orderNumber
          ? `Order ${orderNumber} is ready for pickup nearby.`
          : 'A new hyperlocal delivery job is available nearby.',
      orderId,
      orderNumber,
      deliveryId,
      amountLabel,
    };
  }

  if (accountType === UserRole.DELIVERY_PARTNER && event === REALTIME_EVENTS.DELIVERY_ASSIGNED) {
    const amountLabel = deliveryFee !== undefined ? formatCurrency(deliveryFee) : undefined;
    return {
      id: `ring-${event}-${deliveryId ?? orderId ?? Date.now()}`,
      accountType,
      kind: 'DELIVERY_ASSIGNED',
      title: 'Delivery Assigned to You!',
      subtitle: shopName
        ? `Head to ${shopName} to pick up the order.`
        : orderNumber
          ? `You have been assigned to deliver Order ${orderNumber}.`
          : 'A new order delivery has been assigned to you.',
      orderId,
      orderNumber,
      deliveryId,
      amountLabel,
    };
  }

  return null;
}

export function isOrderRinging(): boolean {
  return ringingState;
}

export function startOrderRing(maxDurationMs: number = DEFAULT_MAX_RING_MS): void {
  stopOrderRing();
  ringingState = true;

  try {
    getNativeRingtoneModule()?.startRinging?.();
  } catch {
    // Native audio ringtone optional if native build hasn't been recompiled yet
  }

  try {
    if (Vibration && typeof Vibration.vibrate === 'function') {
      const pattern =
        Platform.OS === 'ios' ? RING_VIBRATION_PATTERN_IOS : RING_VIBRATION_PATTERN_ANDROID;
      Vibration.vibrate(pattern, true);
    }
  } catch {
    // Ignore vibration errors in unsupported environments
  }

  if (maxDurationMs > 0) {
    activeRingTimeout = setTimeout(() => {
      stopOrderRing();
    }, maxDurationMs);
  }
}

export function stopOrderRing(): void {
  if (activeRingTimeout !== null) {
    clearTimeout(activeRingTimeout);
    activeRingTimeout = null;
  }

  ringingState = false;

  try {
    getNativeRingtoneModule()?.stopRinging?.();
  } catch {
    // Ignore cleanup errors
  }

  try {
    if (Vibration && typeof Vibration.cancel === 'function') {
      Vibration.cancel();
    }
  } catch {
    // Ignore cleanup errors
  }
}
