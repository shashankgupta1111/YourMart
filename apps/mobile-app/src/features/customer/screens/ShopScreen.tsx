import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { formatCurrency } from '@yourmart/shared-utils';
import {
  EmptyState,
  ErrorState,
  Icon,
  ProductCardSkeleton,
  RatingBadge,
  RemoteImage,
  StarRating,
} from '../../../components';
import { colors, radii, spacing, theme, typography } from '../../../theme';
import { useCustomerCartStore } from '../../../stores/customer/cartStore';
import { useCartQuery, useShopProductsQuery, useShopReviewsQuery } from '../hooks/useCustomerQueries';
import { useFeatureFlags } from '../../../hooks/useFeatureFlags';
import { UserRole } from '@yourmart/shared-types';
import { extractCustomerErrorMessage, ShopProductListing } from '../api/customerApi';
import { CustomerFeatureStackParamList } from '../types';

export interface ShopScreenProps {
  route: RouteProp<CustomerFeatureStackParamList, 'ShopDetail'>;
  navigation: NativeStackNavigationProp<CustomerFeatureStackParamList, 'ShopDetail'>;
}

export function ShopScreen({ route, navigation }: ShopScreenProps) {
  const shopId = route.params?.shopId ?? '';
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const { ratingsReviewsEnabled } = useFeatureFlags(UserRole.CUSTOMER);
  const shopReviewsQuery = useShopReviewsQuery(shopId, 1, 5, ratingsReviewsEnabled);

  useEffect(() => {
    const trimmed = search.trim();
    if (!trimmed) {
      setDebouncedSearch('');
      return;
    }
    const timer = setTimeout(() => {
      setDebouncedSearch(trimmed);
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);

  useCartQuery();

  const productsQuery = useShopProductsQuery(shopId, {
    search: debouncedSearch || undefined,
    inStockOnly: inStockOnly || undefined,
    page: 1,
    limit: 50,
  });

  const addLocalItem = useCustomerCartStore((state) => state.addLocalItem);
  const replaceConflictItem = useCustomerCartStore((state) => state.replaceConflictItem);
  const updateLocalItemQuantity = useCustomerCartStore((state) => state.updateLocalItemQuantity);
  const removeLocalItem = useCustomerCartStore((state) => state.removeLocalItem);

  const cartItems = useCustomerCartStore((state) => state.items);
  const cartItemCount = useCustomerCartStore((state) => state.itemCount);
  const cartSubtotal = useCustomerCartStore((state) => state.subtotal);
  const pendingConflict = useCustomerCartStore((state) => state.pendingConflict);
  const clearPendingConflict = useCustomerCartStore((state) => state.clearPendingConflict);

  const products = productsQuery.data?.items ?? [];
  const shopSummary = products[0]?.shop;

  const handleAddItem = (product: ShopProductListing) => {
    setActionError(null);
    const availableStock = Math.max(product.inventory?.quantity ?? 0, 0);
    addLocalItem({
      shop: {
        id: product.shop?.id ?? shopId,
        name: product.shop?.name ?? 'Shop',
        isOpen: product.shop?.isOpen ?? true,
        minOrderAmount: 0,
      },
      item: {
        shopProductId: product.id,
        productName: product.product.name,
        brand: product.product.brand ?? null,
        image: product.product.baseImage ?? null,
        unitPrice: Number(product.price),
        mrp: product.mrp != null ? Number(product.mrp) : null,
        availableStock,
      },
      quantity: 1,
    });
  };

  const handleReplaceCartWithConflictItem = () => {
    if (!pendingConflict) return;
    setActionError(null);
    replaceConflictItem();
  };

  const handleIncrement = (cartItemId: string, nextQty: number) => {
    setActionError(null);
    updateLocalItemQuantity(cartItemId, nextQty);
  };

  const handleDecrement = (cartItemId: string, currentQty: number) => {
    setActionError(null);
    if (currentQty <= 1) {
      removeLocalItem(cartItemId);
    } else {
      updateLocalItemQuantity(cartItemId, currentQty - 1);
    }
  };

  if (!shopId) {
    return (
      <EmptyState
        icon="store"
        title="No store selected"
        description="Choose a nearby shop from Home to browse its live catalogue."
        actionLabel="Go Back"
        onAction={() => navigation.goBack()}
      />
    );
  }

  return (
    <View style={styles.screen}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Store Summary Header */}
        {shopSummary ? (
          <View style={styles.storeBanner}>
            <View style={styles.storeBannerIcon}>
              <Icon name="store" size={22} color={colors.brand[700]} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.storeBannerName} numberOfLines={1}>
                {shopSummary.name}
              </Text>
              <View style={styles.storeBannerMeta}>
                <Icon name="zap" size={12} color={colors.brand[600]} />
                <Text style={styles.storeBannerSub}>
                  {products.length} fresh items available · Express delivery
                </Text>
              </View>
            </View>
            <View
              style={[
                styles.storeStatusPill,
                shopSummary.isOpen ? styles.storeOpenPill : styles.storeClosedPill,
              ]}
            >
              <Text
                style={[
                  styles.storeStatusText,
                  shopSummary.isOpen ? styles.storeOpenText : styles.storeClosedText,
                ]}
              >
                {shopSummary.isOpen ? 'OPEN' : 'CLOSED'}
              </Text>
            </View>
          </View>
        ) : null}

        {/* Search & Stock Filter */}
        <View style={styles.filterRow}>
          <View style={styles.searchBar}>
            <Icon name="search" size={16} color={colors.brand[600]} />
            <TextInput
              style={styles.searchInput}
              placeholder="Search in this store..."
              placeholderTextColor={colors.neutral[400]}
              value={search}
              onChangeText={setSearch}
              testID="shop-search-input"
            />
          </View>
          <TouchableOpacity
            style={[styles.filterChip, inStockOnly && styles.filterChipActive]}
            onPress={() => setInStockOnly((prev) => !prev)}
            testID="shop-instock-toggle"
          >
            <Text style={[styles.filterChipText, inStockOnly && styles.filterChipTextActive]}>
              In Stock
            </Text>
          </TouchableOpacity>
        </View>

        {/* Single-Shop Isolation Conflict Alert */}
        {pendingConflict ? (
          <View style={styles.conflictCard} testID="shop-cart-conflict-banner">
            <View style={styles.conflictHeader}>
              <Icon name="alert" size={18} color={colors.status.warning} />
              <Text style={styles.conflictTitle}>Replace Basket?</Text>
            </View>
            <Text style={styles.conflictMessage}>{pendingConflict.message}</Text>
            <View style={styles.conflictActions}>
              <TouchableOpacity
                style={styles.conflictSecondaryBtn}
                onPress={clearPendingConflict}
                testID="cart-conflict-cancel"
              >
                <Text style={styles.conflictSecondaryText}>Keep Current</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.conflictPrimaryBtn}
                onPress={() => void handleReplaceCartWithConflictItem()}
                testID="cart-conflict-replace"
              >
                <Text style={styles.conflictPrimaryText}>Clear & Add</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : null}

        {actionError ? (
          <View style={styles.errorBanner} testID="shop-action-error">
            <Text style={styles.errorBannerText}>{actionError}</Text>
          </View>
        ) : null}

        {/* Product List */}
        {productsQuery.isLoading ? (
          <View testID="shop-products-loading">
            <ProductCardSkeleton />
            <ProductCardSkeleton />
            <ProductCardSkeleton />
          </View>
        ) : productsQuery.error ? (
          <ErrorState
            title="Could not load store catalogue"
            message={extractCustomerErrorMessage(
              productsQuery.error,
              'Please try again in a moment.',
            )}
            onRetry={() => void productsQuery.refetch()}
          />
        ) : products.length === 0 ? (
          <EmptyState
            icon="package"
            title="No products available"
            description={
              search || inStockOnly
                ? 'No items matched your filter in this store.'
                : 'This store has not listed active products yet.'
            }
            actionLabel={search || inStockOnly ? 'Clear Filters' : undefined}
            onAction={
              search || inStockOnly
                ? () => {
                    setSearch('');
                    setInStockOnly(false);
                  }
                : undefined
            }
          />
        ) : (
          <View testID="shop-products-list" style={styles.productList}>
            {products.map((item) => {
              const availableStock = Math.max(item.inventory?.quantity ?? 0, 0);
              const outOfStock = availableStock <= 0;
              const price = Number(item.price);
              const mrp = item.mrp ? Number(item.mrp) : null;
              const discountPct = mrp && mrp > price ? Math.round(((mrp - price) / mrp) * 100) : 0;
              const cartEntry = cartItems.find((c) => c.shopProductId === item.id);
              const qtyInCart = cartEntry?.quantity ?? 0;

              return (
                <View key={item.id} style={styles.productCard} testID={`shop-product-${item.id}`}>
                  {/* Product Thumbnail */}
                  <TouchableOpacity
                    style={styles.thumbWrapper}
                    onPress={() =>
                      navigation.navigate('ProductDetail', {
                        productId: item.id,
                        shopId,
                      })
                    }
                    activeOpacity={0.85}
                  >
                    <RemoteImage
                      uri={item.product.baseImage}
                      style={styles.productThumb}
                      resizeMode="contain"
                      fallbackIcon="package"
                      fallbackIconSize={28}
                      fallbackBackgroundColor={colors.brand[50]}
                    />
                    {discountPct > 0 ? (
                      <View style={styles.discountBadge}>
                        <Text style={styles.discountBadgeText}>{discountPct}% OFF</Text>
                      </View>
                    ) : null}
                  </TouchableOpacity>

                  {/* Product Details */}
                  <TouchableOpacity
                    style={styles.productBody}
                    onPress={() =>
                      navigation.navigate('ProductDetail', {
                        productId: item.id,
                        shopId,
                      })
                    }
                    activeOpacity={0.8}
                    testID={`shop-product-detail-link-${item.id}`}
                  >
                    {item.product.brand ? (
                      <Text style={styles.productBrand} numberOfLines={1}>
                        {item.product.brand}
                      </Text>
                    ) : null}
                    <Text style={styles.productName} numberOfLines={2}>
                      {item.product.name}
                    </Text>

                    <View style={styles.priceRow}>
                      <Text style={styles.productPrice}>{formatCurrency(price)}</Text>
                      {mrp && mrp > price ? (
                        <Text style={styles.productMrp}>{formatCurrency(mrp)}</Text>
                      ) : null}
                    </View>

                    <View style={styles.badgeRow}>
                      <Text
                        style={[styles.stockText, outOfStock ? styles.stockOut : styles.stockIn]}
                      >
                        {outOfStock ? 'Out of stock' : `${availableStock} in stock`}
                      </Text>
                      {item.variants && item.variants.length > 0 ? (
                        <Text style={styles.variantPill}>{item.variants.length} options</Text>
                      ) : null}
                    </View>
                  </TouchableOpacity>

                  {/* Add / Quantity Stepper */}
                  <View style={styles.productAction}>
                    {outOfStock ? (
                      <View style={styles.disabledBtn}>
                        <Text style={styles.disabledBtnText}>Sold Out</Text>
                      </View>
                    ) : qtyInCart > 0 && cartEntry ? (
                      <View style={styles.stepper} testID={`stepper-${item.id}`}>
                        <TouchableOpacity
                          style={styles.stepperBtn}
                          onPress={() => void handleDecrement(cartEntry.id, qtyInCart)}
                          testID={`decrement-${item.id}`}
                        >
                          <Text style={styles.stepperBtnText}>−</Text>
                        </TouchableOpacity>
                        <Text style={styles.stepperQty}>{qtyInCart}</Text>
                        <TouchableOpacity
                          style={styles.stepperBtn}
                          onPress={() => void handleIncrement(cartEntry.id, qtyInCart + 1)}
                          disabled={qtyInCart >= availableStock}
                          testID={`increment-${item.id}`}
                        >
                          <Text style={styles.stepperBtnText}>+</Text>
                        </TouchableOpacity>
                      </View>
                    ) : (
                      <TouchableOpacity
                        style={styles.addBtn}
                        onPress={() => void handleAddItem(item)}
                        activeOpacity={0.85}
                        testID={`add-to-cart-${item.id}`}
                      >
                        <Text style={styles.addBtnText}>ADD</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
              );
            })}
          </View>
        )}

        {/* Shop Ratings & Reviews Section */}
        {ratingsReviewsEnabled ? (
        <View style={styles.reviewsSection} testID="shop-reviews-section">
          <View style={styles.reviewsHeaderRow}>
            <Text style={styles.reviewsHeading}>Customer Reviews</Text>
            <RatingBadge
              averageRating={shopReviewsQuery.data?.summary.averageRating}
              ratingCount={shopReviewsQuery.data?.summary.ratingCount}
            />
          </View>
          {shopReviewsQuery.data && shopReviewsQuery.data.items.length > 0 ? (
            <View style={styles.reviewsList}>
              {shopReviewsQuery.data.items.map((rev) => (
                <View key={rev.id} style={styles.reviewCard}>
                  <View style={styles.reviewTopRow}>
                    <Text style={styles.reviewerName}>{rev.customerName}</Text>
                    <StarRating value={rev.rating} size={14} />
                  </View>
                  {rev.comment ? (
                    <Text style={styles.reviewComment}>{rev.comment}</Text>
                  ) : null}
                  {rev.vendorReply ? (
                    <View style={styles.vendorReplyBox}>
                      <Text style={styles.vendorReplyLabel}>Shop Reply</Text>
                      <Text style={styles.vendorReplyText}>{rev.vendorReply}</Text>
                    </View>
                  ) : null}
                </View>
              ))}
            </View>
          ) : (
            <Text style={styles.reviewsEmptyText}>
              No customer reviews yet. Order from this store to leave the first rating!
            </Text>
          )}
        </View>
        ) : null}
      </ScrollView>

      {cartItemCount > 0 ? (
        <TouchableOpacity
          style={styles.floatingCartBar}
          onPress={() => navigation.navigate('Cart')}
          activeOpacity={0.92}
          testID="shop-view-cart-button"
        >
          <View style={styles.floatingCartLeft}>
            <View style={styles.floatingCountPill}>
              <Text style={styles.floatingCountText}>{cartItemCount}</Text>
            </View>
            <View>
              <Text style={styles.floatingCartTitle}>
                {cartItemCount} {cartItemCount === 1 ? 'item' : 'items'} ·{' '}
                {formatCurrency(cartSubtotal)}
              </Text>
              <Text style={styles.floatingCartSubtitle}>Tap to review your basket</Text>
            </View>
          </View>
          <View style={styles.floatingCtaPill}>
            <Text style={styles.floatingCartCta}>View Basket</Text>
            <Icon name="arrow-right" size={14} color={colors.status.success} />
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
  content: {
    padding: spacing.md,
    paddingBottom: 110,
  },
  storeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#ffffff',
    borderRadius: 18,
    padding: 14,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.brand[200],
    ...theme.shadow.card,
  },
  storeBannerIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: colors.brand[50],
    alignItems: 'center',
    justifyContent: 'center',
  },
  storeBannerName: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.neutral[900],
  },
  storeBannerMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  storeBannerSub: {
    fontSize: 12,
    color: colors.neutral[500],
    fontWeight: '600',
  },
  storeStatusPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: radii.full,
  },
  storeOpenPill: {
    backgroundColor: colors.brand[50],
  },
  storeClosedPill: {
    backgroundColor: '#fef2f2',
  },
  storeStatusText: {
    fontSize: 10,
    fontWeight: '800',
  },
  storeOpenText: {
    color: colors.brand[700],
  },
  storeClosedText: {
    color: colors.status.error,
  },
  filterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  searchBar: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: colors.neutral[200],
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: spacing.sm,
  },
  searchInput: {
    flex: 1,
    fontSize: typography.fontSize.body,
    color: colors.neutral[900],
    padding: 0,
  },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.neutral[300],
    backgroundColor: '#ffffff',
  },
  filterChipActive: {
    backgroundColor: colors.brand[600],
    borderColor: colors.brand[600],
  },
  filterChipText: {
    fontSize: typography.fontSize.caption,
    fontWeight: '700',
    color: colors.neutral[700],
  },
  filterChipTextActive: {
    color: '#ffffff',
  },
  conflictCard: {
    backgroundColor: '#fffbeb',
    borderWidth: 1,
    borderColor: '#fde68a',
    borderRadius: radii.lg,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  conflictHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginBottom: 6,
  },
  conflictTitle: {
    fontSize: typography.fontSize.subheading,
    fontWeight: '700',
    color: colors.neutral[900],
  },
  conflictMessage: {
    fontSize: typography.fontSize.caption,
    color: colors.neutral[700],
    lineHeight: 18,
    marginBottom: spacing.sm,
  },
  conflictActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.sm,
  },
  conflictSecondaryBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.neutral[300],
    backgroundColor: '#ffffff',
  },
  conflictSecondaryText: {
    fontSize: typography.fontSize.caption,
    fontWeight: '700',
    color: colors.neutral[700],
  },
  conflictPrimaryBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radii.md,
    backgroundColor: colors.brand[600],
  },
  conflictPrimaryText: {
    fontSize: typography.fontSize.caption,
    fontWeight: '700',
    color: '#ffffff',
  },
  errorBanner: {
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
    borderRadius: radii.md,
    padding: spacing.sm,
    marginBottom: spacing.md,
  },
  errorBannerText: {
    fontSize: typography.fontSize.caption,
    color: colors.status.error,
    fontWeight: '600',
  },
  productList: {
    gap: 10,
  },
  productCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 18,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    gap: 12,
    ...theme.shadow.card,
  },
  thumbWrapper: {
    width: 78,
    height: 78,
    borderRadius: 16,
    backgroundColor: '#f6faf8',
    borderWidth: 1,
    borderColor: colors.neutral[100],
    alignItems: 'center',
    justifyContent: 'center',
    padding: 8,
  },
  productThumb: {
    width: 58,
    height: 58,
  },
  discountBadge: {
    position: 'absolute',
    top: -5,
    left: -5,
    backgroundColor: colors.brand[600],
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  discountBadgeText: {
    color: '#ffffff',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  productBody: {
    flex: 1,
  },
  productBrand: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.brand[700],
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  productName: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.neutral[900],
    marginTop: 2,
    lineHeight: 19,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 5,
  },
  productPrice: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.neutral[900],
  },
  productMrp: {
    fontSize: 12,
    color: colors.neutral[400],
    textDecorationLine: 'line-through',
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: 4,
  },
  stockText: {
    fontSize: 11,
    fontWeight: '700',
  },
  stockIn: {
    color: colors.brand[600],
  },
  stockOut: {
    color: colors.status.error,
  },
  variantPill: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.neutral[600],
    backgroundColor: colors.neutral[100],
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radii.full,
  },
  productAction: {
    alignItems: 'flex-end',
  },
  addBtn: {
    backgroundColor: colors.brand[50],
    borderWidth: 1.5,
    borderColor: colors.brand[600],
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  addBtnText: {
    color: colors.brand[700],
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  disabledBtn: {
    backgroundColor: colors.neutral[100],
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  disabledBtnText: {
    color: colors.neutral[400],
    fontSize: 11,
    fontWeight: '700',
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.brand[600],
    borderRadius: 12,
    overflow: 'hidden',
  },
  stepperBtn: {
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  stepperBtnText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '800',
  },
  stepperQty: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
    minWidth: 18,
    textAlign: 'center',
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
  floatingCountPill: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  floatingCountText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
  },
  floatingCartTitle: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '800',
  },
  floatingCartSubtitle: {
    color: 'rgba(255,255,255,0.88)',
    fontSize: 11,
    marginTop: 1,
  },
  floatingCtaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#ffffff',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
  },
  floatingCartCta: {
    color: colors.status.success,
    fontSize: 13,
    fontWeight: '800',
  },
  reviewsSection: {
    marginTop: spacing.lg,
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.neutral[200],
  },
  reviewsHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  reviewsHeading: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.neutral[900],
  },
  reviewsList: {
    gap: spacing.sm,
  },
  reviewCard: {
    borderTopWidth: 1,
    borderTopColor: colors.neutral[100],
    paddingTop: spacing.sm,
    gap: 4,
  },
  reviewTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  reviewerName: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.neutral[800],
  },
  reviewComment: {
    fontSize: 13,
    color: colors.neutral[600],
    lineHeight: 18,
  },
  vendorReplyBox: {
    marginTop: 4,
    backgroundColor: colors.brand[50],
    borderLeftWidth: 3,
    borderLeftColor: colors.brand[500],
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    borderRadius: radii.sm,
  },
  vendorReplyLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.brand[700],
  },
  vendorReplyText: {
    fontSize: 12,
    color: colors.neutral[700],
    marginTop: 2,
  },
  reviewsEmptyText: {
    fontSize: 13,
    color: colors.neutral[500],
  },
});
