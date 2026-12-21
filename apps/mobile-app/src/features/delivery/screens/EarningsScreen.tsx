import React from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  EmptyState,
  ErrorState,
  Icon,
  LoadingState,
} from '../../../components';
import { colors, radii, spacing, theme, typography } from '../../../theme';
import { UserRole } from '@yourmart/shared-types';
import { extractDeliveryErrorMessage } from '../api/deliveryApi';
import { useDeliveryEarningsQuery } from '../hooks/useDeliveryQueries';
import { useFeatureFlags } from '../../../hooks/useFeatureFlags';

function formatCurrencyInr(amount: number): string {
  return `₹${amount.toFixed(2)}`;
}

function formatTripTimestamp(iso?: string | null): string {
  if (!iso) {
    return 'Completed';
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return 'Completed';
  }
  return date.toLocaleString();
}

export function EarningsScreen() {
  const earningsQuery = useDeliveryEarningsQuery(true);
  const { codFloatingCashLimitEnabled } = useFeatureFlags(UserRole.DELIVERY_PARTNER);

  if (earningsQuery.isLoading) {
    return <LoadingState variant="skeleton" skeletonCount={3} />;
  }

  if (earningsQuery.isError) {
    return (
      <ErrorState
        title="Unable to load earnings"
        message={extractDeliveryErrorMessage(
          earningsQuery.error,
          'Could not fetch your payout summary. Please try again.',
        )}
        onRetry={() => void earningsQuery.refetch()}
      />
    );
  }

  const summary = earningsQuery.data;
  if (!summary) {
    return (
      <EmptyState
        icon="wallet"
        title="No earnings data yet"
        description="Complete your first delivery to see daily and lifetime payouts here."
        actionLabel="Refresh"
        onAction={() => void earningsQuery.refetch()}
      />
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.headerRow}>
        <Text style={styles.pageTitle}>Driver Payout & Earnings</Text>
        <TouchableOpacity
          testID="refresh-earnings-button"
          style={styles.refreshBtn}
          onPress={() => void earningsQuery.refetch()}
          disabled={earningsQuery.isFetching}
          activeOpacity={0.8}
        >
          <Icon name="refresh" size={14} color={colors.brand[700]} />
          <Text style={styles.refreshBtnText}>
            {earningsQuery.isFetching ? 'Syncing...' : 'Refresh'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Today's Earnings Hero Card */}
      <View style={styles.heroCard} testID="today-earnings-card">
        <Text style={styles.heroLabel}>TODAY'S PAYOUT</Text>
        <Text style={styles.heroAmount}>{formatCurrencyInr(summary.todayEarnings)}</Text>
        <Text style={styles.heroSub}>
          {summary.todayTrips} completed {summary.todayTrips === 1 ? 'trip' : 'trips'}{' '}
          today
        </Text>
      </View>

      {/* Lifetime Breakdown */}
      <View style={styles.card} testID="total-earnings-card">
        <Text style={styles.cardTitle}>Earnings Breakdown</Text>
        <View style={styles.row}>
          <Text style={styles.rowLabel}>Today's Completed Trips</Text>
          <Text style={styles.rowVal}>{summary.todayTrips}</Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.rowLabel}>Total Completed Trips</Text>
          <Text style={styles.rowVal}>{summary.totalTrips}</Text>
        </View>
        <View style={[styles.row, styles.totalRow]}>
          <Text style={styles.totalLabel}>Total Lifetime Earnings</Text>
          <Text style={styles.totalVal}>{formatCurrencyInr(summary.totalEarnings)}</Text>
        </View>
      </View>

      {/* COD Floating Cash Card */}
      {codFloatingCashLimitEnabled && typeof summary.floatingCashBalance === 'number' ? (
        <View
          style={[
            styles.card,
            summary.codLimitExceeded && styles.codLimitCardWarn,
          ]}
          testID="cod-floating-cash-card"
        >
          <View style={styles.codHeaderRow}>
            <Text style={styles.cardTitle}>COD Floating Cash</Text>
            {summary.codLimitExceeded ? (
              <View style={styles.codOverLimitPill}>
                <Text style={styles.codOverLimitText}>LIMIT REACHED</Text>
              </View>
            ) : null}
          </View>
          <View style={styles.row}>
            <Text style={styles.rowLabel}>Cash in Hand</Text>
            <Text style={styles.rowVal}>
              {formatCurrencyInr(summary.floatingCashBalance)}
            </Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.rowLabel}>Floating Cash Limit</Text>
            <Text style={styles.rowVal}>
              {formatCurrencyInr(summary.floatingCashLimit ?? 2500)}
            </Text>
          </View>
          <View style={styles.codProgressTrack}>
            <View
              style={[
                styles.codProgressFill,
                summary.codLimitExceeded && styles.codProgressFillWarn,
                {
                  width: `${Math.min(
                    100,
                    Math.max(
                      0,
                      ((summary.floatingCashBalance ?? 0) /
                        Math.max(1, summary.floatingCashLimit ?? 2500)) *
                        100,
                    ),
                  )}%`,
                },
              ]}
            />
          </View>
          {summary.codLimitExceeded ? (
            <Text style={styles.codWarnHint}>
              Deposit collected COD cash via UPI/Bank to resume receiving COD orders.
            </Text>
          ) : null}
        </View>
      ) : null}

      {/* Recent Trip History */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>
          Recent Completed Trips ({summary.recentTrips.length})
        </Text>
        {summary.recentTrips.length === 0 ? (
          <EmptyState
            icon="package"
            title="No completed trips yet"
            description="Completed deliveries will appear in your payout log."
          />
        ) : (
          summary.recentTrips.map((trip, index) => (
            <View
              key={trip.id}
              testID={`recent-trip-${trip.id}`}
              style={[
                styles.tripRow,
                index === summary.recentTrips.length - 1 && styles.tripRowLast,
              ]}
            >
              <View style={styles.tripLeft}>
                <View style={styles.tripIcon}>
                  <Icon name="check" size={14} color={colors.brand[700]} />
                </View>
                <View style={styles.tripTextWrap}>
                  <Text style={styles.tripTitle}>
                    Delivery #{trip.id.slice(0, 8).toUpperCase()}
                  </Text>
                  <Text style={styles.tripMeta}>
                    {formatTripTimestamp(trip.deliveredAt ?? trip.createdAt)}
                  </Text>
                </View>
              </View>
              <View style={styles.deliveredPill}>
                <Text style={styles.deliveredPillText}>{trip.status}</Text>
              </View>
            </View>
          ))
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.surface.background,
  },
  codLimitCardWarn: {
    borderColor: '#f59e0b',
    backgroundColor: '#fffbeb',
  },
  codHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  codOverLimitPill: {
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radii.full,
  },
  codOverLimitText: {
    fontSize: 10,
    fontWeight: '800',
    color: colors.status.error,
  },
  codProgressTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.neutral[200],
    overflow: 'hidden',
    marginTop: spacing.sm,
  },
  codProgressFill: {
    height: '100%',
    backgroundColor: colors.brand[600],
  },
  codProgressFillWarn: {
    backgroundColor: colors.status.error,
  },
  codWarnHint: {
    fontSize: 11,
    color: colors.accent.amberDark,
    fontWeight: '700',
    marginTop: spacing.xs,
  },
  content: {
    padding: spacing.md,
    paddingBottom: spacing.xl,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  pageTitle: {
    fontSize: typography.fontSize.heading,
    fontWeight: '800',
    color: colors.neutral[900],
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
  heroCard: {
    backgroundColor: colors.brand[800],
    borderRadius: radii.xl,
    padding: spacing.lg,
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  heroLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.brand[200],
    letterSpacing: 1,
  },
  heroAmount: {
    fontSize: 34,
    fontWeight: '900',
    color: '#ffffff',
    marginVertical: 6,
  },
  heroSub: {
    fontSize: typography.fontSize.caption,
    color: colors.brand[100],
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
  cardTitle: {
    fontSize: typography.fontSize.subheading,
    fontWeight: '800',
    color: colors.neutral[900],
    marginBottom: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
  },
  rowLabel: {
    fontSize: typography.fontSize.body,
    color: colors.neutral[600],
  },
  rowVal: {
    fontSize: typography.fontSize.body,
    fontWeight: '700',
    color: colors.neutral[900],
  },
  totalRow: {
    borderTopWidth: 1,
    borderTopColor: colors.neutral[100],
    paddingTop: 10,
    marginTop: 4,
  },
  totalLabel: {
    fontSize: typography.fontSize.body,
    fontWeight: '800',
    color: colors.neutral[900],
  },
  totalVal: {
    fontSize: typography.fontSize.subheading,
    fontWeight: '900',
    color: colors.brand[700],
  },
  tripRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.neutral[100],
  },
  tripRowLast: {
    borderBottomWidth: 0,
    paddingBottom: 2,
  },
  tripLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flex: 1,
  },
  tripIcon: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.brand[50],
    alignItems: 'center',
    justifyContent: 'center',
  },
  tripTextWrap: {
    flex: 1,
  },
  tripTitle: {
    fontSize: typography.fontSize.body,
    fontWeight: '700',
    color: colors.neutral[900],
  },
  tripMeta: {
    fontSize: 11,
    color: colors.neutral[500],
    marginTop: 2,
  },
  deliveredPill: {
    backgroundColor: colors.brand[50],
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radii.full,
  },
  deliveredPillText: {
    fontSize: 10,
    fontWeight: '800',
    color: colors.brand[700],
  },
});
