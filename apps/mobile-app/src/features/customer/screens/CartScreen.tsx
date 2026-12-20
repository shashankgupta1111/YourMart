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
import {
  EmptyState,
  ErrorState,
  Icon,
  LoadingState,
  RemoteImage,
} from '../../../components';
import { colors, radii, spacing, theme } from '../../../theme';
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
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Shop Header */}
        <View style={styles.shopBanner}>
          <View style={styles.shopBannerInfo}>
            <View style={styles.shopIconBox}>
              <Icon name="store" size={20} color={colors.brand[700]} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.shopName} testID="cart-shop-name">
                {cart.shop?.name ?? 'Active Store'}
              </Text>
              <Text style={styles.shopSub}>
                {cart.itemCount} {cart.itemCount === 1 ? 'item' : 'items'} · 15 min delivery
              </Text>
            </View>
          </View>
          <TouchableOpacity
            style={styles.clearBtn}
            onPress={handleClearCart}
            disabled={syncCartToServer.isPending}
            testID="cart-clear-button"
          >
            <Text style={styles.clearText}>Clear</Text>
          </TouchableOpacity>
        </View>

        {belowMinOrder ? (
          <View style={styles.warningBanner} testID="cart-min-order-warning">
            <Icon name="alert" size={16} color={colors.accent.amberDark} />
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
        <View testID="cart-items-list" style={styles.itemsList}>
          {cart.items.map((item) => (
            <View
              key={item.id}
              style={styles.itemCard}
              testID={`cart-item-${item.id}`}
            >
              <View style={styles.itemThumbBox}>
                <RemoteImage
                  uri={item.image}
                  style={styles.itemThumb}
                  resizeMode="contain"
                  fallbackIcon="package"
                  fallbackIconSize={22}
                  fallbackBackgroundColor="transparent"
                />
              </View>

              <View style={styles.itemDetails}>
                <Text style={styles.itemName} numberOfLines={2}>
                  {item.productName}
                </Text>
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
          <View style={styles.summaryDivider} />
          <View style={styles.couponHintRow}>
            <Icon name="zap" size={14} color={colors.brand[600]} />
            <Text style={styles.summaryHint}>
              Apply coupon WELCOME50 at checkout. Delivery fee & GST are calculated next.
            </Text>
          </View>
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
          {!syncCartToServer.isPending ? (
            <Icon name="arrow-right" size={16} color="#ffffff" />
          ) : null}
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#f4f7f6',
  },
  container: {
    flex: 1,
  },
  content: {
    padding: spacing.md,
    paddingBottom: 120,
    gap: spacing.md,
  },
  shopBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#ffffff',
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    ...theme.shadow.card,
  },
  shopBannerInfo: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  shopIconBox: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: colors.brand[50],
    alignItems: 'center',
    justifyContent: 'center',
  },
  shopName: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.neutral[900],
  },
  shopSub: {
    fontSize: 12,
    color: colors.neutral[500],
    marginTop: 2,
  },
  clearBtn: {
    backgroundColor: '#fef2f2',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radii.full,
  },
  clearText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.status.error,
  },
  warningBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: '#fffbeb',
    borderWidth: 1,
    borderColor: '#fde68a',
    borderRadius: 14,
    padding: 12,
  },
  warningText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: colors.accent.amberDark,
    lineHeight: 17,
  },
  errorBanner: {
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
    borderRadius: 14,
    padding: 12,
  },
  errorText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.status.error,
  },
  itemsList: {
    gap: 10,
  },
  itemCard: {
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
  itemThumbBox: {
    width: 58,
    height: 58,
    borderRadius: 14,
    backgroundColor: '#f6faf8',
    borderWidth: 1,
    borderColor: colors.neutral[100],
    alignItems: 'center',
    justifyContent: 'center',
    padding: 6,
  },
  itemThumb: {
    width: 44,
    height: 44,
  },
  itemDetails: {
    flex: 1,
    gap: 2,
  },
  itemName: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.neutral[900],
  },
  itemUnitPrice: {
    fontSize: 12,
    color: colors.neutral[500],
  },
  outOfStockWarning: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.status.error,
  },
  removeLink: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.status.error,
    marginTop: 4,
  },
  itemRight: {
    alignItems: 'flex-end',
    gap: 8,
  },
  itemTotal: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.neutral[900],
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.brand[600],
    borderRadius: 10,
    overflow: 'hidden',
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
    fontSize: 13,
    fontWeight: '800',
    minWidth: 18,
    textAlign: 'center',
  },
  summaryCard: {
    backgroundColor: '#ffffff',
    borderRadius: 18,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    gap: 10,
    ...theme.shadow.card,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  summaryLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.neutral[700],
  },
  summaryValue: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.neutral[900],
  },
  summaryDivider: {
    height: 1,
    backgroundColor: colors.neutral[100],
  },
  couponHintRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  summaryHint: {
    flex: 1,
    fontSize: 12,
    color: colors.neutral[500],
    lineHeight: 17,
  },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#ffffff',
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.neutral[200],
    ...theme.shadow.elevated,
  },
  checkoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.brand[600],
    borderRadius: 16,
    paddingVertical: 15,
  },
  checkoutBtnDisabled: {
    backgroundColor: colors.neutral[300],
  },
  checkoutBtnText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '800',
  },
});
