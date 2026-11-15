import React, { useState, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  RefreshControl,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, spacing, radii } from '@yourmart/ui-tokens';
import { Icon, IconName } from '../components/Icon';
import { CategorySkeleton, ShopCardSkeleton } from '../components/Shimmer';

interface CategoryItem {
  id: string;
  name: string;
  iconName: IconName;
  color: string;
}

const CATEGORIES: CategoryItem[] = [
  { id: '1', name: 'Fresh Fruits', iconName: 'fruit', color: '#ef4444' },
  { id: '2', name: 'Vegetables', iconName: 'vegetable', color: '#10b981' },
  { id: '3', name: 'Dairy & Milk', iconName: 'dairy', color: '#3b82f6' },
  { id: '4', name: 'Bakery & Bread', iconName: 'bakery', color: '#f59e0b' },
  { id: '5', name: 'Snacks & Treats', iconName: 'snacks', color: '#8b5cf6' },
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
  const [refreshing, setRefreshing] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => {
      setIsLoading(false);
    }, 3500);
    return () => clearTimeout(timer);
  }, []);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    setTimeout(() => {
      setRefreshing(false);
    }, 1500);
  }, []);

  return (
    <ScrollView
      style={[styles.container, { paddingTop: insets.top > 0 ? insets.top : spacing.md }]}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#059669" colors={['#059669']} />
      }
    >
      {/* Header with Location Pin */}
      <View style={styles.header}>
        <View>
          <Text style={styles.locationSubtitle}>DELIVERING TO</Text>
          <View style={styles.locationRow}>
            <Icon name="pin" size={16} color="#059669" />
            <Text style={styles.locationTitle}>Indiranagar, Bangalore ▾</Text>
          </View>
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
        <Icon name="search" size={18} color="#9ca3af" />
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
        {isLoading || refreshing ? (
          <>
            <CategorySkeleton />
            <CategorySkeleton />
            <CategorySkeleton />
            <CategorySkeleton />
          </>
        ) : (
          CATEGORIES.map((cat) => (
            <TouchableOpacity key={cat.id} style={styles.categoryPill}>
              <View style={[styles.categoryIconWrap, { backgroundColor: cat.color + '15' }]}>
                <Icon name={cat.iconName} size={22} color={cat.color} />
              </View>
              <Text style={styles.categoryText}>{cat.name}</Text>
            </TouchableOpacity>
          ))
        )}
      </ScrollView>

      {/* Nearby Stores Feed */}
      <View style={styles.storesHeader}>
        <Text style={styles.sectionTitle}>Nearby Shops (Within 5 km)</Text>
      </View>

      {isLoading || refreshing ? (
        <>
          <ShopCardSkeleton />
          <ShopCardSkeleton />
          <ShopCardSkeleton />
        </>
      ) : (
        NEARBY_SHOPS.map((shop) => (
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
                <Icon name="star" size={12} color="#f59e0b" />
                <Text style={styles.ratingText}>{shop.rating}</Text>
              </View>
            </View>

            <View style={styles.shopCardFooter}>
              <View style={styles.metaItem}>
                <Icon name="pin" size={12} color="#6b7280" />
                <Text style={styles.metaBadge}>{shop.distanceKm} km</Text>
              </View>
              <View style={styles.metaItem}>
                <Icon name="zap" size={12} color="#059669" />
                <Text style={styles.metaBadge}>{shop.deliveryTimeMinutes} mins</Text>
              </View>
              <Text style={styles.metaBadge}>Min ₹{shop.minOrderAmount}</Text>
              <Text style={[styles.statusBadge, { color: shop.isOpen ? '#059669' : '#dc2626' }]}>
                {shop.isOpen ? '● Open' : '● Closed'}
              </Text>
            </View>
          </TouchableOpacity>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f9fafb' },
  content: { padding: spacing.md, paddingBottom: spacing['2xl'] },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  locationSubtitle: {
    fontSize: 11,
    fontWeight: '700',
    color: '#6b7280',
    letterSpacing: 0.8,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  locationTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#111827',
  },
  profileBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#059669',
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileAvatar: {
    color: '#ffffff',
    fontWeight: 'bold',
    fontSize: 14,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: radii.xl,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: '#111827',
  },
  promoBanner: {
    backgroundColor: '#064e3b',
    borderRadius: radii.xl,
    padding: spacing.md,
    marginBottom: spacing.lg,
  },
  promoTitle: {
    color: '#34d399',
    fontWeight: 'bold',
    fontSize: 16,
    marginBottom: 4,
  },
  promoText: {
    color: '#d1fae5',
    fontSize: 13,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#111827',
    marginBottom: spacing.sm,
  },
  categoryScroll: {
    marginBottom: spacing.lg,
  },
  categoryPill: {
    alignItems: 'center',
    marginRight: spacing.md,
    width: 80,
  },
  categoryIconWrap: {
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  categoryText: {
    fontSize: 12,
    fontWeight: '500',
    color: '#374151',
    textAlign: 'center',
  },
  storesHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  shopCard: {
    backgroundColor: '#ffffff',
    borderRadius: radii.xl,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: '#f3f4f6',
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  shopCardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: spacing.sm,
  },
  shopName: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#111827',
  },
  shopCategory: {
    fontSize: 13,
    color: '#6b7280',
    marginTop: 2,
  },
  ratingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#fef3c7',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radii.md,
  },
  ratingText: {
    color: '#92400e',
    fontWeight: '700',
    fontSize: 12,
  },
  shopCardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingTop: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: '#f9fafb',
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  metaBadge: {
    fontSize: 12,
    color: '#6b7280',
  },
  statusBadge: {
    fontSize: 12,
    fontWeight: '600',
    marginLeft: 'auto',
  },
});
