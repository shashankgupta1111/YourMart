import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
} from 'react-native';
import { useCartStore } from '../stores/cartStore';
import { spacing, radii } from '@yourmart/ui-tokens';
import { Icon } from '../components/Icon';

export function CartScreen({ navigation }: any) {
  const { shopName, items, updateQuantity, clearCart, subtotal } = useCartStore();
  const [coupon, setCoupon] = useState('');
  const [discount, setDiscount] = useState(0);

  const itemTotal = subtotal();
  const deliveryFee = itemTotal >= 500 ? 0 : 35; // Free over ₹500
  const packagingFee = 10;
  const tax = Math.round(itemTotal * 0.05 * 100) / 100;
  const grandTotal = Math.max(0, itemTotal + deliveryFee + packagingFee + tax - discount);

  function applyCoupon() {
    if (coupon.toUpperCase() === 'SAVE50' && itemTotal >= 200) {
      setDiscount(50);
      Alert.alert('Coupon Applied', 'Coupon SAVE50 applied! ₹50 discount');
    } else if (coupon) {
      Alert.alert('Invalid Coupon', 'Invalid coupon or minimum order of ₹200 not reached');
    }
  }

  if (items.length === 0) {
    return (
      <View style={styles.emptyContainer}>
        <View style={{ marginBottom: 16 }}>
          <Icon name="cart" size={54} color="#9ca3af" strokeWidth={2} />
        </View>
        <Text style={styles.emptyTitle}>Your cart is empty</Text>
        <Text style={styles.emptySub}>Add fresh products from your favorite neighborhood shop!</Text>
        <TouchableOpacity
          style={styles.browseBtn}
          onPress={() => navigation.navigate('Home')}
        >
          <Text style={styles.browseBtnText}>Browse Stores</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        {/* Shop Isolation Banner */}
        <View style={styles.shopCard}>
          <Text style={styles.orderingFromLabel}>ORDERING FROM</Text>
          <Text style={styles.shopName}>{shopName}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 }}>
            <Icon name="check" size={12} color="#059669" />
            <Text style={styles.singleShopNotice}>Single-shop isolated cart active</Text>
          </View>
        </View>

        {/* Cart Items List */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Basket Items ({items.length})</Text>
          {items.map((i) => (
            <View key={i.shopProductId} style={styles.itemRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.itemName}>{i.productName}</Text>
                <Text style={styles.itemPrice}>₹{i.price} each</Text>
              </View>

              <View style={styles.qtyStepper}>
                <TouchableOpacity
                  style={styles.stepBtn}
                  onPress={() => updateQuantity(i.shopProductId, -1)}
                >
                  <Text style={styles.stepBtnText}>−</Text>
                </TouchableOpacity>
                <Text style={styles.qtyText}>{i.quantity}</Text>
                <TouchableOpacity
                  style={styles.stepBtn}
                  onPress={() => updateQuantity(i.shopProductId, 1)}
                >
                  <Text style={styles.stepBtnText}>+</Text>
                </TouchableOpacity>
              </View>

              <Text style={styles.itemTotal}>₹{i.price * i.quantity}</Text>
            </View>
          ))}
        </View>

        {/* Promo Coupon Box */}
        <View style={styles.couponBox}>
          <TextInput
            style={styles.couponInput}
            placeholder="Enter promo coupon (e.g. SAVE50)"
            placeholderTextColor="#9ca3af"
            value={coupon}
            onChangeText={setCoupon}
            autoCapitalize="characters"
          />
          <TouchableOpacity style={styles.applyBtn} onPress={applyCoupon}>
            <Text style={styles.applyBtnText}>APPLY</Text>
          </TouchableOpacity>
        </View>

        {/* Bill Breakdown */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Bill Summary</Text>

          <View style={styles.billRow}>
            <Text style={styles.billLabel}>Item Total</Text>
            <Text style={styles.billVal}>₹{itemTotal.toFixed(2)}</Text>
          </View>

          <View style={styles.billRow}>
            <Text style={styles.billLabel}>Delivery Fee</Text>
            <Text style={[styles.billVal, deliveryFee === 0 && { color: '#059669' }]}>
              {deliveryFee === 0 ? 'FREE' : `₹${deliveryFee.toFixed(2)}`}
            </Text>
          </View>

          <View style={styles.billRow}>
            <Text style={styles.billLabel}>Hygienic Packaging</Text>
            <Text style={styles.billVal}>₹{packagingFee.toFixed(2)}</Text>
          </View>

          <View style={styles.billRow}>
            <Text style={styles.billLabel}>Government Taxes (5% GST)</Text>
            <Text style={styles.billVal}>₹{tax.toFixed(2)}</Text>
          </View>

          {discount > 0 && (
            <View style={styles.billRow}>
              <Text style={[styles.billLabel, { color: '#059669' }]}>Coupon Discount</Text>
              <Text style={[styles.billVal, { color: '#059669' }]}>−₹{discount.toFixed(2)}</Text>
            </View>
          )}

          <View style={[styles.billRow, styles.grandTotalRow]}>
            <Text style={styles.grandTotalLabel}>To Pay</Text>
            <Text style={styles.grandTotalVal}>₹{grandTotal.toFixed(2)}</Text>
          </View>
        </View>
      </ScrollView>

      {/* Checkout Footer */}
      <View style={styles.footer}>
        <View>
          <Text style={styles.footerTotalLabel}>FINAL AMOUNT</Text>
          <Text style={styles.footerTotal}>₹{grandTotal.toFixed(2)}</Text>
        </View>
        <TouchableOpacity
          style={styles.checkoutBtn}
          onPress={() => navigation.navigate('Checkout', { grandTotal })}
        >
          <Text style={styles.checkoutBtnText}>Proceed to Pay →</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f9fafb' },
  content: { padding: spacing.md, paddingBottom: 110 },
  emptyContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: spacing.xl },
  emptyIcon: { fontSize: 50, marginBottom: spacing.md },
  emptyTitle: { fontSize: 18, fontWeight: '800', color: '#111827' },
  emptySub: { fontSize: 13, color: '#6b7280', textAlign: 'center', marginTop: 4, marginBottom: spacing.lg },
  browseBtn: { backgroundColor: '#059669', paddingHorizontal: 24, paddingVertical: 12, borderRadius: radii.lg },
  browseBtnText: { color: '#ffffff', fontWeight: 'bold' },
  shopCard: {
    backgroundColor: '#ffffff',
    borderRadius: radii.xl,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    marginBottom: spacing.md,
  },
  orderingFromLabel: { fontSize: 10, fontWeight: '700', color: '#059669', letterSpacing: 0.5 },
  shopName: { fontSize: 16, fontWeight: '800', color: '#111827', marginTop: 2 },
  singleShopNotice: { fontSize: 11, color: '#6b7280', marginTop: 4 },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: radii.xl,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    marginBottom: spacing.md,
  },
  cardTitle: { fontSize: 14, fontWeight: '800', color: '#111827', marginBottom: spacing.md },
  itemRow: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.md },
  itemName: { fontSize: 13, fontWeight: '700', color: '#111827' },
  itemPrice: { fontSize: 11, color: '#6b7280', marginTop: 1 },
  qtyStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f3f4f6',
    borderRadius: radii.md,
    marginHorizontal: spacing.md,
  },
  stepBtn: { paddingHorizontal: 8, paddingVertical: 4 },
  stepBtnText: { fontSize: 14, fontWeight: 'bold', color: '#374151' },
  qtyText: { fontSize: 12, fontWeight: '700', paddingHorizontal: 4 },
  itemTotal: { fontSize: 13, fontWeight: '800', color: '#111827', minWidth: 50, textAlign: 'right' },
  couponBox: {
    flexDirection: 'row',
    backgroundColor: '#ffffff',
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    padding: 6,
    marginBottom: spacing.md,
  },
  couponInput: { flex: 1, paddingHorizontal: 12, fontSize: 13, color: '#111827' },
  applyBtn: { backgroundColor: '#059669', paddingHorizontal: 16, paddingVertical: 10, borderRadius: radii.md },
  applyBtnText: { color: '#ffffff', fontWeight: '800', fontSize: 12 },
  billRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  billLabel: { fontSize: 13, color: '#4b5563' },
  billVal: { fontSize: 13, fontWeight: '600', color: '#111827' },
  grandTotalRow: {
    borderTopWidth: 1,
    borderTopColor: '#f3f4f6',
    paddingTop: 10,
    marginTop: 6,
  },
  grandTotalLabel: { fontSize: 15, fontWeight: '800', color: '#111827' },
  grandTotalVal: { fontSize: 16, fontWeight: '900', color: '#059669' },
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
  checkoutBtn: {
    backgroundColor: '#059669',
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: radii.xl,
  },
  checkoutBtnText: { color: '#ffffff', fontWeight: '800', fontSize: 14 },
});
