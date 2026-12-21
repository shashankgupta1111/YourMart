import React, { useEffect, useMemo, useState } from 'react';
import {
  Image,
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
  ILLUSTRATIONS,
  RatingBadge,
  RemoteImage,
  ShopCardSkeleton,
} from '../../../components';
import { colors, radii, spacing, theme, typography } from '../../../theme';
import { useCustomerAddressStore } from '../../../stores/customer/addressStore';
import { useCustomerCartStore } from '../../../stores/customer/cartStore';
import { useSessionRegistryStore } from '../../../stores/sessionRegistryStore';
import { UserRole } from '@yourmart/shared-types';
import { useFeatureFlags } from '../../../hooks/useFeatureFlags';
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

const CATEGORY_TINTS = ['#fff5ed', '#fffbeb', '#eff6ff', '#fef2f2', '#f5f3ff', '#f0fdf4'];

function pickCategoryIcon(slug: string): IconName {
  const normalized = slug.toLowerCase();
  if (normalized.includes('fruit')) return 'fruit';
  if (normalized.includes('veg')) return 'vegetable';
  if (normalized.includes('dairy') || normalized.includes('milk')) return 'dairy';
  if (normalized.includes('bak') || normalized.includes('bread')) return 'bakery';
  if (normalized.includes('snack')) return 'snacks';
  return 'store';
}

function estimateDeliveryEta(distanceKm?: number): string {
  if (typeof distanceKm !== 'number' || Number.isNaN(distanceKm)) {
    return '15-20 min';
  }
  const minMins = Math.max(10, Math.round(10 + distanceKm * 3));
  return `${minMins}-${minMins + 6} min`;
}

export function HomeScreen({ navigation }: HomeScreenProps) {
  const insets = useSafeAreaInsets();
  const [searchText, setSearchText] = useState('');
  const { ratingsReviewsEnabled, shopDiscoveryRadiusKm } = useFeatureFlags(UserRole.CUSTOMER);
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | undefined>(undefined);

  useEffect(() => {
    const trimmed = searchText.trim();
    if (!trimmed) {
      setDebouncedSearch('');
      return;
    }
    const timer = setTimeout(() => {
      setDebouncedSearch(trimmed);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchText]);

  const customerSession = useSessionRegistryStore((state) => state.sessions[UserRole.CUSTOMER]);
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

  const trimmedSearch = debouncedSearch.trim();
  const useFilteredNearby =
    Boolean(coordinates) && (Boolean(selectedCategoryId) || trimmedSearch.length > 0);

  const nearbyShopsQuery = useNearbyShopsQuery(
    useFilteredNearby && coordinates
      ? {
          lat: coordinates.lat,
          lng: coordinates.lng,
          radiusKm: shopDiscoveryRadiusKm,
          categoryId: selectedCategoryId,
          search: trimmedSearch || undefined,
          page: 1,
          limit: 20,
        }
      : null,
  );

  const catalogueSearchQuery = useCatalogueSearchQuery(trimmedSearch);

  const categories = homeQuery.data?.categories ?? [];
  const displayedShops: NearbyShopItem[] = useMemo(() => {
    if (useFilteredNearby) {
      return nearbyShopsQuery.data ?? [];
    }
    const base = homeQuery.data?.nearbyShops ?? [];
    if (!selectedCategoryId && !trimmedSearch) {
      return base;
    }
    const q = trimmedSearch.toLowerCase();
    return base.filter((shop) => {
      if (selectedCategoryId && shop.categoryId !== selectedCategoryId) {
        return false;
      }
      if (!q) return true;
      return (
        shop.name.toLowerCase().includes(q) ||
        (shop.description ?? '').toLowerCase().includes(q) ||
        (shop.category?.name ?? '').toLowerCase().includes(q)
      );
    });
  }, [
    useFilteredNearby,
    nearbyShopsQuery.data,
    homeQuery.data?.nearbyShops,
    selectedCategoryId,
    trimmedSearch,
  ]);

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
        style={styles.container}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        testID="customer-home-scroll"
      >
        {/* Premium Emerald Header */}
        <View style={[styles.heroHeader, { paddingTop: Math.max(insets.top + 10, spacing.md) }]}>
          <View style={styles.headerRow}>
            <TouchableOpacity
              style={styles.locationSelector}
              onPress={() => navigation.navigate('AddressBook')}
              activeOpacity={0.8}
              testID="home-address-selector"
            >
              <View style={styles.etaPillRow}>
                <Icon name="zap" size={12} color={colors.accent.amber} />
                <Text style={styles.locationSubtitle}>DELIVERY IN 15 MINS</Text>
              </View>
              <View style={styles.locationRow}>
                <Icon name="pin" size={15} color={colors.brand[200]} />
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
                <Icon name="cart" size={18} color="#ffffff" />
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

          {/* Elevated Search Bar */}
          <View style={styles.searchBar}>
            <Icon name="search" size={18} color={colors.brand[600]} />
            <TextInput
              style={styles.searchInput}
              placeholder="Search mangoes, milk, bread, shops..."
              placeholderTextColor={colors.neutral[400]}
              value={searchText}
              onChangeText={setSearchText}
              testID="home-search-input"
            />
            {searchText.length > 0 ? (
              <TouchableOpacity
                onPress={() => setSearchText('')}
                style={styles.clearSearchPill}
                testID="home-search-clear"
              >
                <Text style={styles.clearSearchText}>Clear</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>

        <View style={styles.bodyContent}>
          {/* Promotional Banner */}
          {trimmedSearch.length === 0 && !selectedCategoryId ? (
            <View style={styles.promoBanner}>
              <View style={styles.promoCopy}>
                <View style={styles.promoTag}>
                  <Text style={styles.promoTagText}>CODE: WELCOME50</Text>
                </View>
                <Text style={styles.promoTitle}>50% OFF your first basket</Text>
                <Text style={styles.promoSubtitle}>
                  Fresh fruits, daily dairy & groceries from verified local stores.
                </Text>
              </View>
              <View style={styles.promoArtBox}>
                <Image
                  source={ILLUSTRATIONS.groceryBag}
                  style={styles.promoArtImage}
                  resizeMode="contain"
                />
              </View>
            </View>
          ) : null}

          {/* Catalogue Search Matches */}
          {trimmedSearch.length >= 2 &&
          catalogueSearchQuery.data &&
          catalogueSearchQuery.data.length > 0 ? (
            <View style={styles.catalogueSection} testID="home-catalogue-matches">
              <Text style={styles.sectionTitle}>Matching Products</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={{ marginTop: spacing.xs }}
              >
                {catalogueSearchQuery.data.slice(0, 10).map((product) => {
                  const topOffer = product.shopOffers?.[0];
                  return (
                    <TouchableOpacity
                      key={product.id}
                      style={styles.catalogueChip}
                      activeOpacity={0.85}
                      disabled={!topOffer}
                      onPress={() => {
                        if (topOffer) {
                          navigation.navigate('ProductDetail', {
                            productId: topOffer.id,
                            shopId: topOffer.shopId,
                          });
                        }
                      }}
                    >
                      <RemoteImage
                        uri={product.baseImage}
                        style={styles.catalogueThumb}
                        fallbackIcon="package"
                        fallbackIconSize={18}
                      />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.catalogueChipTitle} numberOfLines={1}>
                          {product.name}
                        </Text>
                        {topOffer ? (
                          <Text style={styles.catalogueChipPrice} numberOfLines={1}>
                            {formatCurrency(Number(topOffer.price))}
                            {topOffer.shop?.name ? ` · ${topOffer.shop.name}` : ''}
                          </Text>
                        ) : product.brand ? (
                          <Text style={styles.catalogueChipBrand} numberOfLines={1}>
                            {product.brand}
                          </Text>
                        ) : null}
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>
          ) : null}

          {/* Categories Strip */}
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Shop by Category</Text>
            {selectedCategoryId ? (
              <TouchableOpacity
                onPress={() => setSelectedCategoryId(undefined)}
                testID="home-clear-category"
              >
                <Text style={styles.sectionAction}>View All</Text>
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
              {categories.map((cat, index) => {
                const isSelected = selectedCategoryId === cat.id;
                const pastelBg = CATEGORY_TINTS[index % CATEGORY_TINTS.length];
                return (
                  <TouchableOpacity
                    key={cat.id}
                    style={styles.categoryCard}
                    onPress={() => setSelectedCategoryId(isSelected ? undefined : cat.id)}
                    activeOpacity={0.8}
                    testID={`home-category-${cat.id}`}
                  >
                    <View
                      style={[
                        styles.categoryIconBox,
                        { backgroundColor: isSelected ? colors.brand[600] : pastelBg },
                        isSelected && styles.categoryIconBoxActive,
                      ]}
                    >
                      {cat.iconUrl ? (
                        <RemoteImage
                          uri={cat.iconUrl}
                          style={styles.categoryIconImg}
                          fallbackIcon={pickCategoryIcon(cat.slug || cat.name)}
                          fallbackIconSize={24}
                          fallbackIconColor={isSelected ? '#ffffff' : colors.brand[600]}
                          fallbackBackgroundColor="transparent"
                        />
                      ) : (
                        <Icon
                          name={pickCategoryIcon(cat.slug || cat.name)}
                          size={24}
                          color={isSelected ? '#ffffff' : colors.brand[600]}
                        />
                      )}
                    </View>
                    <Text
                      style={[styles.categoryName, isSelected && styles.categoryNameActive]}
                      numberOfLines={2}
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
            <View>
              <Text style={styles.sectionTitle}>
                {selectedCategoryId || trimmedSearch
                  ? 'Matching Nearby Shops'
                  : 'Nearby Verified Stores'}
              </Text>
              <Text style={styles.sectionSubtitle}>
                {displayedShops.length > 0
                  ? `${displayedShops.length} stores delivering to your pin`
                  : 'Fast hyperlocal delivery from trusted merchants'}
              </Text>
            </View>
            <TouchableOpacity
              style={styles.refreshChip}
              onPress={handleRetry}
              testID="home-refresh-button"
            >
              <Icon name="refresh" size={13} color={colors.brand[700]} />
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
              actionLabel={selectedCategoryId || trimmedSearch ? 'Reset Filters' : 'Change Address'}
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
            <View testID="home-shops-list" style={styles.shopList}>
              {displayedShops.map((shop) => {
                const freeDeliveryThreshold = Number(
                  shop.deliverySettings?.freeDeliveryThreshold ?? 0,
                );
                return (
                  <TouchableOpacity
                    key={shop.id}
                    style={styles.shopCard}
                    onPress={() => navigation.navigate('ShopDetail', { shopId: shop.id })}
                    activeOpacity={0.88}
                    testID={`shop-card-${shop.id}`}
                  >
                    {/* Cover Banner */}
                    <View style={styles.shopCoverWrap}>
                      <RemoteImage
                        uri={shop.coverImageUrl}
                        style={styles.shopCoverImage}
                        resizeMode="cover"
                        fallbackIcon="store"
                        fallbackIconSize={36}
                        fallbackIconColor={colors.brand[600]}
                        fallbackBackgroundColor={colors.brand[100]}
                      />

                      {/* Floating Status & ETA Pills */}
                      <View style={styles.coverOverlayTop}>
                        <View
                          style={[
                            styles.statusPill,
                            shop.isOpen ? styles.statusOpen : styles.statusClosed,
                          ]}
                        >
                          <View
                            style={[
                              styles.statusDot,
                              {
                                backgroundColor: shop.isOpen
                                  ? colors.brand[500]
                                  : colors.status.error,
                              },
                            ]}
                          />
                          <Text
                            style={[
                              styles.statusPillText,
                              shop.isOpen ? styles.statusOpenText : styles.statusClosedText,
                            ]}
                          >
                            {shop.isOpen ? 'OPEN' : 'CLOSED'}
                          </Text>
                        </View>

                        <View style={styles.etaBadge}>
                          <Icon name="clock" size={12} color={colors.neutral[800]} />
                          <Text style={styles.etaBadgeText}>
                            {estimateDeliveryEta(shop.distanceKm)}
                          </Text>
                        </View>
                      </View>
                    </View>

                    {/* Shop Card Body */}
                    <View style={styles.shopBody}>
                      <View style={styles.shopHeaderRow}>
                        <View style={styles.shopLogoFrame}>
                          <RemoteImage
                            uri={shop.logoUrl}
                            style={styles.shopLogoImg}
                            resizeMode="contain"
                            fallbackIcon="store"
                            fallbackIconSize={22}
                            fallbackBackgroundColor={colors.brand[50]}
                          />
                        </View>

                        <View style={styles.shopInfo}>
                          <Text style={styles.shopName} numberOfLines={1}>
                            {shop.name}
                          </Text>
                          <Text style={styles.shopCategory} numberOfLines={1}>
                            {shop.category?.name ?? shop.description ?? 'Local Marketplace Store'}
                          </Text>
                        </View>

                        {ratingsReviewsEnabled ? (
                          <RatingBadge
                            averageRating={shop.averageRating}
                            ratingCount={shop.ratingCount}
                            compact
                          />
                        ) : null}
                      </View>

                      <View style={styles.shopMetaRow}>
                        <View style={styles.metaItem}>
                          <Icon name="pin" size={13} color={colors.brand[600]} />
                          <Text style={styles.metaText}>
                            {typeof shop.distanceKm === 'number'
                              ? `${shop.distanceKm.toFixed(1)} km`
                              : 'Nearby'}
                          </Text>
                        </View>

                        <View style={styles.metaDivider} />

                        <Text style={styles.metaText}>
                          Min {formatCurrency(Number(shop.minOrderAmount || 0))}
                        </Text>

                        {shop._count?.shopProducts !== undefined ? (
                          <>
                            <View style={styles.metaDivider} />
                            <Text style={styles.metaText}>{shop._count.shopProducts} items</Text>
                          </>
                        ) : null}

                        {freeDeliveryThreshold > 0 ? (
                          <View style={styles.freeDeliveryPill}>
                            <Text style={styles.freeDeliveryText}>
                              Free &gt;{formatCurrency(freeDeliveryThreshold)}
                            </Text>
                          </View>
                        ) : null}
                      </View>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        </View>
      </ScrollView>

      {/* Floating Active Basket Bar */}
      {cartItemCount > 0 ? (
        <TouchableOpacity
          style={styles.floatingCartBar}
          onPress={() => navigation.navigate('Cart')}
          activeOpacity={0.92}
          testID="home-floating-cart-bar"
        >
          <View style={styles.floatingCartLeft}>
            <View style={styles.floatingCartCountPill}>
              <Text style={styles.floatingCartCountText}>{cartItemCount}</Text>
            </View>
            <View>
              <Text style={styles.floatingCartTitle}>
                {cartItemCount} {cartItemCount === 1 ? 'item' : 'items'} in basket
              </Text>
              <Text style={styles.floatingCartSubtitle}>
                Subtotal {formatCurrency(cartSubtotal)}
              </Text>
            </View>
          </View>
          <View style={styles.floatingCartCta}>
            <Text style={styles.floatingCartCtaText}>View Basket</Text>
            <Icon name="arrow-right" size={15} color={colors.status.success} />
          </View>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.neutral[50],
  },
  container: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 110,
  },
  heroHeader: {
    backgroundColor: colors.brand[800],
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.lg,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
    gap: spacing.sm,
  },
  locationSelector: {
    flex: 1,
  },
  etaPillRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  locationSubtitle: {
    fontSize: 10,
    fontWeight: '800',
    color: colors.brand[200],
    letterSpacing: 0.8,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 3,
  },
  locationTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#ffffff',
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
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cartBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 19,
    height: 19,
    borderRadius: 10,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    borderWidth: 1.5,
    borderColor: colors.brand[800],
  },
  cartBadgeText: {
    color: colors.brand[700],
    fontSize: 10,
    fontWeight: '900',
  },
  profileBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileAvatar: {
    color: colors.brand[800],
    fontSize: 14,
    fontWeight: '800',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
    gap: spacing.sm,
    ...theme.shadow.card,
  },
  searchInput: {
    flex: 1,
    fontSize: typography.fontSize.body,
    color: colors.neutral[900],
    padding: 0,
  },
  clearSearchPill: {
    backgroundColor: colors.brand[50],
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.full,
  },
  clearSearchText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.brand[700],
  },
  bodyContent: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
  },
  promoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.brand[50],
    borderRadius: 20,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.brand[200],
    gap: spacing.md,
  },
  promoCopy: {
    flex: 1,
    gap: 4,
  },
  promoTag: {
    alignSelf: 'flex-start',
    backgroundColor: colors.brand[700],
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: radii.full,
  },
  promoTagText: {
    color: '#ffffff',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  promoTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: colors.brand[900],
    marginTop: 2,
  },
  promoSubtitle: {
    fontSize: 12,
    color: colors.brand[800],
    lineHeight: 17,
  },
  promoArtBox: {
    width: 68,
    height: 68,
    borderRadius: 20,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    ...theme.shadow.card,
  },
  promoArtImage: {
    width: 50,
    height: 50,
  },
  catalogueSection: {
    marginBottom: spacing.md,
  },
  catalogueChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: colors.neutral[200],
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginRight: spacing.sm,
    width: 195,
  },
  catalogueThumb: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: colors.neutral[50],
    padding: 4,
  },
  catalogueChipTitle: {
    fontSize: typography.fontSize.caption,
    fontWeight: '700',
    color: colors.neutral[900],
  },
  catalogueChipPrice: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.brand[700],
    marginTop: 2,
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
    fontSize: 17,
    fontWeight: '800',
    color: colors.neutral[900],
    letterSpacing: -0.2,
  },
  sectionSubtitle: {
    fontSize: 12,
    color: colors.neutral[500],
    marginTop: 1,
  },
  refreshChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.brand[50],
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radii.full,
  },
  sectionAction: {
    fontSize: typography.fontSize.caption,
    fontWeight: '700',
    color: colors.brand[700],
  },
  rowScroll: {
    marginBottom: spacing.md,
  },
  categoryCard: {
    alignItems: 'center',
    marginRight: 12,
    width: 76,
  },
  categoryIconBox: {
    width: 64,
    height: 64,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.05)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
    padding: 10,
  },
  categoryIconBoxActive: {
    borderColor: colors.brand[700],
    borderWidth: 2,
    ...theme.shadow.card,
  },
  categoryIconImg: {
    width: 42,
    height: 42,
  },
  categoryName: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.neutral[700],
    textAlign: 'center',
    lineHeight: 14,
  },
  categoryNameActive: {
    color: colors.brand[700],
    fontWeight: '800',
  },
  shopList: {
    gap: spacing.md,
  },
  shopCard: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.neutral[200],
    ...theme.shadow.card,
  },
  shopCoverWrap: {
    height: 132,
    width: '100%',
    backgroundColor: colors.brand[100],
  },
  shopCoverImage: {
    width: '100%',
    height: '100%',
  },
  coverOverlayTop: {
    position: 'absolute',
    top: 10,
    left: 10,
    right: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radii.full,
  },
  statusOpen: {
    backgroundColor: 'rgba(255,255,255,0.95)',
  },
  statusClosed: {
    backgroundColor: 'rgba(254,242,242,0.95)',
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  statusPillText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  statusOpenText: {
    color: colors.brand[700],
  },
  statusClosedText: {
    color: colors.status.error,
  },
  etaBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,255,255,0.95)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radii.full,
  },
  etaBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.neutral[800],
  },
  shopBody: {
    padding: spacing.md,
    paddingTop: 12,
  },
  shopHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  shopLogoFrame: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: colors.neutral[200],
    padding: 6,
    marginTop: -24,
    ...theme.shadow.card,
  },
  shopLogoImg: {
    width: '100%',
    height: '100%',
  },
  shopInfo: {
    flex: 1,
  },
  shopName: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.neutral[900],
  },
  shopCategory: {
    fontSize: 12,
    color: colors.neutral[500],
    marginTop: 2,
  },
  ratingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: colors.brand[600],
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  ratingText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '800',
  },
  shopMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.neutral[100],
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  metaDivider: {
    width: 3,
    height: 3,
    borderRadius: 2,
    backgroundColor: colors.neutral[300],
  },
  metaText: {
    fontSize: 12,
    color: colors.neutral[600],
    fontWeight: '600',
  },
  freeDeliveryPill: {
    marginLeft: 'auto',
    backgroundColor: colors.brand[50],
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radii.full,
  },
  freeDeliveryText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.brand[700],
  },
  floatingCartBar: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    bottom: spacing.sm + 4,
    backgroundColor: colors.status.success,
    borderRadius: 16,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    shadowColor: colors.neutral[900],
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 14,
    elevation: 8,
  },
  floatingCartLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  floatingCartCountPill: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  floatingCartCountText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '800',
  },
  floatingCartTitle: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '800',
  },
  floatingCartSubtitle: {
    color: 'rgba(255,255,255,0.88)',
    fontSize: 12,
    marginTop: 1,
  },
  floatingCartCta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#ffffff',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
  },
  floatingCartCtaText: {
    color: colors.status.success,
    fontSize: 13,
    fontWeight: '800',
  },
});
