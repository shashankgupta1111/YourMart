import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SubscriptionStatus, UserRole } from '@yourmart/shared-types';
import { formatCurrency } from '@yourmart/shared-utils';
import { EmptyState } from '../../../components/EmptyState';
import { ErrorState } from '../../../components/ErrorState';
import { LoadingState } from '../../../components/LoadingState';
import {
  isRazorpayBridgeAvailable,
  isRazorpayCheckoutError,
  openRazorpayCheckout,
} from '../../../services/razorpay';
import { useSessionRegistryStore } from '../../../stores/sessionRegistryStore';
import { colors, radii, spacing } from '../../../theme';
import {
  BillingCycle,
  SubscriptionCheckoutResponse,
  SubscriptionPlanItem,
  toNumber,
} from '../api/vendorApi';
import {
  getApiErrorMessage,
  useCancelSubscriptionMutation,
  useCheckoutSubscriptionMutation,
  useCurrentSubscriptionQuery,
  useSubscriptionInvoicesQuery,
  useSubscriptionPlansQuery,
  useVendorEntitlementsQuery,
  useVerifySubscriptionMutation,
} from '../hooks/useVendorQueries';

export function SubscriptionScreen() {
  const insets = useSafeAreaInsets();

  const [billingCycle, setBillingCycle] = useState<BillingCycle>('MONTHLY');
  const [pendingCheckout, setPendingCheckout] = useState<SubscriptionCheckoutResponse | null>(null);
  const [razorpayPaymentId, setRazorpayPaymentId] = useState('');
  const [razorpaySignature, setRazorpaySignature] = useState('');
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [feedbackSuccess, setFeedbackSuccess] = useState<string | null>(null);
  const [isNativeCheckoutOpen, setIsNativeCheckoutOpen] = useState(false);

  const vendorSession = useSessionRegistryStore((state) => state.sessions[UserRole.VENDOR]);

  const plansQuery = useSubscriptionPlansQuery();
  const currentSubQuery = useCurrentSubscriptionQuery();
  const entitlementsQuery = useVendorEntitlementsQuery();
  const invoicesQuery = useSubscriptionInvoicesQuery();

  const checkoutMutation = useCheckoutSubscriptionMutation();
  const verifyMutation = useVerifySubscriptionMutation();
  const cancelMutation = useCancelSubscriptionMutation();

  const isLoading = plansQuery.isLoading || currentSubQuery.isLoading;

  async function launchNativeSubscriptionCheckout(
    checkout: SubscriptionCheckoutResponse,
    planLabel?: string,
  ) {
    if (!checkout.keyId || !isRazorpayBridgeAvailable()) {
      setFeedbackSuccess(
        `Razorpay order ${checkout.razorpayOrderId} created. Complete verification below.`,
      );
      return;
    }

    setIsNativeCheckoutOpen(true);
    setFeedbackError(null);
    try {
      const result = await openRazorpayCheckout({
        key: checkout.keyId,
        amount: checkout.amountPaise,
        currency: checkout.currency || 'INR',
        order_id: checkout.razorpayOrderId,
        name: 'YourMart Merchant',
        description: `${planLabel ?? checkout.planName ?? 'Vendor Subscription'} (${billingCycle})`,
        prefill: {
          name: vendorSession?.user.name ?? undefined,
          contact: vendorSession?.user.phone ?? undefined,
          email: vendorSession?.user.email ?? undefined,
        },
        theme: { color: colors.brand[600] },
      });

      await verifyMutation.mutateAsync({
        subscriptionId: checkout.subscriptionId,
        razorpayOrderId: result.razorpay_order_id,
        razorpayPaymentId: result.razorpay_payment_id,
        razorpaySignature: result.razorpay_signature,
      });
      setPendingCheckout(null);
      setRazorpayPaymentId('');
      setRazorpaySignature('');
      setFeedbackSuccess('Subscription payment verified and plan activated.');
    } catch (error: unknown) {
      if (isRazorpayCheckoutError(error) && error.code === 'NATIVE_BRIDGE_UNAVAILABLE') {
        setFeedbackSuccess(
          `Razorpay order ${checkout.razorpayOrderId} created. Complete verification below.`,
        );
        return;
      }
      setFeedbackError(
        getApiErrorMessage(error, 'Subscription payment was not completed. Please retry.'),
      );
    } finally {
      setIsNativeCheckoutOpen(false);
    }
  }

  async function handleStartCheckout(plan: SubscriptionPlanItem) {
    setFeedbackError(null);
    setFeedbackSuccess(null);
    try {
      const checkout = await checkoutMutation.mutateAsync({
        planId: plan.id,
        billingCycle,
      });
      setPendingCheckout(checkout);
      await launchNativeSubscriptionCheckout(checkout, plan.name);
    } catch (error: unknown) {
      setFeedbackError(getApiErrorMessage(error, 'Unable to initiate subscription checkout.'));
    }
  }

  async function handleVerifyCheckout() {
    if (!pendingCheckout) {
      return;
    }
    setFeedbackError(null);
    setFeedbackSuccess(null);

    if (!razorpayPaymentId.trim() || !razorpaySignature.trim()) {
      setFeedbackError('Enter both Razorpay payment ID and signature to verify.');
      return;
    }

    try {
      await verifyMutation.mutateAsync({
        subscriptionId: pendingCheckout.subscriptionId,
        razorpayOrderId: pendingCheckout.razorpayOrderId,
        razorpayPaymentId: razorpayPaymentId.trim(),
        razorpaySignature: razorpaySignature.trim(),
      });
      setPendingCheckout(null);
      setRazorpayPaymentId('');
      setRazorpaySignature('');
      setFeedbackSuccess('Subscription payment verified and plan activated.');
    } catch (error: unknown) {
      setFeedbackError(getApiErrorMessage(error, 'Payment verification failed.'));
    }
  }

  async function handleCancelSubscription() {
    setFeedbackError(null);
    setFeedbackSuccess(null);
    try {
      await cancelMutation.mutateAsync();
      setFeedbackSuccess('Subscription renewal cancelled.');
    } catch (error: unknown) {
      setFeedbackError(getApiErrorMessage(error, 'Could not cancel subscription.'));
    }
  }

  if (isLoading) {
    return <LoadingState variant="skeleton" skeletonCount={3} message="Loading plans & billing..." />;
  }

  if (plansQuery.isError && currentSubQuery.isError) {
    return (
      <ErrorState
        title="Unable to load subscriptions"
        message={getApiErrorMessage(plansQuery.error)}
        onRetry={() => {
          void plansQuery.refetch();
          void currentSubQuery.refetch();
        }}
      />
    );
  }

  const current = currentSubQuery.data;
  const entitlements = entitlementsQuery.data;
  const plans = plansQuery.data ?? [];
  const invoices = invoicesQuery.data ?? [];
  const isActive = current?.status === SubscriptionStatus.ACTIVE;

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        style={[styles.container, { paddingTop: insets.top > 0 ? insets.top : spacing.sm }]}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        testID="vendor-subscription-screen"
      >
      <Text style={styles.pageTitle}>Subscription &amp; Billing</Text>

      {feedbackError ? (
        <View style={styles.errorBanner}>
          <Text style={styles.errorText}>{feedbackError}</Text>
        </View>
      ) : null}

      {feedbackSuccess ? (
        <View style={styles.successBanner}>
          <Text style={styles.successText}>{feedbackSuccess}</Text>
        </View>
      ) : null}

      {/* Active Subscription & Entitlements */}
      <View style={styles.activePlanCard} testID="active-subscription-card">
        <View style={styles.rowBetween}>
          <Text style={styles.planBadge}>{current?.status ?? 'NONE'}</Text>
          {current?.plan ? (
            <Text style={styles.priceTag}>
              {formatCurrency(toNumber(current.plan.monthlyPrice))} / mo
            </Text>
          ) : null}
        </View>
        <Text style={styles.planTitle}>{current?.plan?.name ?? 'No Active Plan'}</Text>
        {typeof current?.daysRemaining === 'number' ? (
          <Text style={styles.expiryNote}>{current.daysRemaining} days remaining</Text>
        ) : (
          <Text style={styles.expiryNote}>Select a Starter, Growth, or Business plan below.</Text>
        )}

        <View style={styles.limitsGrid}>
          <View style={styles.limitItem}>
            <Text style={styles.limitLabel}>SHOPS USED</Text>
            <Text style={styles.limitVal} testID="entitlement-shops-usage">
              {entitlements?.currentShopsCount ?? 0} / {entitlements?.limits.maxShops ?? current?.limits.maxShops ?? 0}
            </Text>
          </View>
          <View style={styles.limitItem}>
            <Text style={styles.limitLabel}>PRODUCTS USED</Text>
            <Text style={styles.limitVal} testID="entitlement-products-usage">
              {entitlements?.currentProductsCount ?? 0} /{' '}
              {entitlements?.limits.maxProductsPerShop ?? current?.limits.maxProductsPerShop ?? 0}
            </Text>
          </View>
        </View>

        {isActive ? (
          <TouchableOpacity
            style={styles.cancelSubBtn}
            onPress={() => {
              void handleCancelSubscription();
            }}
            disabled={cancelMutation.isPending}
            testID="cancel-subscription-btn"
          >
            <Text style={styles.cancelSubText}>
              {cancelMutation.isPending ? 'Cancelling...' : 'Cancel Auto-Renewal'}
            </Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {/* Pending Razorpay Verification */}
      {pendingCheckout ? (
        <View style={styles.card} testID="razorpay-verify-card">
          <Text style={styles.sectionTitle}>Verify Razorpay Checkout</Text>
          <Text style={styles.metaText}>
            Order: {pendingCheckout.razorpayOrderId} • Amount:{' '}
            {formatCurrency(pendingCheckout.amountPaise / 100)}
          </Text>
          {pendingCheckout.keyId ? (
            <TouchableOpacity
              style={[styles.primaryBtn, { marginBottom: spacing.sm }]}
              onPress={() => {
                void launchNativeSubscriptionCheckout(pendingCheckout);
              }}
              disabled={isNativeCheckoutOpen || verifyMutation.isPending}
              testID="subscription-native-pay-btn"
            >
              <Text style={styles.primaryBtnText}>
                {isNativeCheckoutOpen ? 'Opening Razorpay...' : 'Pay with Razorpay'}
              </Text>
            </TouchableOpacity>
          ) : null}
          <TextInput
            style={styles.input}
            value={razorpayPaymentId}
            onChangeText={setRazorpayPaymentId}
            placeholder="Razorpay Payment ID (pay_...)"
            placeholderTextColor={colors.neutral[400]}
            testID="verify-payment-id-input"
          />
          <TextInput
            style={styles.input}
            value={razorpaySignature}
            onChangeText={setRazorpaySignature}
            placeholder="Razorpay Signature"
            placeholderTextColor={colors.neutral[400]}
            testID="verify-signature-input"
          />
          <TouchableOpacity
            style={styles.primaryBtn}
            onPress={() => {
              void handleVerifyCheckout();
            }}
            disabled={verifyMutation.isPending}
            testID="verify-subscription-btn"
          >
            <Text style={styles.primaryBtnText}>
              {verifyMutation.isPending ? 'Verifying...' : 'Verify & Activate Plan'}
            </Text>
          </TouchableOpacity>
        </View>
      ) : null}

      {/* Billing Cycle Toggle */}
      <View style={styles.cycleRow}>
        {(['MONTHLY', 'ANNUAL'] as const).map((cycle) => {
          const active = billingCycle === cycle;
          return (
            <TouchableOpacity
              key={cycle}
              style={[styles.cycleBtn, active && styles.cycleBtnActive]}
              onPress={() => setBillingCycle(cycle)}
              testID={`billing-cycle-${cycle}`}
            >
              <Text style={[styles.cycleText, active && styles.cycleTextActive]}>
                {cycle === 'MONTHLY' ? 'Monthly Billing' : 'Annual Billing'}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Plans List */}
      <Text style={styles.sectionHeading}>Available Plans</Text>
      {plans.length === 0 ? (
        <EmptyState
          icon="card"
          title="No plans available"
          description="Subscription plans could not be loaded right now."
          actionLabel="Reload Plans"
          onAction={() => {
            void plansQuery.refetch();
          }}
        />
      ) : (
        plans.map((plan) => {
          const price =
            billingCycle === 'ANNUAL' ? toNumber(plan.annualPrice) : toNumber(plan.monthlyPrice);
          const isCurrent = current?.plan?.id === plan.id && isActive;
          return (
            <View key={plan.id} style={styles.card} testID={`plan-card-${plan.tier}`}>
              <View style={styles.rowBetween}>
                <Text style={styles.planCardTitle}>{plan.name}</Text>
                <Text style={styles.planCardPrice}>
                  {formatCurrency(price)} / {billingCycle === 'ANNUAL' ? 'yr' : 'mo'}
                </Text>
              </View>
              {plan.description ? <Text style={styles.metaText}>{plan.description}</Text> : null}
              <Text style={styles.planLimitsText}>
                Up to {plan.maxShops} shop(s) • {plan.maxProductsPerShop} products / shop
              </Text>
              <TouchableOpacity
                style={[styles.primaryBtn, isCurrent && styles.disabledBtn]}
                disabled={isCurrent || checkoutMutation.isPending}
                onPress={() => {
                  void handleStartCheckout(plan);
                }}
                testID={`checkout-plan-${plan.tier}`}
              >
                <Text style={styles.primaryBtnText}>
                  {isCurrent ? 'Current Plan' : `Choose ${plan.name}`}
                </Text>
              </TouchableOpacity>
            </View>
          );
        })
      )}

      {/* Invoices List */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Invoices</Text>
        {invoicesQuery.isLoading ? (
          <LoadingState message="Loading invoices..." style={styles.inlineState} />
        ) : invoicesQuery.isError ? (
          <ErrorState
            title="Could not load invoices"
            message={getApiErrorMessage(invoicesQuery.error)}
            onRetry={() => {
              void invoicesQuery.refetch();
            }}
            style={styles.inlineState}
          />
        ) : invoices.length === 0 ? (
          <Text style={styles.metaText}>No subscription invoices recorded yet.</Text>
        ) : (
          invoices.map((inv) => (
            <View key={inv.id} style={styles.invoiceRow} testID={`invoice-row-${inv.id}`}>
              <View>
                <Text style={styles.invNumber}>{inv.invoiceNumber}</Text>
                <Text style={styles.metaText}>
                  {inv.issuedAt.slice(0, 10)} • {inv.status}
                </Text>
              </View>
              <Text style={styles.invAmount}>{formatCurrency(toNumber(inv.amount))}</Text>
            </View>
          ))
        )}
      </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.neutral[50] },
  content: { padding: spacing.md, paddingBottom: 40 },
  pageTitle: { fontSize: 18, fontWeight: '800', color: colors.neutral[900], marginBottom: spacing.md },
  errorBanner: {
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
    borderRadius: radii.md,
    padding: spacing.sm,
    marginBottom: spacing.sm,
  },
  errorText: { fontSize: 12, color: colors.status.error, fontWeight: '600' },
  successBanner: {
    backgroundColor: colors.brand[50],
    borderWidth: 1,
    borderColor: colors.brand[200],
    borderRadius: radii.md,
    padding: spacing.sm,
    marginBottom: spacing.sm,
  },
  successText: { fontSize: 12, color: colors.brand[700], fontWeight: '600' },
  activePlanCard: {
    backgroundColor: colors.brand[800],
    borderRadius: radii.xl,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  planBadge: { fontSize: 10, fontWeight: '800', color: colors.brand[300], letterSpacing: 0.6 },
  priceTag: { fontSize: 13, fontWeight: '700', color: colors.brand[200] },
  planTitle: { fontSize: 22, fontWeight: '900', color: '#ffffff', marginTop: 4 },
  expiryNote: { fontSize: 12, color: colors.brand[100], marginTop: 2, marginBottom: 12 },
  limitsGrid: {
    backgroundColor: colors.brand[700],
    borderRadius: radii.lg,
    padding: 12,
    flexDirection: 'row',
    gap: 12,
  },
  limitItem: { flex: 1 },
  limitLabel: { fontSize: 10, fontWeight: '700', color: colors.brand[200] },
  limitVal: { fontSize: 15, fontWeight: '800', color: '#ffffff', marginTop: 2 },
  cancelSubBtn: {
    marginTop: 12,
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radii.md,
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  cancelSubText: { color: '#ffffff', fontSize: 12, fontWeight: '700' },
  cycleRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md },
  cycleBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: radii.lg,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.neutral[200],
    backgroundColor: '#ffffff',
  },
  cycleBtnActive: {
    backgroundColor: colors.brand[600],
    borderColor: colors.brand[600],
  },
  cycleText: { fontSize: 13, fontWeight: '700', color: colors.neutral[700] },
  cycleTextActive: { color: '#ffffff' },
  sectionHeading: { fontSize: 15, fontWeight: '800', color: colors.neutral[900], marginBottom: spacing.sm },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: radii.xl,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    marginBottom: spacing.md,
  },
  sectionTitle: { fontSize: 14, fontWeight: '800', color: colors.neutral[900], marginBottom: 6 },
  planCardTitle: { fontSize: 16, fontWeight: '800', color: colors.neutral[900] },
  planCardPrice: { fontSize: 14, fontWeight: '800', color: colors.brand[700] },
  planLimitsText: { fontSize: 12, fontWeight: '600', color: colors.neutral[700], marginTop: 6 },
  metaText: { fontSize: 12, color: colors.neutral[500], marginTop: 2 },
  input: {
    borderWidth: 1,
    borderColor: colors.neutral[300],
    borderRadius: radii.md,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    color: colors.neutral[900],
    marginTop: spacing.sm,
  },
  primaryBtn: {
    backgroundColor: colors.brand[600],
    borderRadius: radii.lg,
    paddingVertical: 11,
    alignItems: 'center',
    marginTop: spacing.sm,
  },
  disabledBtn: { backgroundColor: colors.neutral[400] },
  primaryBtnText: { color: '#ffffff', fontWeight: '800', fontSize: 13 },
  inlineState: { flex: 0, paddingVertical: spacing.sm },
  invoiceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.neutral[100],
  },
  invNumber: { fontSize: 13, fontWeight: '700', color: colors.neutral[900] },
  invAmount: { fontSize: 13, fontWeight: '800', color: colors.brand[700] },
});
