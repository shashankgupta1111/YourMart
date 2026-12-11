import React, { useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { formatCurrency } from '@yourmart/shared-utils';
import { EmptyState, ErrorState, Icon, LoadingState } from '../../../components';
import { colors, radii, spacing, theme, typography } from '../../../theme';
import {
  useCartQuery,
  useSyncCartToServerMutation,
} from '../hooks/useCustomerQueries';
import { useCustomerCartStore } from '../../../stores/customer/cartStore';
import { extractCustomerErrorMessage } from '../api/customerApi';
import { CustomerFeatureStackParamList } from '../types';

export interface CartScreenProps {
  navigation: NativeStackNavigationProp<CustomerFeatureStackParamList, 'Cart'>;
}

export function CartScreen({ navigation }: CartScreenProps) {
  const insets = useSafeAreaInsets();
  const [actionError, setActionError] = useState<string | null>(null);
  const cartQuery = useCartQuery();
  const syncCartToServer = useSyncCartToServerMutation();
  const updateLocalItemQuantity = useCustomerCartStore(
    (state) => state.updateLocalItemQuantity,
  );
  const removeLocalItem = useCustomerCartStore((state) => state.removeLocalItem);
  const clearLocalCart = useCustomerCartStore((state) => state.clearLocalCart);

  if (cartQuery.isLoading) {
    return <LoadingState message="Syncing your basket..." />;
  }

  if (cartQuery.error) {
    return (
      <ErrorState
        title="Could not load basket"
        message={extractCustomerErrorMessage(
          cartQuery.error,
          'Please try again in a moment.',
        )}
        onRetry={() => void cartQuery.refetch()}
      />
    );
  }

  const cart = cartQuery.data;
  if (!cart || cart.items.length === 0) {
    return (
      <EmptyState
        icon="cart"
        title="Your basket is empty"
        description="Browse nearby shops and add fresh groceries or daily essentials."
        actionLabel="Browse Shops"
        onAction={() =>
          navigation.navigate('CustomerTabs', { screen: 'CustomerHomeTab' })
        }
      />
    );
  }

  const minOrderAmount = Number(cart.shop?.minOrderAmount ?? 0);
  const belowMinOrder = minOrderAmount > 0 && cart.subtotal < minOrderAmount;
  const hasOutOfStock = cart.items.some((item) => !item.inStock);
  const canCheckout =
    Boolean(cart.shop?.isOpen ?? true) && !belowMinOrder && !hasOutOfStock;

  const handleQuantityChange = (cartItemId: string, nextQty: number) => {
    setActionError(null);
    if (nextQty <= 0) {
      removeLocalItem(cartItemId);
    } else {
      updateLocalItemQuantity(cartItemId, nextQty);
    }
  };

  const handleRemoveItem = (cartItemId: string) => {
    setActionError(null);
    removeLocalItem(cartItemId);
  };

  const handleClearCart = () => {
    setActionError(null);
    clearLocalCart();
  };

  const handleProceedToCheckout = async () => {
    setActionError(null);
    try {
      await syncCartToServer.mutateAsync();
      navigation.navigate('Checkout');
    } catch (error) {
      setActionError(
        extractCustomerErrorMessage(
          error,
          'Could not sync your basket with the store. Please check item availability.',
        ),
      );
    }
  };

  return (
    <View style={styles.screen}>
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        {/* Shop Header */}
        <View style={styles.shopBanner}>
          <View style={styles.shopBannerInfo}>
            <Icon name="store" size={18} color={colors.brand[600]} />
            <View style={{ flex: 1 }}>
              <Text style={styles.shopName} testID="cart-shop-name">
                {cart.shop?.name ?? 'Active Store'}
              </Text>
              <Text style={styles.shopSub}>
                {cart.itemCount} {cart.itemCount === 1 ? 'item' : 'items'} in basket
              </Text>
            </View>
          </View>
          <TouchableOpacity
            onPress={handleClearCart}
            disabled={syncCartToServer.isPending}
            testID="cart-clear-button"
          >
            <Text style={styles.clearText}>Clear</Text>
          </TouchableOpacity>
        </View>

        {belowMinOrder ? (
          <View style={styles.warningBanner} testID="cart-min-order-warning">
            <Text style={styles.warningText}>
              Add {formatCurrency(minOrderAmount - cart.subtotal)} more to reach the{' '}
              {formatCurrency(minOrderAmount)} minimum order for this store.
            </Text>
          </View>
        ) : null}

        {actionError ? (
          <View style={styles.errorBanner}>
            <Text style={styles.errorText}>{actionError}</Text>
          </View>
        ) : null}

        {/* Items */}
        <View testID="cart-items-list">
          {cart.items.map((item) => (
            <View
              key={item.id}
              style={styles.itemCard}
              testID={`cart-item-${item.id}`}
            >
              <View style={styles.itemDetails}>
                <Text style={styles.itemName}>{item.productName}</Text>
                <Text style={styles.itemUnitPrice}>
                  {formatCurrency(item.unitPrice)} each
                </Text>
                {!item.inStock ? (
                  <Text style={styles.outOfStockWarning}>
                    Only {item.availableStock} left in stock
                  </Text>
                ) : null}
                <TouchableOpacity
                  onPress={() => void handleRemoveItem(item.id)}
                  testID={`cart-remove-${item.id}`}
                >
                  <Text style={styles.removeLink}>Remove</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.itemRight}>
                <Text style={styles.itemTotal}>
                  {formatCurrency(item.totalItemPrice)}
                </Text>
                <View style={styles.stepper}>
                  <TouchableOpacity
                    style={styles.stepperBtn}
                    onPress={() => void handleQuantityChange(item.id, item.quantity - 1)}
                    testID={`cart-dec-${item.id}`}
                  >
                    <Text style={styles.stepperText}>−</Text>
                  </TouchableOpacity>
                  <Text style={styles.stepperQty} testID={`cart-qty-${item.id}`}>
                    {item.quantity}
                  </Text>
                  <TouchableOpacity
                    style={styles.stepperBtn}
                    onPress={() => void handleQuantityChange(item.id, item.quantity + 1)}
                    disabled={item.quantity >= item.availableStock}
                    testID={`cart-inc-${item.id}`}
                  >
                    <Text style={styles.stepperText}>+</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          ))}
        </View>

        {/* Subtotal Summary */}
        <View style={styles.summaryCard}>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Items Subtotal</Text>
            <Text style={styles.summaryValue} testID="cart-subtotal">
              {formatCurrency(cart.subtotal)}
            </Text>
          </View>
          <Text style={styles.summaryHint}>
            Delivery fee, hygienic packaging, GST, and coupon savings are calculated at
            checkout.
          </Text>
        </View>
      </ScrollView>

      <View
        style={[
          styles.footer,
          { paddingBottom: Math.max(insets.bottom, spacing.md) },
        ]}
      >
        <TouchableOpacity
          style={[
            styles.checkoutBtn,
            (!canCheckout || syncCartToServer.isPending) && styles.checkoutBtnDisabled,
          ]}
          disabled={!canCheckout || syncCartToServer.isPending}
          onPress={() => void handleProceedToCheckout()}
          activeOpacity={0.9}
          testID="cart-checkout-button"
        >
          <Text style={styles.checkoutBtnText}>
            {syncCartToServer.isPending
              ? 'Syncing basket...'
              : `Proceed to Checkout · ${formatCurrency(cart.subtotal)}`}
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
  shopBanner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: radii.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    marginBottom: spacing.md,
  },
  shopBannerInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flex: 1,
  },
  shopName: {
    fontSize: typography.fontSize.subheading,
    fontWeight: '700',
    color: colors.neutral[900],
  },
  shopSub: {
    fontSize: typography.fontSize.caption,
    color: colors.neutral[500],
  },
  clearText: {
    fontSize: typography.fontSize.caption,
    fontWeight: '700',
    color: colors.status.error,
  },
  warningBanner: {
    backgroundColor: '#fffbeb',
    borderWidth: 1,
    borderColor: '#fde68a',
    borderRadius: radii.md,
    padding: spacing.sm,
    marginBottom: spacing.md,
  },
  warningText: {
    fontSize: typography.fontSize.caption,
    color: '#92400e',
    fontWeight: '600',
  },
  errorBanner: {
    backgroundColor: '#fef2f2',
    borderRadius: radii.md,
    padding: spacing.sm,
    marginBottom: spacing.md,
  },
  errorText: {
    fontSize: typography.fontSize.caption,
    color: colors.status.error,
    fontWeight: '600',
  },
  itemCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: '#ffffff',
    borderRadius: radii.lg,
    padding: spacing.md,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    gap: spacing.md,
  },
  itemDetails: {
    flex: 1,
  },
  itemName: {
    fontSize: typography.fontSize.body,
    fontWeight: '700',
    color: colors.neutral[900],
  },
  itemUnitPrice: {
    fontSize: typography.fontSize.caption,
    color: colors.neutral[500],
    marginTop: 2,
  },
  outOfStockWarning: {
    fontSize: 11,
    color: colors.status.error,
    fontWeight: '700',
    marginTop: 4,
  },
  removeLink: {
    fontSize: 12,
    color: colors.neutral[500],
    fontWeight: '600',
    marginTop: 8,
    textDecorationLine: 'underline',
  },
  itemRight: {
    alignItems: 'flex-end',
    justifyContent: 'space-between',
  },
  itemTotal: {
    fontSize: typography.fontSize.subheading,
    fontWeight: '800',
    color: colors.neutral[900],
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.brand[600],
    borderRadius: radii.md,
    marginTop: spacing.sm,
  },
  stepperBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  stepperText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '800',
  },
  stepperQty: {
    color: '#ffffff',
    fontSize: typography.fontSize.caption,
    fontWeight: '800',
    minWidth: 20,
    textAlign: 'center',
  },
  summaryCard: {
    backgroundColor: '#ffffff',
    borderRadius: radii.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    marginTop: spacing.sm,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  summaryLabel: {
    fontSize: typography.fontSize.body,
    fontWeight: '700',
    color: colors.neutral[800],
  },
  summaryValue: {
    fontSize: typography.fontSize.heading,
    fontWeight: '800',
    color: colors.neutral[900],
  },
  summaryHint: {
    fontSize: 12,
    color: colors.neutral[500],
    marginTop: 6,
  },
  footer: {
    padding: spacing.md,
    backgroundColor: '#ffffff',
    borderTopWidth: 1,
    borderTopColor: colors.neutral[200],
  },
  checkoutBtn: {
    backgroundColor: colors.brand[600],
    borderRadius: radii.lg,
    paddingVertical: 15,
    alignItems: 'center',
  },
  checkoutBtnDisabled: {
    backgroundColor: colors.neutral[300],
  },
  checkoutBtnText: {
    color: '#ffffff',
    fontSize: typography.fontSize.body,
    fontWeight: '800',
  },
});
