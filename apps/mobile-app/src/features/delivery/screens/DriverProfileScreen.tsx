import React, { useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { UserRole } from '@yourmart/shared-types';
import {
  ErrorState,
  Icon,
  LoadingState,
  RatingBadge,
  StarRating,
} from '../../../components';
import { colors, radii, spacing, theme, typography } from '../../../theme';
import { useDriverSessionStore } from '../../../stores/delivery/driverSessionStore';
import { useSessionRegistryStore } from '../../../stores/sessionRegistryStore';
import { mobileAuthService } from '../../../services/authService';
import { extractDeliveryErrorMessage } from '../api/deliveryApi';
import { useDeliveryPartnerBootstrapQuery, useRiderReviewsQuery } from '../hooks/useDeliveryQueries';
import { useFeatureFlags } from '../../../hooks/useFeatureFlags';

export function DriverProfileScreen() {
  const [loggingOut, setLoggingOut] = useState(false);

  const isOnline = useDriverSessionStore((state) => state.isOnline);
  const lastLocation = useDriverSessionStore((state) => state.lastLocation);
  const openAccountSelector = useSessionRegistryStore((state) => state.openAccountSelector);
  const deliverySession = useSessionRegistryStore(
    (state) => state.sessions[UserRole.DELIVERY_PARTNER],
  );

  const bootstrapQuery = useDeliveryPartnerBootstrapQuery();
  const { ratingsReviewsEnabled } = useFeatureFlags(UserRole.DELIVERY_PARTNER);
  const riderReviewsQuery = useRiderReviewsQuery(
    Boolean(bootstrapQuery.data?.partner) && ratingsReviewsEnabled,
  );

  async function handleLogoutDeliverySlot() {
    setLoggingOut(true);
    try {
      await mobileAuthService.logoutAccount(UserRole.DELIVERY_PARTNER);
    } finally {
      setLoggingOut(false);
    }
  }

  if (bootstrapQuery.isLoading) {
    return <LoadingState message="Loading partner profile..." />;
  }

  if (bootstrapQuery.isError) {
    return (
      <ErrorState
        title="Unable to load profile"
        message={extractDeliveryErrorMessage(
          bootstrapQuery.error,
          'Could not load your delivery partner profile.',
        )}
        onRetry={() => void bootstrapQuery.refetch()}
      />
    );
  }

  const user = bootstrapQuery.data?.user ?? deliverySession?.user ?? null;
  const partner = bootstrapQuery.data?.partner ?? null;
  const isVerified = Boolean(partner?.isVerified);

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Identity & Verification Card */}
      <View style={styles.card} testID="driver-profile-card">
        <View style={styles.profileHeader}>
          <View style={styles.avatar}>
            <Icon name="bike" size={26} color={colors.brand[700]} />
          </View>
          <View style={styles.profileInfo}>
            <Text style={styles.name}>{user?.name || 'Delivery Partner'}</Text>
            <Text style={styles.subtext}>
              {user?.phone ? `+91 ${user.phone}` : 'Authenticated Partner'}
            </Text>
            <View style={styles.verifiedRow}>
              <Icon
                name={isVerified ? 'shield' : 'clock'}
                size={13}
                color={isVerified ? colors.brand[700] : colors.accent.amberDark}
              />
              <Text
                testID="partner-verification-status"
                style={[
                  styles.verifiedBadge,
                  { color: isVerified ? colors.brand[700] : colors.accent.amberDark },
                ]}
              >
                {isVerified ? 'KYC Verified Partner' : 'KYC Pending Verification'}
              </Text>
            </View>
          </View>
        </View>
      </View>

      {/* Vehicle & Shift Status */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Vehicle & Shift Details</Text>

        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Partner ID</Text>
          <Text style={styles.infoValue}>
            {partner?.id ? partner.id.slice(0, 8).toUpperCase() : 'Not Registered'}
          </Text>
        </View>

        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Vehicle Type</Text>
          <Text style={styles.infoValue}>{partner?.vehicleType || 'BIKE'}</Text>
        </View>

        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Shift Availability</Text>
          <Text
            style={[
              styles.infoValue,
              { color: isOnline ? colors.brand[700] : colors.neutral[600] },
            ]}
          >
            {isOnline ? 'Online' : 'Offline'}
          </Text>
        </View>

        <View style={[styles.infoRow, styles.infoRowLast]}>
          <Text style={styles.infoLabel}>Last GPS Fix</Text>
          <Text style={styles.infoValue}>
            {lastLocation
              ? `${lastLocation.latitude.toFixed(4)}, ${lastLocation.longitude.toFixed(4)}`
              : 'Not shared yet'}
          </Text>
        </View>
      </View>

      {/* Rider Ratings & Compliments */}
      {ratingsReviewsEnabled ? (
      <View style={styles.card} testID="driver-ratings-card">
        <View style={styles.ratingsHeaderRow}>
          <Text style={styles.sectionTitle}>Customer Ratings</Text>
          <RatingBadge
            averageRating={riderReviewsQuery.data?.summary.averageRating}
            ratingCount={riderReviewsQuery.data?.summary.ratingCount}
          />
        </View>
        {riderReviewsQuery.data?.summary.topTags &&
        riderReviewsQuery.data.summary.topTags.length > 0 ? (
          <View style={styles.complimentRow}>
            {riderReviewsQuery.data.summary.topTags.map((tagItem) => (
              <View key={tagItem.tag} style={styles.complimentPill}>
                <Text style={styles.complimentText}>
                  {tagItem.tag.replace(/_/g, ' ')} ({tagItem.count})
                </Text>
              </View>
            ))}
          </View>
        ) : null}
        {riderReviewsQuery.data && riderReviewsQuery.data.items.length > 0 ? (
          <View style={styles.recentReviewsList}>
            {riderReviewsQuery.data.items.slice(0, 3).map((rev) => (
              <View key={rev.id} style={styles.recentReviewRow}>
                <View style={styles.recentReviewTop}>
                  <Text style={styles.recentReviewOrder}>#{rev.orderNumber}</Text>
                  <StarRating value={rev.rating} size={13} />
                </View>
                {rev.comment ? (
                  <Text style={styles.recentReviewComment}>{rev.comment}</Text>
                ) : null}
              </View>
            ))}
          </View>
        ) : (
          <Text style={styles.workspaceHint}>
            Complete deliveries to start receiving customer ratings and compliments.
          </Text>
        )}
      </View>
      ) : null}

      {/* Workspace & Session Actions */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Workspace & Session</Text>
        <Text style={styles.workspaceHint}>
          Your Delivery Partner session is isolated from Customer and Vendor accounts on
          this device.
        </Text>

        <TouchableOpacity
          testID="driver-switch-workspace-button"
          style={styles.switchBtn}
          onPress={() => void openAccountSelector()}
          activeOpacity={0.85}
        >
          <Icon name="user" size={16} color={colors.neutral[800]} />
          <Text style={styles.switchBtnText}>Switch Account / Workspace</Text>
        </TouchableOpacity>

        <TouchableOpacity
          testID="driver-logout-button"
          style={styles.logoutBtn}
          onPress={() => void handleLogoutDeliverySlot()}
          disabled={loggingOut}
          activeOpacity={0.85}
        >
          {loggingOut ? (
            <ActivityIndicator size="small" color={colors.status.error} />
          ) : (
            <>
              <Icon name="log-out" size={16} color={colors.status.error} />
              <Text style={styles.logoutBtnText}>Sign Out Delivery Partner Only</Text>
            </>
          )}
        </TouchableOpacity>
      </View>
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
  card: {
    backgroundColor: '#ffffff',
    borderRadius: radii.xl,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.neutral[200],
  },
  profileHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.brand[50],
    borderWidth: 1,
    borderColor: colors.brand[200],
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileInfo: {
    marginLeft: spacing.sm,
    flex: 1,
  },
  name: {
    fontSize: typography.fontSize.subheading,
    fontWeight: '800',
    color: colors.neutral[900],
  },
  subtext: {
    fontSize: typography.fontSize.caption,
    color: colors.neutral[600],
    marginTop: 2,
  },
  verifiedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 6,
  },
  verifiedBadge: {
    fontSize: typography.fontSize.caption,
    fontWeight: '700',
  },
  sectionTitle: {
    fontSize: typography.fontSize.subheading,
    fontWeight: '800',
    color: colors.neutral[900],
    marginBottom: spacing.sm,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: colors.neutral[100],
  },
  infoRowLast: {
    borderBottomWidth: 0,
    paddingBottom: 2,
  },
  infoLabel: {
    fontSize: typography.fontSize.caption,
    color: colors.neutral[500],
    fontWeight: '600',
  },
  infoValue: {
    fontSize: typography.fontSize.caption,
    fontWeight: '700',
    color: colors.neutral[900],
  },
  workspaceHint: {
    fontSize: typography.fontSize.caption,
    color: colors.neutral[500],
    lineHeight: 18,
    marginBottom: spacing.md,
  },
  switchBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    backgroundColor: colors.neutral[100],
    borderWidth: 1,
    borderColor: colors.neutral[300],
    borderRadius: radii.lg,
    paddingVertical: 13,
    marginBottom: spacing.sm,
  },
  switchBtnText: {
    fontSize: typography.fontSize.body,
    fontWeight: '700',
    color: colors.neutral[900],
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
    borderRadius: radii.lg,
    paddingVertical: 13,
  },
  logoutBtnText: {
    fontSize: typography.fontSize.body,
    fontWeight: '700',
    color: colors.status.error,
  },
  ratingsHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.xs,
  },
  complimentRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: spacing.sm,
  },
  complimentPill: {
    backgroundColor: colors.brand[50],
    borderWidth: 1,
    borderColor: colors.brand[200],
    borderRadius: radii.full,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  complimentText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.brand[700],
  },
  recentReviewsList: {
    gap: spacing.sm,
  },
  recentReviewRow: {
    borderTopWidth: 1,
    borderTopColor: colors.neutral[100],
    paddingTop: spacing.xs,
    gap: 3,
  },
  recentReviewTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  recentReviewOrder: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.neutral[800],
  },
  recentReviewComment: {
    fontSize: 12,
    color: colors.neutral[600],
  },
});
