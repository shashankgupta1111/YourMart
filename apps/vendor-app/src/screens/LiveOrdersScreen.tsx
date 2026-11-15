import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  RefreshControl,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { spacing, radii } from '@yourmart/ui-tokens';
import { OrderCardSkeleton } from '../components/Shimmer';

interface VendorOrder {
  id: string;
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  items: Array<{ name: string; qty: number; price: number }>;
  totalAmount: number;
  status: 'PENDING' | 'ACCEPTED' | 'PREPARING' | 'READY_FOR_PICKUP';
  createdAt: string;
}

const INITIAL_ORDERS: VendorOrder[] = [
  {
    id: 'ord-v-1',
    orderNumber: 'YM-2026-9812',
    customerName: 'Priya Sharma',
    customerPhone: '+91 98765 43210',
    items: [
      { name: 'Organic Alphonso Mango (1 kg)', qty: 1, price: 320 },
      { name: 'Fresh Tender Coconut', qty: 2, price: 65 },
    ],
    totalAmount: 450,
    status: 'PENDING',
    createdAt: 'Just now',
  },
  {
    id: 'ord-v-2',
    orderNumber: 'YM-2026-9811',
    customerName: 'Rahul Verma',
    customerPhone: '+91 98765 12345',
    items: [
      { name: 'Farm Fresh Cow Milk (500 ml)', qty: 4, price: 34 },
    ],
    totalAmount: 136,
    status: 'PREPARING',
    createdAt: '12 mins ago',
  },
];

export function LiveOrdersScreen() {
  const insets = useSafeAreaInsets();
  const [orders, setOrders] = useState<VendorOrder[]>(INITIAL_ORDERS);
  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    setTimeout(() => {
      setRefreshing(false);
    }, 1200);
  }, []);

  function handleAccept(orderId: string) {
    setOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, status: 'ACCEPTED' } : o)),
    );
    Alert.alert('Order Accepted', 'Inventory committed. Please start packing.');
  }

  function handleReject(orderId: string) {
    Alert.prompt
      ? Alert.prompt('Reject Order', 'Enter reason (reserved stock will be returned):', [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Reject',
            style: 'destructive',
            onPress: () => {
              setOrders((prev) => prev.filter((o) => o.id !== orderId));
            },
          },
        ])
      : setOrders((prev) => prev.filter((o) => o.id !== orderId));
  }

  function handlePreparing(orderId: string) {
    setOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, status: 'PREPARING' } : o)),
    );
  }

  function handleReady(orderId: string) {
    setOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, status: 'READY_FOR_PICKUP' } : o)),
    );
    Alert.alert('Marked Ready', 'Delivery partner notified for pickup dispatch!');
  }

  return (
    <ScrollView
      style={[styles.container, { paddingTop: insets.top > 0 ? insets.top : spacing.md }]}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#4338ca" colors={['#4338ca']} />
      }
    >
      <Text style={styles.pageTitle}>Live Incoming Orders ({orders.length})</Text>

      {refreshing ? (
        <>
          <OrderCardSkeleton />
          <OrderCardSkeleton />
        </>
      ) : (
        orders.map((ord) => (
        <View key={ord.id} style={styles.orderCard}>
          <View style={styles.cardHeader}>
            <View>
              <Text style={styles.orderNumber}>{ord.orderNumber}</Text>
              <Text style={styles.customerName}>{ord.customerName} &bull; {ord.createdAt}</Text>
            </View>
            <View
              style={styles.statusBadge}
            >
              <Text style={styles.statusText}>{ord.status}</Text>
            </View>
          </View>

          {/* Items List */}
          <View style={styles.itemsBox}>
            {ord.items.map((item, idx) => (
              <View key={idx} style={styles.itemRow}>
                <Text style={styles.itemQty}>{item.qty}x</Text>
                <Text style={styles.itemName}>{item.name}</Text>
                <Text style={styles.itemPrice}>₹{item.price * item.qty}</Text>
              </View>
            ))}
          </View>

          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Total Order Value</Text>
            <Text style={styles.totalVal}>₹{ord.totalAmount}</Text>
          </View>

          {/* Action State Machine Buttons */}
          <View style={styles.actionsRow}>
            {ord.status === 'PENDING' && (
              <>
                <TouchableOpacity
                  style={[styles.btn, styles.acceptBtn]}
                  onPress={() => handleAccept(ord.id)}
                >
                  <Text style={styles.btnTextWhite}>Accept Order</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.btn, styles.rejectBtn]}
                  onPress={() => handleReject(ord.id)}
                >
                  <Text style={styles.btnTextRed}>Reject</Text>
                </TouchableOpacity>
              </>
            )}

            {ord.status === 'ACCEPTED' && (
              <TouchableOpacity
                style={[styles.btn, styles.actionFullBtn]}
                onPress={() => handlePreparing(ord.id)}
              >
                <Text style={styles.btnTextWhite}>Start Preparing</Text>
              </TouchableOpacity>
            )}

            {ord.status === 'PREPARING' && (
              <TouchableOpacity
                style={[styles.btn, styles.actionFullBtn]}
                onPress={() => handleReady(ord.id)}
              >
                <Text style={styles.btnTextWhite}>Mark Ready for Courier Pickup</Text>
              </TouchableOpacity>
            )}

            {ord.status === 'READY_FOR_PICKUP' && (
              <View style={styles.waitingNotice}>
                <Text style={styles.waitingText}>⏳ Awaiting driver arrival at shop counter</Text>
              </View>
            )}
          </View>
        </View>
      )))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f9fafb' },
  content: { padding: spacing.md },
  pageTitle: { fontSize: 18, fontWeight: '800', color: '#111827', marginBottom: spacing.md },
  orderCard: {
    backgroundColor: '#ffffff',
    borderRadius: radii.xl,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    marginBottom: spacing.md,
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  orderNumber: { fontSize: 15, fontWeight: '800', color: '#111827' },
  customerName: { fontSize: 12, color: '#6b7280', marginTop: 2 },
  statusBadge: {
    backgroundColor: '#ecfdf5',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#a7f3d0',
  },
  statusText: { fontSize: 10, fontWeight: '800', color: '#047857' },
  itemsBox: {
    backgroundColor: '#f9fafb',
    borderRadius: radii.md,
    padding: 10,
    marginVertical: 10,
  },
  itemRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 4 },
  itemQty: { fontSize: 12, fontWeight: '800', color: '#059669', width: 24 },
  itemName: { flex: 1, fontSize: 12, color: '#374151' },
  itemPrice: { fontSize: 12, fontWeight: '700', color: '#111827' },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  totalLabel: { fontSize: 13, color: '#6b7280' },
  totalVal: { fontSize: 16, fontWeight: '900', color: '#111827' },
  actionsRow: { flexDirection: 'row', gap: 10 },
  btn: { paddingVertical: 10, borderRadius: radii.md, alignItems: 'center' },
  acceptBtn: { flex: 2, backgroundColor: '#059669' },
  rejectBtn: { flex: 1, backgroundColor: '#fee2e2', borderWidth: 1, borderColor: '#fca5a5' },
  actionFullBtn: { flex: 1, backgroundColor: '#059669' },
  btnTextWhite: { color: '#ffffff', fontWeight: '800', fontSize: 13 },
  btnTextRed: { color: '#dc2626', fontWeight: '700', fontSize: 13 },
  waitingNotice: {
    flex: 1,
    backgroundColor: '#ecfdf5',
    padding: 10,
    borderRadius: radii.md,
    alignItems: 'center',
  },
  waitingText: { fontSize: 12, color: '#065f46', fontWeight: '700' },
});
