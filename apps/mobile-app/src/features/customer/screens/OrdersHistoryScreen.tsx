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
import { OrderStatus } from '@yourmart/shared-types';
import { formatCurrency } from '@yourmart/shared-utils';
import { EmptyState, ErrorState, LoadingState } from '../../../components';
import { colors, radii, spacing, theme, typography } from '../../../theme';
import { useCustomerOrdersQuery } from '../hooks/useCustomerQueries';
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
  const ordersQuery = useCustomerOrdersQuery(page, 20);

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
              <Text style={styles.amount}>
                {formatCurrency(Number(order.totalAmount))}
              </Text>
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
