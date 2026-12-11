import React, { useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { formatCurrency } from '@yourmart/shared-utils';
import {
  EmptyState,
  ErrorState,
  Icon,
  ProductCardSkeleton,
} from '../../../components';
import { colors, radii, spacing, theme, typography } from '../../../theme';
import { useCustomerCartStore } from '../../../stores/customer/cartStore';
import {
  useAddCartItemMutation,
  useCartQuery,
  useRemoveCartItemMutation,
  useShopProductsQuery,
  useUpdateCartItemMutation,
} from '../hooks/useCustomerQueries';
import { extractCustomerErrorMessage, ShopProductListing } from '../api/customerApi';
import { CustomerFeatureStackParamList } from '../types';

export interface ShopScreenProps {
  route: RouteProp<CustomerFeatureStackParamList, 'ShopDetail'>;
  navigation: NativeStackNavigationProp<CustomerFeatureStackParamList, 'ShopDetail'>;
}

export function ShopScreen({ route, navigation }: ShopScreenProps) {
  const shopId = route.params?.shopId ?? '';
  const [search, setSearch] = useState('');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  useCartQuery();

  const productsQuery = useShopProductsQuery(shopId, {
    search: search.trim() || undefined,
    inStockOnly: inStockOnly || undefined,
    page: 1,
    limit: 50,
  });

  const addCartItem = useAddCartItemMutation();
  const updateCartItem = useUpdateCartItemMutation();
  const removeCartItem = useRemoveCartItemMutation();

  const cartItems = useCustomerCartStore((state) => state.items);
  const cartItemCount = useCustomerCartStore((state) => state.itemCount);
  const cartSubtotal = useCustomerCartStore((state) => state.subtotal);
  const pendingConflict = useCustomerCartStore((state) => state.pendingConflict);
  const clearPendingConflict = useCustomerCartStore(
    (state) => state.clearPendingConflict,
  );

  const products = productsQuery.data?.items ?? [];

  const handleAddItem = async (product: ShopProductListing) => {
    setActionError(null);
    try {
      await addCartItem.mutateAsync({
        shopProductId: product.id,
        quantity: 1,
      });
    } catch (error) {
      // Single-shop 409 conflicts are handled via pendingConflict banner
      const conflict = useCustomerCartStore.getState().pendingConflict;
      if (!conflict) {
        setActionError(
          extractCustomerErrorMessage(error, 'Could not add item to basket.'),
        );
      }
    }
  };

  const handleReplaceCartWithConflictItem = async () => {
    if (!pendingConflict) return;
    setActionError(null);
    try {
      await addCartItem.mutateAsync({
        shopProductId: pendingConflict.shopProductId,
        quantity: pendingConflict.quantity,
        replaceExisting: true,
      });
    } catch (error) {
      setActionError(
        extractCustomerErrorMessage(error, 'Could not replace basket items.'),
      );
    }
  };

  const handleIncrement = async (cartItemId: string, nextQty: number) => {
    setActionError(null);
    try {
      await updateCartItem.mutateAsync({ cartItemId, quantity: nextQty });
    } catch (error) {
      setActionError(extractCustomerErrorMessage(error, 'Could not update quantity.'));
    }
  };

  const handleDecrement = async (cartItemId: string, currentQty: number) => {
    setActionError(null);
    try {
      if (currentQty <= 1) {
        await removeCartItem.mutateAsync(cartItemId);
      } else {
        await updateCartItem.mutateAsync({ cartItemId, quantity: currentQty - 1 });
      }
    } catch (error) {
      setActionError(extractCustomerErrorMessage(error, 'Could not update quantity.'));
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
      >
        {/* Search & Stock Filter */}
        <View style={styles.filterRow}>
          <View style={styles.searchBar}>
            <Icon name="search" size={16} color={colors.neutral[400]} />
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
            <Text
              style={[
                styles.filterChipText,
                inStockOnly && styles.filterChipTextActive,
              ]}
            >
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
          <View testID="shop-products-list">
            {products.map((item) => {
              const availableStock = Math.max(item.inventory?.quantity ?? 0, 0);
              const outOfStock = availableStock <= 0;
              const price = Number(item.price);
              const mrp = item.mrp ? Number(item.mrp) : null;
              const cartEntry = cartItems.find((c) => c.shopProductId === item.id);
              const qtyInCart = cartEntry?.quantity ?? 0;

              return (
                <View
                  key={item.id}
                  style={styles.productCard}
                  testID={`shop-product-${item.id}`}
                >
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
                    <Text style={styles.productName}>{item.product.name}</Text>
                    {item.product.brand ? (
                      <Text style={styles.productBrand}>{item.product.brand}</Text>
                    ) : null}

                    <View style={styles.priceRow}>
                      <Text style={styles.productPrice}>{formatCurrency(price)}</Text>
                      {mrp && mrp > price ? (
                        <Text style={styles.productMrp}>{formatCurrency(mrp)}</Text>
                      ) : null}
                    </View>

                    <View style={styles.badgeRow}>
                      <Text
                        style={[
                          styles.stockText,
                          outOfStock ? styles.stockOut : styles.stockIn,
                        ]}
                      >
                        {outOfStock ? 'Out of stock' : `${availableStock} in stock`}
                      </Text>
                      {item.variants && item.variants.length > 0 ? (
                        <Text style={styles.variantPill}>
                          {item.variants.length} options
                        </Text>
                      ) : null}
                    </View>
                  </TouchableOpacity>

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
      </ScrollView>

      {cartItemCount > 0 ? (
        <TouchableOpacity
          style={styles.floatingCartBar}
          onPress={() => navigation.navigate('Cart')}
          activeOpacity={0.9}
          testID="shop-view-cart-button"
        >
          <View>
            <Text style={styles.floatingCartTitle}>
              {cartItemCount} {cartItemCount === 1 ? 'item' : 'items'} ·{' '}
              {formatCurrency(cartSubtotal)}
            </Text>
            <Text style={styles.floatingCartSubtitle}>Tap to review your basket</Text>
          </View>
          <Text style={styles.floatingCartCta}>View Basket →</Text>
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
    padding: spacing.md,
    paddingBottom: 110,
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
    borderRadius: radii.lg,
    paddingHorizontal: spacing.md,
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
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: radii.lg,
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
  productCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#ffffff',
    borderRadius: radii.lg,
    padding: spacing.md,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    gap: spacing.md,
  },
  productBody: {
    flex: 1,
  },
  productName: {
    fontSize: typography.fontSize.body,
    fontWeight: '700',
    color: colors.neutral[900],
  },
  productBrand: {
    fontSize: typography.fontSize.caption,
    color: colors.neutral[500],
    marginTop: 2,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: 6,
  },
  productPrice: {
    fontSize: typography.fontSize.subheading,
    fontWeight: '800',
    color: colors.neutral[900],
  },
  productMrp: {
    fontSize: typography.fontSize.caption,
    color: colors.neutral[400],
    textDecorationLine: 'line-through',
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: 6,
  },
  stockText: {
    fontSize: 11,
    fontWeight: '700',
  },
  stockIn: {
    color: colors.brand[700],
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
    borderWidth: 1,
    borderColor: colors.brand[600],
    borderRadius: radii.md,
    paddingHorizontal: 18,
    paddingVertical: 8,
  },
  addBtnText: {
    color: colors.brand[700],
    fontSize: typography.fontSize.caption,
    fontWeight: '800',
  },
  disabledBtn: {
    backgroundColor: colors.neutral[100],
    borderRadius: radii.md,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  disabledBtnText: {
    color: colors.neutral[400],
    fontSize: typography.fontSize.caption,
    fontWeight: '700',
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.brand[600],
    borderRadius: radii.md,
    overflow: 'hidden',
  },
  stepperBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  stepperBtnText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '800',
  },
  stepperQty: {
    color: '#ffffff',
    fontSize: typography.fontSize.caption,
    fontWeight: '800',
    minWidth: 20,
    textAlign: 'center',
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
    color: '#ffffff',
    fontSize: typography.fontSize.body,
    fontWeight: '800',
  },
});
