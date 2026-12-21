import React, { useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { CompositeNavigationProp } from '@react-navigation/native';
import { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { OrderStatus, UserRole } from '@yourmart/shared-types';
import { formatCurrency } from '@yourmart/shared-utils';
import { EmptyState, ErrorState, LoadingState } from '../../../components';
import { colors, radii, spacing, theme, typography } from '../../../theme';
import { useFeatureFlags } from '../../../hooks/useFeatureFlags';
import { useCustomerOrdersQuery, useReorderMutation } from '../hooks/useCustomerQueries';
import { extractCustomerErrorMessage } from '../api/customerApi';
import { CustomerFeatureStackParamList, CustomerFeatureTabParamList } from '../types';

export type OrdersHistoryNavigationProp = CompositeNavigationProp<
  BottomTabNavigationProp<CustomerFeatureTabParamList, 'CustomerOrdersTab'>,
  NativeStackNavigationProp<CustomerFeatureStackParamList>
>;

export interface OrdersHistoryScreenProps {
  navigation: OrdersHistoryNavigationProp;
}

function getStatusBadgeStyle(status: OrderStatus): { bg: string; text: string } {
  if (status === OrderStatus.DELIVERED) {
    return { bg: colors.brand[50], text: colors.brand[700] };
  }
  if (status === OrderStatus.CANCELLED || status === OrderStatus.REJECTED) {
    return { bg: '#fef2f2', text: colors.status.error };
  }
  return { bg: '#fffbeb', text: '#b45309' };
}

export function OrdersHistoryScreen({ navigation }: OrdersHistoryScreenProps) {
  const insets = useSafeAreaInsets();
  const [page, setPage] = useState(1);
  const [reorderNotice, setReorderNotice] = useState<string | null>(null);
  const [reorderError, setReorderError] = useState<string | null>(null);
  const [reorderingId, setReorderingId] = useState<string | null>(null);
  const ordersQuery = useCustomerOrdersQuery(page, 20);
  const { oneTapReorderEnabled } = useFeatureFlags(UserRole.CUSTOMER);
  const reorderMutation = useReorderMutation();

  const handleReorder = async (orderId: string) => {
    setReorderError(null);
    setReorderNotice(null);
    setReorderingId(orderId);
    try {
      const result = await reorderMutation.mutateAsync({ orderId, replaceExisting: true });
      if (result.skippedItems.length > 0) {
        setReorderNotice(
          `Added ${result.addedItems.length} item(s). ${result.skippedItems.length} unavailable item(s) skipped.`,
        );
      }
      navigation.navigate('Cart');
    } catch (err) {
      setReorderError(extractCustomerErrorMessage(err, 'Could not reorder items right now.'));
    } finally {
      setReorderingId(null);
    }
  };

  if (ordersQuery.isLoading) {
    return (
      <View style={[styles.screen, { paddingTop: insets.top > 0 ? insets.top : spacing.md }]}>
        <LoadingState variant="skeleton" skeletonCount={3} />
      </View>
    );
  }

  if (ordersQuery.error) {
    return (
      <ErrorState
        title="Could not load orders"
        message={extractCustomerErrorMessage(
          ordersQuery.error,
          'Please check your connection and retry.',
        )}
        onRetry={() => void ordersQuery.refetch()}
      />
    );
  }

  const orders = ordersQuery.data?.items ?? [];
  const meta = ordersQuery.data?.meta;

  if (orders.length === 0) {
    return (
      <EmptyState
        icon="package"
        title="No orders yet"
        description="Your active deliveries and past receipts will appear here once you place an order."
        actionLabel="Browse Nearby Shops"
        onAction={() => navigation.navigate('CustomerHomeTab')}
      />
    );
  }

  return (
    <ScrollView
      style={[styles.screen, { paddingTop: insets.top > 0 ? insets.top : spacing.md }]}
      contentContainerStyle={styles.content}
      testID="orders-history-scroll"
    >
      <View style={styles.headerRow}>
        <Text style={styles.screenTitle}>My Orders</Text>
        <TouchableOpacity
          onPress={() => void ordersQuery.refetch()}
          testID="orders-refresh-button"
        >
          <Text style={styles.refreshText}>Refresh</Text>
        </TouchableOpacity>
      </View>

      {reorderNotice ? (
        <View style={styles.noticeBanner} testID="reorder-notice-banner">
          <Text style={styles.noticeBannerText}>{reorderNotice}</Text>
        </View>
      ) : null}

      {reorderError ? (
        <View style={styles.errorBanner} testID="reorder-error-banner">
          <Text style={styles.errorBannerText}>{reorderError}</Text>
        </View>
      ) : null}

      {orders.map((order) => {
        const badge = getStatusBadgeStyle(order.status);
        const itemCount = order.items.reduce((sum, i) => sum + i.quantity, 0);

        return (
          <TouchableOpacity
            key={order.id}
            style={styles.orderCard}
            onPress={() => navigation.navigate('OrderTracking', { orderId: order.id })}
            activeOpacity={0.85}
            testID={`order-history-card-${order.id}`}
          >
            <View style={styles.cardHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.shopName}>
                  {order.shop?.name ?? 'YourMart Store'}
                </Text>
                <Text style={styles.orderNum}>{order.orderNumber}</Text>
              </View>
              <View style={[styles.statusBadge, { backgroundColor: badge.bg }]}>
                <Text style={[styles.statusBadgeText, { color: badge.text }]}>
                  {order.status.replace(/_/g, ' ')}
                </Text>
              </View>
            </View>

            <View style={styles.cardFooter}>
              <Text style={styles.itemMeta}>
                {itemCount} {itemCount === 1 ? 'item' : 'items'} · {order.paymentStatus}
              </Text>
              <View style={styles.footerRight}>
                <Text style={styles.amount}>
                  {formatCurrency(Number(order.totalAmount))}
                </Text>
                {oneTapReorderEnabled ? (
                  <TouchableOpacity
                    style={styles.reorderBtn}
                    disabled={reorderingId === order.id}
                    onPress={() => void handleReorder(order.id)}
                    testID={`order-reorder-btn-${order.id}`}
                  >
                    <Text style={styles.reorderBtnText}>
                      {reorderingId === order.id ? 'Adding...' : 'Reorder'}
                    </Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            </View>
          </TouchableOpacity>
        );
      })}

      {meta && meta.totalPages > 1 ? (
        <View style={styles.paginationRow}>
          <TouchableOpacity
            style={[styles.pageBtn, page <= 1 && styles.pageBtnDisabled]}
            disabled={page <= 1}
            onPress={() => setPage((p) => Math.max(1, p - 1))}
          >
            <Text style={styles.pageBtnText}>Previous</Text>
          </TouchableOpacity>
          <Text style={styles.pageInfo}>
            Page {page} of {meta.totalPages}
          </Text>
          <TouchableOpacity
            style={[styles.pageBtn, page >= meta.totalPages && styles.pageBtnDisabled]}
            disabled={page >= meta.totalPages}
            onPress={() => setPage((p) => p + 1)}
          >
            <Text style={styles.pageBtnText}>Next</Text>
          </TouchableOpacity>
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: theme.surface.background,
  },
  content: {
    paddingHorizontal: spacing.md,
    paddingBottom: 40,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  screenTitle: {
    fontSize: typography.fontSize.heading,
    fontWeight: '800',
    color: colors.neutral[900],
  },
  refreshText: {
    fontSize: typography.fontSize.caption,
    fontWeight: '700',
    color: colors.brand[600],
  },
  orderCard: {
    backgroundColor: '#ffffff',
    borderRadius: radii.lg,
    padding: spacing.md,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    ...theme.shadow.card,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  shopName: {
    fontSize: typography.fontSize.subheading,
    fontWeight: '700',
    color: colors.neutral[900],
  },
  orderNum: {
    fontSize: 12,
    color: colors.neutral[500],
    marginTop: 2,
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.full,
  },
  statusBadgeText: {
    fontSize: 10,
    fontWeight: '800',
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.neutral[100],
  },
  itemMeta: {
    fontSize: typography.fontSize.caption,
    color: colors.neutral[600],
  },
  amount: {
    fontSize: typography.fontSize.subheading,
    fontWeight: '800',
    color: colors.neutral[900],
  },
  footerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  reorderBtn: {
    backgroundColor: colors.brand[50],
    borderWidth: 1,
    borderColor: colors.brand[300],
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radii.md,
  },
  reorderBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: colors.brand[700],
  },
  noticeBanner: {
    backgroundColor: colors.brand[50],
    borderWidth: 1,
    borderColor: colors.brand[200],
    borderRadius: radii.md,
    padding: spacing.sm,
    marginBottom: spacing.sm,
  },
  noticeBannerText: {
    fontSize: typography.fontSize.caption,
    color: colors.brand[800],
    fontWeight: '600',
  },
  errorBanner: {
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
    borderRadius: radii.md,
    padding: spacing.sm,
    marginBottom: spacing.sm,
  },
  errorBannerText: {
    fontSize: typography.fontSize.caption,
    color: colors.status.error,
    fontWeight: '600',
  },
  paginationRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: spacing.md,
  },
  pageBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radii.md,
    backgroundColor: colors.brand[600],
  },
  pageBtnDisabled: {
    backgroundColor: colors.neutral[300],
  },
  pageBtnText: {
    color: '#ffffff',
    fontSize: typography.fontSize.caption,
    fontWeight: '700',
  },
  pageInfo: {
    fontSize: typography.fontSize.caption,
    color: colors.neutral[600],
    fontWeight: '600',
  },
});
