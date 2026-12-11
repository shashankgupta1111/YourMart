import React, { useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { formatCurrency } from '@yourmart/shared-utils';
import { EmptyState, ErrorState, Icon, LoadingState } from '../../../components';
import { colors, radii, spacing, theme, typography } from '../../../theme';
import { useCustomerCartStore } from '../../../stores/customer/cartStore';
import { useProductDetailQuery } from '../hooks/useCustomerQueries';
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
  const addLocalItem = useCustomerCartStore((state) => state.addLocalItem);
  const pendingConflict = useCustomerCartStore((state) => state.pendingConflict);
  const clearPendingConflict = useCustomerCartStore(
    (state) => state.clearPendingConflict,
  );

  if (productQuery.isLoading) {
    return <LoadingState message="Loading product details..." />;
  }

  if (productQuery.error) {
    return (
      <ErrorState
        title="Could not load product"
        message={extractCustomerErrorMessage(
          productQuery.error,
          'Please try again shortly.',
        )}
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

  const variants = item.variants ?? [];
  const activeVariant =
    variants.find((v) => v.id === selectedVariantId) ?? variants[0] ?? null;
  const displayPrice = activeVariant ? Number(activeVariant.price) : Number(item.price);
  const mrp = item.mrp ? Number(item.mrp) : null;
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
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        <View style={styles.heroCard}>
          <View style={styles.heroIcon}>
            <Icon name="package" size={40} color={colors.brand[600]} />
          </View>

          {item.shop ? (
            <Text style={styles.shopTag}>
              Sold by {item.shop.name} {item.shop.isOpen ? '· Open' : '· Closed'}
            </Text>
          ) : null}

          <Text style={styles.title} testID="product-detail-title">
            {item.product.name}
          </Text>

          {item.product.brand ? (
            <Text style={styles.brand}>{item.product.brand}</Text>
          ) : null}

          <View style={styles.priceRow}>
            <Text style={styles.price} testID="product-detail-price">
              {formatCurrency(displayPrice)}
            </Text>
            {mrp && mrp > displayPrice ? (
              <Text style={styles.mrp}>{formatCurrency(mrp)}</Text>
            ) : null}
          </View>

          <Text style={[styles.stockBadge, outOfStock ? styles.stockOut : styles.stockIn]}>
            {outOfStock
              ? 'Currently out of stock'
              : `${availableStock} units available`}
          </Text>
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
                    style={[
                      styles.variantChip,
                      isSelected && styles.variantChipActive,
                    ]}
                    onPress={() => setSelectedVariantId(variant.id)}
                    testID={`variant-option-${variant.id}`}
                  >
                    <Text
                      style={[
                        styles.variantName,
                        isSelected && styles.variantNameActive,
                      ]}
                    >
                      {variant.name}
                    </Text>
                    <Text
                      style={[
                        styles.variantPrice,
                        isSelected && styles.variantNameActive,
                      ]}
                    >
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
              <TouchableOpacity
                style={styles.conflictSecondaryBtn}
                onPress={clearPendingConflict}
              >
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
      </ScrollView>

      {/* Bottom Action Bar */}
      <View
        style={[
          styles.footer,
          { paddingBottom: Math.max(insets.bottom, spacing.md) },
        ]}
      >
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
              : `Add · ${formatCurrency(displayPrice * quantity)}`}
          </Text>
        </TouchableOpacity>
      </View>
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
    paddingBottom: 100,
  },
  heroCard: {
    backgroundColor: '#ffffff',
    borderRadius: radii.xl,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    marginBottom: spacing.md,
  },
  heroIcon: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.brand[50],
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  shopTag: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.brand[700],
    marginBottom: 4,
  },
  title: {
    fontSize: typography.fontSize.heading,
    fontWeight: '800',
    color: colors.neutral[900],
  },
  brand: {
    fontSize: typography.fontSize.body,
    color: colors.neutral[500],
    marginTop: 4,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  price: {
    fontSize: 24,
    fontWeight: '800',
    color: colors.neutral[900],
  },
  mrp: {
    fontSize: typography.fontSize.body,
    color: colors.neutral[400],
    textDecorationLine: 'line-through',
  },
  stockBadge: {
    fontSize: typography.fontSize.caption,
    fontWeight: '700',
    marginTop: spacing.sm,
  },
  stockIn: {
    color: colors.brand[700],
  },
  stockOut: {
    color: colors.status.error,
  },
  sectionCard: {
    backgroundColor: '#ffffff',
    borderRadius: radii.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    marginBottom: spacing.md,
  },
  sectionTitle: {
    fontSize: typography.fontSize.subheading,
    fontWeight: '700',
    color: colors.neutral[900],
    marginBottom: spacing.sm,
  },
  description: {
    fontSize: typography.fontSize.body,
    color: colors.neutral[600],
    lineHeight: 22,
  },
  variantList: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  variantChip: {
    borderWidth: 1,
    borderColor: colors.neutral[300],
    borderRadius: radii.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: '#ffffff',
  },
  variantChipActive: {
    borderColor: colors.brand[600],
    backgroundColor: colors.brand[50],
  },
  variantName: {
    fontSize: typography.fontSize.caption,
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
    borderRadius: radii.lg,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  conflictTitle: {
    fontSize: typography.fontSize.subheading,
    fontWeight: '700',
    color: colors.neutral[900],
    marginBottom: 4,
  },
  conflictMessage: {
    fontSize: typography.fontSize.caption,
    color: colors.neutral[700],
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
    borderRadius: radii.md,
    padding: spacing.sm,
  },
  errorBannerText: {
    color: colors.status.error,
    fontSize: typography.fontSize.caption,
    fontWeight: '600',
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    backgroundColor: '#ffffff',
    borderTopWidth: 1,
    borderTopColor: colors.neutral[200],
  },
  qtyControl: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.neutral[300],
    borderRadius: radii.md,
  },
  qtyBtn: {
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  qtyBtnText: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.neutral[900],
  },
  qtyValue: {
    minWidth: 24,
    textAlign: 'center',
    fontSize: typography.fontSize.body,
    fontWeight: '700',
    color: colors.neutral[900],
  },
  primaryCta: {
    flex: 1,
    backgroundColor: colors.brand[600],
    borderRadius: radii.lg,
    paddingVertical: 14,
    alignItems: 'center',
  },
  primaryCtaDisabled: {
    backgroundColor: colors.neutral[300],
  },
  primaryCtaText: {
    color: '#ffffff',
    fontSize: typography.fontSize.body,
    fontWeight: '800',
  },
});
