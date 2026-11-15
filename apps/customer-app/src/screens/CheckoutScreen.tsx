import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { useCartStore } from '../stores/cartStore';
import { spacing, radii } from '@yourmart/ui-tokens';
import { Icon } from '../components/Icon';

export function CheckoutScreen({ route, navigation }: any) {
  const { clearCart } = useCartStore();
  const grandTotal = route.params?.grandTotal || 450;
  const [paymentMethod, setPaymentMethod] = useState<'ONLINE_RAZORPAY' | 'CASH_ON_DELIVERY'>('ONLINE_RAZORPAY');
  const [loading, setLoading] = useState(false);

  function handlePlaceOrder() {
    setLoading(true);

    // Mock API call simulation for order placement
    setTimeout(() => {
      setLoading(false);
      clearCart();
      navigation.replace('OrderTracking', {
        orderId: 'ord-sim-99',
        orderNumber: `YM-${Date.now().toString().slice(-6)}`,
        totalAmount: grandTotal,
        paymentMethod,
        otp: '482910', // 6-digit customer PIN
      });
    }, 1200);
  }

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        {/* Delivery Address Card */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Icon name="pin" size={16} color="#059669" />
              <Text style={styles.cardTitle}>Delivery Address</Text>
            </View>
            <TouchableOpacity>
              <Text style={styles.changeLink}>Change</Text>
            </TouchableOpacity>
          </View>
          <Text style={styles.addressName}>Home &bull; Priya Sharma</Text>
          <Text style={styles.addressLine}>Flat 302, Green Glen Layout, Indiranagar</Text>
          <Text style={styles.addressLine}>Bangalore, Karnataka &bull; 560038</Text>
          <Text style={styles.phoneLine}>Phone: +91 98765 43210</Text>
        </View>

        {/* Delivery Slot */}
        <View style={styles.card}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: spacing.sm }}>
            <Icon name="zap" size={16} color="#059669" />
            <Text style={styles.cardTitle}>Delivery Preference</Text>
          </View>
          <View style={styles.slotCard}>
            <Text style={styles.slotTitle}>Instant Express Delivery</Text>
            <Text style={styles.slotSubtitle}>Expected in 20-30 minutes from shop acceptance</Text>
          </View>
        </View>

        {/* Payment Method Selector */}
        <View style={styles.card}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: spacing.sm }}>
            <Icon name="card" size={16} color="#059669" />
            <Text style={styles.cardTitle}>Payment Method</Text>
          </View>

          <TouchableOpacity
            style={[
              styles.payOption,
              paymentMethod === 'ONLINE_RAZORPAY' && styles.payOptionSelected,
            ]}
            onPress={() => setPaymentMethod('ONLINE_RAZORPAY')}
          >
            <View style={{ flex: 1 }}>
              <Text style={styles.payName}>UPI / Cards / NetBanking</Text>
              <Text style={styles.paySub}>Instant secure checkout via Razorpay</Text>
            </View>
            <View
              style={[
                styles.radioCircle,
                paymentMethod === 'ONLINE_RAZORPAY' && styles.radioCircleActive,
              ]}
            />
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.payOption,
              paymentMethod === 'CASH_ON_DELIVERY' && styles.payOptionSelected,
            ]}
            onPress={() => setPaymentMethod('CASH_ON_DELIVERY')}
          >
            <View style={{ flex: 1 }}>
              <Text style={styles.payName}>Cash on Delivery (COD)</Text>
              <Text style={styles.paySub}>Pay cash to delivery courier at doorstep</Text>
            </View>
            <View
              style={[
                styles.radioCircle,
                paymentMethod === 'CASH_ON_DELIVERY' && styles.radioCircleActive,
              ]}
            />
          </TouchableOpacity>
        </View>
      </ScrollView>

      {/* Footer */}
      <View style={styles.footer}>
        <View>
          <Text style={styles.footerTotalLabel}>AMOUNT PAYABLE</Text>
          <Text style={styles.footerTotal}>₹{Number(grandTotal).toFixed(2)}</Text>
        </View>
        <TouchableOpacity
          style={styles.placeOrderBtn}
          onPress={handlePlaceOrder}
          disabled={loading}
        >
          <Text style={styles.placeOrderBtnText}>
            {loading ? 'Confirming...' : 'Place Order →'}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f9fafb' },
  content: { padding: spacing.md, paddingBottom: 110 },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: radii.xl,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    marginBottom: spacing.md,
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  cardTitle: { fontSize: 14, fontWeight: '800', color: '#111827' },
  changeLink: { fontSize: 12, fontWeight: '700', color: '#059669' },
  addressName: { fontSize: 13, fontWeight: '700', color: '#111827', marginBottom: 2 },
  addressLine: { fontSize: 12, color: '#4b5563', lineHeight: 18 },
  phoneLine: { fontSize: 12, color: '#6b7280', marginTop: 4 },
  slotCard: {
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
    borderRadius: radii.lg,
    padding: 12,
    marginTop: 8,
  },
  slotTitle: { fontSize: 13, fontWeight: '800', color: '#065f46' },
  slotSubtitle: { fontSize: 11, color: '#047857', marginTop: 2 },
  payOption: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    marginTop: 8,
  },
  payOptionSelected: { borderColor: '#059669', backgroundColor: '#ecfdf5' },
  payName: { fontSize: 13, fontWeight: '700', color: '#111827' },
  paySub: { fontSize: 11, color: '#6b7280', marginTop: 2 },
  radioCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#d1d5db',
    marginLeft: 10,
  },
  radioCircleActive: { borderColor: '#059669', backgroundColor: '#059669' },
  footer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: '#ffffff',
    borderTopWidth: 1,
    borderTopColor: '#e5e7eb',
    padding: spacing.md,
    paddingHorizontal: spacing.lg,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  footerTotalLabel: { fontSize: 10, fontWeight: '700', color: '#9ca3af' },
  footerTotal: { fontSize: 18, fontWeight: '900', color: '#111827' },
  placeOrderBtn: {
    backgroundColor: '#059669',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: radii.xl,
  },
  placeOrderBtnText: { color: '#ffffff', fontWeight: '800', fontSize: 14 },
});
