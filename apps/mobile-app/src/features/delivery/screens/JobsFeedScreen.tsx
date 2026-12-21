import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { CompositeScreenProps } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { UserRole } from '@yourmart/shared-types';
import {
  EmptyState,
  ErrorState,
  Icon,
  LoadingState,
} from '../../../components';
import {
  DeliveryStackParamList,
  DeliveryTabParamList,
} from '../../../navigation/types';
import { colors, radii, spacing, theme, typography } from '../../../theme';
import { useDriverSessionStore } from '../../../stores/delivery/driverSessionStore';
import { useSessionRegistryStore } from '../../../stores/sessionRegistryStore';
import {
  AvailableDeliveryJob,
  extractDeliveryErrorMessage,
  isDeliveryConflictError,
  PendingDeliveryOffer,
} from '../api/deliveryApi';
import {
  useAcceptJobMutation,
  useAvailableJobsQuery,
  usePendingOffersQuery,
  useRejectJobMutation,
  useUpdateAvailabilityMutation,
} from '../hooks/useDeliveryQueries';
import { REALTIME_EVENTS, realtimeClient } from '../../../services/realtime';
import { useFeatureFlags } from '../../../hooks/useFeatureFlags';

export type JobsFeedScreenProps = CompositeScreenProps<
  BottomTabScreenProps<DeliveryTabParamList, 'DeliveryJobsTab'>,
  NativeStackScreenProps<DeliveryStackParamList>
>;

const FALLBACK_COORDINATES = {
  latitude: 12.9716,
  longitude: 77.5946,
};

export function JobsFeedScreen({ navigation }: JobsFeedScreenProps) {
  const isOnline = useDriverSessionStore((state) => state.isOnline);
  const lastLocation = useDriverSessionStore((state) => state.lastLocation);
  const activeDeliveryId = useDriverSessionStore((state) => state.activeDeliveryId);
  const deliverySession = useSessionRegistryStore(
    (state) => state.sessions[UserRole.DELIVERY_PARTNER],
  );

  const [claimingJobId, setClaimingJobId] = useState<string | null>(null);
  const [feedbackBanner, setFeedbackBanner] = useState<{
    type: 'conflict' | 'error';
    message: string;
  } | null>(null);

  const availabilityMutation = useUpdateAvailabilityMutation();
  const acceptJobMutation = useAcceptJobMutation();
  const rejectJobMutation = useRejectJobMutation();
  const { autoDispatchEnabled } = useFeatureFlags(UserRole.DELIVERY_PARTNER);
  const jobsQuery = useAvailableJobsQuery(isOnline);
  const offersQuery = usePendingOffersQuery(isOnline && autoDispatchEnabled);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!isOnline) {
      return;
    }
    const unsubscribe = realtimeClient.onEvent((msg) => {
      if (
        msg.event === REALTIME_EVENTS.DELIVERY_OFFER_RECEIVED ||
        msg.event === REALTIME_EVENTS.DELIVERY_OFFER_EXPIRED
      ) {
        void offersQuery.refetch();
        void jobsQuery.refetch();
      }
    });
    return unsubscribe;
  }, [isOnline]);

  const activeOffers = (offersQuery.data ?? []).filter((offer) => {
    const exp = new Date(offer.expiresAt).getTime();
    return Number.isFinite(exp) ? exp > nowMs : true;
  });

  useEffect(() => {
    if (activeOffers.length === 0) {
      return;
    }
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, [activeOffers.length]);

  async function handleAcceptOffer(offer: PendingDeliveryOffer) {
    setFeedbackBanner(null);
    setClaimingJobId(offer.deliveryId);
    try {
      await acceptJobMutation.mutateAsync(offer.deliveryId);
      navigation.navigate('DeliveryActiveTripTab');
    } catch (error) {
      setFeedbackBanner({
        type: isDeliveryConflictError(error) ? 'conflict' : 'error',
        message: extractDeliveryErrorMessage(
          error,
          'This delivery offer expired or was claimed by another partner.',
        ),
      });
      void offersQuery.refetch();
    } finally {
      setClaimingJobId(null);
    }
  }

  async function handleRejectOffer(offer: PendingDeliveryOffer) {
    setFeedbackBanner(null);
    try {
      await rejectJobMutation.mutateAsync({
        deliveryId: offer.deliveryId,
        reason: 'Declined by rider',
      });
    } catch (error) {
      setFeedbackBanner({
        type: 'error',
        message: extractDeliveryErrorMessage(error, 'Could not decline this offer.'),
      });
    }
  }

  async function handleToggleAvailability() {
    setFeedbackBanner(null);
    const nextOnline = !isOnline;
    const coords = lastLocation ?? FALLBACK_COORDINATES;
    try {
      await availabilityMutation.mutateAsync({
        isOnline: nextOnline,
        latitude: coords.latitude,
        longitude: coords.longitude,
      });
    } catch (error) {
      setFeedbackBanner({
        type: 'error',
        message: extractDeliveryErrorMessage(
          error,
          'Could not update your online availability. Please try again.',
        ),
      });
    }
  }

  async function handleAcceptJob(job: AvailableDeliveryJob) {
    setFeedbackBanner(null);
    setClaimingJobId(job.deliveryId);
    try {
      await acceptJobMutation.mutateAsync(job.deliveryId);
      navigation.navigate('DeliveryActiveTripTab');
    } catch (error) {
      const conflict = isDeliveryConflictError(error);
      setFeedbackBanner({
        type: conflict ? 'conflict' : 'error',
        message: extractDeliveryErrorMessage(
          error,
          'Unable to claim this delivery job. Please try another dispatch.',
        ),
      });
    } finally {
      setClaimingJobId(null);
    }
  }

  const jobs = jobsQuery.data ?? [];

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Online / Offline Availability Control */}
      <View style={styles.availabilityCard} testID="availability-card">
        <View style={styles.availabilityCopy}>
          <Text style={styles.driverName}>
            {deliverySession?.user.name || 'Delivery Partner'}
          </Text>
          <View style={styles.statusRow}>
            <View
              style={[
                styles.statusDot,
                { backgroundColor: isOnline ? colors.brand[600] : colors.status.error },
              ]}
            />
            <Text
              testID="availability-status-text"
              style={[
                styles.statusText,
                { color: isOnline ? colors.brand[700] : colors.status.error },
              ]}
            >
              {isOnline ? 'Online & Receiving Jobs' : 'Offline'}
            </Text>
          </View>
          {lastLocation ? (
            <Text style={styles.coordsText}>
              GPS: {lastLocation.latitude.toFixed(4)}, {lastLocation.longitude.toFixed(4)}
            </Text>
          ) : null}
        </View>

        <TouchableOpacity
          testID="availability-toggle-button"
          style={[
            styles.togglePill,
            isOnline ? styles.togglePillOnline : styles.togglePillOffline,
          ]}
          onPress={() => void handleToggleAvailability()}
          disabled={availabilityMutation.isPending}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel={isOnline ? 'Go Offline' : 'Go Online'}
        >
          {availabilityMutation.isPending ? (
            <ActivityIndicator size="small" color="#ffffff" />
          ) : (
            <Text style={styles.togglePillText}>
              {isOnline ? 'Go Offline' : 'Go Online'}
            </Text>
          )}
        </TouchableOpacity>
      </View>

      {activeDeliveryId ? (
        <TouchableOpacity
          testID="active-trip-shortcut-banner"
          style={styles.activeBanner}
          onPress={() => navigation.navigate('DeliveryActiveTripTab')}
          activeOpacity={0.85}
        >
          <View style={styles.activeBannerLeft}>
            <Icon name="navigation" size={18} color="#ffffff" />
            <View>
              <Text style={styles.activeBannerTitle}>Active Delivery In Progress</Text>
              <Text style={styles.activeBannerSub}>
                Tap to open navigation & handover OTP
              </Text>
            </View>
          </View>
          <Icon name="arrow-right" size={18} color="#ffffff" />
        </TouchableOpacity>
      ) : null}

      {feedbackBanner ? (
        <View
          testID={
            feedbackBanner.type === 'conflict'
              ? 'job-claim-conflict-banner'
              : 'job-claim-error-banner'
          }
          style={[
            styles.feedbackBanner,
            feedbackBanner.type === 'conflict'
              ? styles.conflictBanner
              : styles.errorBanner,
          ]}
        >
          <Icon
            name="alert"
            size={16}
            color={
              feedbackBanner.type === 'conflict'
                ? colors.accent.amberDark
                : colors.status.error
            }
          />
          <Text
            style={[
              styles.feedbackText,
              {
                color:
                  feedbackBanner.type === 'conflict'
                    ? colors.accent.amberDark
                    : colors.status.error,
              },
            ]}
          >
            {feedbackBanner.message}
          </Text>
        </View>
      ) : null}

      {autoDispatchEnabled && activeOffers.length > 0 ? (
        <View style={styles.offersSection} testID="auto-dispatch-offers-section">
          {activeOffers.map((offer) => {
            const expiresMs = new Date(offer.expiresAt).getTime();
            const secondsLeft = Math.max(0, Math.ceil((expiresMs - nowMs) / 1000));
            const progressPct = Math.min(100, Math.max(0, (secondsLeft / 30) * 100));

            return (
              <View
                key={offer.assignmentId}
                style={styles.offerCard}
                testID={`dispatch-offer-card-${offer.deliveryId}`}
              >
                <View style={styles.offerTopRow}>
                  <Text style={styles.offerBadgeText}>AUTO-DISPATCH OFFER</Text>
                  <View style={styles.offerTimerPill}>
                    <Icon name="clock" size={12} color="#ffffff" />
                    <Text style={styles.offerTimerText}>{secondsLeft}s</Text>
                  </View>
                </View>

                <View style={styles.offerProgressTrack}>
                  <View
                    style={[styles.offerProgressFill, { width: `${progressPct}%` }]}
                  />
                </View>

                <Text style={styles.offerShopName}>{offer.shop.name}</Text>
                <Text style={styles.offerMeta}>
                  {offer.shop.street}, {offer.shop.city} → {offer.dropArea}
                </Text>
                <Text style={styles.offerPayout}>
                  Est. Payout ₹{offer.estimatedPayout} · {offer.itemCount} item(s)
                </Text>

                <View style={styles.offerActions}>
                  <TouchableOpacity
                    testID={`offer-decline-${offer.deliveryId}`}
                    style={styles.offerDeclineBtn}
                    onPress={() => void handleRejectOffer(offer)}
                    disabled={rejectJobMutation.isPending}
                  >
                    <Text style={styles.offerDeclineText}>Decline</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    testID={`offer-accept-${offer.deliveryId}`}
                    style={styles.offerAcceptBtn}
                    onPress={() => void handleAcceptOffer(offer)}
                    disabled={claimingJobId === offer.deliveryId}
                  >
                    <Text style={styles.offerAcceptText}>
                      {claimingJobId === offer.deliveryId ? 'Accepting...' : 'Accept Now'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          })}
        </View>
      ) : null}

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Available Dispatches ({jobs.length})</Text>
        {isOnline ? (
          <TouchableOpacity
            testID="refresh-jobs-button"
            style={styles.refreshBtn}
            onPress={() => void jobsQuery.refetch()}
            disabled={jobsQuery.isFetching}
            activeOpacity={0.8}
          >
            <Icon name="refresh" size={14} color={colors.brand[700]} />
            <Text style={styles.refreshBtnText}>
              {jobsQuery.isFetching ? 'Syncing...' : 'Refresh'}
            </Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {!isOnline ? (
        <EmptyState
          icon="bike"
          title="You are currently offline"
          description="Go online above to share your GPS location and receive nearby customer delivery dispatches."
          actionLabel="Go Online Now"
          onAction={() => void handleToggleAvailability()}
        />
      ) : jobsQuery.isLoading ? (
        <LoadingState variant="skeleton" skeletonCount={3} />
      ) : jobsQuery.isError ? (
        <ErrorState
          title="Unable to load delivery jobs"
          message={extractDeliveryErrorMessage(
            jobsQuery.error,
            'Could not fetch nearby dispatches. Check your network and try again.',
          )}
          onRetry={() => void jobsQuery.refetch()}
        />
      ) : jobs.length === 0 ? (
        <EmptyState
          icon="package"
          title="No orders in dispatch queue"
          description="New delivery jobs will appear here automatically as nearby shops mark orders ready."
          actionLabel="Refresh Queue"
          onAction={() => void jobsQuery.refetch()}
        />
      ) : (
        jobs.map((job) => {
          const isClaimingThis =
            acceptJobMutation.isPending && claimingJobId === job.deliveryId;
          return (
            <View
              key={job.deliveryId}
              style={styles.jobCard}
              testID={`job-card-${job.deliveryId}`}
            >
              <View style={styles.jobHeader}>
                <View style={styles.jobTitleWrap}>
                  <Text style={styles.orderNumber}>{job.orderNumber}</Text>
                  <Text style={styles.shopName}>{job.shop.name}</Text>
                </View>
                <View style={styles.payoutBadge}>
                  <Text style={styles.payoutText}>₹{job.estimatedPayout}</Text>
                </View>
              </View>

              <View style={styles.routeBox}>
                <View style={styles.routeRow}>
                  <Icon name="store" size={14} color={colors.brand[600]} />
                  <Text style={styles.routePoint}>
                    Pickup: {job.shop.street}, {job.shop.city}
                  </Text>
                </View>
                <View style={styles.routeRow}>
                  <Icon name="pin" size={14} color={colors.accent.amberDark} />
                  <Text style={styles.routePoint}>Drop Area: {job.dropArea}</Text>
                </View>
              </View>

              <View style={styles.privacyNote}>
                <Icon name="shield" size={12} color={colors.neutral[500]} />
                <Text style={styles.privacyNoteText}>
                  Exact customer address & phone unlock after claiming this job
                </Text>
              </View>

              <View style={styles.jobFooter}>
                <Text style={styles.itemSummary}>
                  {job.itemCount} {job.itemCount === 1 ? 'Item' : 'Items'} •{' '}
                  {job.distanceToShopKm.toFixed(1)} km to shop
                </Text>
                <TouchableOpacity
                  testID={`accept-job-button-${job.deliveryId}`}
                  style={[
                    styles.acceptBtn,
                    acceptJobMutation.isPending && styles.acceptBtnDisabled,
                  ]}
                  onPress={() => void handleAcceptJob(job)}
                  disabled={acceptJobMutation.isPending}
                  activeOpacity={0.85}
                  accessibilityRole="button"
                  accessibilityLabel={`Accept Job ${job.orderNumber}`}
                >
                  {isClaimingThis ? (
                    <ActivityIndicator size="small" color="#ffffff" />
                  ) : (
                    <Text style={styles.acceptBtnText}>Accept Job</Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          );
        })
      )}
    </ScrollView>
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
  availabilityCard: {
    backgroundColor: '#ffffff',
    borderRadius: radii.xl,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  availabilityCopy: {
    flex: 1,
    paddingRight: spacing.sm,
  },
  driverName: {
    fontSize: typography.fontSize.subheading,
    fontWeight: '800',
    color: colors.neutral[900],
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  statusText: {
    fontSize: typography.fontSize.caption,
    fontWeight: '700',
  },
  coordsText: {
    fontSize: 11,
    color: colors.neutral[500],
    marginTop: 4,
  },
  togglePill: {
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    borderRadius: radii.full,
    minWidth: 100,
    alignItems: 'center',
    justifyContent: 'center',
  },
  togglePillOnline: {
    backgroundColor: colors.brand[600],
  },
  togglePillOffline: {
    backgroundColor: colors.neutral[700],
  },
  togglePillText: {
    color: '#ffffff',
    fontSize: typography.fontSize.caption,
    fontWeight: '800',
  },
  activeBanner: {
    backgroundColor: colors.brand[800],
    borderRadius: radii.lg,
    padding: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  activeBannerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flex: 1,
  },
  activeBannerTitle: {
    color: '#ffffff',
    fontSize: typography.fontSize.body,
    fontWeight: '800',
  },
  activeBannerSub: {
    color: colors.brand[100],
    fontSize: typography.fontSize.caption,
    marginTop: 2,
  },
  feedbackBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    borderRadius: radii.lg,
    padding: spacing.sm,
    marginBottom: spacing.md,
    borderWidth: 1,
  },
  conflictBanner: {
    backgroundColor: '#fffbeb',
    borderColor: '#fde68a',
  },
  errorBanner: {
    backgroundColor: '#fef2f2',
    borderColor: '#fecaca',
  },
  feedbackText: {
    flex: 1,
    fontSize: typography.fontSize.caption,
    fontWeight: '700',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  sectionTitle: {
    fontSize: typography.fontSize.subheading,
    fontWeight: '800',
    color: colors.neutral[800],
  },
  refreshBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.brand[50],
    borderWidth: 1,
    borderColor: colors.brand[200],
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radii.full,
  },
  refreshBtnText: {
    fontSize: typography.fontSize.caption,
    fontWeight: '700',
    color: colors.brand[700],
  },
  offersSection: {
    marginBottom: spacing.md,
    gap: spacing.sm,
  },
  offerCard: {
    backgroundColor: colors.brand[900],
    borderRadius: radii.xl,
    padding: spacing.md,
    borderWidth: 1.5,
    borderColor: colors.brand[500],
  },
  offerTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  offerBadgeText: {
    fontSize: 11,
    fontWeight: '900',
    color: colors.brand[200],
    letterSpacing: 0.6,
  },
  offerTimerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.accent.amberDark,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: radii.full,
  },
  offerTimerText: {
    fontSize: 12,
    fontWeight: '900',
    color: '#ffffff',
  },
  offerProgressTrack: {
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.2)',
    overflow: 'hidden',
    marginBottom: spacing.sm,
  },
  offerProgressFill: {
    height: '100%',
    backgroundColor: colors.accent.amber,
  },
  offerShopName: {
    fontSize: typography.fontSize.subheading,
    fontWeight: '800',
    color: '#ffffff',
  },
  offerMeta: {
    fontSize: typography.fontSize.caption,
    color: colors.brand[100],
    marginTop: 2,
  },
  offerPayout: {
    fontSize: typography.fontSize.caption,
    fontWeight: '800',
    color: '#fde68a',
    marginTop: 6,
  },
  offerActions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  offerDeclineBtn: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.14)',
    paddingVertical: 11,
    borderRadius: radii.md,
    alignItems: 'center',
  },
  offerDeclineText: {
    fontSize: typography.fontSize.caption,
    fontWeight: '800',
    color: '#ffffff',
  },
  offerAcceptBtn: {
    flex: 2,
    backgroundColor: colors.brand[500],
    paddingVertical: 11,
    borderRadius: radii.md,
    alignItems: 'center',
  },
  offerAcceptText: {
    fontSize: typography.fontSize.caption,
    fontWeight: '900',
    color: '#ffffff',
  },
  jobCard: {
    backgroundColor: '#ffffff',
    borderRadius: radii.xl,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    marginBottom: spacing.md,
  },
  jobHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  jobTitleWrap: {
    flex: 1,
    paddingRight: spacing.sm,
  },
  orderNumber: {
    fontSize: typography.fontSize.body,
    fontWeight: '800',
    color: colors.neutral[900],
  },
  shopName: {
    fontSize: typography.fontSize.caption,
    color: colors.neutral[600],
    marginTop: 2,
  },
  payoutBadge: {
    backgroundColor: colors.brand[50],
    borderWidth: 1,
    borderColor: colors.brand[200],
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radii.md,
  },
  payoutText: {
    fontSize: 16,
    fontWeight: '900',
    color: colors.brand[700],
  },
  routeBox: {
    backgroundColor: colors.neutral[50],
    borderRadius: radii.md,
    padding: 10,
    marginVertical: 10,
    gap: 6,
  },
  routeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  routePoint: {
    flex: 1,
    fontSize: typography.fontSize.caption,
    color: colors.neutral[700],
    fontWeight: '600',
  },
  privacyNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginBottom: 10,
  },
  privacyNoteText: {
    fontSize: 11,
    color: colors.neutral[500],
  },
  jobFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: colors.neutral[100],
    paddingTop: 10,
  },
  itemSummary: {
    fontSize: typography.fontSize.caption,
    color: colors.neutral[600],
    fontWeight: '600',
  },
  acceptBtn: {
    backgroundColor: colors.brand[600],
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: radii.md,
    minWidth: 104,
    alignItems: 'center',
  },
  acceptBtnDisabled: {
    opacity: 0.65,
  },
  acceptBtnText: {
    color: '#ffffff',
    fontWeight: '800',
    fontSize: typography.fontSize.caption,
  },
});
