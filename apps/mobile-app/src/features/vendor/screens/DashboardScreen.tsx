import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { OrderStatus, UserRole } from '@yourmart/shared-types';
import { useFeatureFlags } from '../../../hooks/useFeatureFlags';
import { formatCurrency } from '@yourmart/shared-utils';
import { EmptyState } from '../../../components/EmptyState';
import { ErrorState } from '../../../components/ErrorState';
import { Icon } from '../../../components/Icon';
import { LoadingState } from '../../../components/LoadingState';
import { RatingBadge, StarRating } from '../../../components/StarRating';
import { VendorStackParamList, VendorTabParamList } from '../../../navigation/types';
import { useVendorWorkspaceStore } from '../../../stores/vendor/vendorWorkspaceStore';
import { colors, radii, spacing } from '../../../theme';
import { toNumber } from '../api/vendorApi';
import {
  getApiErrorMessage,
  useLowStockInventoryQuery,
  useReplyToReviewMutation,
  useToggleShopOpenMutation,
  useVendorEntitlementsQuery,
  useVendorOrdersQuery,
  useVendorReviewsQuery,
  useVendorShopsQuery,
} from '../hooks/useVendorQueries';

type DashboardNav = NativeStackNavigationProp<VendorStackParamList> & {
  navigate: (screen: keyof VendorTabParamList | keyof VendorStackParamList, params?: unknown) => void;
};

export function DashboardScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<DashboardNav>();

  const activeShopId = useVendorWorkspaceStore((s) => s.activeShopId);
  const setActiveShopId = useVendorWorkspaceStore((s) => s.setActiveShopId);
  const ensureActiveShop = useVendorWorkspaceStore((s) => s.ensureActiveShop);
  const lowStockThreshold = useVendorWorkspaceStore((s) => s.lowStockThreshold);

  const shopsQuery = useVendorShopsQuery();
  const entitlementsQuery = useVendorEntitlementsQuery();
  const toggleOpenMutation = useToggleShopOpenMutation();

  const shops = shopsQuery.data ?? [];
  const maxShops = entitlementsQuery.data?.limits.maxShops ?? Math.max(shops.length, 1);
  const visibleShops = useMemo(() => shops.slice(0, Math.max(maxShops, 1)), [shops, maxShops]);

  useEffect(() => {
    if (visibleShops.length > 0) {
      ensureActiveShop(visibleShops.map((shop) => shop.id));
    }
  }, [visibleShops, ensureActiveShop]);

  const activeShop = useMemo(
    () => visibleShops.find((s) => s.id === activeShopId) ?? visibleShops[0] ?? null,
    [visibleShops, activeShopId],
  );

  const ordersQuery = useVendorOrdersQuery(activeShop?.id ?? null);
  const lowStockQuery = useLowStockInventoryQuery(activeShop?.id ?? null, lowStockThreshold);
  const { ratingsReviewsEnabled } = useFeatureFlags(UserRole.VENDOR);
  const reviewsQuery = useVendorReviewsQuery(
    activeShop?.id ?? null,
    1,
    5,
    ratingsReviewsEnabled,
  );
  const replyMutation = useReplyToReviewMutation();
  const [replyingReviewId, setReplyingReviewId] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState('');

  const kpis = useMemo(() => {
    const orders = ordersQuery.data?.items ?? [];
    const todayPrefix = new Date().toISOString().slice(0, 10);
    const todaysOrders = orders.filter((o) => o.createdAt?.startsWith(todayPrefix));
    const revenue = todaysOrders
      .filter((o) => o.status !== OrderStatus.REJECTED && o.status !== OrderStatus.CANCELLED)
      .reduce((sum, o) => sum + toNumber(o.totalAmount), 0);
    const fulfilledCount = todaysOrders.filter((o) => o.status === OrderStatus.DELIVERED).length;
    const pendingCount = orders.filter((o) => o.status === OrderStatus.PENDING).length;
    const activeCount = orders.filter(
      (o) =>
        o.status === OrderStatus.PENDING ||
        o.status === OrderStatus.ACCEPTED ||
        o.status === OrderStatus.PREPARING,
    ).length;

    return {
      revenue,
      fulfilledCount,
      pendingCount,
      activeCount,
    };
  }, [ordersQuery.data]);

  if (shopsQuery.isLoading) {
    return <LoadingState variant="skeleton" skeletonCount={3} message="Loading merchant dashboard..." />;
  }

  if (shopsQuery.isError) {
    return (
      <ErrorState
        title="Unable to load your shops"
        message={getApiErrorMessage(shopsQuery.error)}
        onRetry={() => {
          void shopsQuery.refetch();
        }}
      />
    );
  }

  if (!activeShop) {
    return (
      <EmptyState
        icon="store"
        title="No Shop Configured Yet"
        description="Create your first storefront from Settings or your subscription plan to start accepting orders."
        actionLabel="Go to Store Settings"
        onAction={() => navigation.navigate('VendorSettingsTab')}
      />
    );
  }

  const lowStockItems = lowStockQuery.data ?? [];
  const canAddAnotherShop = Boolean(
    entitlementsQuery.data?.canCreateShop && shops.length < maxShops,
  );

  return (
    <ScrollView
      style={[styles.container, { paddingTop: insets.top > 0 ? insets.top : spacing.sm }]}
      contentContainerStyle={styles.content}
      testID="vendor-dashboard-screen"
    >
      {/* Multi-shop Switcher constrained by entitlements.maxShops */}
      <View style={styles.switcherCard}>
        <View style={styles.switcherHeader}>
          <Text style={styles.switcherTitle}>Active Storefront</Text>
          <Text style={styles.quotaPill} testID="shop-quota-badge">
            {shops.length} / {maxShops} Shops
          </Text>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.shopChipRow}>
          {visibleShops.map((shop) => {
            const isSelected = shop.id === activeShop.id;
            return (
              <TouchableOpacity
                key={shop.id}
                style={[styles.shopChip, isSelected && styles.shopChipSelected]}
                onPress={() => setActiveShopId(shop.id)}
                testID={`shop-switcher-chip-${shop.id}`}
              >
                <Icon
                  name="store"
                  size={14}
                  color={isSelected ? '#ffffff' : colors.neutral[600]}
                />
                <Text style={[styles.shopChipText, isSelected && styles.shopChipTextSelected]}>
                  {shop.name}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {!canAddAnotherShop && maxShops > 0 ? (
          <Text style={styles.quotaHint}>
            Shop limit reached on current plan ({shops.length}/{maxShops}). Upgrade in Billing for more shops.
          </Text>
        ) : null}
      </View>

      {/* Live Store Open/Closed Toggle */}
      <View style={styles.statusCard}>
        <View style={styles.flex}>
          <Text style={styles.statusTitle}>{activeShop.name}</Text>
          <Text
            style={[
              styles.statusSub,
              { color: activeShop.isOpen ? colors.brand[700] : colors.status.error },
            ]}
            testID="shop-open-status-label"
          >
            {activeShop.isOpen ? '● Online & Accepting Orders' : '○ Offline (Store Closed)'}
          </Text>
        </View>
        <TouchableOpacity
          style={[
            styles.togglePill,
            activeShop.isOpen ? styles.togglePillOn : styles.togglePillOff,
          ]}
          onPress={() => {
            toggleOpenMutation.mutate(activeShop.id);
          }}
          disabled={toggleOpenMutation.isPending}
          accessibilityRole="switch"
          accessibilityState={{ checked: activeShop.isOpen }}
          testID="shop-toggle-open-button"
        >
          <Text style={styles.togglePillText}>
            {toggleOpenMutation.isPending
              ? '...'
              : activeShop.isOpen
                ? 'OPEN'
                : 'CLOSED'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Today's KPIs */}
      <Text style={styles.sectionTitle}>Today&apos;s Performance</Text>
      {ordersQuery.isError ? (
        <ErrorState
          title="Could not load today's metrics"
          message={getApiErrorMessage(ordersQuery.error)}
          onRetry={() => {
            void ordersQuery.refetch();
          }}
          style={styles.inlineState}
        />
      ) : (
        <View style={styles.metricsGrid}>
          <View style={styles.metricCard}>
            <Text style={styles.metricValue} testID="kpi-revenue">
              {formatCurrency(kpis.revenue)}
            </Text>
            <Text style={styles.metricLabel}>Today&apos;s Sales</Text>
          </View>
          <View style={styles.metricCard}>
            <Text style={styles.metricValue} testID="kpi-fulfilled">
              {kpis.fulfilledCount}
            </Text>
            <Text style={styles.metricLabel}>Orders Fulfilled</Text>
          </View>
          <View style={styles.metricCard}>
            <Text style={styles.metricValue} testID="kpi-pending">
              {kpis.pendingCount}
            </Text>
            <Text style={styles.metricLabel}>Pending Approval</Text>
          </View>
          <View style={styles.metricCard}>
            <Text style={styles.metricValue} testID="kpi-low-stock">
              {lowStockItems.length}
            </Text>
            <Text style={styles.metricLabel}>Low Stock Alerts</Text>
          </View>
        </View>
      )}

      {/* Low Stock Alerts */}
      <View style={styles.sectionHeaderRow}>
        <Text style={styles.sectionTitle}>Low-Stock Alerts (≤ {lowStockThreshold})</Text>
        <TouchableOpacity
          onPress={() => navigation.navigate('VendorInventory', { shopId: activeShop.id })}
          testID="dashboard-manage-inventory-link"
        >
          <Text style={styles.linkText}>Manage All</Text>
        </TouchableOpacity>
      </View>

      {lowStockQuery.isLoading ? (
        <LoadingState message="Checking low-stock inventory..." style={styles.inlineState} />
      ) : lowStockQuery.isError ? (
        <ErrorState
          title="Inventory check failed"
          message={getApiErrorMessage(lowStockQuery.error)}
          onRetry={() => {
            void lowStockQuery.refetch();
          }}
          style={styles.inlineState}
        />
      ) : lowStockItems.length === 0 ? (
        <View style={styles.healthyStockCard}>
          <Icon name="check" size={16} color={colors.brand[600]} />
          <Text style={styles.healthyStockText}>All stocked items are above alert threshold.</Text>
        </View>
      ) : (
        <View style={styles.alertListCard}>
          {lowStockItems.slice(0, 4).map((item) => (
            <View key={item.shopProductId} style={styles.alertRow}>
              <View style={styles.flex}>
                <Text style={styles.alertName}>{item.productName}</Text>
                <Text style={styles.alertMeta}>
                  Reserved: {item.reservedQuantity} • Price: {formatCurrency(toNumber(item.price))}
                </Text>
              </View>
              <Text
                style={[
                  styles.alertCountBadge,
                  item.effectiveStock === 0 ? styles.alertOutBadge : styles.alertLowBadge,
                ]}
              >
                {item.effectiveStock === 0 ? 'OUT' : `${item.effectiveStock} left`}
              </Text>
            </View>
          ))}
        </View>
      )}

      {/* Fast Operations */}
      <Text style={styles.sectionTitle}>Store Operations</Text>
      <TouchableOpacity
        style={[styles.actionBtn, styles.actionBtnHighlight]}
        onPress={() => navigation.navigate('VendorOrdersTab')}
        testID="dashboard-live-orders-action"
      >
        <View style={styles.flex}>
          <View style={styles.actionHeaderRow}>
            <Icon name="zap" size={16} color={colors.brand[700]} />
            <Text style={[styles.actionTitle, { color: colors.brand[800] }]}>
              Live Orders Queue ({kpis.activeCount})
            </Text>
          </View>
          <Text style={styles.actionSub}>Accept, prepare &amp; mark orders ready for pickup</Text>
        </View>
        <Icon name="arrow-right" size={18} color={colors.brand[700]} />
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.actionBtn}
        onPress={() => navigation.navigate('VendorInventory', { shopId: activeShop.id })}
        testID="dashboard-inventory-action"
      >
        <View style={styles.flex}>
          <View style={styles.actionHeaderRow}>
            <Icon name="package" size={16} color={colors.neutral[700]} />
            <Text style={styles.actionTitle}>Inventory &amp; Stock Control</Text>
          </View>
          <Text style={styles.actionSub}>Adjust shelf stock counts and view reserved units</Text>
        </View>
        <Icon name="arrow-right" size={18} color={colors.neutral[400]} />
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.actionBtn}
        onPress={() => navigation.navigate('VendorSubscriptionTab')}
        testID="dashboard-subscription-action"
      >
        <View style={styles.flex}>
          <View style={styles.actionHeaderRow}>
            <Icon name="card" size={16} color={colors.neutral[700]} />
            <Text style={styles.actionTitle}>Subscription &amp; Invoices</Text>
          </View>
          <Text style={styles.actionSub}>Check shop/product quotas, upgrade plan &amp; billing</Text>
        </View>
        <Icon name="arrow-right" size={18} color={colors.neutral[400]} />
      </TouchableOpacity>

      {/* Customer Reviews & Replies */}
      {ratingsReviewsEnabled ? (
        <>
      <View style={styles.sectionHeaderRow}>
        <Text style={styles.sectionTitle}>Customer Reviews</Text>
        <RatingBadge
          averageRating={reviewsQuery.data?.summary.averageRating}
          ratingCount={reviewsQuery.data?.summary.ratingCount}
        />
      </View>

      {reviewsQuery.data && reviewsQuery.data.items.length > 0 ? (
        <View style={styles.reviewListCard} testID="vendor-reviews-list">
          {reviewsQuery.data.items.map((rev) => {
            const isReplying = replyingReviewId === rev.id;
            return (
              <View key={rev.id} style={styles.reviewRow}>
                <View style={styles.reviewTopRow}>
                  <Text style={styles.reviewAuthor}>{rev.customerName}</Text>
                  <StarRating value={rev.rating} size={14} />
                </View>
                {rev.comment ? (
                  <Text style={styles.reviewComment}>{rev.comment}</Text>
                ) : null}
                {rev.vendorReply ? (
                  <View style={styles.vendorReplyBox}>
                    <Text style={styles.vendorReplyLabel}>Your Reply</Text>
                    <Text style={styles.vendorReplyText}>{rev.vendorReply}</Text>
                  </View>
                ) : isReplying ? (
                  <View style={styles.replyComposer}>
                    <TextInput
                      style={styles.replyInput}
                      placeholder="Write a public reply to this customer..."
                      placeholderTextColor={colors.neutral[400]}
                      value={replyDraft}
                      onChangeText={setReplyDraft}
                      multiline
                    />
                    <View style={styles.replyActions}>
                      <TouchableOpacity
                        style={styles.replyCancelBtn}
                        onPress={() => {
                          setReplyingReviewId(null);
                          setReplyDraft('');
                        }}
                      >
                        <Text style={styles.replyCancelText}>Cancel</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.replySendBtn}
                        disabled={replyMutation.isPending || !replyDraft.trim()}
                        onPress={async () => {
                          if (!replyDraft.trim()) return;
                          await replyMutation.mutateAsync({
                            reviewId: rev.id,
                            reply: replyDraft.trim(),
                          });
                          setReplyingReviewId(null);
                          setReplyDraft('');
                        }}
                      >
                        <Text style={styles.replySendText}>
                          {replyMutation.isPending ? 'Sending...' : 'Post Reply'}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ) : (
                  <TouchableOpacity
                    style={styles.replyTriggerBtn}
                    onPress={() => {
                      setReplyingReviewId(rev.id);
                      setReplyDraft('');
                    }}
                  >
                    <Text style={styles.replyTriggerText}>Reply to Review</Text>
                  </TouchableOpacity>
                )}
              </View>
            );
          })}
        </View>
      ) : (
        <View style={styles.healthyStockCard}>
          <Text style={styles.healthyStockText}>
            No customer reviews for this shop yet.
          </Text>
        </View>
      )}
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { flex: 1, backgroundColor: colors.neutral[50] },
  content: { padding: spacing.md, paddingBottom: 32 },
  switcherCard: {
    backgroundColor: '#ffffff',
    borderRadius: radii.xl,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    marginBottom: spacing.sm,
  },
  switcherHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  switcherTitle: { fontSize: 13, fontWeight: '800', color: colors.neutral[700] },
  quotaPill: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.accent.indigo,
    backgroundColor: '#eef2ff',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radii.full,
  },
  shopChipRow: { gap: spacing.xs },
  shopChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.neutral[300],
    backgroundColor: colors.neutral[50],
  },
  shopChipSelected: {
    backgroundColor: colors.brand[600],
    borderColor: colors.brand[600],
  },
  shopChipText: { fontSize: 13, fontWeight: '700', color: colors.neutral[700] },
  shopChipTextSelected: { color: '#ffffff' },
  quotaHint: { fontSize: 11, color: colors.neutral[500], marginTop: spacing.xs },
  statusCard: {
    backgroundColor: '#ffffff',
    borderRadius: radii.xl,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  statusTitle: { fontSize: 16, fontWeight: '800', color: colors.neutral[900] },
  statusSub: { fontSize: 13, fontWeight: '600', marginTop: 2 },
  togglePill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radii.full,
  },
  togglePillOn: { backgroundColor: colors.brand[600] },
  togglePillOff: { backgroundColor: colors.neutral[500] },
  togglePillText: { color: '#ffffff', fontSize: 12, fontWeight: '800' },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: spacing.md,
    marginBottom: spacing.xs,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.neutral[900],
    marginTop: spacing.sm,
    marginBottom: spacing.xs,
  },
  linkText: { fontSize: 13, fontWeight: '700', color: colors.brand[600] },
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  metricCard: {
    backgroundColor: '#ffffff',
    borderRadius: radii.lg,
    padding: spacing.md,
    width: '48%',
    borderWidth: 1,
    borderColor: colors.neutral[200],
  },
  metricValue: { fontSize: 20, fontWeight: '800', color: colors.neutral[900] },
  metricLabel: { fontSize: 12, color: colors.neutral[500], marginTop: 4 },
  inlineState: { flex: 0, paddingVertical: spacing.md },
  healthyStockCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.brand[50],
    borderWidth: 1,
    borderColor: colors.brand[200],
    borderRadius: radii.lg,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  healthyStockText: { fontSize: 13, fontWeight: '600', color: colors.brand[800] },
  alertListCard: {
    backgroundColor: '#ffffff',
    borderRadius: radii.xl,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    marginBottom: spacing.sm,
  },
  alertRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.neutral[100],
  },
  alertName: { fontSize: 13, fontWeight: '700', color: colors.neutral[900] },
  alertMeta: { fontSize: 11, color: colors.neutral[500], marginTop: 2 },
  alertCountBadge: {
    fontSize: 11,
    fontWeight: '800',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radii.sm,
  },
  alertLowBadge: { backgroundColor: '#fef3c7', color: '#b45309' },
  alertOutBadge: { backgroundColor: '#fee2e2', color: '#b91c1c' },
  actionBtn: {
    backgroundColor: '#ffffff',
    borderRadius: radii.xl,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  actionBtnHighlight: {
    backgroundColor: colors.brand[50],
    borderColor: colors.brand[200],
  },
  actionHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  actionTitle: { fontSize: 14, fontWeight: '700', color: colors.neutral[900] },
  actionSub: { fontSize: 12, color: colors.neutral[600], marginTop: 2 },
  reviewListCard: {
    backgroundColor: '#ffffff',
    borderRadius: radii.xl,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  reviewRow: {
    borderBottomWidth: 1,
    borderBottomColor: colors.neutral[100],
    paddingBottom: spacing.sm,
    gap: 6,
  },
  reviewTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  reviewAuthor: { fontSize: 13, fontWeight: '700', color: colors.neutral[900] },
  reviewComment: { fontSize: 13, color: colors.neutral[600], lineHeight: 18 },
  vendorReplyBox: {
    backgroundColor: colors.brand[50],
    borderLeftWidth: 3,
    borderLeftColor: colors.brand[600],
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    borderRadius: radii.sm,
  },
  vendorReplyLabel: { fontSize: 11, fontWeight: '700', color: colors.brand[700] },
  vendorReplyText: { fontSize: 12, color: colors.neutral[700], marginTop: 2 },
  replyTriggerBtn: { alignSelf: 'flex-start', paddingVertical: 4 },
  replyTriggerText: { fontSize: 12, fontWeight: '700', color: colors.brand[600] },
  replyComposer: { gap: 8, marginTop: 4 },
  replyInput: {
    borderWidth: 1,
    borderColor: colors.neutral[200],
    borderRadius: radii.md,
    paddingHorizontal: spacing.sm,
    paddingVertical: 8,
    fontSize: 13,
    color: colors.neutral[900],
    backgroundColor: colors.neutral[50],
  },
  replyActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8 },
  replyCancelBtn: { paddingHorizontal: 10, paddingVertical: 6 },
  replyCancelText: { fontSize: 12, fontWeight: '600', color: colors.neutral[600] },
  replySendBtn: {
    backgroundColor: colors.brand[600],
    borderRadius: radii.sm,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  replySendText: { fontSize: 12, fontWeight: '700', color: '#ffffff' },
});
