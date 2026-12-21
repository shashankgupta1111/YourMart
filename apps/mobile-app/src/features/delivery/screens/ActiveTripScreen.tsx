import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { DeliveryStatus, PaymentMethod, UserRole } from '@yourmart/shared-types';
import {
  EmptyState,
  ErrorState,
  Icon,
  LoadingState,
} from '../../../components';
import { colors, radii, spacing, theme, typography } from '../../../theme';
import { useDriverSessionStore } from '../../../stores/delivery/driverSessionStore';
import { detectCurrentLocation } from '../../../services/geocoding';
import { useFeatureFlags } from '../../../hooks/useFeatureFlags';
import {
  extractDeliveryErrorMessage,
  validateHandoverOtp,
} from '../api/deliveryApi';
import {
  useActiveDeliveryQuery,
  useMarkDeliveredMutation,
  useMarkPickedUpMutation,
  useRecordLocationMutation,
} from '../hooks/useDeliveryQueries';

export interface ActiveTripScreenProps {
  navigation?: {
    navigate: (screen: 'DeliveryJobsTab' | 'DeliveryTabs') => void;
  };
  onNavigateToJobs?: () => void;
}

function formatRupees(amount: number | string): string {
  const num = typeof amount === 'number' ? amount : Number(amount);
  if (!Number.isFinite(num)) {
    return '₹0.00';
  }
  return `₹${num.toFixed(2)}`;
}

const GPS_STREAM_INTERVAL_MS = 5_000;

export function buildTurnByTurnNavigationUrl(
  latitude: number,
  longitude: number,
  label?: string,
  platformOs: string = Platform.OS,
): string {
  const encodedLabel = label ? encodeURIComponent(label) : '';
  if (platformOs === 'ios') {
    return `maps://?daddr=${latitude},${longitude}${encodedLabel ? `&q=${encodedLabel}` : ''}&dirflg=d`;
  }
  return `google.navigation:q=${latitude},${longitude}`;
}

export function buildWebMapsFallbackUrl(latitude: number, longitude: number): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${latitude},${longitude}&travelmode=driving`;
}

export function ActiveTripScreen({
  navigation,
  onNavigateToJobs,
}: ActiveTripScreenProps) {
  const lastLocation = useDriverSessionStore((state) => state.lastLocation);
  const setLastLocation = useDriverSessionStore((state) => state.setLastLocation);

  function goToJobs() {
    if (onNavigateToJobs) {
      onNavigateToJobs();
      return;
    }
    navigation?.navigate('DeliveryJobsTab');
  }

  const activeQuery = useActiveDeliveryQuery(true);
  const { liveTrackingEnabled } = useFeatureFlags(UserRole.DELIVERY_PARTNER);
  const pickedUpMutation = useMarkPickedUpMutation();
  const deliveredMutation = useMarkDeliveredMutation();
  const locationMutation = useRecordLocationMutation();

  const [otpInput, setOtpInput] = useState('');
  const [codCashCollected, setCodCashCollected] = useState(false);
  const [otpError, setOtpError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [autoGpsEnabled, setAutoGpsEnabled] = useState(true);
  const isStreamingRef = useRef(false);

  const activeDeliveryId = activeQuery.data?.id ?? null;

  const streamCurrentGps = useCallback(async () => {
    if (!activeDeliveryId || isStreamingRef.current) {
      return;
    }
    isStreamingRef.current = true;
    try {
      const detected = await detectCurrentLocation();
      if (!detected) {
        return;
      }
      const { latitude, longitude } = detected.coordinate;
      setLastLocation({
        latitude,
        longitude,
        heading: 0,
        updatedAt: new Date().toISOString(),
      });
      await locationMutation.mutateAsync({
        deliveryId: activeDeliveryId,
        location: { latitude, longitude, heading: 0 },
      });
    } catch {
      // Silent retry on next GPS interval
    } finally {
      isStreamingRef.current = false;
    }
  }, [activeDeliveryId, locationMutation, setLastLocation]);

  useEffect(() => {
    if (!activeDeliveryId || !autoGpsEnabled || !liveTrackingEnabled) {
      return;
    }
    const timer = setInterval(() => {
      void streamCurrentGps();
    }, GPS_STREAM_INTERVAL_MS);
    return () => {
      clearInterval(timer);
    };
  }, [activeDeliveryId, autoGpsEnabled, liveTrackingEnabled, streamCurrentGps]);

  async function handleOpenNavigation(
    rawLat: number | string | null | undefined,
    rawLng: number | string | null | undefined,
    label: string,
  ) {
    const lat = Number(rawLat);
    const lng = Number(rawLng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      setActionError(`Coordinates unavailable for ${label}.`);
      return;
    }
    const nativeUrl = buildTurnByTurnNavigationUrl(lat, lng, label);
    const fallbackUrl = buildWebMapsFallbackUrl(lat, lng);
    try {
      const supported = await Linking.canOpenURL(nativeUrl);
      await Linking.openURL(supported ? nativeUrl : fallbackUrl);
    } catch {
      try {
        await Linking.openURL(fallbackUrl);
      } catch {
        setActionError('Unable to open maps application on this device.');
      }
    }
  }

  if (activeQuery.isLoading) {
    return <LoadingState message="Loading your active delivery..." />;
  }

  if (activeQuery.isError) {
    return (
      <ErrorState
        title="Could not load active trip"
        message={extractDeliveryErrorMessage(
          activeQuery.error,
          'Unable to fetch your active delivery assignment.',
        )}
        onRetry={() => void activeQuery.refetch()}
      />
    );
  }

  const delivery = activeQuery.data;
  if (!delivery) {
    return (
      <EmptyState
        icon="navigation"
        title="No active delivery trip"
        description="Claim an available delivery from the Deliveries tab to unlock pickup and customer navigation details."
        actionLabel="Browse Available Jobs"
        onAction={goToJobs}
      />
    );
  }

  const isPickedUp =
    delivery.status === DeliveryStatus.PICKED_UP ||
    delivery.status === DeliveryStatus.ARRIVED;
  const isCod = delivery.order.paymentMethod === PaymentMethod.CASH_ON_DELIVERY;
  const fullDropAddress = [
    delivery.order.address.street,
    delivery.order.address.landmark,
    delivery.order.address.city,
    delivery.order.address.postalCode,
  ]
    .filter(Boolean)
    .join(', ');

  async function handleMarkPickedUp() {
    if (!delivery) {
      return;
    }
    setActionError(null);
    setStatusMessage(null);
    try {
      await pickedUpMutation.mutateAsync(delivery.id);
      setStatusMessage('Order marked picked up and OUT FOR DELIVERY.');
    } catch (error) {
      setActionError(
        extractDeliveryErrorMessage(
          error,
          'Could not mark order picked up. Please try again.',
        ),
      );
    }
  }

  async function handleSendLocationPing() {
    if (!delivery) {
      return;
    }
    setActionError(null);
    const baseLat = lastLocation?.latitude ?? Number(delivery.order.shop.latitude ?? 12.9716);
    const baseLng = lastLocation?.longitude ?? Number(delivery.order.shop.longitude ?? 77.5946);
    const safeLat = Number.isFinite(baseLat) ? baseLat : 12.9716;
    const safeLng = Number.isFinite(baseLng) ? baseLng : 77.5946;

    try {
      await locationMutation.mutateAsync({
        deliveryId: delivery.id,
        location: {
          latitude: safeLat,
          longitude: safeLng,
          heading: lastLocation?.heading ?? 0,
        },
      });
      setStatusMessage('Live GPS telemetry sent to customer tracking.');
    } catch (error) {
      setActionError(
        extractDeliveryErrorMessage(
          error,
          'Could not send GPS ping. Please check connection.',
        ),
      );
    }
  }

  async function handleCompleteDelivery() {
    if (!delivery) {
      return;
    }
    setActionError(null);
    setStatusMessage(null);

    const validationError = validateHandoverOtp(otpInput);
    if (validationError) {
      setOtpError(validationError);
      return;
    }

    if (isCod && !codCashCollected) {
      setOtpError('Please confirm Cash on Delivery collection before completing handover.');
      return;
    }

    setOtpError(null);
    try {
      await deliveredMutation.mutateAsync({
        deliveryId: delivery.id,
        otp: otpInput.trim(),
      });
      setOtpInput('');
      setCodCashCollected(false);
      setStatusMessage('Delivery completed! Earnings updated.');
      goToJobs();
    } catch (error) {
      setOtpError(
        extractDeliveryErrorMessage(
          error,
          'Invalid handover OTP. Please verify the 6-digit code with the customer.',
        ),
      );
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
      {/* Top Status Banner */}
      <View style={styles.statusBar} testID="active-trip-header">
        <Text style={styles.statusLabel}>
          ACTIVE TRIP • {delivery.order.orderNumber}
        </Text>
        <Text style={styles.stageTitle}>
          {isPickedUp
            ? 'Step 2: Deliver to Customer & Verify OTP'
            : 'Step 1: Collect Package from Shop'}
        </Text>
      </View>

      {/* Payment / COD Badge */}
      <View
        testID={isCod ? 'cod-collection-badge' : 'prepaid-badge'}
        style={[
          styles.paymentBanner,
          isCod ? styles.codBanner : styles.prepaidBanner,
        ]}
      >
        <Icon
          name={isCod ? 'wallet' : 'shield'}
          size={18}
          color={isCod ? colors.accent.amberDark : colors.brand[700]}
        />
        <View style={styles.paymentTextWrap}>
          <Text
            style={[
              styles.paymentTitle,
              { color: isCod ? colors.accent.amberDark : colors.brand[800] },
            ]}
          >
            {isCod
              ? `CASH ON DELIVERY • Collect ${formatRupees(delivery.order.totalAmount)}`
              : `PREPAID ORDER • ${formatRupees(delivery.order.totalAmount)}`}
          </Text>
          <Text style={styles.paymentSubtitle}>
            {isCod
              ? 'Collect exact cash from customer before entering handover OTP.'
              : 'Online payment verified. No cash collection required.'}
          </Text>
        </View>
      </View>

      {statusMessage ? (
        <View style={styles.successBanner} testID="active-trip-status-banner">
          <Icon name="check" size={16} color={colors.brand[700]} />
          <Text style={styles.successBannerText}>{statusMessage}</Text>
        </View>
      ) : null}

      {actionError ? (
        <View style={styles.errorBanner} testID="active-trip-error-banner">
          <Icon name="alert" size={16} color={colors.status.error} />
          <Text style={styles.errorBannerText}>{actionError}</Text>
        </View>
      ) : null}

      {/* Shop Pickup Card */}
      <View style={[styles.card, !isPickedUp && styles.cardHighlight]}>
        <View style={styles.cardHeader}>
          <View style={styles.cardHeaderLeft}>
            <Icon name="store" size={15} color={colors.brand[600]} />
            <Text style={styles.cardSection}>SHOP PICKUP LOCATION</Text>
          </View>
          {isPickedUp ? (
            <View style={styles.doneBadge}>
              <Icon name="check" size={12} color={colors.brand[700]} />
              <Text style={styles.doneBadgeText}>PICKED UP</Text>
            </View>
          ) : null}
        </View>
        <Text style={styles.locName}>{delivery.order.shop.name}</Text>
        <Text style={styles.locAddress}>
          {delivery.order.shop.street}, {delivery.order.shop.city}
        </Text>
        <Text style={styles.itemsCount}>
          {delivery.order.items.reduce((sum, item) => sum + item.quantity, 0)} item(s) in
          package
        </Text>

        <TouchableOpacity
          testID="navigate-to-shop-button"
          style={styles.navBtn}
          onPress={() =>
            void handleOpenNavigation(
              delivery.order.shop.latitude,
              delivery.order.shop.longitude,
              delivery.order.shop.name,
            )
          }
          activeOpacity={0.85}
        >
          <Icon name="navigation" size={14} color={colors.brand[700]} />
          <Text style={styles.navBtnText}>Navigate to Shop</Text>
        </TouchableOpacity>

        {!isPickedUp ? (
          <TouchableOpacity
            testID="mark-picked-up-button"
            style={[
              styles.primaryBtn,
              pickedUpMutation.isPending && styles.btnDisabled,
            ]}
            onPress={() => void handleMarkPickedUp()}
            disabled={pickedUpMutation.isPending}
            activeOpacity={0.85}
          >
            {pickedUpMutation.isPending ? (
              <ActivityIndicator size="small" color="#ffffff" />
            ) : (
              <Text style={styles.primaryBtnText}>Mark Picked Up</Text>
            )}
          </TouchableOpacity>
        ) : null}
      </View>

      {/* Customer Drop-off Card (Full Address & Phone Revealed Post-Claim) */}
      <View
        style={[styles.card, isPickedUp && styles.cardHighlight]}
        testID="customer-dropoff-card"
      >
        <View style={styles.cardHeaderLeft}>
          <Icon name="pin" size={15} color={colors.accent.amberDark} />
          <Text style={styles.cardSection}>CUSTOMER DROP-OFF DETAILS</Text>
        </View>
        <Text style={styles.locName} testID="customer-name">
          {delivery.order.user?.name || 'YourMart Customer'}
        </Text>
        <Text style={styles.locAddress} testID="customer-full-address">
          {fullDropAddress}
        </Text>
        {delivery.order.user?.phone ? (
          <View style={styles.phoneRow}>
            <Icon name="phone" size={14} color={colors.brand[700]} />
            <Text style={styles.locPhone} testID="customer-phone">
              +91 {delivery.order.user.phone}
            </Text>
          </View>
        ) : null}

        <TouchableOpacity
          testID="navigate-to-customer-button"
          style={styles.navBtn}
          onPress={() =>
            void handleOpenNavigation(
              delivery.order.address.latitude,
              delivery.order.address.longitude,
              delivery.order.user?.name || 'Customer',
            )
          }
          activeOpacity={0.85}
        >
          <Icon name="navigation" size={14} color={colors.brand[700]} />
          <Text style={styles.navBtnText}>Navigate to Customer</Text>
        </TouchableOpacity>

        {/* Live GPS Telemetry & Auto-Streaming */}
        <View style={styles.telemetryBox}>
          <View style={styles.telemetryCopy}>
            <View style={styles.telemetryHeaderRow}>
              <Text style={styles.telemetryTitle}>Live GPS Telemetry</Text>
              <TouchableOpacity
                testID="toggle-auto-gps-button"
                style={[styles.autoGpsPill, !autoGpsEnabled && styles.autoGpsPillPaused]}
                onPress={() => setAutoGpsEnabled((prev) => !prev)}
                activeOpacity={0.85}
              >
                <Text
                  style={[
                    styles.autoGpsPillText,
                    !autoGpsEnabled && styles.autoGpsPillTextPaused,
                  ]}
                >
                  {autoGpsEnabled ? 'Auto-GPS: ON' : 'Auto-GPS: PAUSED'}
                </Text>
              </TouchableOpacity>
            </View>
            <Text style={styles.telemetrySub}>
              {lastLocation
                ? `Last ping: ${lastLocation.latitude.toFixed(4)}, ${lastLocation.longitude.toFixed(4)}`
                : 'Streaming live transit location every 5s'}
            </Text>
          </View>
          <TouchableOpacity
            testID="send-gps-ping-button"
            style={styles.telemetryBtn}
            onPress={() => void handleSendLocationPing()}
            disabled={locationMutation.isPending}
            activeOpacity={0.85}
          >
            {locationMutation.isPending ? (
              <ActivityIndicator size="small" color={colors.brand[700]} />
            ) : (
              <Text style={styles.telemetryBtnText}>Ping GPS</Text>
            )}
          </TouchableOpacity>
        </View>

        {/* Handover OTP & COD Completion */}
        {isPickedUp ? (
          <View style={styles.otpSection}>
            <Text style={styles.otpHeader}>
              Ask Customer for 6-Digit Handover OTP
            </Text>
            <TextInput
              testID="handover-otp-input"
              style={styles.otpField}
              placeholder="Enter 6-digit PIN"
              placeholderTextColor={colors.neutral[400]}
              keyboardType="number-pad"
              maxLength={6}
              value={otpInput}
              onChangeText={(text) => {
                setOtpInput(text.replace(/[^0-9]/g, ''));
                if (otpError) {
                  setOtpError(null);
                }
              }}
            />

            {isCod ? (
              <TouchableOpacity
                testID="cod-confirm-checkbox"
                style={[
                  styles.codConfirmRow,
                  codCashCollected && styles.codConfirmRowChecked,
                ]}
                onPress={() => {
                  setCodCashCollected((prev) => !prev);
                  if (otpError) {
                    setOtpError(null);
                  }
                }}
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityLabel="Confirm COD Cash Collected"
              >
                <View
                  style={[
                    styles.checkboxBox,
                    codCashCollected && styles.checkboxBoxChecked,
                  ]}
                >
                  {codCashCollected ? (
                    <Icon name="check" size={12} color="#ffffff" />
                  ) : null}
                </View>
                <Text style={styles.codConfirmText}>
                  I have collected {formatRupees(delivery.order.totalAmount)} in cash
                  from the customer
                </Text>
              </TouchableOpacity>
            ) : null}

            {otpError ? (
              <View style={styles.errorBanner} testID="handover-otp-error">
                <Icon name="alert" size={15} color={colors.status.error} />
                <Text style={styles.errorBannerText}>{otpError}</Text>
              </View>
            ) : null}

            <TouchableOpacity
              testID="complete-delivery-button"
              style={[
                styles.completeBtn,
                deliveredMutation.isPending && styles.btnDisabled,
              ]}
              onPress={() => void handleCompleteDelivery()}
              disabled={deliveredMutation.isPending}
              activeOpacity={0.85}
            >
              {deliveredMutation.isPending ? (
                <ActivityIndicator size="small" color="#ffffff" />
              ) : (
                <Text style={styles.primaryBtnText}>Complete Delivery</Text>
              )}
            </TouchableOpacity>
          </View>
        ) : null}
      </View>
      </ScrollView>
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
    paddingBottom: spacing.xl,
  },
  statusBar: {
    backgroundColor: colors.brand[800],
    borderRadius: radii.xl,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  statusLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.brand[200],
    letterSpacing: 0.5,
  },
  stageTitle: {
    fontSize: typography.fontSize.subheading,
    fontWeight: '900',
    color: '#ffffff',
    marginTop: 4,
  },
  paymentBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderRadius: radii.lg,
    padding: spacing.md,
    borderWidth: 1,
    marginBottom: spacing.md,
  },
  codBanner: {
    backgroundColor: '#fffbeb',
    borderColor: '#fde68a',
  },
  prepaidBanner: {
    backgroundColor: colors.brand[50],
    borderColor: colors.brand[200],
  },
  paymentTextWrap: {
    flex: 1,
  },
  paymentTitle: {
    fontSize: typography.fontSize.caption,
    fontWeight: '800',
  },
  navBtn: {
    marginTop: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: colors.brand[50],
    borderWidth: 1,
    borderColor: colors.brand[200],
    borderRadius: radii.md,
    paddingVertical: 10,
    paddingHorizontal: spacing.md,
  },
  navBtnText: {
    fontSize: typography.fontSize.caption,
    fontWeight: '800',
    color: colors.brand[700],
  },
  telemetryHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    flexWrap: 'wrap',
  },
  autoGpsPill: {
    backgroundColor: colors.brand[100],
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radii.full,
  },
  autoGpsPillPaused: {
    backgroundColor: colors.neutral[200],
  },
  autoGpsPillText: {
    fontSize: 10,
    fontWeight: '800',
    color: colors.brand[800],
  },
  autoGpsPillTextPaused: {
    color: colors.neutral[700],
  },
  paymentSubtitle: {
    fontSize: 11,
    color: colors.neutral[600],
    marginTop: 2,
  },
  successBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.brand[50],
    borderWidth: 1,
    borderColor: colors.brand[200],
    borderRadius: radii.md,
    padding: spacing.sm,
    marginBottom: spacing.md,
  },
  successBannerText: {
    flex: 1,
    fontSize: typography.fontSize.caption,
    color: colors.brand[800],
    fontWeight: '700',
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
    borderRadius: radii.md,
    padding: spacing.sm,
    marginBottom: spacing.sm,
  },
  errorBannerText: {
    flex: 1,
    fontSize: typography.fontSize.caption,
    color: colors.status.error,
    fontWeight: '600',
  },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: radii.xl,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    marginBottom: spacing.md,
  },
  cardHighlight: {
    borderColor: colors.brand[600],
    borderWidth: 2,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  cardSection: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.neutral[500],
    letterSpacing: 0.5,
  },
  doneBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.brand[50],
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radii.full,
  },
  doneBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: colors.brand[700],
  },
  locName: {
    fontSize: typography.fontSize.subheading,
    fontWeight: '800',
    color: colors.neutral[900],
    marginTop: 6,
  },
  locAddress: {
    fontSize: typography.fontSize.body,
    color: colors.neutral[600],
    marginTop: 4,
    lineHeight: 20,
  },
  itemsCount: {
    fontSize: typography.fontSize.caption,
    color: colors.neutral[500],
    fontWeight: '600',
    marginTop: 6,
  },
  phoneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
  },
  locPhone: {
    fontSize: typography.fontSize.body,
    color: colors.brand[700],
    fontWeight: '700',
  },
  telemetryBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.neutral[50],
    borderWidth: 1,
    borderColor: colors.neutral[200],
    borderRadius: radii.lg,
    padding: spacing.sm,
    marginTop: spacing.md,
  },
  telemetryCopy: {
    flex: 1,
    paddingRight: spacing.sm,
  },
  telemetryTitle: {
    fontSize: typography.fontSize.caption,
    fontWeight: '800',
    color: colors.neutral[800],
  },
  telemetrySub: {
    fontSize: 11,
    color: colors.neutral[500],
    marginTop: 2,
  },
  telemetryBtn: {
    backgroundColor: colors.brand[50],
    borderWidth: 1,
    borderColor: colors.brand[300],
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radii.md,
    minWidth: 78,
    alignItems: 'center',
  },
  telemetryBtnText: {
    fontSize: typography.fontSize.caption,
    fontWeight: '800',
    color: colors.brand[700],
  },
  primaryBtn: {
    backgroundColor: colors.brand[600],
    paddingVertical: 13,
    borderRadius: radii.lg,
    alignItems: 'center',
    marginTop: spacing.md,
  },
  completeBtn: {
    backgroundColor: colors.brand[600],
    paddingVertical: 14,
    borderRadius: radii.lg,
    alignItems: 'center',
  },
  btnDisabled: {
    opacity: 0.65,
  },
  primaryBtnText: {
    color: '#ffffff',
    fontWeight: '800',
    fontSize: typography.fontSize.body,
  },
  otpSection: {
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.neutral[200],
  },
  otpHeader: {
    fontSize: typography.fontSize.body,
    fontWeight: '800',
    color: colors.neutral[900],
    textAlign: 'center',
    marginBottom: spacing.sm,
  },
  otpField: {
    backgroundColor: colors.neutral[50],
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.neutral[300],
    padding: 12,
    fontSize: 22,
    fontWeight: '900',
    textAlign: 'center',
    letterSpacing: 6,
    color: colors.neutral[900],
    marginBottom: spacing.sm,
  },
  codConfirmRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: '#fffbeb',
    borderWidth: 1,
    borderColor: '#fde68a',
    borderRadius: radii.md,
    padding: spacing.sm,
    marginBottom: spacing.sm,
  },
  codConfirmRowChecked: {
    backgroundColor: colors.brand[50],
    borderColor: colors.brand[300],
  },
  checkboxBox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: colors.accent.amberDark,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff',
  },
  checkboxBoxChecked: {
    borderColor: colors.brand[600],
    backgroundColor: colors.brand[600],
  },
  codConfirmText: {
    flex: 1,
    fontSize: typography.fontSize.caption,
    fontWeight: '700',
    color: colors.neutral[800],
  },
});
