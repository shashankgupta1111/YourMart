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
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { OrderStatus } from '@yourmart/shared-types';
import { formatCurrency } from '@yourmart/shared-utils';
import { EmptyState } from '../../../components/EmptyState';
import { ErrorState } from '../../../components/ErrorState';
import { LoadingState } from '../../../components/LoadingState';
import { VendorStackParamList } from '../../../navigation/types';
import { colors, radii, spacing } from '../../../theme';
import { toNumber } from '../api/vendorApi';
import {
  getApiErrorMessage,
  useAcceptOrderMutation,
  useMarkOrderPreparingMutation,
  useMarkOrderReadyMutation,
  useRejectOrderMutation,
  useVendorOrderDetailQuery,
} from '../hooks/useVendorQueries';

export function OrderDetailScreen() {
  const navigation = useNavigation();
  const route = useRoute<RouteProp<VendorStackParamList, 'VendorOrderDetail'>>();
  const orderId = route.params?.orderId ?? '';

  const [showRejectForm, setShowRejectForm] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);

  const orderQuery = useVendorOrderDetailQuery(orderId);
  const acceptMutation = useAcceptOrderMutation();
  const rejectMutation = useRejectOrderMutation();
  const preparingMutation = useMarkOrderPreparingMutation();
  const readyMutation = useMarkOrderReadyMutation();

  const isMutating =
    acceptMutation.isPending ||
    rejectMutation.isPending ||
    preparingMutation.isPending ||
    readyMutation.isPending;

  if (!orderId) {
    return (
      <EmptyState
        icon="package"
        title="Order not specified"
        description="Select an order from Live Orders to inspect its details."
        actionLabel="Go Back"
        onAction={() => navigation.goBack()}
      />
    );
  }

  if (orderQuery.isLoading) {
    return <LoadingState message="Loading order details..." />;
  }

  if (orderQuery.isError || !orderQuery.data) {
    return (
      <ErrorState
        title="Could not load order"
        message={getApiErrorMessage(orderQuery.error, 'Order details are currently unavailable.')}
        onRetry={() => {
          void orderQuery.refetch();
        }}
      />
    );
  }

  const order = orderQuery.data;
  const orderItems = Array.isArray(order.items) ? order.items : [];

  async function runAction(task: () => Promise<unknown>, fallbackMsg: string) {
    setActionError(null);
    try {
      await task();
      setShowRejectForm(false);
      setRejectReason('');
    } catch (error: unknown) {
      setActionError(getApiErrorMessage(error, fallbackMsg));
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
        testID="vendor-order-detail-screen"
      >
      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={styles.orderNumber}>{order.orderNumber}</Text>
          <Text style={styles.statusBadge} testID="order-detail-status">
            {order.status}
          </Text>
        </View>
        <Text style={styles.metaText}>
          Payment: {order.paymentMethod} ({order.paymentStatus})
        </Text>
        <Text style={styles.metaText}>Delivery Mode: {order.deliveryMode}</Text>
        {order.rejectionReason ? (
          <Text style={styles.rejectNote}>Rejection reason: {order.rejectionReason}</Text>
        ) : null}
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Customer &amp; Delivery</Text>
        <Text style={styles.bodyText}>{order.user?.name || 'Customer'}</Text>
        {order.user?.phone ? <Text style={styles.metaText}>{order.user.phone}</Text> : null}
        {order.deliveryAddress ? (
          <Text style={styles.metaText}>
            {[
              order.deliveryAddress.street,
              order.deliveryAddress.landmark,
              order.deliveryAddress.city,
              order.deliveryAddress.postalCode,
            ]
              .filter(Boolean)
              .join(', ')}
          </Text>
        ) : null}
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Order Items ({orderItems.length})</Text>
        {orderItems.map((item) => (
          <View key={item.id} style={styles.itemRow}>
            <Text style={styles.itemQty}>{item.quantity}x</Text>
            <Text style={styles.itemName}>{item.productName}</Text>
            <Text style={styles.itemPrice}>{formatCurrency(toNumber(item.totalPrice))}</Text>
          </View>
        ))}

        <View style={styles.divider} />
        <View style={styles.summaryRow}>
          <Text style={styles.metaText}>Subtotal</Text>
          <Text style={styles.bodyText}>{formatCurrency(toNumber(order.subtotal))}</Text>
        </View>
        <View style={styles.summaryRow}>
          <Text style={styles.metaText}>Delivery Fee</Text>
          <Text style={styles.bodyText}>{formatCurrency(toNumber(order.deliveryFee))}</Text>
        </View>
        <View style={styles.summaryRow}>
          <Text style={styles.metaText}>Tax</Text>
          <Text style={styles.bodyText}>{formatCurrency(toNumber(order.taxAmount))}</Text>
        </View>
        <View style={styles.summaryRow}>
          <Text style={styles.totalLabel}>Total</Text>
          <Text style={styles.totalVal}>{formatCurrency(toNumber(order.totalAmount))}</Text>
        </View>
      </View>

      {actionError ? (
        <View style={styles.errorBanner}>
          <Text style={styles.errorText}>{actionError}</Text>
        </View>
      ) : null}

      {order.status === OrderStatus.PENDING ? (
        showRejectForm ? (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Reject Order</Text>
            <TextInput
              style={styles.input}
              value={rejectReason}
              onChangeText={setRejectReason}
              placeholder="Reason for rejection (e.g. Out of stock)"
              placeholderTextColor={colors.neutral[400]}
              testID="detail-reject-reason-input"
            />
            <View style={styles.actionsRow}>
              <TouchableOpacity
                style={[styles.btn, styles.neutralBtn]}
                onPress={() => setShowRejectForm(false)}
              >
                <Text style={styles.neutralBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.btn, styles.dangerBtn]}
                disabled={isMutating}
                onPress={() => {
                  void runAction(
                    () =>
                      rejectMutation.mutateAsync({
                        orderId: order.id,
                        reason: rejectReason.trim() || 'Rejected by vendor',
                      }),
                    'Failed to reject order.',
                  );
                }}
                testID="detail-confirm-reject-btn"
              >
                <Text style={styles.whiteBtnText}>Confirm Reject</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <View style={styles.actionsRow}>
            <TouchableOpacity
              style={[styles.btn, styles.primaryBtn]}
              disabled={isMutating}
              onPress={() => {
                void runAction(() => acceptMutation.mutateAsync(order.id), 'Failed to accept order.');
              }}
              testID="detail-accept-btn"
            >
              <Text style={styles.whiteBtnText}>Accept Order</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.btn, styles.outlineDangerBtn]}
              disabled={isMutating}
              onPress={() => setShowRejectForm(true)}
              testID="detail-reject-btn"
            >
              <Text style={styles.dangerText}>Reject</Text>
            </TouchableOpacity>
          </View>
        )
      ) : null}

      {order.status === OrderStatus.ACCEPTED ? (
        <TouchableOpacity
          style={[styles.btn, styles.primaryBtn]}
          disabled={isMutating}
          onPress={() => {
            void runAction(
              () => preparingMutation.mutateAsync(order.id),
              'Failed to mark order as preparing.',
            );
          }}
          testID="detail-preparing-btn"
        >
          <Text style={styles.whiteBtnText}>Start Preparing</Text>
        </TouchableOpacity>
      ) : null}

      {order.status === OrderStatus.PREPARING ? (
        <TouchableOpacity
          style={[styles.btn, styles.primaryBtn]}
          disabled={isMutating}
          onPress={() => {
            void runAction(
              () => readyMutation.mutateAsync(order.id),
              'Failed to mark order ready.',
            );
          }}
          testID="detail-ready-btn"
        >
          <Text style={styles.whiteBtnText}>Mark Ready for Pickup</Text>
        </TouchableOpacity>
      ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.neutral[50] },
  content: { padding: spacing.md, paddingBottom: 40 },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: radii.xl,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    marginBottom: spacing.md,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  orderNumber: { fontSize: 16, fontWeight: '800', color: colors.neutral[900] },
  statusBadge: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.brand[700],
    backgroundColor: colors.brand[50],
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radii.sm,
  },
  sectionTitle: { fontSize: 14, fontWeight: '800', color: colors.neutral[900], marginBottom: 8 },
  bodyText: { fontSize: 13, fontWeight: '600', color: colors.neutral[800] },
  metaText: { fontSize: 12, color: colors.neutral[500], marginTop: 4 },
  rejectNote: { fontSize: 12, color: colors.status.error, marginTop: 6, fontWeight: '600' },
  itemRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 6 },
  itemQty: { width: 28, fontSize: 13, fontWeight: '800', color: colors.brand[600] },
  itemName: { flex: 1, fontSize: 13, color: colors.neutral[800] },
  itemPrice: { fontSize: 13, fontWeight: '700', color: colors.neutral[900] },
  divider: { height: 1, backgroundColor: colors.neutral[200], marginVertical: 10 },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  totalLabel: { fontSize: 14, fontWeight: '800', color: colors.neutral[900], marginTop: 4 },
  totalVal: { fontSize: 16, fontWeight: '900', color: colors.neutral[900], marginTop: 4 },
  errorBanner: {
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
    borderRadius: radii.md,
    padding: spacing.sm,
    marginBottom: spacing.md,
  },
  errorText: { fontSize: 12, color: colors.status.error, fontWeight: '600' },
  input: {
    borderWidth: 1,
    borderColor: colors.neutral[300],
    borderRadius: radii.md,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    color: colors.neutral[900],
    marginBottom: spacing.sm,
  },
  actionsRow: { flexDirection: 'row', gap: 10 },
  btn: { flex: 1, paddingVertical: 12, borderRadius: radii.lg, alignItems: 'center' },
  primaryBtn: { backgroundColor: colors.brand[600] },
  dangerBtn: { backgroundColor: colors.status.error },
  outlineDangerBtn: {
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
  },
  neutralBtn: { backgroundColor: colors.neutral[200] },
  whiteBtnText: { color: '#ffffff', fontWeight: '800', fontSize: 14 },
  dangerText: { color: colors.status.error, fontWeight: '700', fontSize: 14 },
  neutralBtnText: { color: colors.neutral[800], fontWeight: '700', fontSize: 14 },
});
