import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  FlatList,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, spacing, radii } from '@yourmart/ui-tokens';

const CATEGORIES = [
  { id: '1', name: 'Fresh Fruits', icon: '🍎' },
  { id: '2', name: 'Vegetables', icon: '🥦' },
  { id: '3', name: 'Dairy & Milk', icon: '🥛' },
  { id: '4', name: 'Bakery & Bread', icon: '🍞' },
  { id: '5', name: 'Snacks', icon: '🍪' },
];

const NEARBY_SHOPS = [
  {
    id: 'shp-1',
    name: 'Fresh Greens Superstore',
    category: 'Groceries & Produce',
    distanceKm: 1.2,
    deliveryTimeMinutes: 25,
    minOrderAmount: 150,
    isOpen: true,
    rating: 4.8,
  },
  {
    id: 'shp-2',
    name: 'Bangalore Dairy Essentials',
    category: 'Dairy, Paneer & Sweets',
    distanceKm: 0.8,
    deliveryTimeMinutes: 15,
    minOrderAmount: 99,
    isOpen: true,
    rating: 4.9,
  },
  {
    id: 'shp-3',
    name: 'Royal Spice & Dry Fruits',
    category: 'Organic Spices & Nuts',
    distanceKm: 2.5,
    deliveryTimeMinutes: 35,
    minOrderAmount: 300,
    isOpen: false,
    rating: 4.6,
  },
];

export function HomeScreen({ navigation }: any) {
  const insets = useSafeAreaInsets();
  const [search, setSearch] = useState('');

  return (
    <ScrollView
      style={[styles.container, { paddingTop: insets.top > 0 ? insets.top : spacing.md }]}
      contentContainerStyle={styles.content}
    >
      {/* Header with Location Pin */}
      <View style={styles.header}>
        <View>
          <Text style={styles.locationSubtitle}>DELIVERING TO</Text>
          <Text style={styles.locationTitle}>Indiranagar, Bangalore ▾</Text>
        </View>
        <TouchableOpacity
          style={styles.profileBtn}
          onPress={() => navigation.navigate('Profile')}
        >
          <Text style={styles.profileAvatar}>PS</Text>
        </TouchableOpacity>
      </View>

      {/* Search Input */}
      <View style={styles.searchBar}>
        <Text style={styles.searchIcon}>🔍</Text>
        <TextInput
          style={styles.searchInput}
          placeholder="Search fresh groceries, milk, vegetables..."
          placeholderTextColor="#9ca3af"
          value={search}
          onChangeText={setSearch}
        />
      </View>

      {/* Banner */}
      <View style={styles.promoBanner}>
        <Text style={styles.promoTitle}>Hyperlocal Fast Delivery</Text>
        <Text style={styles.promoText}>Direct from neighborhood shops in 20-30 minutes</Text>
      </View>

      {/* Categories Horizontal Carousel */}
      <Text style={styles.sectionTitle}>Shop by Category</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.categoryScroll}>
        {CATEGORIES.map((cat) => (
          <TouchableOpacity key={cat.id} style={styles.categoryPill}>
            <Text style={styles.categoryIcon}>{cat.icon}</Text>
            <Text style={styles.categoryText}>{cat.name}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* Nearby Stores Feed */}
      <View style={styles.storesHeader}>
        <Text style={styles.sectionTitle}>Nearby Shops (Within 5 km)</Text>
      </View>

      {NEARBY_SHOPS.map((shop) => (
        <TouchableOpacity
          key={shop.id}
          style={styles.shopCard}
          onPress={() => navigation.navigate('ShopDetail', { shop })}
        >
          <View style={styles.shopCardTop}>
            <View style={{ flex: 1 }}>
              <Text style={styles.shopName}>{shop.name}</Text>
              <Text style={styles.shopCategory}>{shop.category}</Text>
            </View>
            <View style={styles.ratingBadge}>
              <Text style={styles.ratingText}>★ {shop.rating}</Text>
            </View>
          </View>

          <View style={styles.shopCardFooter}>
            <Text style={styles.metaBadge}>📍 {shop.distanceKm} km</Text>
            <Text style={styles.metaBadge}>⚡ {shop.deliveryTimeMinutes} mins</Text>
            <Text style={styles.metaBadge}>Min ₹{shop.minOrderAmount}</Text>
            <Text style={[styles.statusBadge, { color: shop.isOpen ? '#059669' : '#dc2626' }]}>
              {shop.isOpen ? '● Open' : '● Closed'}
            </Text>
          </View>
        </TouchableOpacity>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f9fafb' },
  content: { padding: spacing.md },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  locationSubtitle: { fontSize: 11, fontWeight: '700', color: '#059669', letterSpacing: 0.5 },
  locationTitle: { fontSize: 16, fontWeight: '800', color: '#111827' },
  profileBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#059669',
    justifyContent: 'center',
    alignItems: 'center',
  },
  profileAvatar: { color: '#ffffff', fontWeight: 'bold', fontSize: 13 },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: radii.lg,
    paddingHorizontal: spacing.md,
    height: 46,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    marginBottom: spacing.md,
  },
  searchIcon: { marginRight: spacing.sm, fontSize: 15 },
  searchInput: { flex: 1, fontSize: 14, color: '#111827' },
  promoBanner: {
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
    borderRadius: radii.lg,
    padding: spacing.md,
    marginBottom: spacing.lg,
  },
  promoTitle: { fontSize: 15, fontWeight: '800', color: '#065f46', marginBottom: 2 },
  promoText: { fontSize: 12, color: '#047857' },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: '#111827', marginBottom: spacing.sm },
  categoryScroll: { marginBottom: spacing.lg },
  categoryPill: {
    alignItems: 'center',
    backgroundColor: '#ffffff',
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    marginRight: spacing.sm,
  },
  categoryIcon: { fontSize: 22, marginBottom: 4 },
  categoryText: { fontSize: 12, fontWeight: '600', color: '#374151' },
  storesHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  shopCard: {
    backgroundColor: '#ffffff',
    borderRadius: radii.xl,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    marginBottom: spacing.md,
    shadowColor: '#000',
    shadowOpacity: 0.03,
    shadowRadius: 4,
    elevation: 1,
  },
  shopCardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  shopName: { fontSize: 15, fontWeight: '800', color: '#111827' },
  shopCategory: { fontSize: 12, color: '#6b7280', marginTop: 2 },
  ratingBadge: { backgroundColor: '#fef3c7', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  ratingText: { fontSize: 12, fontWeight: '700', color: '#b45309' },
  shopCardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: '#f3f4f6',
    gap: spacing.sm,
  },
  metaBadge: { fontSize: 11, color: '#4b5563', fontWeight: '500' },
  statusBadge: { fontSize: 11, fontWeight: '700', marginLeft: 'auto' },
});
