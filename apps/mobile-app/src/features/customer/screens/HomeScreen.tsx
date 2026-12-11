import React, { useMemo, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { CompositeNavigationProp } from '@react-navigation/native';
import { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { formatCurrency } from '@yourmart/shared-utils';
import {
  CategorySkeleton,
  EmptyState,
  ErrorState,
  Icon,
  IconName,
  ShopCardSkeleton,
} from '../../../components';
import { colors, radii, spacing, theme, typography } from '../../../theme';
import { useCustomerAddressStore } from '../../../stores/customer/addressStore';
import { useCustomerCartStore } from '../../../stores/customer/cartStore';
import { useSessionRegistryStore } from '../../../stores/sessionRegistryStore';
import { UserRole } from '@yourmart/shared-types';
import {
  useCartQuery,
  useCatalogueSearchQuery,
  useCustomerAddressesQuery,
  useCustomerHomeQuery,
  useNearbyShopsQuery,
} from '../hooks/useCustomerQueries';
import { extractCustomerErrorMessage, NearbyShopItem } from '../api/customerApi';
import { CustomerFeatureStackParamList, CustomerFeatureTabParamList } from '../types';

export type HomeScreenNavigationProp = CompositeNavigationProp<
  BottomTabNavigationProp<CustomerFeatureTabParamList, 'CustomerHomeTab'>,
  NativeStackNavigationProp<CustomerFeatureStackParamList>
>;

export interface HomeScreenProps {
  navigation: HomeScreenNavigationProp;
}

function pickCategoryIcon(slug: string): IconName {
  const normalized = slug.toLowerCase();
  if (normalized.includes('fruit')) return 'fruit';
  if (normalized.includes('veg')) return 'vegetable';
  if (normalized.includes('dairy') || normalized.includes('milk')) return 'dairy';
  if (normalized.includes('bak') || normalized.includes('bread')) return 'bakery';
  if (normalized.includes('snack')) return 'snacks';
  return 'store';
}

export function HomeScreen({ navigation }: HomeScreenProps) {
  const insets = useSafeAreaInsets();
  const [searchText, setSearchText] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | undefined>(
    undefined,
  );

  const customerSession = useSessionRegistryStore(
    (state) => state.sessions[UserRole.CUSTOMER],
  );
  const selectedAddress = useCustomerAddressStore((state) => state.getSelectedAddress());
  const cartItemCount = useCustomerCartStore((state) => state.itemCount);
  const cartSubtotal = useCustomerCartStore((state) => state.subtotal);

  // Sync addresses and cart in background
  useCustomerAddressesQuery();
  useCartQuery();

  const coordinates = useMemo(() => {
    if (!selectedAddress) {
      return undefined;
    }
    return {
      lat: Number(selectedAddress.latitude),
      lng: Number(selectedAddress.longitude),
    };
  }, [selectedAddress]);

  const homeQuery = useCustomerHomeQuery(coordinates);

  const trimmedSearch = searchText.trim();
  const useFilteredNearby =
    Boolean(coordinates) && (Boolean(selectedCategoryId) || trimmedSearch.length > 0);

  const nearbyShopsQuery = useNearbyShopsQuery(
    useFilteredNearby && coordinates
      ? {
          lat: coordinates.lat,
          lng: coordinates.lng,
          radiusKm: 10,
          categoryId: selectedCategoryId,
          search: trimmedSearch || undefined,
          page: 1,
          limit: 20,
        }
      : null,
  );

  const catalogueSearchQuery = useCatalogueSearchQuery(trimmedSearch, selectedCategoryId);

  const categories = homeQuery.data?.categories ?? [];
  const displayedShops: NearbyShopItem[] = useFilteredNearby
    ? (nearbyShopsQuery.data ?? [])
    : (homeQuery.data?.nearbyShops ?? []);

  const isLoadingFeed = homeQuery.isLoading || (useFilteredNearby && nearbyShopsQuery.isLoading);
  const activeError = homeQuery.error ?? (useFilteredNearby ? nearbyShopsQuery.error : null);

  const handleRetry = () => {
    void homeQuery.refetch();
    if (useFilteredNearby) {
      void nearbyShopsQuery.refetch();
    }
  };

  const initials = useMemo(() => {
    const name = customerSession?.user?.name?.trim();
    if (!name) return 'YM';
    const parts = name.split(/\s+/);
    return (parts[0]?.[0] ?? 'Y').toUpperCase() + (parts[1]?.[0] ?? '').toUpperCase();
  }, [customerSession?.user?.name]);

  return (
    <View style={styles.screen}>
      <ScrollView
        style={[styles.container, { paddingTop: insets.top > 0 ? insets.top : spacing.md }]}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        testID="customer-home-scroll"
      >
        {/* Address Selector Header */}
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.locationSelector}
            onPress={() => navigation.navigate('AddressBook')}
            activeOpacity={0.8}
            testID="home-address-selector"
          >
            <Text style={styles.locationSubtitle}>DELIVERING TO</Text>
            <View style={styles.locationRow}>
              <Icon name="pin" size={16} color={colors.brand[600]} />
              <Text style={styles.locationTitle} numberOfLines={1}>
                {selectedAddress
                  ? `${selectedAddress.label ? `${selectedAddress.label} · ` : ''}${selectedAddress.street}, ${selectedAddress.city}`
                  : 'Select delivery address'}
              </Text>
            </View>
          </TouchableOpacity>

          <View style={styles.headerActions}>
            <TouchableOpacity
              style={styles.cartIconBtn}
              onPress={() => navigation.navigate('Cart')}
              activeOpacity={0.8}
              testID="home-cart-button"
            >
              <Icon name="cart" size={18} color={colors.brand[700]} />
              {cartItemCount > 0 ? (
                <View style={styles.cartBadge} testID="home-cart-badge">
                  <Text style={styles.cartBadgeText}>{cartItemCount}</Text>
                </View>
              ) : null}
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.profileBtn}
              onPress={() => navigation.navigate('CustomerProfileTab')}
              activeOpacity={0.8}
              testID="home-profile-button"
            >
              <Text style={styles.profileAvatar}>{initials}</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Search Input */}
        <View style={styles.searchBar}>
          <Icon name="search" size={18} color={colors.neutral[400]} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search shops, groceries, dairy, snacks..."
            placeholderTextColor={colors.neutral[400]}
            value={searchText}
            onChangeText={setSearchText}
            testID="home-search-input"
          />
          {searchText.length > 0 ? (
            <TouchableOpacity
              onPress={() => setSearchText('')}
              testID="home-search-clear"
            >
              <Text style={styles.clearSearchText}>Clear</Text>
            </TouchableOpacity>
          ) : null}
        </View>

        {/* Catalogue Search Matches */}
        {trimmedSearch.length >= 2 &&
        catalogueSearchQuery.data &&
        catalogueSearchQuery.data.length > 0 ? (
          <View style={styles.catalogueSection} testID="home-catalogue-matches">
            <Text style={styles.sectionTitle}>Catalogue Matches</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              {catalogueSearchQuery.data.slice(0, 8).map((product) => (
                <View key={product.id} style={styles.catalogueChip}>
                  <Text style={styles.catalogueChipTitle} numberOfLines={1}>
                    {product.name}
                  </Text>
                  {product.brand ? (
                    <Text style={styles.catalogueChipBrand} numberOfLines={1}>
                      {product.brand}
                    </Text>
                  ) : null}
                </View>
              ))}
            </ScrollView>
          </View>
        ) : null}

        {/* Categories Strip */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Browse Categories</Text>
          {selectedCategoryId ? (
            <TouchableOpacity
              onPress={() => setSelectedCategoryId(undefined)}
              testID="home-clear-category"
            >
              <Text style={styles.sectionAction}>All</Text>
            </TouchableOpacity>
          ) : null}
        </View>

        {homeQuery.isLoading ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.rowScroll}>
            <CategorySkeleton />
            <CategorySkeleton />
            <CategorySkeleton />
            <CategorySkeleton />
          </ScrollView>
        ) : categories.length > 0 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.rowScroll}>
            {categories.map((cat) => {
              const isSelected = selectedCategoryId === cat.id;
              return (
                <TouchableOpacity
                  key={cat.id}
                  style={styles.categoryCard}
                  onPress={() =>
                    setSelectedCategoryId(isSelected ? undefined : cat.id)
                  }
                  activeOpacity={0.8}
                  testID={`home-category-${cat.id}`}
                >
                  <View
                    style={[
                      styles.categoryIconCircle,
                      isSelected && styles.categoryIconCircleActive,
                    ]}
                  >
                    <Icon
                      name={pickCategoryIcon(cat.slug || cat.name)}
                      size={22}
                      color={isSelected ? '#ffffff' : colors.brand[600]}
                    />
                  </View>
                  <Text
                    style={[
                      styles.categoryName,
                      isSelected && styles.categoryNameActive,
                    ]}
                    numberOfLines={1}
                  >
                    {cat.name}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        ) : null}

        {/* Nearby Shops Feed */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>
            {selectedCategoryId || trimmedSearch ? 'Matching Nearby Shops' : 'Nearby Open Shops'}
          </Text>
          <TouchableOpacity onPress={handleRetry} testID="home-refresh-button">
            <Text style={styles.sectionAction}>Refresh</Text>
          </TouchableOpacity>
        </View>

        {!selectedAddress && !isLoadingFeed && !activeError && displayedShops.length === 0 ? (
          <EmptyState
            icon="pin"
            title="Set your delivery address"
            description="Add a saved address so we can discover open neighbourhood shops within delivery range."
            actionLabel="Add Address"
            onAction={() => navigation.navigate('AddressBook')}
          />
        ) : isLoadingFeed ? (
          <View testID="home-shops-loading">
            <ShopCardSkeleton />
            <ShopCardSkeleton />
            <ShopCardSkeleton />
          </View>
        ) : activeError ? (
          <ErrorState
            title="Unable to load nearby shops"
            message={extractCustomerErrorMessage(
              activeError,
              'Please check your connection and try again.',
            )}
            onRetry={handleRetry}
          />
        ) : displayedShops.length === 0 ? (
          <EmptyState
            icon="store"
            title="No deliverable shops found"
            description="No verified open shops match your current location or filter. Try clearing filters or choosing another address."
            actionLabel={
              selectedCategoryId || trimmedSearch ? 'Reset Filters' : 'Change Address'
            }
            onAction={() => {
              if (selectedCategoryId || trimmedSearch) {
                setSelectedCategoryId(undefined);
                setSearchText('');
              } else {
                navigation.navigate('AddressBook');
              }
            }}
          />
        ) : (
          <View testID="home-shops-list">
            {displayedShops.map((shop) => (
              <TouchableOpacity
                key={shop.id}
                style={styles.shopCard}
                onPress={() => navigation.navigate('ShopDetail', { shopId: shop.id })}
                activeOpacity={0.85}
                testID={`shop-card-${shop.id}`}
              >
                <View style={styles.shopCardHeader}>
                  <View style={styles.shopInfo}>
                    <Text style={styles.shopName}>{shop.name}</Text>
                    <Text style={styles.shopCategory} numberOfLines={1}>
                      {shop.category?.name ?? shop.description ?? 'Local Marketplace Store'}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.statusPill,
                      shop.isOpen ? styles.statusOpen : styles.statusClosed,
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusPillText,
                        shop.isOpen ? styles.statusOpenText : styles.statusClosedText,
                      ]}
                    >
                      {shop.isOpen ? 'OPEN' : 'CLOSED'}
                    </Text>
                  </View>
                </View>

                <View style={styles.shopMetaRow}>
                  <View style={styles.metaItem}>
                    <Icon name="pin" size={14} color={colors.neutral[500]} />
                    <Text style={styles.metaText}>
                      {typeof shop.distanceKm === 'number'
                        ? `${shop.distanceKm.toFixed(1)} km`
                        : 'Nearby'}
                    </Text>
                  </View>

                  <View style={styles.metaItem}>
                    <Icon name="clock" size={14} color={colors.neutral[500]} />
                    <Text style={styles.metaText}>
                      Min {formatCurrency(Number(shop.minOrderAmount || 0))}
                    </Text>
                  </View>

                  {shop._count?.shopProducts !== undefined ? (
                    <Text style={styles.metaText}>
                      {shop._count.shopProducts} items
                    </Text>
                  ) : null}
                </View>
              </TouchableOpacity>
            ))}
          </View>
        )}
      </ScrollView>

      {/* Floating Active Basket Bar */}
      {cartItemCount > 0 ? (
        <TouchableOpacity
          style={styles.floatingCartBar}
          onPress={() => navigation.navigate('Cart')}
          activeOpacity={0.9}
          testID="home-floating-cart-bar"
        >
          <View>
            <Text style={styles.floatingCartTitle}>
              {cartItemCount} {cartItemCount === 1 ? 'item' : 'items'} in basket
            </Text>
            <Text style={styles.floatingCartSubtitle}>
              Subtotal {formatCurrency(cartSubtotal)}
            </Text>
          </View>
          <View style={styles.floatingCartCta}>
            <Text style={styles.floatingCartCtaText}>View Basket</Text>
            <Icon name="arrow-right" size={16} color="#ffffff" />
          </View>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: theme.surface.background,
  },
  container: {
    flex: 1,
  },
  content: {
    paddingHorizontal: spacing.md,
    paddingBottom: 110,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
    gap: spacing.sm,
  },
  locationSelector: {
    flex: 1,
  },
  locationSubtitle: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.brand[700],
    letterSpacing: 0.6,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  locationTitle: {
    fontSize: typography.fontSize.body,
    fontWeight: '700',
    color: colors.neutral[900],
    flex: 1,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  cartIconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.brand[50],
    borderWidth: 1,
    borderColor: colors.brand[200],
    alignItems: 'center',
    justifyContent: 'center',
  },
  cartBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.brand[600],
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  cartBadgeText: {
    color: '#ffffff',
    fontSize: 10,
    fontWeight: '800',
  },
  profileBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.brand[600],
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileAvatar: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '800',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  searchInput: {
    flex: 1,
    fontSize: typography.fontSize.body,
    color: colors.neutral[900],
    padding: 0,
  },
  clearSearchText: {
    fontSize: typography.fontSize.caption,
    fontWeight: '700',
    color: colors.brand[600],
  },
  catalogueSection: {
    marginBottom: spacing.md,
  },
  catalogueChip: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: colors.neutral[200],
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginRight: spacing.sm,
    maxWidth: 180,
  },
  catalogueChipTitle: {
    fontSize: typography.fontSize.caption,
    fontWeight: '700',
    color: colors.neutral[900],
  },
  catalogueChipBrand: {
    fontSize: 11,
    color: colors.neutral[500],
    marginTop: 2,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.sm,
    marginTop: spacing.xs,
  },
  sectionTitle: {
    fontSize: typography.fontSize.subheading,
    fontWeight: '700',
    color: colors.neutral[900],
  },
  sectionAction: {
    fontSize: typography.fontSize.caption,
    fontWeight: '700',
    color: colors.brand[600],
  },
  rowScroll: {
    marginBottom: spacing.md,
  },
  categoryCard: {
    alignItems: 'center',
    marginRight: spacing.md,
    width: 72,
  },
  categoryIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.brand[50],
    borderWidth: 1,
    borderColor: colors.brand[200],
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  categoryIconCircleActive: {
    backgroundColor: colors.brand[600],
    borderColor: colors.brand[700],
  },
  categoryName: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.neutral[700],
    textAlign: 'center',
  },
  categoryNameActive: {
    color: colors.brand[700],
    fontWeight: '700',
  },
  shopCard: {
    backgroundColor: '#ffffff',
    borderRadius: radii.lg,
    padding: spacing.md,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    ...theme.shadow.card,
  },
  shopCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  shopInfo: {
    flex: 1,
  },
  shopName: {
    fontSize: typography.fontSize.subheading,
    fontWeight: '700',
    color: colors.neutral[900],
  },
  shopCategory: {
    fontSize: typography.fontSize.caption,
    color: colors.neutral[500],
    marginTop: 2,
  },
  statusPill: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radii.full,
  },
  statusOpen: {
    backgroundColor: colors.brand[50],
  },
  statusClosed: {
    backgroundColor: '#fef2f2',
  },
  statusPillText: {
    fontSize: 10,
    fontWeight: '800',
  },
  statusOpenText: {
    color: colors.brand[700],
  },
  statusClosedText: {
    color: colors.status.error,
  },
  shopMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginTop: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.neutral[100],
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  metaText: {
    fontSize: typography.fontSize.caption,
    color: colors.neutral[600],
    fontWeight: '600',
  },
  floatingCartBar: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    bottom: spacing.md,
    backgroundColor: colors.brand[700],
    borderRadius: radii.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    ...theme.shadow.elevated,
  },
  floatingCartTitle: {
    color: '#ffffff',
    fontSize: typography.fontSize.body,
    fontWeight: '700',
  },
  floatingCartSubtitle: {
    color: colors.brand[100],
    fontSize: typography.fontSize.caption,
    marginTop: 2,
  },
  floatingCartCta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  floatingCartCtaText: {
    color: '#ffffff',
    fontSize: typography.fontSize.body,
    fontWeight: '800',
  },
});
