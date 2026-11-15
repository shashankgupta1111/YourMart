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
import { useCartStore } from '../stores/cartStore';
import { spacing, radii } from '@yourmart/ui-tokens';
import { Icon } from '../components/Icon';
import { ProductCardSkeleton } from '../components/Shimmer';

const SAMPLE_PRODUCTS = [
  {
    shopProductId: 'sp-101',
    productName: 'Organic Alphonso Mango (1 kg)',
    price: 320,
    unit: '1 kg box',
    stock: 12,
  },
  {
    shopProductId: 'sp-102',
    productName: 'Fresh Tender Coconut',
    price: 65,
    unit: '1 piece',
    stock: 25,
  },
  {
    shopProductId: 'sp-103',
    productName: 'Farm Fresh Cow Milk (500 ml)',
    price: 34,
    unit: 'Pouch',
    stock: 30,
  },
  {
    shopProductId: 'sp-104',
    productName: 'Fresh Coriander & Mint Leaves',
    price: 25,
    unit: '1 bunch each',
    stock: 8,
  },
];

export function ShopScreen({ route, navigation }: any) {
  const shop = route.params?.shop || {
    id: 'shp-1',
    name: 'Fresh Greens Superstore',
    distanceKm: 1.2,
    minOrderAmount: 150,
  };

  const { items, addItem, updateQuantity, clearCart, totalItemCount, subtotal } = useCartStore();
  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    setTimeout(() => {
      setRefreshing(false);
    }, 1200);
  }, []);

  function handleAddToCart(p: any) {
    const res = addItem(shop.id, shop.name, {
      shopProductId: p.shopProductId,
      productName: p.productName,
      price: p.price,
    });

    if (res.conflict) {
      Alert.alert(
        'Replace Cart Items?',
        'Your cart already contains items from another store. Do you want to discard them and add items from this store?',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Replace',
            style: 'destructive',
            onPress: () => {
              clearCart();
              addItem(shop.id, shop.name, {
                shopProductId: p.shopProductId,
                productName: p.productName,
                price: p.price,
              });
            },
          },
        ],
      );
    }
  }

  const count = totalItemCount();
  const total = subtotal();

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#059669" colors={['#059669']} />
        }
      >
        {/* Shop Info Card */}
        <View style={styles.shopHeader}>
          <Text style={styles.shopTitle}>{shop.name}</Text>
          <Text style={styles.shopSub}>Delivery in 20-30 mins &bull; Min Order ₹{shop.minOrderAmount}</Text>
          <View style={styles.tagRow}>
            <View style={styles.tag}>
              <Icon name="zap" size={12} color="#059669" />
              <Text style={styles.tagText}>Hyperlocal Express</Text>
            </View>
            <View style={styles.tag}>
              <Icon name="shield" size={12} color="#059669" />
              <Text style={styles.tagText}>FSSAI Verified</Text>
            </View>
          </View>
        </View>

        <Text style={styles.sectionHeader}>In-Store Catalogue</Text>

        {/* Product List */}
        {refreshing ? (
          <>
            <ProductCardSkeleton />
            <ProductCardSkeleton />
            <ProductCardSkeleton />
            <ProductCardSkeleton />
          </>
        ) : (
          SAMPLE_PRODUCTS.map((prod) => {
            const inCart = items.find((i) => i.shopProductId === prod.shopProductId);

            return (
              <View key={prod.shopProductId} style={styles.productCard}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.prodName}>{prod.productName}</Text>
                  <Text style={styles.prodUnit}>{prod.unit}</Text>
                  <Text style={styles.prodPrice}>₹{prod.price}</Text>
                </View>

                <View style={styles.actionCol}>
                  {!inCart ? (
                    <TouchableOpacity
                      style={styles.addBtn}
                      onPress={() => handleAddToCart(prod)}
                    >
                      <Text style={styles.addBtnText}>ADD +</Text>
                    </TouchableOpacity>
                  ) : (
                    <View style={styles.qtyStepper}>
                      <TouchableOpacity
                        style={styles.stepBtn}
                        onPress={() => updateQuantity(prod.shopProductId, -1)}
                      >
                        <Text style={styles.stepBtnText}>−</Text>
                      </TouchableOpacity>
                      <Text style={styles.qtyText}>{inCart.quantity}</Text>
                      <TouchableOpacity
                        style={styles.stepBtn}
                        onPress={() => updateQuantity(prod.shopProductId, 1)}
                      >
                        <Text style={styles.stepBtnText}>+</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                  <Text style={styles.stockNote}>
                    {prod.stock <= 5 ? `Only ${prod.stock} left!` : 'In Stock'}
                  </Text>
                </View>
              </View>
            );
          })
        )}
      </ScrollView>

      {/* Floating Bottom Cart Bar */}
      {count > 0 && (
        <View style={styles.floatingCartBar}>
          <View>
            <Text style={styles.cartBarCount}>{count} ITEMS ADDED</Text>
            <Text style={styles.cartBarTotal}>₹{total.toFixed(2)}</Text>
          </View>
          <TouchableOpacity
            style={styles.viewCartBtn}
            onPress={() => navigation.navigate('Cart')}
          >
            <Text style={styles.viewCartBtnText}>View Cart →</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f9fafb' },
  content: { padding: spacing.md, paddingBottom: 100 },
  shopHeader: {
    backgroundColor: '#ffffff',
    borderRadius: radii.xl,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    marginBottom: spacing.md,
  },
  shopTitle: { fontSize: 18, fontWeight: '800', color: '#111827' },
  shopSub: { fontSize: 13, color: '#6b7280', marginTop: 4 },
  tagRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#ecfdf5',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  tagText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#065f46',
  },
  sectionHeader: { fontSize: 16, fontWeight: '800', color: '#111827', marginVertical: spacing.sm },
  productCard: {
    backgroundColor: '#ffffff',
    borderRadius: radii.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    marginBottom: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  prodName: { fontSize: 14, fontWeight: '700', color: '#111827' },
  prodUnit: { fontSize: 12, color: '#9ca3af', marginTop: 2 },
  prodPrice: { fontSize: 15, fontWeight: '800', color: '#059669', marginTop: 6 },
  actionCol: { alignItems: 'flex-end' },
  addBtn: {
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#059669',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: radii.md,
  },
  addBtnText: { color: '#059669', fontWeight: '800', fontSize: 12 },
  qtyStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#059669',
    borderRadius: radii.md,
    overflow: 'hidden',
  },
  stepBtn: { paddingHorizontal: 10, paddingVertical: 6 },
  stepBtnText: { color: '#ffffff', fontSize: 16, fontWeight: 'bold' },
  qtyText: { color: '#ffffff', fontWeight: '800', fontSize: 13, paddingHorizontal: 4 },
  stockNote: { fontSize: 10, color: '#9ca3af', marginTop: 4 },
  floatingCartBar: {
    position: 'absolute',
    bottom: 20,
    left: 16,
    right: 16,
    backgroundColor: '#065f46',
    borderRadius: radii.xl,
    padding: 14,
    paddingHorizontal: 20,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 10,
    elevation: 5,
  },
  cartBarCount: { fontSize: 10, fontWeight: '800', color: '#a7f3d0', letterSpacing: 0.5 },
  cartBarTotal: { fontSize: 17, fontWeight: '900', color: '#ffffff' },
  viewCartBtn: {
    backgroundColor: '#10b981',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: radii.lg,
  },
  viewCartBtnText: { color: '#ffffff', fontWeight: '800', fontSize: 13 },
});
