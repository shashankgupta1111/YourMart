import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
} from 'react-native';
import { spacing, radii } from '@yourmart/ui-tokens';

interface ProductItem {
  id: string;
  name: string;
  price: number;
  stock: number;
  category: string;
}

const INITIAL_CATALOGUE: ProductItem[] = [
  { id: 'p-1', name: 'Organic Alphonso Mango (1 kg)', price: 320, stock: 12, category: 'Fruits' },
  { id: 'p-2', name: 'Fresh Tender Coconut', price: 65, stock: 25, category: 'Beverages' },
  { id: 'p-3', name: 'Farm Fresh Cow Milk (500 ml)', price: 34, stock: 4, category: 'Dairy' },
  { id: 'p-4', name: 'Fresh Coriander & Mint Leaves', price: 25, stock: 0, category: 'Produce' },
];

export function CatalogueScreen() {
  const [products, setProducts] = useState<ProductItem[]>(INITIAL_CATALOGUE);

  function adjustStock(id: string, delta: number) {
    setProducts((prev) =>
      prev.map((p) =>
        p.id === id ? { ...p, stock: Math.max(0, p.stock + delta) } : p,
      ),
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.headerRow}>
        <Text style={styles.pageTitle}>Shop Catalogue ({products.length})</Text>
        <TouchableOpacity style={styles.addBtn}>
          <Text style={styles.addBtnText}>+ Add Product</Text>
        </TouchableOpacity>
      </View>

      {products.map((p) => {
        const isOutOfStock = p.stock === 0;
        const isLowStock = p.stock > 0 && p.stock <= 5;

        return (
          <View key={p.id} style={styles.card}>
            <View style={{ flex: 1 }}>
              <Text style={styles.prodName}>{p.name}</Text>
              <Text style={styles.prodCategory}>{p.category} &bull; Selling Price: ₹{p.price}</Text>

              <View style={styles.badgeRow}>
                {isOutOfStock ? (
                  <Text style={[styles.badge, styles.badgeOut]}>OUT OF STOCK</Text>
                ) : isLowStock ? (
                  <Text style={[styles.badge, styles.badgeLow]}>LOW STOCK ({p.stock} LEFT)</Text>
                ) : (
                  <Text style={[styles.badge, styles.badgeIn]}>IN STOCK ({p.stock})</Text>
                )}
              </View>
            </View>

            <View style={styles.stockControl}>
              <Text style={styles.stockLabel}>Shelf Stock</Text>
              <View style={styles.stepper}>
                <TouchableOpacity
                  style={styles.stepBtn}
                  onPress={() => adjustStock(p.id, -1)}
                >
                  <Text style={styles.stepText}>−</Text>
                </TouchableOpacity>
                <Text style={styles.stockValue}>{p.stock}</Text>
                <TouchableOpacity
                  style={styles.stepBtn}
                  onPress={() => adjustStock(p.id, 1)}
                >
                  <Text style={styles.stepText}>+</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f9fafb' },
  content: { padding: spacing.md },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.md },
  pageTitle: { fontSize: 18, fontWeight: '800', color: '#111827' },
  addBtn: { backgroundColor: '#059669', paddingHorizontal: 14, paddingVertical: 8, borderRadius: radii.md },
  addBtnText: { color: '#ffffff', fontWeight: '800', fontSize: 12 },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: radii.xl,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    marginBottom: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  prodName: { fontSize: 14, fontWeight: '700', color: '#111827' },
  prodCategory: { fontSize: 12, color: '#6b7280', marginTop: 2 },
  badgeRow: { marginTop: 6 },
  badge: { fontSize: 10, fontWeight: '800', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, alignSelf: 'flex-start' },
  badgeIn: { backgroundColor: '#ecfdf5', color: '#047857' },
  badgeLow: { backgroundColor: '#fef3c7', color: '#b45309' },
  badgeOut: { backgroundColor: '#fee2e2', color: '#b91c1c' },
  stockControl: { alignItems: 'flex-end', marginLeft: 12 },
  stockLabel: { fontSize: 10, fontWeight: '700', color: '#9ca3af', marginBottom: 4 },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f3f4f6',
    borderRadius: radii.md,
  },
  stepBtn: { paddingHorizontal: 10, paddingVertical: 6 },
  stepText: { fontSize: 16, fontWeight: 'bold', color: '#374151' },
  stockValue: { fontSize: 13, fontWeight: '800', color: '#111827', paddingHorizontal: 6 },
});
