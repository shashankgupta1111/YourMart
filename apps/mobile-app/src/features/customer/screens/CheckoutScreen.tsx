import React, { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { PaymentMethod } from '@yourmart/shared-types';
import { formatCurrency } from '@yourmart/shared-utils';
import { EmptyState, ErrorState, Icon, LoadingState } from '../../../components';
import { colors, radii, spacing, theme, typography } from '../../../theme';
import { useCustomerAddressStore } from '../../../stores/customer/addressStore';
import { useSessionRegistryStore } from '../../../stores/sessionRegistryStore';
import { useFeatureFlags } from '../../../hooks/useFeatureFlags';
import { UserRole } from '@yourmart/shared-types';
import {
  isRazorpayBridgeAvailable,
  isRazorpayCheckoutError,
  openRazorpayCheckout,
} from '../../../services/razorpay';
import {
  useAvailableCouponsQuery,
  useCheckoutPreviewQuery,
  useCreateOrderMutation,
  useCreateRazorpayOrderMutation,
  useCustomerAddressesQuery,
  useVerifyRazorpayPaymentMutation,
} from '../hooks/useCustomerQueries';
import {
  extractCustomerErrorMessage,
  RazorpayOrderResponse,
} from '../api/customerApi';
import { CustomerFeatureStackParamList } from '../types';

export interface CheckoutScreenProps {
  navigation: NativeStackNavigationProp<CustomerFeatureStackParamList, 'Checkout'>;
}

export function CheckoutScreen({ navigation }: CheckoutScreenProps) {
  const insets = useSafeAreaInsets();
  const { codEnabled, onlinePaymentsEnabled, couponsEnabled, maintenanceMode } =
    useFeatureFlags(UserRole.CUSTOMER);
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<string | undefined>(undefined);
  const [showCouponsModal, setShowCouponsModal] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(
    PaymentMethod.ONLINE_RAZORPAY,
  );
  const [customerNotes, setCustomerNotes] = useState('');
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  useEffect(() => {
    if (paymentMethod === PaymentMethod.ONLINE_RAZORPAY && !onlinePaymentsEnabled && codEnabled) {
      setPaymentMethod(PaymentMethod.CASH_ON_DELIVERY);
    } else if (
      paymentMethod === PaymentMethod.CASH_ON_DELIVERY &&
      !codEnabled &&
      onlinePaymentsEnabled
    ) {
      setPaymentMethod(PaymentMethod.ONLINE_RAZORPAY);
    }
  }, [codEnabled, onlinePaymentsEnabled, paymentMethod]);

  // Pending online payment verification / retry state
  const [pendingOrderId, setPendingOrderId] = useState<string | null>(null);
  const [razorpaySession, setRazorpaySession] =
    useState<RazorpayOrderResponse | null>(null);
  const [paymentIdInput, setPaymentIdInput] = useState('');
  const [signatureInput, setSignatureInput] = useState('');
  const [isNativeCheckoutOpen, setIsNativeCheckoutOpen] = useState(false);

  const customerSession = useSessionRegistryStore(
    (state) => state.sessions[UserRole.CUSTOMER],
  );

  const addressesQuery = useCustomerAddressesQuery();
  const addresses = useCustomerAddressStore((state) => state.addresses);
  const selectedAddress = useCustomerAddressStore((state) => state.getSelectedAddress());
  const selectAddress = useCustomerAddressStore((state) => state.selectAddress);

  const previewQuery = useCheckoutPreviewQuery(
    selectedAddress
      ? { addressId: selectedAddress.id, couponCode: appliedCoupon }
      : null,
  );

  const availableCouponsQuery = useAvailableCouponsQuery(
    {
      shopId: previewQuery.data?.shopId,
      subtotal: previewQuery.data?.subtotal,
    },
    couponsEnabled && showCouponsModal,
  );

  const createOrder = useCreateOrderMutation();
  const createRazorpayOrder = useCreateRazorpayOrderMutation();
  const verifyRazorpayPayment = useVerifyRazorpayPaymentMutation();

  const handleApplyCoupon = () => {
    const trimmed = couponInput.trim().toUpperCase();
    setAppliedCoupon(trimmed.length > 0 ? trimmed : undefined);
  };

  const launchNativeRazorpay = async (rzp: RazorpayOrderResponse) => {
    if (!isRazorpayBridgeAvailable()) {
      return;
    }

    setIsNativeCheckoutOpen(true);
    setCheckoutError(null);
    try {
      const result = await openRazorpayCheckout({
        key: rzp.keyId,
        amount: rzp.amountPaise,
        currency: rzp.currency || 'INR',
        order_id: rzp.razorpayOrderId,
        name: 'YourMart',
        description: `Order ${rzp.orderNumber}`,
        prefill: {
          name: customerSession?.user.name ?? undefined,
          contact: customerSession?.user.phone ?? undefined,
          email: customerSession?.user.email ?? undefined,
        },
        theme: { color: colors.brand[600] },
      });

      await verifyRazorpayPayment.mutateAsync({
        orderId: rzp.orderId,
        razorpayOrderId: result.razorpay_order_id,
        razorpayPaymentId: result.razorpay_payment_id,
        razorpaySignature: result.razorpay_signature,
      });
      navigation.replace('OrderTracking', { orderId: rzp.orderId });
    } catch (error) {
      if (isRazorpayCheckoutError(error) && error.code === 'NATIVE_BRIDGE_UNAVAILABLE') {
        return;
      }
      setCheckoutError(
        extractCustomerErrorMessage(
          error,
          'Razorpay payment was not completed. Please retry.',
        ),
      );
    } finally {
      setIsNativeCheckoutOpen(false);
    }
  };

  const handlePlaceOrder = async () => {
    if (!selectedAddress) {
      setCheckoutError('Please select a delivery address.');
      return;
    }

    setCheckoutError(null);
    try {
      const order = await createOrder.mutateAsync({
        addressId: selectedAddress.id,
        paymentMethod,
        couponCode: appliedCoupon,
        customerNotes: customerNotes.trim() || undefined,
      });

      if (paymentMethod === PaymentMethod.CASH_ON_DELIVERY) {
        navigation.replace('OrderTracking', { orderId: order.id });
        return;
      }

      setPendingOrderId(order.id);
      const rzp = await createRazorpayOrder.mutateAsync({ orderId: order.id });
      setRazorpaySession(rzp);
      await launchNativeRazorpay(rzp);
    } catch (error) {
      setCheckoutError(
        extractCustomerErrorMessage(
          error,
          'Could not place order. Please review your basket and try again.',
        ),
      );
    }
  };

  const handleRetryRazorpayInit = async () => {
    if (!pendingOrderId) return;
    setCheckoutError(null);
    try {
      const rzp = await createRazorpayOrder.mutateAsync({ orderId: pendingOrderId });
      setRazorpaySession(rzp);
      await launchNativeRazorpay(rzp);
    } catch (error) {
      setCheckoutError(
        extractCustomerErrorMessage(
          error,
          'Could not initialize Razorpay payment. Try again.',
        ),
      );
    }
  };

  const handleVerifyRazorpayPayment = async () => {
    if (!razorpaySession) return;
    const trimmedPaymentId = paymentIdInput.trim();
    const trimmedSignature = signatureInput.trim();
    if (!trimmedPaymentId || !trimmedSignature) {
      setCheckoutError('Payment reference and signature are required to verify.');
      return;
    }

    setCheckoutError(null);
    try {
      await verifyRazorpayPayment.mutateAsync({
        orderId: razorpaySession.orderId,
        razorpayOrderId: razorpaySession.razorpayOrderId,
        razorpayPaymentId: trimmedPaymentId,
        razorpaySignature: trimmedSignature,
      });
      navigation.replace('OrderTracking', { orderId: razorpaySession.orderId });
    } catch (error) {
      setCheckoutError(
        extractCustomerErrorMessage(
          error,
          'Payment verification failed. You can retry verification below.',
        ),
      );
    }
  };

  if (addressesQuery.isLoading) {
    return <LoadingState message="Loading delivery addresses..." />;
  }

  if (addressesQuery.error) {
    return (
      <ErrorState
        title="Could not load addresses"
        message={extractCustomerErrorMessage(
          addressesQuery.error,
          'Please try again shortly.',
        )}
        onRetry={() => void addressesQuery.refetch()}
      />
    );
  }

  if (addresses.length === 0 && !pendingOrderId) {
    return (
      <EmptyState
        icon="pin"
        title="No delivery address saved"
        description="Add a delivery address before checking out."
        actionLabel="Add Address"
        onAction={() => navigation.navigate('AddressBook')}
      />
    );
  }

  const preview = previewQuery.data;
  const isSubmitting =
    createOrder.isPending ||
    createRazorpayOrder.isPending ||
    verifyRazorpayPayment.isPending;

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        {/* Pending Razorpay Payment Verification / Retry Flow */}
        {pendingOrderId ? (
          <View style={styles.card} testID="checkout-razorpay-panel">
            <Text style={styles.sectionTitle}>Complete Online Payment</Text>
            {razorpaySession ? (
              <>
                <Text style={styles.rzpMeta}>
                  Order {razorpaySession.orderNumber} ·{' '}
                  {formatCurrency(razorpaySession.amount)}
                </Text>
                <Text style={styles.rzpSub}>
                  Razorpay Order ID: {razorpaySession.razorpayOrderId}
                </Text>

                <TouchableOpacity
                  style={styles.primaryBtn}
                  onPress={() => void launchNativeRazorpay(razorpaySession)}
                  disabled={isNativeCheckoutOpen || verifyRazorpayPayment.isPending}
                  testID="razorpay-native-pay-button"
                >
                  <Text style={styles.primaryBtnText}>
                    {isNativeCheckoutOpen
                      ? 'Opening Razorpay...'
                      : 'Pay with Razorpay'}
                  </Text>
                </TouchableOpacity>

                <TextInput
                  style={styles.input}
                  placeholder="Razorpay Payment ID (e.g. pay_...)"
                  placeholderTextColor={colors.neutral[400]}
                  value={paymentIdInput}
                  onChangeText={setPaymentIdInput}
                  testID="razorpay-payment-id-input"
                />

                <TextInput
                  style={styles.input}
                  placeholder="Razorpay Signature"
                  placeholderTextColor={colors.neutral[400]}
                  value={signatureInput}
                  onChangeText={setSignatureInput}
                  testID="razorpay-signature-input"
                />

                <TouchableOpacity
                  style={styles.primaryBtn}
                  onPress={() => void handleVerifyRazorpayPayment()}
                  disabled={verifyRazorpayPayment.isPending}
                  testID="razorpay-verify-button"
                >
                  <Text style={styles.primaryBtnText}>
                    {verifyRazorpayPayment.isPending
                      ? 'Verifying Payment...'
                      : 'Verify & Confirm Order'}
                  </Text>
                </TouchableOpacity>
              </>
            ) : (
              <TouchableOpacity
                style={styles.primaryBtn}
                onPress={() => void handleRetryRazorpayInit()}
                disabled={createRazorpayOrder.isPending}
                testID="razorpay-retry-init-button"
              >
                <Text style={styles.primaryBtnText}>
                  {createRazorpayOrder.isPending
                    ? 'Creating Payment Order...'
                    : 'Retry Razorpay Payment'}
                </Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity
              style={styles.secondaryLinkBtn}
              onPress={() =>
                navigation.replace('OrderTracking', { orderId: pendingOrderId })
              }
              testID="razorpay-view-order-link"
            >
              <Text style={styles.secondaryLinkText}>View Order Status</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <>
            {/* Address Selector */}
            <View style={styles.card}>
              <View style={styles.sectionRow}>
                <Text style={styles.sectionTitle}>Delivery Address</Text>
                <TouchableOpacity
                  onPress={() => navigation.navigate('AddressBook')}
                  testID="checkout-manage-addresses"
                >
                  <Text style={styles.linkText}>Manage</Text>
                </TouchableOpacity>
              </View>

              {addresses.map((addr) => {
                const isSelected = selectedAddress?.id === addr.id;
                return (
                  <TouchableOpacity
                    key={addr.id}
                    style={[
                      styles.addressOption,
                      isSelected && styles.addressOptionSelected,
                    ]}
                    onPress={() => selectAddress(addr.id)}
                    testID={`checkout-address-${addr.id}`}
                  >
                    <Icon
                      name="pin"
                      size={16}
                      color={isSelected ? colors.brand[600] : colors.neutral[400]}
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.addressLabel}>
                        {addr.label || 'Saved Address'}
                        {addr.isDefault ? ' (Default)' : ''}
                      </Text>
                      <Text style={styles.addressStreet}>
                        {addr.street}, {addr.city} - {addr.postalCode}
                      </Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Coupon Code */}
            {couponsEnabled ? (
            <View style={styles.card}>
              <View style={styles.sectionRow}>
                <Text style={styles.sectionTitle}>Apply Coupon</Text>
                <TouchableOpacity
                  onPress={() => setShowCouponsModal(true)}
                  testID="checkout-view-coupons-button"
                >
                  <Text style={styles.linkText}>View Offers</Text>
                </TouchableOpacity>
              </View>
              <View style={styles.couponRow}>
                <TextInput
                  style={[styles.input, { flex: 1, marginBottom: 0 }]}
                  placeholder="Enter promo code (e.g. SAVE50)"
                  placeholderTextColor={colors.neutral[400]}
                  value={couponInput}
                  onChangeText={setCouponInput}
                  autoCapitalize="characters"
                  testID="checkout-coupon-input"
                />
                <TouchableOpacity
                  style={styles.applyBtn}
                  onPress={handleApplyCoupon}
                  testID="checkout-coupon-apply"
                >
                  <Text style={styles.applyBtnText}>Apply</Text>
                </TouchableOpacity>
              </View>
              {appliedCoupon ? (
                <View style={styles.appliedCouponRow}>
                  <Text style={styles.appliedCouponText}>
                    Coupon applied: {appliedCoupon}
                  </Text>
                  <TouchableOpacity
                    onPress={() => {
                      setAppliedCoupon(undefined);
                      setCouponInput('');
                    }}
                  >
                    <Text style={styles.removeCouponText}>Remove</Text>
                  </TouchableOpacity>
                </View>
              ) : null}
            </View>
            ) : null}

            {/* Fee Breakdown from /checkout/preview */}
            <View style={styles.card} testID="checkout-preview-card">
              <Text style={styles.sectionTitle}>Bill Summary</Text>
              {previewQuery.isLoading ? (
                <LoadingState message="Calculating delivery & taxes..." />
              ) : previewQuery.error ? (
                <ErrorState
                  title="Checkout validation issue"
                  message={extractCustomerErrorMessage(
                    previewQuery.error,
                    'Unable to calculate checkout preview.',
                  )}
                  onRetry={() => void previewQuery.refetch()}
                />
              ) : preview ? (
                <View>
                  <View style={styles.billRow}>
                    <Text style={styles.billLabel}>
                      Items Subtotal ({preview.items.length})
                    </Text>
                    <Text style={styles.billValue}>
                      {formatCurrency(preview.subtotal)}
                    </Text>
                  </View>
                  <View style={styles.billRow}>
                    <Text style={styles.billLabel}>
                      Delivery Fee ({preview.distanceKm.toFixed(1)} km)
                    </Text>
                    <Text style={styles.billValue}>
                      {preview.deliveryFee === 0
                        ? 'FREE'
                        : formatCurrency(preview.deliveryFee)}
                    </Text>
                  </View>
                  <View style={styles.billRow}>
                    <Text style={styles.billLabel}>Hygienic Packaging</Text>
                    <Text style={styles.billValue}>
                      {formatCurrency(preview.packagingFee)}
                    </Text>
                  </View>
                  <View style={styles.billRow}>
                    <Text style={styles.billLabel}>GST (5%)</Text>
                    <Text style={styles.billValue}>
                      {formatCurrency(preview.taxAmount)}
                    </Text>
                  </View>
                  {preview.discountAmount > 0 ? (
                    <View style={styles.billRow}>
                      <Text style={styles.discountLabel}>Coupon Discount</Text>
                      <Text style={styles.discountValue}>
                        -{formatCurrency(preview.discountAmount)}
                      </Text>
                    </View>
                  ) : null}
                  <View style={styles.divider} />
                  <View style={styles.billRow}>
                    <Text style={styles.totalLabel}>Grand Total</Text>
                    <Text style={styles.totalValue} testID="checkout-grand-total">
                      {formatCurrency(preview.totalAmount)}
                    </Text>
                  </View>
                </View>
              ) : null}
            </View>

            {/* Payment Method */}
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Payment Method</Text>
              {maintenanceMode ? (
                <View style={styles.errorBanner} testID="checkout-maintenance-banner">
                  <Text style={styles.errorBannerText}>
                    Platform is currently under scheduled maintenance. New orders are temporarily paused.
                  </Text>
                </View>
              ) : null}
              {onlinePaymentsEnabled ? (
                <TouchableOpacity
                  style={[
                    styles.paymentOption,
                    paymentMethod === PaymentMethod.ONLINE_RAZORPAY &&
                      styles.paymentOptionSelected,
                  ]}
                  onPress={() => setPaymentMethod(PaymentMethod.ONLINE_RAZORPAY)}
                  testID="payment-method-razorpay"
                >
                  <Icon name="card" size={18} color={colors.brand[600]} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.paymentTitle}>Pay Online (Razorpay)</Text>
                    <Text style={styles.paymentSub}>UPI, Cards, Netbanking & Wallets</Text>
                  </View>
                </TouchableOpacity>
              ) : null}

              {codEnabled ? (
                <TouchableOpacity
                  style={[
                    styles.paymentOption,
                    paymentMethod === PaymentMethod.CASH_ON_DELIVERY &&
                      styles.paymentOptionSelected,
                  ]}
                  onPress={() => setPaymentMethod(PaymentMethod.CASH_ON_DELIVERY)}
                  testID="payment-method-cod"
                >
                  <Icon name="wallet" size={18} color={colors.brand[600]} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.paymentTitle}>Cash on Delivery</Text>
                    <Text style={styles.paymentSub}>Pay cash at your doorstep</Text>
                  </View>
                </TouchableOpacity>
              ) : null}

              {!onlinePaymentsEnabled && !codEnabled ? (
                <Text style={styles.errorBannerText}>
                  All payment methods are temporarily unavailable.
                </Text>
              ) : null}
            </View>

            {/* Delivery Notes */}
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Delivery Instructions (Optional)</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. Ring bell twice, leave at gate..."
                placeholderTextColor={colors.neutral[400]}
                value={customerNotes}
                onChangeText={setCustomerNotes}
                testID="checkout-notes-input"
              />
            </View>
          </>
        )}

        {checkoutError ? (
          <View style={styles.errorBanner} testID="checkout-error-banner">
            <Text style={styles.errorBannerText}>{checkoutError}</Text>
          </View>
        ) : null}
      </ScrollView>

      {!pendingOrderId ? (
        <View
          style={[
            styles.footer,
            { paddingBottom: Math.max(insets.bottom, spacing.md) },
          ]}
        >
          <TouchableOpacity
            style={[
              styles.primaryBtn,
              (!preview || isSubmitting) && styles.primaryBtnDisabled,
            ]}
            disabled={!preview || isSubmitting}
            onPress={() => void handlePlaceOrder()}
            testID="checkout-place-order-button"
          >
            <Text style={styles.primaryBtnText}>
              {isSubmitting
                ? 'Placing Order...'
                : preview
                  ? `Place Order · ${formatCurrency(preview.totalAmount)}`
                  : 'Place Order'}
            </Text>
          </TouchableOpacity>
        </View>
      ) : null}

      {/* Browseable Coupons Modal */}
      <Modal
        visible={showCouponsModal}
        animationType="slide"
        transparent
        onRequestClose={() => setShowCouponsModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet} testID="available-coupons-modal">
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Available Coupons</Text>
              <TouchableOpacity
                onPress={() => setShowCouponsModal(false)}
                testID="close-coupons-modal"
              >
                <Text style={styles.linkText}>Close</Text>
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.modalScroll}>
              {availableCouponsQuery.isLoading ? (
                <Text style={styles.couponMetaText}>Loading offers...</Text>
              ) : (availableCouponsQuery.data ?? []).length === 0 ? (
                <Text style={styles.couponMetaText}>
                  No active offers available right now.
                </Text>
              ) : (
                (availableCouponsQuery.data ?? []).map((coupon) => (
                  <View
                    key={coupon.id}
                    style={[
                      styles.couponOfferCard,
                      !coupon.eligible && styles.couponOfferCardDisabled,
                    ]}
                    testID={`coupon-offer-${coupon.code}`}
                  >
                    <View style={styles.couponOfferTop}>
                      <View style={styles.couponCodePill}>
                        <Text style={styles.couponCodeText}>{coupon.code}</Text>
                      </View>
                      <TouchableOpacity
                        style={[
                          styles.couponApplySmallBtn,
                          !coupon.eligible && styles.couponApplySmallBtnDisabled,
                        ]}
                        disabled={!coupon.eligible}
                        onPress={() => {
                          setCouponInput(coupon.code);
                          setAppliedCoupon(coupon.code);
                          setShowCouponsModal(false);
                        }}
                        testID={`coupon-apply-${coupon.code}`}
                      >
                        <Text style={styles.couponApplySmallText}>
                          {appliedCoupon === coupon.code ? 'Applied' : 'Apply'}
                        </Text>
                      </TouchableOpacity>
                    </View>
                    <Text style={styles.couponOfferTitle}>
                      {coupon.discountType === 'PERCENTAGE'
                        ? `${coupon.discountValue}% OFF${coupon.maxDiscount ? ` up to ₹${coupon.maxDiscount}` : ''}`
                        : `Flat ₹${coupon.discountValue} OFF`}
                    </Text>
                    {coupon.description ? (
                      <Text style={styles.couponMetaText}>{coupon.description}</Text>
                    ) : null}
                    <Text style={styles.couponMetaText}>
                      Min order ₹{coupon.minOrderValue}
                      {coupon.firstOrderOnly ? ' • First order only' : ''}
                      {coupon.eligible && coupon.estimatedSavings > 0
                        ? ` • Save ₹${coupon.estimatedSavings}`
                        : ''}
                    </Text>
                    {!coupon.eligible && coupon.ineligibleReason ? (
                      <Text style={styles.couponIneligibleText}>
                        {coupon.ineligibleReason}
                      </Text>
                    ) : null}
                  </View>
                ))
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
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
  card: {
    backgroundColor: '#ffffff',
    borderRadius: radii.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    marginBottom: spacing.md,
  },
  sectionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  sectionTitle: {
    fontSize: typography.fontSize.subheading,
    fontWeight: '700',
    color: colors.neutral[900],
    marginBottom: spacing.sm,
  },
  linkText: {
    fontSize: typography.fontSize.caption,
    fontWeight: '700',
    color: colors.brand[600],
  },
  addressOption: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    padding: spacing.sm,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    marginBottom: spacing.xs,
  },
  addressOptionSelected: {
    borderColor: colors.brand[600],
    backgroundColor: colors.brand[50],
  },
  addressLabel: {
    fontSize: typography.fontSize.body,
    fontWeight: '700',
    color: colors.neutral[900],
  },
  addressStreet: {
    fontSize: typography.fontSize.caption,
    color: colors.neutral[600],
    marginTop: 2,
  },
  couponRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  input: {
    borderWidth: 1,
    borderColor: colors.neutral[300],
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    fontSize: typography.fontSize.body,
    color: colors.neutral[900],
    marginBottom: spacing.sm,
  },
  applyBtn: {
    backgroundColor: colors.brand[600],
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: radii.md,
  },
  applyBtnText: {
    color: '#ffffff',
    fontSize: typography.fontSize.caption,
    fontWeight: '700',
  },
  appliedCouponRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: spacing.xs,
  },
  appliedCouponText: {
    fontSize: typography.fontSize.caption,
    color: colors.brand[700],
    fontWeight: '700',
  },
  removeCouponText: {
    fontSize: typography.fontSize.caption,
    color: colors.status.error,
    fontWeight: '700',
  },
  billRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  billLabel: {
    fontSize: typography.fontSize.body,
    color: colors.neutral[600],
  },
  billValue: {
    fontSize: typography.fontSize.body,
    fontWeight: '600',
    color: colors.neutral[900],
  },
  discountLabel: {
    fontSize: typography.fontSize.body,
    color: colors.brand[700],
    fontWeight: '600',
  },
  discountValue: {
    fontSize: typography.fontSize.body,
    color: colors.brand[700],
    fontWeight: '700',
  },
  divider: {
    height: 1,
    backgroundColor: colors.neutral[200],
    marginVertical: spacing.sm,
  },
  totalLabel: {
    fontSize: typography.fontSize.subheading,
    fontWeight: '800',
    color: colors.neutral[900],
  },
  totalValue: {
    fontSize: typography.fontSize.heading,
    fontWeight: '800',
    color: colors.brand[700],
  },
  paymentOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    marginBottom: spacing.xs,
  },
  paymentOptionSelected: {
    borderColor: colors.brand[600],
    backgroundColor: colors.brand[50],
  },
  paymentTitle: {
    fontSize: typography.fontSize.body,
    fontWeight: '700',
    color: colors.neutral[900],
  },
  paymentSub: {
    fontSize: 12,
    color: colors.neutral[500],
    marginTop: 2,
  },
  rzpMeta: {
    fontSize: typography.fontSize.body,
    fontWeight: '700',
    color: colors.neutral[900],
    marginBottom: 4,
  },
  rzpSub: {
    fontSize: typography.fontSize.caption,
    color: colors.neutral[500],
    marginBottom: spacing.md,
  },
  secondaryLinkBtn: {
    marginTop: spacing.md,
    alignItems: 'center',
  },
  secondaryLinkText: {
    fontSize: typography.fontSize.caption,
    fontWeight: '700',
    color: colors.brand[600],
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    maxHeight: '75%',
    padding: spacing.md,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  modalTitle: {
    fontSize: typography.fontSize.subheading,
    fontWeight: '800',
    color: colors.neutral[900],
  },
  modalScroll: {
    maxHeight: 420,
  },
  couponOfferCard: {
    borderWidth: 1,
    borderColor: colors.brand[200],
    backgroundColor: colors.brand[50],
    borderRadius: radii.lg,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  couponOfferCardDisabled: {
    borderColor: colors.neutral[200],
    backgroundColor: colors.neutral[50],
  },
  couponOfferTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  couponCodePill: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.brand[600],
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.sm,
  },
  couponCodeText: {
    fontSize: 12,
    fontWeight: '900',
    color: colors.brand[700],
    letterSpacing: 0.6,
  },
  couponApplySmallBtn: {
    backgroundColor: colors.brand[600],
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: radii.md,
  },
  couponApplySmallBtnDisabled: {
    backgroundColor: colors.neutral[300],
  },
  couponApplySmallText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#ffffff',
  },
  couponOfferTitle: {
    fontSize: typography.fontSize.body,
    fontWeight: '800',
    color: colors.neutral[900],
  },
  couponMetaText: {
    fontSize: typography.fontSize.caption,
    color: colors.neutral[600],
    marginTop: 2,
  },
  couponIneligibleText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.accent.amberDark,
    marginTop: 4,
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
    color: colors.status.error,
    fontSize: typography.fontSize.caption,
    fontWeight: '600',
  },
  footer: {
    padding: spacing.md,
    backgroundColor: '#ffffff',
    borderTopWidth: 1,
    borderTopColor: colors.neutral[200],
  },
  primaryBtn: {
    backgroundColor: colors.brand[600],
    borderRadius: radii.lg,
    paddingVertical: 15,
    alignItems: 'center',
  },
  primaryBtnDisabled: {
    backgroundColor: colors.neutral[300],
  },
  primaryBtnText: {
    color: '#ffffff',
    fontSize: typography.fontSize.body,
    fontWeight: '800',
  },
});
