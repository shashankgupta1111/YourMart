import { NativeModules, Vibration } from 'react-native';
import { UserRole } from '@yourmart/shared-types';
import { REALTIME_EVENTS } from '../src/services/realtime';
import {
  buildIncomingRingAlert,
  isOrderRinging,
  startOrderRing,
  stopOrderRing,
} from '../src/services/orderRingtone';

describe('Order Ringtone Alert System', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    stopOrderRing();
    delete (NativeModules as Record<string, unknown>).OrderRingtone;
  });

  afterEach(() => {
    stopOrderRing();
    delete (NativeModules as Record<string, unknown>).OrderRingtone;
  });

  it('builds a Vendor ring alert when a new order arrives', () => {
    const alert = buildIncomingRingAlert(UserRole.VENDOR, REALTIME_EVENTS.ORDER_CREATED, {
      orderId: 'ord-101',
      orderNumber: 'YM-1042',
      totalAmount: 349,
    });

    expect(alert).not.toBeNull();
    expect(alert?.kind).toBe('VENDOR_NEW_ORDER');
    expect(alert?.orderNumber).toBe('YM-1042');
    expect(alert?.amountLabel).toContain('349');
  });

  it('builds a Delivery Partner ring alert for available jobs and assigned deliveries', () => {
    const jobAlert = buildIncomingRingAlert(
      UserRole.DELIVERY_PARTNER,
      REALTIME_EVENTS.DELIVERY_JOB_AVAILABLE,
      {
        deliveryId: 'del-55',
        orderNumber: 'YM-2099',
        shopName: 'Fresh Basket',
        deliveryFee: 45,
      },
    );

    expect(jobAlert?.kind).toBe('DELIVERY_NEW_JOB');
    expect(jobAlert?.subtitle).toContain('Fresh Basket');
    expect(jobAlert?.amountLabel).toContain('45');

    const assignedAlert = buildIncomingRingAlert(
      UserRole.DELIVERY_PARTNER,
      REALTIME_EVENTS.DELIVERY_ASSIGNED,
      {
        deliveryId: 'del-56',
        orderNumber: 'YM-2100',
      },
    );

    expect(assignedAlert?.kind).toBe('DELIVERY_ASSIGNED');
    expect(assignedAlert?.subtitle).toContain('YM-2100');
  });

  it('does not ring for Customer events', () => {
    expect(
      buildIncomingRingAlert(UserRole.CUSTOMER, REALTIME_EVENTS.ORDER_CREATED, {
        orderId: 'ord-1',
      }),
    ).toBeNull();

    expect(
      buildIncomingRingAlert(UserRole.CUSTOMER, REALTIME_EVENTS.DELIVERY_ASSIGNED, {
        orderId: 'ord-1',
      }),
    ).toBeNull();
  });

  it('starts and stops both native ringtone audio and repeating vibration', () => {
    const startRinging = jest.fn();
    const stopRinging = jest.fn();
    (NativeModules as Record<string, unknown>).OrderRingtone = {
      startRinging,
      stopRinging,
    };

    startOrderRing(10_000);
    expect(isOrderRinging()).toBe(true);
    expect(startRinging).toHaveBeenCalledTimes(1);
    expect(Vibration.vibrate).toHaveBeenCalledWith(expect.any(Array), true);

    stopOrderRing();
    expect(isOrderRinging()).toBe(false);
    expect(stopRinging).toHaveBeenCalled();
    expect(Vibration.cancel).toHaveBeenCalled();
  });
});
