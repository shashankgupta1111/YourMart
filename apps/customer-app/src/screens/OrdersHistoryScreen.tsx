import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { spacing, radii } from '@yourmart/ui-tokens';

const PAST_ORDERS = [
  {
    id: 'ord-hist-1',
    orderNumber: 'YM-2026-9812',
    shopName: 'Fresh Greens Superstore',
    itemCount: 4,
    totalAmount: 450,
    status: 'OUT_FOR_DELIVERY',
    date: 'Today, 11:45 AM',
  },
  {
    id: 'ord-hist-2',
    orderNumber: 'YM-2026-9780',
    shopName: 'Bangalore Dairy Essentials',
    itemCount: 2,
    totalAmount: 180,
    status: 'DELIVERED',
    date: 'Yesterday, 6:30 PM',
  },
  {
    id: 'ord-hist-3',
    orderNumber: 'YM-2026-9540',
    shopName: 'Royal Spice & Dry Fruits',
    itemCount: 3,
    totalAmount: 640,
    status: 'DELIVERED',
    date: '10 Nov 2026',
  },
];

export function OrdersHistoryScreen({ navigation }: any) {
  const insets = useSafeAreaInsets();

  return (
    <ScrollView
      style={[styles.container, { paddingTop: insets.top > 0 ? insets.top : spacing.md }]}
      contentContainerStyle={styles.content}
    >
      <Text style={styles.pageTitle}>Your Orders</Text>

      {PAST_ORDERS.map((ord) => (
        <TouchableOpacity
          key={ord.id}
          style={styles.orderCard}
          onPress={() => navigation.navigate('OrderTracking', { orderNumber: ord.orderNumber, totalAmount: ord.totalAmount })}
        >
          <View style={styles.cardHeader}>
            <View>
              <Text style={styles.shopName}>{ord.shopName}</Text>
              <Text style={styles.orderMeta}>{ord.orderNumber} &bull; {ord.date}</Text>
            </View>
            <View
              style={styles.statusBadge}
            >
              <Text style={styles.statusText}>{ord.status}</Text>
            </View>
          </View>

          <View style={styles.cardFooter}>
            <Text style={styles.itemsSummary}>{ord.itemCount} Items</Text>
            <Text style={styles.totalAmount}>₹{ord.totalAmount.toFixed(2)}</Text>
          </View>
        </TouchableOpacity>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f9fafb' },
  content: { padding: spacing.md },
  pageTitle: { fontSize: 20, fontWeight: '800', color: '#111827', marginBottom: spacing.md },
  orderCard: {
    backgroundColor: '#ffffff',
    borderRadius: radii.xl,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    marginBottom: spacing.md,
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  shopName: { fontSize: 14, fontWeight: '700', color: '#111827' },
  orderMeta: { fontSize: 11, color: '#6b7280', marginTop: 2 },
  statusBadge: {
    backgroundColor: '#ecfdf5',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#a7f3d0',
  },
  statusText: { fontSize: 10, fontWeight: '700', color: '#065f46' },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: '#f3f4f6',
  },
  itemsSummary: { fontSize: 12, color: '#4b5563' },
  totalAmount: { fontSize: 14, fontWeight: '800', color: '#111827' },
});
