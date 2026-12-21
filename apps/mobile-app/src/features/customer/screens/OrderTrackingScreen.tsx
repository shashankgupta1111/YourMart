import React, { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { OrderStatus, PaymentMethod, UserRole } from '@yourmart/shared-types';
import { formatCurrency } from '@yourmart/shared-utils';
import { EmptyState, ErrorState, Icon, LoadingState } from '../../../components';
import { colors, radii, spacing, theme, typography } from '../../../theme';
import { useCancelOrderMutation, useOrderDetailQuery, useOrderReviewQuery } from '../hooks/useCustomerQueries';
import { OrderReviewModal } from '../components/OrderReviewModal';
import { LiveRiderCoordinate, LiveTrackingMap } from '../components/LiveTrackingMap';
import { StarRating } from '../../../components';
import { useFeatureFlags } from '../../../hooks/useFeatureFlags';
import { extractCustomerErrorMessage } from '../api/customerApi';
import { CustomerFeatureStackParamList } from '../types';
import {
  DeliveryLocationUpdatedPayload,
  REALTIME_EVENTS,
  realtimeClient,
} from '../../../services/realtime';
import { GeoCoordinate } from '../../../services/geocoding';

export interface OrderTrackingScreenProps {
  route: RouteProp<CustomerFeatureStackParamList, 'OrderTracking'>;
  navigation: NativeStackNavigationProp<CustomerFeatureStackParamList, 'OrderTracking'>;
}

const TIMELINE_STEPS: Array<{
  key: OrderStatus;
  title: string;
  description: string;
}> = [
  {
    key: OrderStatus.PENDING,
    title: 'Order Placed',
    description: 'Sent to the shop for confirmation',
  },
  {
    key: OrderStatus.ACCEPTED,
    title: 'Shop Accepted',
    description: 'Store confirmed your items',
  },
  {
    key: OrderStatus.PREPARING,
    title: 'Packing Items',
    description: 'Freshly packed for dispatch',
  },
  {
    key: OrderStatus.READY_FOR_PICKUP,
    title: 'Ready for Pickup',
    description: 'Waiting for delivery handover',
  },
  {
    key: OrderStatus.OUT_FOR_DELIVERY,
    title: 'Out for Delivery',
    description: 'Courier is on the way to your doorstep',
  },
  {
    key: OrderStatus.DELIVERED,
    title: 'Delivered',
    description: 'Verified with 6-digit handover OTP',
  },
];

const STATUS_PROGRESS_RANK: Record<OrderStatus, number> = {
  [OrderStatus.PENDING]: 0,
  [OrderStatus.ACCEPTED]: 1,
  [OrderStatus.PREPARING]: 2,
  [OrderStatus.READY_FOR_PICKUP]: 3,
  [OrderStatus.ASSIGNED]: 3,
  [OrderStatus.PICKED_UP]: 4,
  [OrderStatus.OUT_FOR_DELIVERY]: 4,
  [OrderStatus.DELIVERED]: 5,
  [OrderStatus.CANCELLED]: -1,
  [OrderStatus.REJECTED]: -1,
};

export function OrderTrackingScreen({ route, navigation }: OrderTrackingScreenProps) {
  const orderId = route.params?.orderId ?? '';
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [liveRiderPos, setLiveRiderPos] = useState<LiveRiderCoordinate | null>(null);
  const [liveTrail, setLiveTrail] = useState<GeoCoordinate[]>([]);
  const [liveEta, setLiveEta] = useState<{ etaMinutes: number | null; distanceRemainingKm: number | null }>({
    etaMinutes: null,
    distanceRemainingKm: null,
  });

  const orderQuery = useOrderDetailQuery(orderId);
  const { ratingsReviewsEnabled, orderCancellationEnabled, liveTrackingEnabled } =
    useFeatureFlags(UserRole.CUSTOMER);
  const isDelivered = orderQuery.data?.status === OrderStatus.DELIVERED;
  const reviewQuery = useOrderReviewQuery(orderId, isDelivered && ratingsReviewsEnabled);
  const cancelOrder = useCancelOrderMutation();

  useEffect(() => {
    if (!orderId) {
      return;
    }
    realtimeClient.subscribeOrder(orderId);
    const unsubscribe = realtimeClient.onEvent((msg) => {
      if (msg.event === REALTIME_EVENTS.DELIVERY_LOCATION_UPDATED) {
        const payload = msg.data as unknown as DeliveryLocationUpdatedPayload;
        const matchesOrder = payload.orderId === orderId;
        const matchesDelivery =
          Boolean(orderQuery.data?.delivery?.id) &&
          payload.deliveryId === orderQuery.data?.delivery?.id;
        if (
          (matchesOrder || matchesDelivery) &&
          Number.isFinite(Number(payload.latitude)) &&
          Number.isFinite(Number(payload.longitude))
        ) {
          const nextCoord: LiveRiderCoordinate = {
            latitude: Number(payload.latitude),
            longitude: Number(payload.longitude),
            heading: payload.heading ?? null,
            updatedAt: payload.recordedAt ?? new Date().toISOString(),
          };
          setLiveRiderPos(nextCoord);
          setLiveTrail((prev) => [...prev.slice(-24), { latitude: nextCoord.latitude, longitude: nextCoord.longitude }]);
          if (payload.etaMinutes !== undefined || payload.distanceRemainingKm !== undefined) {
            setLiveEta({
              etaMinutes: payload.etaMinutes ?? null,
              distanceRemainingKm: payload.distanceRemainingKm ?? null,
            });
          }
        }
      } else if (
        msg.event === REALTIME_EVENTS.ORDER_STATUS_CHANGED &&
        (msg.data as { orderId?: string }).orderId === orderId
      ) {
        void orderQuery.refetch();
      }
    });
    return () => {
      unsubscribe();
      realtimeClient.unsubscribeOrder(orderId);
    };
  }, [orderId, orderQuery.data?.delivery?.id]);

  if (orderQuery.isLoading) {
    return <LoadingState message="Loading live order status..." />;
  }

  if (orderQuery.error) {
    return (
      <ErrorState
        title="Could not load order"
        message={extractCustomerErrorMessage(orderQuery.error, 'Please try refreshing this order.')}
        onRetry={() => void orderQuery.refetch()}
      />
    );
  }

  const order = orderQuery.data;
  if (!order) {
    return (
      <EmptyState
        icon="package"
        title="Order not found"
        description="We could not locate this order in your account."
        actionLabel="View Orders"
        onAction={() => navigation.navigate('CustomerTabs', { screen: 'CustomerOrdersTab' })}
      />
    );
  }

  const isTerminalCancelled =
    order.status === OrderStatus.CANCELLED || order.status === OrderStatus.REJECTED;
  const canCancel = order.status === OrderStatus.PENDING || order.status === OrderStatus.ACCEPTED;
  const currentRank = STATUS_PROGRESS_RANK[order.status] ?? 0;

  const handoverOtp =
    order.deliveryOtp ??
    order.delivery?.otp ??
    order.deliveryAssignment?.deliveryOtp ??
    order.deliveryAssignment?.otpCode ??
    null;

  const shopLat = Number(order.shop?.latitude);
  const shopLng = Number(order.shop?.longitude);
  const shopCoordinate: GeoCoordinate | null =
    Number.isFinite(shopLat) && Number.isFinite(shopLng)
      ? { latitude: shopLat, longitude: shopLng }
      : null;

  const custLat = Number(order.address?.latitude);
  const custLng = Number(order.address?.longitude);
  const customerCoordinate: GeoCoordinate | null =
    Number.isFinite(custLat) && Number.isFinite(custLng)
      ? { latitude: custLat, longitude: custLng }
      : null;

  const assignedPartner = order.delivery?.assignments?.[0]?.partner ?? null;
  const latestTrackingEvent = order.delivery?.trackingEvents?.[0] ?? null;
  const fallbackRiderLat = Number(
    latestTrackingEvent?.latitude ?? assignedPartner?.currentLat,
  );
  const fallbackRiderLng = Number(
    latestTrackingEvent?.longitude ?? assignedPartner?.currentLng,
  );
  const riderCoordinate: LiveRiderCoordinate | null =
    liveRiderPos ??
    (Number.isFinite(fallbackRiderLat) && Number.isFinite(fallbackRiderLng)
      ? {
          latitude: fallbackRiderLat,
          longitude: fallbackRiderLng,
          heading: latestTrackingEvent?.heading ?? null,
          updatedAt:
            latestTrackingEvent?.createdAt ?? assignedPartner?.lastLocationAt ?? undefined,
        }
      : null);

  const combinedTrail: GeoCoordinate[] =
    liveTrail.length > 0
      ? liveTrail
      : (order.delivery?.trackingEvents ?? [])
          .slice()
          .reverse()
          .map((evt) => ({
            latitude: Number(evt.latitude),
            longitude: Number(evt.longitude),
          }))
          .filter((pt) => Number.isFinite(pt.latitude) && Number.isFinite(pt.longitude));

  const showLiveMap =
    liveTrackingEnabled &&
    !isTerminalCancelled &&
    order.status !== OrderStatus.DELIVERED &&
    Boolean(shopCoordinate || customerCoordinate || riderCoordinate);

  const handleConfirmCancel = async () => {
    setCancelError(null);
    try {
      await cancelOrder.mutateAsync({
        orderId: order.id,
        reason: cancelReason.trim() || 'Cancelled by customer',
      });
      setShowCancelConfirm(false);
    } catch (error) {
      setCancelError(extractCustomerErrorMessage(error, 'Could not cancel this order.'));
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        testID="order-tracking-scroll"
      >
        {/* Top Status Banner */}
        <View style={[styles.topCard, isTerminalCancelled && styles.topCardCancelled]}>
          <View style={styles.topRow}>
            <Text style={styles.orderNumber} testID="tracking-order-number">
              {order.orderNumber}
            </Text>
            <Text style={styles.statusTag} testID="tracking-order-status">
              {order.status.replace(/_/g, ' ')}
            </Text>
          </View>
          <Text style={styles.shopTitle}>{order.shop?.name ?? 'YourMart Store'}</Text>
          <Text style={styles.subText}>
            {isTerminalCancelled
              ? 'This order is no longer active.'
              : order.status === OrderStatus.DELIVERED
                ? 'Delivered successfully!'
                : 'Live status synced with shop & delivery partner'}
          </Text>
        </View>

        {/* Live Map Tracking & Dynamic ETA */}
        {showLiveMap ? (
          <LiveTrackingMap
            orderStatus={order.status}
            shopName={order.shop?.name}
            shopCoordinate={shopCoordinate}
            customerCoordinate={customerCoordinate}
            riderCoordinate={riderCoordinate}
            trailCoordinates={combinedTrail}
            etaMinutes={liveEta.etaMinutes}
            distanceRemainingKm={liveEta.distanceRemainingKm}
            riderName={assignedPartner?.user?.name ?? order.deliveryAssignment?.partner?.name ?? null}
            riderVehicle={assignedPartner?.vehicleType ?? order.deliveryAssignment?.partner?.vehicleType ?? null}
            riderRating={
              assignedPartner?.averageRating !== null && assignedPartner?.averageRating !== undefined
                ? Number(assignedPartner.averageRating)
                : null
            }
          />
        ) : null}

        {/* 6-Digit Handover OTP Card */}
        {handoverOtp && !isTerminalCancelled ? (
          <View style={styles.otpCard} testID="tracking-otp-card">
            <Text style={styles.otpLabel}>6-DIGIT HANDOVER OTP</Text>
            <Text style={styles.otpCode} testID="tracking-otp-code">
              {handoverOtp}
            </Text>
            <Text style={styles.otpHint}>
              Share this 6-digit code with your delivery partner at your doorstep to confirm
              handover.
            </Text>
          </View>
        ) : null}

        {/* Timeline Stepper */}
        <View style={styles.card} testID="tracking-timeline">
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>Order Progress</Text>
            <TouchableOpacity
              onPress={() => void orderQuery.refetch()}
              testID="tracking-refresh-button"
            >
              <Text style={styles.refreshText}>Refresh</Text>
            </TouchableOpacity>
          </View>

          {TIMELINE_STEPS.map((step, index) => {
            const isDone = !isTerminalCancelled && currentRank >= index;
            return (
              <View key={step.key} style={styles.stepRow}>
                <View style={styles.indicatorCol}>
                  <View style={[styles.dot, isDone ? styles.dotDone : styles.dotPending]}>
                    {isDone ? <Icon name="check" size={10} color="#ffffff" /> : null}
                  </View>
                  {index < TIMELINE_STEPS.length - 1 ? (
                    <View style={[styles.line, isDone ? styles.lineDone : styles.linePending]} />
                  ) : null}
                </View>
                <View style={styles.stepBody}>
                  <Text style={[styles.stepTitle, !isDone && styles.stepTitlePending]}>
                    {step.title}
                  </Text>
                  <Text style={styles.stepDesc}>{step.description}</Text>
                </View>
              </View>
            );
          })}
        </View>

        {/* Items & Payment Summary */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Order Summary</Text>
          {order.items.map((item) => (
            <View key={item.id} style={styles.summaryRow}>
              <Text style={styles.itemText}>
                {item.quantity} × {item.productName}
                {item.variantName ? ` (${item.variantName})` : ''}
              </Text>
              <Text style={styles.itemPrice}>{formatCurrency(Number(item.totalPrice))}</Text>
            </View>
          ))}

          <View style={styles.divider} />

          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Payment Method</Text>
            <Text style={styles.summaryVal}>
              {order.paymentMethod === PaymentMethod.ONLINE_RAZORPAY
                ? `Online (${order.paymentStatus})`
                : `Cash on Delivery (${order.paymentStatus})`}
            </Text>
          </View>
          <View style={styles.summaryRow}>
            <Text style={styles.totalLabel}>Total Amount</Text>
            <Text style={styles.totalVal}>{formatCurrency(Number(order.totalAmount))}</Text>
          </View>
        </View>

        {/* Post-Delivery Rating Card (Shop, Items & Rider) */}
        {isDelivered && ratingsReviewsEnabled ? (
          <View style={styles.card} testID="tracking-review-card">
            <Text style={styles.sectionTitle}>Rate Your Experience</Text>
            {reviewQuery.data?.shopReview || reviewQuery.data?.riderReview ? (
              <View style={styles.reviewSummaryBox}>
                {reviewQuery.data.shopReview ? (
                  <View style={styles.reviewSummaryRow}>
                    <Text style={styles.reviewSummaryLabel}>Shop</Text>
                    <StarRating value={reviewQuery.data.shopReview.rating} size={16} />
                  </View>
                ) : null}
                {reviewQuery.data.riderReview ? (
                  <View style={styles.reviewSummaryRow}>
                    <Text style={styles.reviewSummaryLabel}>Delivery Partner</Text>
                    <StarRating value={reviewQuery.data.riderReview.rating} size={16} />
                  </View>
                ) : null}
                {reviewQuery.data.itemReviews.length > 0 ? (
                  <Text style={styles.reviewSummaryMeta}>
                    {reviewQuery.data.itemReviews.length} item(s) rated
                  </Text>
                ) : null}
              </View>
            ) : (
              <Text style={styles.reviewPromptText}>
                How was the shop, your items, and the delivery partner?
              </Text>
            )}
            <TouchableOpacity
              style={styles.rateBtn}
              onPress={() => setShowReviewModal(true)}
              testID="tracking-rate-order-button"
            >
              <Text style={styles.rateBtnText}>
                {reviewQuery.data?.shopReview || reviewQuery.data?.riderReview
                  ? 'Edit Rating'
                  : 'Rate Shop, Items & Rider'}
              </Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {/* Cancel Order Action (only while PENDING or ACCEPTED and flag enabled) */}
        {canCancel && orderCancellationEnabled ? (
          <View style={styles.card} testID="tracking-cancel-section">
            {!showCancelConfirm ? (
              <TouchableOpacity
                style={styles.cancelOutlineBtn}
                onPress={() => setShowCancelConfirm(true)}
                testID="tracking-cancel-button"
              >
                <Text style={styles.cancelOutlineText}>Cancel Order</Text>
              </TouchableOpacity>
            ) : (
              <View>
                <Text style={styles.cancelConfirmTitle}>Cancel this order?</Text>
                <Text style={styles.cancelConfirmDesc}>
                  Reserved stock will be released immediately.
                </Text>
                <TextInput
                  style={styles.input}
                  placeholder="Reason for cancellation (optional)"
                  placeholderTextColor={colors.neutral[400]}
                  value={cancelReason}
                  onChangeText={setCancelReason}
                  testID="tracking-cancel-reason-input"
                />
                {cancelError ? <Text style={styles.errorText}>{cancelError}</Text> : null}
                <View style={styles.cancelActionsRow}>
                  <TouchableOpacity
                    style={styles.keepBtn}
                    onPress={() => setShowCancelConfirm(false)}
                  >
                    <Text style={styles.keepBtnText}>Keep Order</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.confirmCancelBtn}
                    onPress={() => void handleConfirmCancel()}
                    disabled={cancelOrder.isPending}
                    testID="tracking-confirm-cancel-button"
                  >
                    <Text style={styles.confirmCancelText}>
                      {cancelOrder.isPending ? 'Cancelling...' : 'Confirm Cancel'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </View>
        ) : null}

        <TouchableOpacity
          style={styles.homeBtn}
          onPress={() => navigation.navigate('CustomerTabs', { screen: 'CustomerHomeTab' })}
          testID="tracking-home-button"
        >
          <Text style={styles.homeBtnText}>Back to Home</Text>
        </TouchableOpacity>
      </ScrollView>

      <OrderReviewModal
        visible={showReviewModal}
        onClose={() => setShowReviewModal(false)}
        order={order}
        existingReview={reviewQuery.data}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.surface.background,
  },
  content: {
    padding: spacing.md,
    paddingBottom: 40,
  },
  topCard: {
    backgroundColor: colors.brand[800],
    borderRadius: radii.xl,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  topCardCancelled: {
    backgroundColor: '#7f1d1d',
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  orderNumber: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.brand[200],
  },
  statusTag: {
    fontSize: 11,
    fontWeight: '800',
    color: '#ffffff',
    backgroundColor: 'rgba(255,255,255,0.18)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.full,
  },
  shopTitle: {
    fontSize: typography.fontSize.heading,
    fontWeight: '800',
    color: '#ffffff',
    marginTop: 8,
  },
  subText: {
    fontSize: typography.fontSize.caption,
    color: colors.brand[100],
    marginTop: 4,
  },
  otpCard: {
    backgroundColor: '#ffffff',
    borderRadius: radii.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.brand[300],
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  otpLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.brand[700],
    letterSpacing: 1,
  },
  otpCode: {
    fontSize: 32,
    fontWeight: '900',
    letterSpacing: 6,
    color: colors.neutral[900],
    marginVertical: 6,
  },
  otpHint: {
    fontSize: 12,
    color: colors.neutral[500],
    textAlign: 'center',
  },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: radii.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    marginBottom: spacing.md,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  sectionTitle: {
    fontSize: typography.fontSize.subheading,
    fontWeight: '700',
    color: colors.neutral[900],
    marginBottom: spacing.sm,
  },
  refreshText: {
    fontSize: typography.fontSize.caption,
    fontWeight: '700',
    color: colors.brand[600],
  },
  stepRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  indicatorCol: {
    alignItems: 'center',
    width: 22,
  },
  dot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotDone: {
    backgroundColor: colors.brand[600],
  },
  dotPending: {
    backgroundColor: colors.neutral[200],
  },
  line: {
    width: 2,
    height: 28,
  },
  lineDone: {
    backgroundColor: colors.brand[600],
  },
  linePending: {
    backgroundColor: colors.neutral[200],
  },
  stepBody: {
    flex: 1,
    paddingBottom: spacing.md,
  },
  stepTitle: {
    fontSize: typography.fontSize.body,
    fontWeight: '700',
    color: colors.neutral[900],
  },
  stepTitlePending: {
    color: colors.neutral[400],
  },
  stepDesc: {
    fontSize: 12,
    color: colors.neutral[500],
    marginTop: 2,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  itemText: {
    fontSize: typography.fontSize.body,
    color: colors.neutral[700],
    flex: 1,
  },
  itemPrice: {
    fontSize: typography.fontSize.body,
    fontWeight: '600',
    color: colors.neutral[900],
  },
  divider: {
    height: 1,
    backgroundColor: colors.neutral[200],
    marginVertical: spacing.sm,
  },
  summaryLabel: {
    fontSize: typography.fontSize.caption,
    color: colors.neutral[500],
  },
  summaryVal: {
    fontSize: typography.fontSize.caption,
    fontWeight: '700',
    color: colors.neutral[800],
  },
  totalLabel: {
    fontSize: typography.fontSize.subheading,
    fontWeight: '800',
    color: colors.neutral[900],
  },
  totalVal: {
    fontSize: typography.fontSize.heading,
    fontWeight: '800',
    color: colors.brand[700],
  },
  cancelOutlineBtn: {
    borderWidth: 1,
    borderColor: colors.status.error,
    borderRadius: radii.lg,
    paddingVertical: 12,
    alignItems: 'center',
  },
  cancelOutlineText: {
    color: colors.status.error,
    fontSize: typography.fontSize.body,
    fontWeight: '700',
  },
  cancelConfirmTitle: {
    fontSize: typography.fontSize.subheading,
    fontWeight: '700',
    color: colors.neutral[900],
  },
  cancelConfirmDesc: {
    fontSize: typography.fontSize.caption,
    color: colors.neutral[500],
    marginTop: 2,
    marginBottom: spacing.sm,
  },
  input: {
    borderWidth: 1,
    borderColor: colors.neutral[300],
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    fontSize: typography.fontSize.body,
    color: colors.neutral[900],
    marginBottom: spacing.sm,
  },
  errorText: {
    fontSize: typography.fontSize.caption,
    color: colors.status.error,
    marginBottom: spacing.sm,
  },
  cancelActionsRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.sm,
  },
  keepBtn: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.neutral[300],
  },
  keepBtnText: {
    fontSize: typography.fontSize.caption,
    fontWeight: '700',
    color: colors.neutral[700],
  },
  confirmCancelBtn: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: radii.md,
    backgroundColor: colors.status.error,
  },
  confirmCancelText: {
    fontSize: typography.fontSize.caption,
    fontWeight: '700',
    color: '#ffffff',
  },
  homeBtn: {
    backgroundColor: colors.brand[600],
    borderRadius: radii.lg,
    paddingVertical: 14,
    alignItems: 'center',
  },
  homeBtnText: {
    color: '#ffffff',
    fontSize: typography.fontSize.body,
    fontWeight: '800',
  },
  reviewPromptText: {
    fontSize: 13,
    color: colors.neutral[600],
    marginBottom: spacing.sm,
  },
  reviewSummaryBox: {
    gap: 6,
    marginBottom: spacing.sm,
  },
  reviewSummaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  reviewSummaryLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.neutral[700],
  },
  reviewSummaryMeta: {
    fontSize: 12,
    color: colors.neutral[500],
  },
  rateBtn: {
    backgroundColor: colors.brand[600],
    borderRadius: radii.md,
    paddingVertical: 12,
    alignItems: 'center',
  },
  rateBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
  },
});
