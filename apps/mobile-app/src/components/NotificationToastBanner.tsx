import React, { useEffect, useRef } from 'react';
import {
  Animated,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MobileAccountType, UserRole } from '@yourmart/shared-types';
import { REALTIME_EVENTS } from '../services/realtime';
import { colors, radii, spacing, theme } from '../theme';
import { Icon, IconName } from './Icon';

export interface InAppNotificationBannerData {
  id: string;
  title: string;
  body: string;
  icon: IconName;
  tone: 'brand' | 'amber' | 'danger';
  orderId?: string;
  shopId?: string;
}

function readStr(data: Record<string, unknown>, key: string): string | undefined {
  const v = data[key];
  return typeof v === 'string' && v.trim().length > 0 ? v.trim() : undefined;
}

export function buildInAppNotificationFromEvent(
  accountType: MobileAccountType,
  event: string,
  data: Record<string, unknown>,
): InAppNotificationBannerData | null {
  const orderId = readStr(data, 'orderId');
  const orderNumber = readStr(data, 'orderNumber');
  const shopId = readStr(data, 'shopId');
  const orderLabel = orderNumber ? `Order ${orderNumber}` : 'Your order';

  switch (event) {
    case REALTIME_EVENTS.ORDER_CREATED: {
      if (accountType === UserRole.VENDOR) {
        return {
          id: `${event}-${Date.now()}`,
          title: 'New Order Received!',
          body: `${orderNumber ? `Order ${orderNumber}` : 'A new customer order'} is waiting for confirmation.`,
          icon: 'bell',
          tone: 'amber',
          orderId,
          shopId,
        };
      }
      return {
        id: `${event}-${Date.now()}`,
        title: 'Order Placed',
        body: `${orderLabel} has been sent to the shop.`,
        icon: 'check',
        tone: 'brand',
        orderId,
        shopId,
      };
    }

    case REALTIME_EVENTS.ORDER_STATUS_CHANGED: {
      const status = (readStr(data, 'status') || '').toUpperCase();
      const reason = readStr(data, 'reason');

      const map: Record<
        string,
        { title: string; body: string; icon: IconName; tone: 'brand' | 'amber' | 'danger' }
      > = {
        ACCEPTED: {
          title: 'Order Accepted!',
          body: `${orderLabel} was confirmed by the shop.`,
          icon: 'check',
          tone: 'brand',
        },
        PREPARING: {
          title: 'Packing Your Order',
          body: `${orderLabel} is being freshly packed.`,
          icon: 'package',
          tone: 'brand',
        },
        READY_FOR_PICKUP: {
          title: 'Ready for Pickup',
          body: `${orderLabel} is packed and ready for dispatch.`,
          icon: 'store',
          tone: 'brand',
        },
        ASSIGNED: {
          title: 'Delivery Partner Assigned',
          body: `A rider has been assigned to ${orderLabel}.`,
          icon: 'bike',
          tone: 'brand',
        },
        PICKED_UP: {
          title: 'Order Picked Up',
          body: `Rider picked up ${orderLabel} from the shop.`,
          icon: 'bike',
          tone: 'brand',
        },
        OUT_FOR_DELIVERY: {
          title: 'Out for Delivery!',
          body: `${orderLabel} is on its way to your doorstep.`,
          icon: 'navigation',
          tone: 'brand',
        },
        DELIVERED: {
          title: 'Order Delivered!',
          body: `${orderLabel} has been delivered. Enjoy!`,
          icon: 'check',
          tone: 'brand',
        },
        REJECTED: {
          title: 'Order Rejected',
          body: reason || `${orderLabel} could not be fulfilled by the shop.`,
          icon: 'alert',
          tone: 'danger',
        },
        CANCELLED: {
          title: 'Order Cancelled',
          body: reason || `${orderLabel} was cancelled.`,
          icon: 'alert',
          tone: 'danger',
        },
      };

      const matched = map[status];
      if (!matched) {
        return null;
      }

      return {
        id: `${event}-${status}-${Date.now()}`,
        ...matched,
        orderId,
        shopId,
      };
    }

    case REALTIME_EVENTS.PAYMENT_STATUS_CHANGED: {
      const paymentStatus = (readStr(data, 'paymentStatus') || '').toUpperCase();
      if (paymentStatus === 'COMPLETED') {
        return {
          id: `${event}-${Date.now()}`,
          title: 'Payment Confirmed',
          body: `Payment for ${orderLabel} succeeded.`,
          icon: 'card',
          tone: 'brand',
          orderId,
        };
      }
      if (paymentStatus === 'FAILED') {
        return {
          id: `${event}-${Date.now()}`,
          title: 'Payment Failed',
          body: `Payment for ${orderLabel} failed. Please retry.`,
          icon: 'alert',
          tone: 'danger',
          orderId,
        };
      }
      return null;
    }

    case REALTIME_EVENTS.DELIVERY_JOB_AVAILABLE:
      return {
        id: `${event}-${Date.now()}`,
        title: 'New Delivery Job Nearby!',
        body: 'A fresh delivery trip is ready to claim.',
        icon: 'bike',
        tone: 'amber',
        orderId,
      };

    case REALTIME_EVENTS.DELIVERY_ASSIGNED:
      return {
        id: `${event}-${Date.now()}`,
        title: 'Delivery Partner Assigned',
        body: `${orderLabel} has been assigned to a rider.`,
        icon: 'bike',
        tone: 'brand',
        orderId,
      };

    case REALTIME_EVENTS.INVENTORY_LOW_STOCK: {
      const productName = readStr(data, 'productName') || 'An item';
      const qty = data.quantity;
      return {
        id: `${event}-${Date.now()}`,
        title: 'Low Stock Alert',
        body: `${productName} is running low${typeof qty === 'number' ? ` (${qty} left)` : ''}.`,
        icon: 'alert',
        tone: 'amber',
        shopId,
      };
    }

    default:
      return null;
  }
}

export interface NotificationToastBannerProps {
  notification: InAppNotificationBannerData | null;
  onDismiss: () => void;
  onPress?: (notification: InAppNotificationBannerData) => void;
}

const AUTO_DISMISS_MS = 4_500;

export function NotificationToastBanner({
  notification,
  onDismiss,
  onPress,
}: NotificationToastBannerProps) {
  const insets = useSafeAreaInsets();
  const translateY = useRef(new Animated.Value(-120)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!notification) {
      return;
    }

    translateY.setValue(-120);
    opacity.setValue(0);

    Animated.parallel([
      Animated.spring(translateY, {
        toValue: 0,
        useNativeDriver: true,
        damping: 18,
        stiffness: 180,
      }),
      Animated.timing(opacity, {
        toValue: 1,
        duration: 180,
        useNativeDriver: true,
      }),
    ]).start();

    const timer = setTimeout(() => {
      onDismiss();
    }, AUTO_DISMISS_MS);

    return () => {
      clearTimeout(timer);
    };
  }, [notification, onDismiss, opacity, translateY]);

  if (!notification) {
    return null;
  }

  const iconBg =
    notification.tone === 'danger'
      ? '#fef2f2'
      : notification.tone === 'amber'
        ? '#fffbeb'
        : colors.brand[50];
  const iconColor =
    notification.tone === 'danger'
      ? colors.status.error
      : notification.tone === 'amber'
        ? colors.accent.amberDark
        : colors.brand[700];
  const accentBorder =
    notification.tone === 'danger'
      ? '#fecaca'
      : notification.tone === 'amber'
        ? '#fde68a'
        : colors.brand[200];

  return (
    <Animated.View
      style={[
        styles.container,
        {
          top: Math.max(insets.top + 8, 16),
          opacity,
          transform: [{ translateY }],
        },
      ]}
      pointerEvents="box-none"
      testID="realtime-notification-banner"
    >
      <TouchableOpacity
        style={[styles.card, { borderColor: accentBorder }]}
        activeOpacity={0.92}
        onPress={() => {
          onPress?.(notification);
          onDismiss();
        }}
      >
        <View style={[styles.iconBox, { backgroundColor: iconBg }]}>
          <Icon name={notification.icon} size={20} color={iconColor} />
        </View>

        <View style={styles.copy}>
          <Text style={styles.title} numberOfLines={1}>
            {notification.title}
          </Text>
          <Text style={styles.body} numberOfLines={2}>
            {notification.body}
          </Text>
        </View>

        <TouchableOpacity
          onPress={onDismiss}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          style={styles.dismissBtn}
          accessibilityLabel="Dismiss notification"
        >
          <Text style={styles.dismissText}>✕</Text>
        </TouchableOpacity>
      </TouchableOpacity>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    zIndex: 9999,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#ffffff',
    borderRadius: 18,
    padding: 14,
    borderWidth: 1.5,
    ...theme.shadow.elevated,
  },
  iconBox: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copy: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.neutral[900],
  },
  body: {
    fontSize: 12,
    color: colors.neutral[600],
    lineHeight: 17,
  },
  dismissBtn: {
    paddingHorizontal: 6,
    paddingVertical: 4,
    borderRadius: radii.full,
  },
  dismissText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.neutral[400],
  },
});
