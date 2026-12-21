import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { formatCurrency } from '@yourmart/shared-utils';
import { EmptyState, ErrorState, Icon, LoadingState, RatingBadge, RemoteImage, StarRating } from '../../../components';
import { colors, radii, spacing, theme } from '../../../theme';
import { useCustomerCartStore } from '../../../stores/customer/cartStore';
import { useProductDetailQuery, useProductReviewsQuery } from '../hooks/useCustomerQueries';
import { useFeatureFlags } from '../../../hooks/useFeatureFlags';
import { UserRole } from '@yourmart/shared-types';
import { extractCustomerErrorMessage } from '../api/customerApi';
import { CustomerFeatureStackParamList } from '../types';

export interface ProductDetailScreenProps {
  route: RouteProp<CustomerFeatureStackParamList, 'ProductDetail'>;
  navigation: NativeStackNavigationProp<CustomerFeatureStackParamList, 'ProductDetail'>;
}

export function ProductDetailScreen({ route, navigation }: ProductDetailScreenProps) {
  const insets = useSafeAreaInsets();
  const productId = route.params?.productId ?? '';
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);

  const productQuery = useProductDetailQuery(productId);
  const { ratingsReviewsEnabled, productVariantsEnabled } = useFeatureFlags(UserRole.CUSTOMER);
  const productReviewsQuery = useProductReviewsQuery(productId, 1, 5, ratingsReviewsEnabled);
  const addLocalItem = useCustomerCartStore((state) => state.addLocalItem);
  const pendingConflict = useCustomerCartStore((state) => state.pendingConflict);
  const clearPendingConflict = useCustomerCartStore((state) => state.clearPendingConflict);

  if (productQuery.isLoading) {
    return <LoadingState message="Loading product details..." />;
  }

  if (productQuery.error) {
    return (
      <ErrorState
        title="Could not load product"
        message={extractCustomerErrorMessage(productQuery.error, 'Please try again shortly.')}
        onRetry={() => void productQuery.refetch()}
      />
    );
  }

  const item = productQuery.data;
  if (!item) {
    return (
      <EmptyState
        icon="package"
        title="Product unavailable"
        description="This listing may have been removed by the store."
        actionLabel="Go Back"
        onAction={() => navigation.goBack()}
      />
    );
  }

  const variants = productVariantsEnabled ? (item.variants ?? []) : [];
  const activeVariant = variants.find((v) => v.id === selectedVariantId) ?? variants[0] ?? null;
  const displayPrice = activeVariant ? Number(activeVariant.price) : Number(item.price);
  const mrp = item.mrp ? Number(item.mrp) : null;
  const savings = mrp && mrp > displayPrice ? mrp - displayPrice : 0;
  const discountPct =
    mrp && mrp > displayPrice ? Math.round(((mrp - displayPrice) / mrp) * 100) : 0;
  const availableStock = Math.max(item.inventory?.quantity ?? 0, 0);
  const outOfStock = availableStock <= 0;

  const handleAddToBasket = (replaceExisting = false) => {
    setFeedbackError(null);
    const added = addLocalItem({
      shop: {
        id: item.shop?.id ?? item.shopId,
        name: item.shop?.name ?? 'Active Store',
        isOpen: item.shop?.isOpen ?? true,
        minOrderAmount: 0,
      },
      item: {
        shopProductId: item.id,
        variantId: activeVariant?.id ?? null,
        variantName: activeVariant?.name ?? null,
        productName: item.product.name,
        brand: item.product.brand ?? null,
        image: item.product.baseImage ?? null,
        unitPrice: displayPrice,
        mrp,
        availableStock,
      },
      quantity,
      replaceExisting,
    });
    if (added) {
      navigation.navigate('Cart');
    }
  };

  return (
    <View style={styles.screen}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Visual Product Showcase */}
        <View style={styles.heroCard}>
          <View style={styles.imageStage}>
            {discountPct > 0 ? (
              <View style={styles.heroDiscountPill}>
                <Text style={styles.heroDiscountText}>{discountPct}% OFF</Text>
              </View>
            ) : null}
            <RemoteImage
              uri={item.product.baseImage}
              style={styles.heroProductImage}
              resizeMode="contain"
              fallbackIcon="package"
              fallbackIconSize={56}
              fallbackIconColor={colors.brand[600]}
              fallbackBackgroundColor="transparent"
            />
          </View>

          <View style={styles.heroInfo}>
            {item.shop ? (
              <View style={styles.shopTagRow}>
                <Icon name="store" size={13} color={colors.brand[700]} />
                <Text style={styles.shopTag}>
                  {item.shop.name} · {item.shop.isOpen ? 'Open Now' : 'Closed'}
                </Text>
              </View>
            ) : null}

            {item.product.brand ? <Text style={styles.brand}>{item.product.brand}</Text> : null}

            <Text style={styles.title} testID="product-detail-title">
              {item.product.name}
            </Text>

            <View style={styles.priceRow}>
              <Text style={styles.price} testID="product-detail-price">
                {formatCurrency(displayPrice)}
              </Text>
              {mrp && mrp > displayPrice ? (
                <Text style={styles.mrp}>{formatCurrency(mrp)}</Text>
              ) : null}
              {savings > 0 ? (
                <View style={styles.savingsPill}>
                  <Text style={styles.savingsText}>Save {formatCurrency(savings)}</Text>
                </View>
              ) : null}
            </View>

            <View style={styles.metaStrip}>
              <View style={styles.metaChip}>
                <Icon name="zap" size={13} color={colors.brand[600]} />
                <Text style={styles.metaChipText}>15 min delivery</Text>
              </View>
              <View
                style={[styles.metaChip, outOfStock ? styles.stockOutChip : styles.stockInChip]}
              >
                <Text style={[styles.stockBadge, outOfStock ? styles.stockOut : styles.stockIn]}>
                  {outOfStock ? 'Currently out of stock' : `${availableStock} units available`}
                </Text>
              </View>
            </View>
          </View>
        </View>

        {item.product.description ? (
          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>About this item</Text>
            <Text style={styles.description}>{item.product.description}</Text>
          </View>
        ) : null}

        {variants.length > 0 ? (
          <View style={styles.sectionCard} testID="product-variant-picker">
            <Text style={styles.sectionTitle}>Choose Option</Text>
            <View style={styles.variantList}>
              {variants.map((variant) => {
                const isSelected = activeVariant?.id === variant.id;
                return (
                  <TouchableOpacity
                    key={variant.id}
                    style={[styles.variantChip, isSelected && styles.variantChipActive]}
                    onPress={() => setSelectedVariantId(variant.id)}
                    testID={`variant-option-${variant.id}`}
                  >
                    <Text style={[styles.variantName, isSelected && styles.variantNameActive]}>
                      {variant.name}
                    </Text>
                    <Text style={[styles.variantPrice, isSelected && styles.variantNameActive]}>
                      {formatCurrency(Number(variant.price))}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        ) : null}

        {pendingConflict ? (
          <View style={styles.conflictCard} testID="product-cart-conflict-banner">
            <Text style={styles.conflictTitle}>Replace existing basket?</Text>
            <Text style={styles.conflictMessage}>{pendingConflict.message}</Text>
            <View style={styles.conflictActions}>
              <TouchableOpacity style={styles.conflictSecondaryBtn} onPress={clearPendingConflict}>
                <Text style={styles.conflictSecondaryText}>Keep Current</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.conflictPrimaryBtn}
                onPress={() => void handleAddToBasket(true)}
                testID="product-conflict-replace"
              >
                <Text style={styles.conflictPrimaryText}>Clear & Add</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : null}

        {feedbackError ? (
          <View style={styles.errorBanner}>
            <Text style={styles.errorBannerText}>{feedbackError}</Text>
          </View>
        ) : null}

        {/* Item Ratings & Reviews */}
        {ratingsReviewsEnabled ? (
        <View style={styles.sectionCard} testID="product-reviews-section">
          <View style={styles.reviewsHeaderRow}>
            <Text style={styles.sectionTitle}>Item Ratings & Reviews</Text>
            <RatingBadge
              averageRating={
                productReviewsQuery.data?.summary.averageRating ?? item.averageRating
              }
              ratingCount={
                productReviewsQuery.data?.summary.ratingCount ?? item.ratingCount
              }
            />
          </View>
          {productReviewsQuery.data && productReviewsQuery.data.items.length > 0 ? (
            <View style={styles.reviewsList}>
              {productReviewsQuery.data.items.map((rev) => (
                <View key={rev.id} style={styles.reviewItemRow}>
                  <View style={styles.reviewTopRow}>
                    <Text style={styles.reviewerName}>{rev.customerName}</Text>
                    <StarRating value={rev.rating} size={14} />
                  </View>
                  {rev.comment ? (
                    <Text style={styles.reviewComment}>{rev.comment}</Text>
                  ) : null}
                </View>
              ))}
            </View>
          ) : (
            <Text style={styles.reviewsEmptyText}>
              No item ratings yet. Rate this item after your order is delivered.
            </Text>
          )}
        </View>
        ) : null}
      </ScrollView>

      {/* Bottom Action Bar */}
      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
        <View style={styles.qtyControl}>
          <TouchableOpacity
            style={styles.qtyBtn}
            onPress={() => setQuantity((q) => Math.max(1, q - 1))}
            testID="product-qty-minus"
          >
            <Text style={styles.qtyBtnText}>−</Text>
          </TouchableOpacity>
          <Text style={styles.qtyValue} testID="product-qty-value">
            {quantity}
          </Text>
          <TouchableOpacity
            style={styles.qtyBtn}
            onPress={() => setQuantity((q) => Math.min(Math.max(availableStock, 1), q + 1))}
            testID="product-qty-plus"
          >
            <Text style={styles.qtyBtnText}>+</Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          style={[styles.primaryCta, outOfStock && styles.primaryCtaDisabled]}
          disabled={outOfStock}
          onPress={() => handleAddToBasket(false)}
          testID="product-add-to-cart-cta"
        >
          <Text style={styles.primaryCtaText}>
            {outOfStock
              ? 'Out of Stock'
              : `Add to Basket · ${formatCurrency(displayPrice * quantity)}`}
          </Text>
        </TouchableOpacity>
      </View>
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
    paddingBottom: 120,
    gap: spacing.md,
  },
  heroCard: {
    backgroundColor: '#ffffff',
    borderRadius: 24,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.neutral[200],
    ...theme.shadow.card,
  },
  imageStage: {
    height: 200,
    backgroundColor: colors.brand[50],
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  heroDiscountPill: {
    position: 'absolute',
    top: 14,
    left: 14,
    backgroundColor: colors.brand[600],
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radii.full,
  },
  heroDiscountText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '800',
  },
  heroProductImage: {
    width: 140,
    height: 140,
  },
  heroInfo: {
    padding: spacing.md,
    gap: 6,
  },
  shopTagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    alignSelf: 'flex-start',
    backgroundColor: colors.brand[50],
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.full,
  },
  shopTag: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.brand[700],
  },
  brand: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.neutral[500],
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginTop: 2,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    color: colors.neutral[900],
    lineHeight: 26,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: 4,
  },
  price: {
    fontSize: 22,
    fontWeight: '800',
    color: colors.neutral[900],
  },
  mrp: {
    fontSize: 15,
    color: colors.neutral[400],
    textDecorationLine: 'line-through',
  },
  savingsPill: {
    backgroundColor: '#fef3c7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radii.full,
  },
  savingsText: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.accent.amberDark,
  },
  metaStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 8,
  },
  metaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.neutral[100],
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radii.full,
  },
  metaChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.neutral[700],
  },
  stockInChip: {
    backgroundColor: colors.brand[50],
  },
  stockOutChip: {
    backgroundColor: '#fef2f2',
  },
  stockBadge: {
    fontSize: 12,
    fontWeight: '700',
  },
  stockIn: {
    color: colors.brand[700],
  },
  stockOut: {
    color: colors.status.error,
  },
  sectionCard: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    gap: 8,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.neutral[900],
  },
  description: {
    fontSize: 14,
    color: colors.neutral[600],
    lineHeight: 21,
  },
  variantList: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  variantChip: {
    borderWidth: 1,
    borderColor: colors.neutral[300],
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: '#ffffff',
  },
  variantChipActive: {
    borderColor: colors.brand[600],
    backgroundColor: colors.brand[50],
  },
  variantName: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.neutral[800],
  },
  variantPrice: {
    fontSize: 12,
    color: colors.neutral[500],
    marginTop: 2,
  },
  variantNameActive: {
    color: colors.brand[700],
  },
  conflictCard: {
    backgroundColor: '#fffbeb',
    borderWidth: 1,
    borderColor: '#fde68a',
    borderRadius: 16,
    padding: spacing.md,
    gap: 6,
  },
  conflictTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.neutral[900],
  },
  conflictMessage: {
    fontSize: 12,
    color: colors.neutral[700],
    lineHeight: 18,
  },
  conflictActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.sm,
    marginTop: 6,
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
    fontSize: 12,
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
    fontSize: 12,
    fontWeight: '700',
    color: '#ffffff',
  },
  errorBanner: {
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
    borderRadius: radii.md,
    padding: spacing.sm,
  },
  errorBannerText: {
    fontSize: 12,
    color: colors.status.error,
    fontWeight: '600',
  },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: '#ffffff',
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.neutral[200],
    ...theme.shadow.elevated,
  },
  qtyControl: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.neutral[100],
    borderRadius: 14,
    paddingHorizontal: 4,
  },
  qtyBtn: {
    width: 38,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyBtnText: {
    fontSize: 20,
    fontWeight: '800',
    color: colors.neutral[800],
  },
  qtyValue: {
    minWidth: 26,
    textAlign: 'center',
    fontSize: 15,
    fontWeight: '800',
    color: colors.neutral[900],
  },
  primaryCta: {
    flex: 1,
    backgroundColor: colors.brand[600],
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryCtaDisabled: {
    backgroundColor: colors.neutral[300],
  },
  primaryCtaText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '800',
  },
  reviewsHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.xs,
  },
  reviewsList: {
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  reviewItemRow: {
    borderTopWidth: 1,
    borderTopColor: colors.neutral[100],
    paddingTop: spacing.xs,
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
  },
  reviewsEmptyText: {
    fontSize: 13,
    color: colors.neutral[500],
  },
});
