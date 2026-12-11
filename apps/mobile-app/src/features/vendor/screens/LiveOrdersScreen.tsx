import React, { useState } from 'react';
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
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { OrderStatus } from '@yourmart/shared-types';
import { formatCurrency } from '@yourmart/shared-utils';
import { EmptyState } from '../../../components/EmptyState';
import { ErrorState } from '../../../components/ErrorState';
import { Icon } from '../../../components/Icon';
import { LoadingState } from '../../../components/LoadingState';
import { VendorStackParamList } from '../../../navigation/types';
import {
  OrderStatusFilter,
  useVendorWorkspaceStore,
} from '../../../stores/vendor/vendorWorkspaceStore';
import { colors, radii, spacing } from '../../../theme';
import { toNumber, VendorOrder } from '../api/vendorApi';
import {
  getApiErrorMessage,
  useAcceptOrderMutation,
  useMarkOrderPreparingMutation,
  useMarkOrderReadyMutation,
  useRejectOrderMutation,
  useVendorOrdersQuery,
} from '../hooks/useVendorQueries';

const STATUS_FILTERS: ReadonlyArray<{ value: OrderStatusFilter; label: string }> = [
  { value: 'ALL', label: 'All' },
  { value: OrderStatus.PENDING, label: 'Pending' },
  { value: OrderStatus.ACCEPTED, label: 'Accepted' },
  { value: OrderStatus.PREPARING, label: 'Preparing' },
  { value: OrderStatus.READY_FOR_PICKUP, label: 'Ready' },
  { value: OrderStatus.DELIVERED, label: 'Delivered' },
  { value: OrderStatus.REJECTED, label: 'Rejected' },
];

export function LiveOrdersScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NativeStackNavigationProp<VendorStackParamList>>();

  const activeShopId = useVendorWorkspaceStore((s) => s.activeShopId);
  const statusFilter = useVendorWorkspaceStore((s) => s.selectedOrderStatusFilter);
  const setStatusFilter = useVendorWorkspaceStore((s) => s.setSelectedOrderStatusFilter);

  const [rejectingOrderId, setRejectingOrderId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);

  const queryStatus = statusFilter === 'ALL' ? undefined : statusFilter;
  const ordersQuery = useVendorOrdersQuery(activeShopId, queryStatus);

  const acceptMutation = useAcceptOrderMutation();
  const rejectMutation = useRejectOrderMutation();
  const preparingMutation = useMarkOrderPreparingMutation();
  const readyMutation = useMarkOrderReadyMutation();

  const isMutating =
    acceptMutation.isPending ||
    rejectMutation.isPending ||
    preparingMutation.isPending ||
    readyMutation.isPending;

  async function handleAccept(orderId: string) {
    setActionError(null);
    try {
      await acceptMutation.mutateAsync(orderId);
    } catch (error: unknown) {
      setActionError(getApiErrorMessage(error, 'Could not accept order.'));
    }
  }

  async function handleConfirmReject(orderId: string) {
    setActionError(null);
    const trimmed = rejectReason.trim() || 'Item out of stock';
    try {
      await rejectMutation.mutateAsync({ orderId, reason: trimmed });
      setRejectingOrderId(null);
      setRejectReason('');
    } catch (error: unknown) {
      setActionError(getApiErrorMessage(error, 'Could not reject order.'));
    }
  }

  async function handlePreparing(orderId: string) {
    setActionError(null);
    try {
      await preparingMutation.mutateAsync(orderId);
    } catch (error: unknown) {
      setActionError(getApiErrorMessage(error, 'Could not mark order as preparing.'));
    }
  }

  async function handleReady(orderId: string) {
    setActionError(null);
    try {
      await readyMutation.mutateAsync(orderId);
    } catch (error: unknown) {
      setActionError(getApiErrorMessage(error, 'Could not mark order ready.'));
    }
  }

  function renderOrderCard(order: VendorOrder) {
    const isRejectingThis = rejectingOrderId === order.id;

    return (
      <View key={order.id} style={styles.orderCard} testID={`vendor-order-card-${order.id}`}>
        <TouchableOpacity
          style={styles.cardHeader}
          onPress={() => navigation.navigate('VendorOrderDetail', { orderId: order.id })}
          testID={`vendor-order-open-${order.id}`}
        >
          <View style={styles.flex}>
            <Text style={styles.orderNumber}>{order.orderNumber}</Text>
            <Text style={styles.customerName}>
              {order.user?.name || 'Customer'} • {order.items.length} item(s)
            </Text>
          </View>
          <View style={styles.statusBadge}>
            <Text style={styles.statusText}>{order.status}</Text>
          </View>
        </TouchableOpacity>

        <View style={styles.itemsBox}>
          {order.items.map((item) => (
            <View key={item.id} style={styles.itemRow}>
              <Text style={styles.itemQty}>{item.quantity}x</Text>
              <Text style={styles.itemName}>{item.productName}</Text>
              <Text style={styles.itemPrice}>{formatCurrency(toNumber(item.totalPrice))}</Text>
            </View>
          ))}
        </View>

        <View style={styles.totalRow}>
          <Text style={styles.totalLabel}>
            {order.paymentMethod === 'CASH_ON_DELIVERY' ? 'Cash on Delivery' : 'Paid Online'}
          </Text>
          <Text style={styles.totalVal}>{formatCurrency(toNumber(order.totalAmount))}</Text>
        </View>

        {isRejectingThis ? (
          <View style={styles.rejectBox} testID={`reject-reason-box-${order.id}`}>
            <Text style={styles.rejectLabel}>Rejection Reason</Text>
            <TextInput
              style={styles.rejectInput}
              value={rejectReason}
              onChangeText={setRejectReason}
              placeholder="e.g. Item out of stock"
              placeholderTextColor={colors.neutral[400]}
              testID={`reject-reason-input-${order.id}`}
            />
            <View style={styles.actionsRow}>
              <TouchableOpacity
                style={[styles.btn, styles.cancelBtn]}
                onPress={() => {
                  setRejectingOrderId(null);
                  setRejectReason('');
                }}
              >
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.btn, styles.confirmRejectBtn]}
                onPress={() => {
                  void handleConfirmReject(order.id);
                }}
                disabled={isMutating}
                testID={`confirm-reject-btn-${order.id}`}
              >
                <Text style={styles.btnTextWhite}>Confirm Reject</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <View style={styles.actionsRow}>
            {order.status === OrderStatus.PENDING ? (
              <>
                <TouchableOpacity
                  style={[styles.btn, styles.acceptBtn]}
                  onPress={() => {
                    void handleAccept(order.id);
                  }}
                  disabled={isMutating}
                  testID={`accept-order-btn-${order.id}`}
                >
                  <Text style={styles.btnTextWhite}>Accept Order</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.btn, styles.rejectBtn]}
                  onPress={() => {
                    setRejectingOrderId(order.id);
                    setRejectReason('');
                  }}
                  disabled={isMutating}
                  testID={`reject-order-btn-${order.id}`}
                >
                  <Text style={styles.btnTextRed}>Reject</Text>
                </TouchableOpacity>
              </>
            ) : null}

            {order.status === OrderStatus.ACCEPTED ? (
              <TouchableOpacity
                style={[styles.btn, styles.actionFullBtn]}
                onPress={() => {
                  void handlePreparing(order.id);
                }}
                disabled={isMutating}
                testID={`preparing-order-btn-${order.id}`}
              >
                <Text style={styles.btnTextWhite}>Start Preparing</Text>
              </TouchableOpacity>
            ) : null}

            {order.status === OrderStatus.PREPARING ? (
              <TouchableOpacity
                style={[styles.btn, styles.actionFullBtn]}
                onPress={() => {
                  void handleReady(order.id);
                }}
                disabled={isMutating}
                testID={`ready-order-btn-${order.id}`}
              >
                <Text style={styles.btnTextWhite}>Mark Ready for Pickup</Text>
              </TouchableOpacity>
            ) : null}

            {order.status === OrderStatus.READY_FOR_PICKUP ? (
              <View style={styles.waitingNotice}>
                <Text style={styles.waitingText}>Ready at counter — awaiting courier pickup</Text>
              </View>
            ) : null}
          </View>
        )}
      </View>
    );
  }

  const orders = ordersQuery.data?.items ?? [];

  return (
    <KeyboardAvoidingView
      style={[styles.container, { paddingTop: insets.top > 0 ? insets.top : spacing.sm }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      testID="vendor-live-orders-screen"
    >
      <View style={styles.headerRow}>
        <Text style={styles.pageTitle}>Live Orders ({ordersQuery.data?.total ?? orders.length})</Text>
        <TouchableOpacity
          style={styles.refreshBtn}
          onPress={() => {
            void ordersQuery.refetch();
          }}
          testID="orders-refresh-button"
        >
          <Icon name="refresh" size={16} color={colors.brand[700]} />
          <Text style={styles.refreshText}>Refresh</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.filterBar}
        contentContainerStyle={styles.filterContent}
      >
        {STATUS_FILTERS.map((filter) => {
          const active = statusFilter === filter.value;
          return (
            <TouchableOpacity
              key={filter.value}
              style={[styles.filterChip, active && styles.filterChipActive]}
              onPress={() => setStatusFilter(filter.value)}
              testID={`order-filter-${filter.value}`}
            >
              <Text style={[styles.filterText, active && styles.filterTextActive]}>
                {filter.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {actionError ? (
        <View style={styles.errorBanner} testID="orders-action-error">
          <Text style={styles.errorBannerText}>{actionError}</Text>
        </View>
      ) : null}

      {ordersQuery.isLoading ? (
        <LoadingState variant="skeleton" skeletonCount={3} message="Loading incoming orders..." />
      ) : ordersQuery.isError ? (
        <ErrorState
          title="Could not load orders"
          message={getApiErrorMessage(ordersQuery.error)}
          onRetry={() => {
            void ordersQuery.refetch();
          }}
        />
      ) : orders.length === 0 ? (
        <EmptyState
          icon="zap"
          title="No orders in this queue"
          description="Incoming customer orders for your selected storefront will appear here in real time."
          actionLabel="Refresh Queue"
          onAction={() => {
            void ordersQuery.refetch();
          }}
        />
      ) : (
        <ScrollView
          contentContainerStyle={styles.listContent}
          keyboardShouldPersistTaps="handled"
        >
          {orders.map(renderOrderCard)}
        </ScrollView>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { flex: 1, backgroundColor: colors.neutral[50] },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.xs,
  },
  pageTitle: { fontSize: 18, fontWeight: '800', color: colors.neutral[900] },
  refreshBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radii.md,
    backgroundColor: colors.brand[50],
  },
  refreshText: { fontSize: 12, fontWeight: '700', color: colors.brand[700] },
  filterBar: { maxHeight: 46 },
  filterContent: { paddingHorizontal: spacing.md, gap: spacing.xs, alignItems: 'center' },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radii.full,
    borderWidth: 1,
    borderColor: colors.neutral[300],
    backgroundColor: '#ffffff',
  },
  filterChipActive: {
    backgroundColor: colors.brand[600],
    borderColor: colors.brand[600],
  },
  filterText: { fontSize: 12, fontWeight: '700', color: colors.neutral[700] },
  filterTextActive: { color: '#ffffff' },
  errorBanner: {
    marginHorizontal: spacing.md,
    marginTop: spacing.xs,
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
    borderRadius: radii.md,
    padding: spacing.sm,
  },
  errorBannerText: { fontSize: 12, fontWeight: '600', color: colors.status.error },
  listContent: { padding: spacing.md, paddingBottom: 32 },
  orderCard: {
    backgroundColor: '#ffffff',
    borderRadius: radii.xl,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    marginBottom: spacing.md,
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  orderNumber: { fontSize: 15, fontWeight: '800', color: colors.neutral[900] },
  customerName: { fontSize: 12, color: colors.neutral[500], marginTop: 2 },
  statusBadge: {
    backgroundColor: colors.brand[50],
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.brand[200],
  },
  statusText: { fontSize: 10, fontWeight: '800', color: colors.brand[700] },
  itemsBox: {
    backgroundColor: colors.neutral[50],
    borderRadius: radii.md,
    padding: 10,
    marginVertical: 10,
  },
  itemRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 4 },
  itemQty: { fontSize: 12, fontWeight: '800', color: colors.brand[600], width: 28 },
  itemName: { flex: 1, fontSize: 12, color: colors.neutral[700] },
  itemPrice: { fontSize: 12, fontWeight: '700', color: colors.neutral[900] },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  totalLabel: { fontSize: 12, color: colors.neutral[500], fontWeight: '600' },
  totalVal: { fontSize: 16, fontWeight: '900', color: colors.neutral[900] },
  rejectBox: { gap: spacing.xs },
  rejectLabel: { fontSize: 12, fontWeight: '700', color: colors.neutral[700] },
  rejectInput: {
    borderWidth: 1,
    borderColor: colors.neutral[300],
    borderRadius: radii.md,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    color: colors.neutral[900],
  },
  actionsRow: { flexDirection: 'row', gap: 10 },
  btn: { paddingVertical: 10, borderRadius: radii.md, alignItems: 'center' },
  acceptBtn: { flex: 2, backgroundColor: colors.brand[600] },
  rejectBtn: {
    flex: 1,
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
  },
  cancelBtn: {
    flex: 1,
    backgroundColor: colors.neutral[100],
  },
  confirmRejectBtn: {
    flex: 2,
    backgroundColor: colors.status.error,
  },
  actionFullBtn: { flex: 1, backgroundColor: colors.brand[600] },
  btnTextWhite: { color: '#ffffff', fontWeight: '800', fontSize: 13 },
  btnTextRed: { color: colors.status.error, fontWeight: '700', fontSize: 13 },
  cancelBtnText: { color: colors.neutral[700], fontWeight: '700', fontSize: 13 },
  waitingNotice: {
    flex: 1,
    backgroundColor: colors.brand[50],
    padding: 10,
    borderRadius: radii.md,
    alignItems: 'center',
  },
  waitingText: { fontSize: 12, color: colors.brand[800], fontWeight: '700' },
});
