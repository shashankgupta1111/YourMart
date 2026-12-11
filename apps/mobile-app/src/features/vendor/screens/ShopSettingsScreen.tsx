import React, { useEffect, useMemo, useState } from 'react';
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
import { DeliveryMode, UserRole } from '@yourmart/shared-types';
import { EmptyState } from '../../../components/EmptyState';
import { ErrorState } from '../../../components/ErrorState';
import { Icon } from '../../../components/Icon';
import { LoadingState } from '../../../components/LoadingState';
import { useSessionRegistryStore } from '../../../stores/sessionRegistryStore';
import { mobileAuthService } from '../../../services/authService';
import { useVendorWorkspaceStore } from '../../../stores/vendor/vendorWorkspaceStore';
import { colors, radii, spacing } from '../../../theme';
import { ShopOperatingHour, toNumber } from '../api/vendorApi';
import {
  getApiErrorMessage,
  useUpdateDeliverySettingsMutation,
  useUpdateShopHoursMutation,
  useUpdateShopMutation,
  useVendorProfileQuery,
  useVendorShopsQuery,
} from '../hooks/useVendorQueries';

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

function buildDefaultHours(existing?: ShopOperatingHour[]): ShopOperatingHour[] {
  const byDay = new Map<number, ShopOperatingHour>();
  existing?.forEach((h) => byDay.set(h.dayOfWeek, h));
  return DAY_LABELS.map((_, dayOfWeek) => {
    const found = byDay.get(dayOfWeek);
    return (
      found ?? {
        dayOfWeek,
        openTime: '08:00',
        closeTime: '22:00',
        isClosed: false,
      }
    );
  });
}

export function ShopSettingsScreen() {
  const insets = useSafeAreaInsets();

  const openAccountSelector = useSessionRegistryStore((s) => s.openAccountSelector);
  const activeShopId = useVendorWorkspaceStore((s) => s.activeShopId);

  const profileQuery = useVendorProfileQuery();
  const shopsQuery = useVendorShopsQuery();
  const updateShopMutation = useUpdateShopMutation();
  const updateHoursMutation = useUpdateShopHoursMutation();
  const updateDeliveryMutation = useUpdateDeliverySettingsMutation();

  const shops = shopsQuery.data ?? [];
  const activeShop = useMemo(
    () => shops.find((s) => s.id === activeShopId) ?? shops[0] ?? null,
    [shops, activeShopId],
  );

  const [shopName, setShopName] = useState('');
  const [deliveryRadiusKm, setDeliveryRadiusKm] = useState('5');
  const [minOrderAmount, setMinOrderAmount] = useState('0');
  const [deliveryMode, setDeliveryMode] = useState<DeliveryMode>(DeliveryMode.YOURMART_MANAGED);
  const [baseDeliveryFee, setBaseDeliveryFee] = useState('25');
  const [freeDeliveryThreshold, setFreeDeliveryThreshold] = useState('499');
  const [perKmRate, setPerKmRate] = useState('5');
  const [schedules, setSchedules] = useState<ShopOperatingHour[]>(() => buildDefaultHours());
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [feedbackSuccess, setFeedbackSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (!activeShop) {
      return;
    }
    setShopName(activeShop.name);
    setDeliveryRadiusKm(String(activeShop.deliveryRadiusKm ?? 5));
    setMinOrderAmount(String(toNumber(activeShop.minOrderAmount, 0)));
    setDeliveryMode(activeShop.deliverySettings?.mode ?? DeliveryMode.YOURMART_MANAGED);
    setBaseDeliveryFee(String(toNumber(activeShop.deliverySettings?.baseDeliveryFee, 25)));
    setFreeDeliveryThreshold(
      String(toNumber(activeShop.deliverySettings?.freeDeliveryThreshold, 499)),
    );
    setPerKmRate(String(toNumber(activeShop.deliverySettings?.perKmRate, 5)));
    setSchedules(buildDefaultHours(activeShop.hours));
  }, [activeShop]);

  function toggleDayClosed(dayOfWeek: number) {
    setSchedules((prev) =>
      prev.map((day) =>
        day.dayOfWeek === dayOfWeek ? { ...day, isClosed: !day.isClosed } : day,
      ),
    );
  }

  function updateDayTime(dayOfWeek: number, field: 'openTime' | 'closeTime', value: string) {
    setSchedules((prev) =>
      prev.map((day) => (day.dayOfWeek === dayOfWeek ? { ...day, [field]: value } : day)),
    );
  }

  async function handleSaveAllSettings() {
    if (!activeShop) {
      return;
    }
    setFeedbackError(null);
    setFeedbackSuccess(null);

    try {
      await updateShopMutation.mutateAsync({
        shopId: activeShop.id,
        payload: {
          name: shopName.trim() || activeShop.name,
          deliveryRadiusKm: Math.max(1, Number(deliveryRadiusKm) || 5),
          minOrderAmount: Math.max(0, Number(minOrderAmount) || 0),
        },
      });
      await updateDeliveryMutation.mutateAsync({
        shopId: activeShop.id,
        payload: {
          mode: deliveryMode,
          baseDeliveryFee: Math.max(0, Number(baseDeliveryFee) || 0),
          freeDeliveryThreshold: Math.max(0, Number(freeDeliveryThreshold) || 0),
          perKmRate: Math.max(0, Number(perKmRate) || 0),
        },
      });
      await updateHoursMutation.mutateAsync({
        shopId: activeShop.id,
        payload: { schedules },
      });
      setFeedbackSuccess('Store profile, delivery settings, and operating hours saved.');
    } catch (error: unknown) {
      setFeedbackError(getApiErrorMessage(error, 'Failed to save shop settings.'));
    }
  }

  const isSaving =
    updateShopMutation.isPending ||
    updateDeliveryMutation.isPending ||
    updateHoursMutation.isPending;

  if (shopsQuery.isLoading) {
    return <LoadingState message="Loading store settings..." />;
  }

  if (shopsQuery.isError) {
    return (
      <ErrorState
        title="Could not load settings"
        message={getApiErrorMessage(shopsQuery.error)}
        onRetry={() => {
          void shopsQuery.refetch();
        }}
      />
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        style={[styles.container, { paddingTop: insets.top > 0 ? insets.top : spacing.sm }]}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        testID="vendor-settings-screen"
      >
      {/* Merchant Verification Summary */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Merchant Identity</Text>
        <View style={styles.badgeRow}>
          <Icon name="shield" size={16} color={colors.brand[700]} />
          <Text style={styles.badgeText}>
            {profileQuery.data?.businessName || 'Verified Vendor'} (
            {profileQuery.data?.verificationStatus || 'APPROVED'})
          </Text>
        </View>
        {profileQuery.data?.gstin ? (
          <Text style={styles.helperText}>GSTIN: {profileQuery.data.gstin}</Text>
        ) : null}
      </View>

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

      {!activeShop ? (
        <EmptyState
          icon="store"
          title="No shop selected"
          description="Create or select a storefront to configure hours and delivery rules."
          style={styles.inlineState}
        />
      ) : (
        <>
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Store Parameters</Text>

            <Text style={styles.label}>Shop Name</Text>
            <TextInput
              style={styles.input}
              value={shopName}
              onChangeText={setShopName}
              testID="settings-shop-name-input"
            />

            <View style={styles.twoCol}>
              <View style={styles.flex}>
                <Text style={styles.label}>Delivery Radius (km)</Text>
                <TextInput
                  style={styles.input}
                  value={deliveryRadiusKm}
                  onChangeText={setDeliveryRadiusKm}
                  keyboardType="numeric"
                />
              </View>
              <View style={styles.flex}>
                <Text style={styles.label}>Min Order (₹)</Text>
                <TextInput
                  style={styles.input}
                  value={minOrderAmount}
                  onChangeText={setMinOrderAmount}
                  keyboardType="numeric"
                />
              </View>
            </View>
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Delivery Mode &amp; Fees</Text>
            <View style={styles.modeRow}>
              {[
                { mode: DeliveryMode.YOURMART_MANAGED, label: 'YourMart Fleet' },
                { mode: DeliveryMode.VENDOR_MANAGED, label: 'Self Delivery' },
              ].map((opt) => {
                const active = deliveryMode === opt.mode;
                return (
                  <TouchableOpacity
                    key={opt.mode}
                    style={[styles.modeBtn, active && styles.modeBtnActive]}
                    onPress={() => setDeliveryMode(opt.mode)}
                    testID={`delivery-mode-${opt.mode}`}
                  >
                    <Text style={[styles.modeBtnText, active && styles.modeBtnTextActive]}>
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.twoCol}>
              <View style={styles.flex}>
                <Text style={styles.label}>Base Fee (₹)</Text>
                <TextInput
                  style={styles.input}
                  value={baseDeliveryFee}
                  onChangeText={setBaseDeliveryFee}
                  keyboardType="numeric"
                />
              </View>
              <View style={styles.flex}>
                <Text style={styles.label}>Free Above (₹)</Text>
                <TextInput
                  style={styles.input}
                  value={freeDeliveryThreshold}
                  onChangeText={setFreeDeliveryThreshold}
                  keyboardType="numeric"
                />
              </View>
            </View>

            <Text style={styles.label}>Per-km Rate (₹)</Text>
            <TextInput
              style={styles.input}
              value={perKmRate}
              onChangeText={setPerKmRate}
              keyboardType="numeric"
            />
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Weekly Operating Hours</Text>
            {schedules.map((day) => (
              <View key={day.dayOfWeek} style={styles.hourRow}>
                <Text style={styles.dayLabel}>{DAY_LABELS[day.dayOfWeek]}</Text>
                <TextInput
                  style={styles.timeInput}
                  value={day.openTime}
                  onChangeText={(val) => updateDayTime(day.dayOfWeek, 'openTime', val)}
                  editable={!day.isClosed}
                />
                <Text style={styles.timeSep}>–</Text>
                <TextInput
                  style={styles.timeInput}
                  value={day.closeTime}
                  onChangeText={(val) => updateDayTime(day.dayOfWeek, 'closeTime', val)}
                  editable={!day.isClosed}
                />
                <TouchableOpacity
                  style={[styles.dayToggle, day.isClosed ? styles.dayClosed : styles.dayOpen]}
                  onPress={() => toggleDayClosed(day.dayOfWeek)}
                >
                  <Text style={styles.dayToggleText}>{day.isClosed ? 'Closed' : 'Open'}</Text>
                </TouchableOpacity>
              </View>
            ))}
          </View>

          <TouchableOpacity
            style={styles.saveBtn}
            onPress={() => {
              void handleSaveAllSettings();
            }}
            disabled={isSaving}
            testID="settings-save-button"
          >
            <Text style={styles.saveBtnText}>
              {isSaving ? 'Saving Settings...' : 'Save Store Settings'}
            </Text>
          </TouchableOpacity>
        </>
      )}

      {/* Workspace Switcher & Role-Scoped Vendor Logout */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Account &amp; Workspace</Text>
        <TouchableOpacity
          style={styles.switchAccountBtn}
          onPress={() => {
            void openAccountSelector();
          }}
          testID="settings-switch-account-btn"
        >
          <Icon name="user" size={16} color={colors.accent.indigo} />
          <Text style={styles.switchAccountText}>Switch Account / Workspace</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.logoutBtn}
          onPress={() => {
            void mobileAuthService.logoutAccount(UserRole.VENDOR);
          }}
          testID="settings-vendor-logout-btn"
        >
          <Icon name="log-out" size={16} color={colors.status.error} />
          <Text style={styles.logoutText}>Sign Out Vendor Account Only</Text>
        </TouchableOpacity>
      </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { flex: 1, backgroundColor: colors.neutral[50] },
  content: { padding: spacing.md, paddingBottom: 40 },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: radii.xl,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    marginBottom: spacing.md,
  },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: colors.neutral[900], marginBottom: spacing.xs },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.brand[50],
    padding: spacing.sm,
    borderRadius: radii.md,
    marginBottom: 4,
  },
  badgeText: { color: colors.brand[700], fontWeight: '700', fontSize: 13 },
  helperText: { fontSize: 12, color: colors.neutral[500] },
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
  inlineState: { flex: 0, paddingVertical: spacing.md },
  label: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.neutral[700],
    marginTop: spacing.xs,
    marginBottom: 4,
  },
  input: {
    borderWidth: 1,
    borderColor: colors.neutral[300],
    borderRadius: radii.md,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    color: colors.neutral[900],
    backgroundColor: '#ffffff',
  },
  twoCol: { flexDirection: 'row', gap: spacing.sm },
  modeRow: { flexDirection: 'row', gap: spacing.sm, marginVertical: spacing.xs },
  modeBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.neutral[300],
    alignItems: 'center',
  },
  modeBtnActive: { backgroundColor: colors.brand[600], borderColor: colors.brand[600] },
  modeBtnText: { fontSize: 13, fontWeight: '700', color: colors.neutral[700] },
  modeBtnTextActive: { color: '#ffffff' },
  hourRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  dayLabel: { width: 36, fontSize: 12, fontWeight: '700', color: colors.neutral[700] },
  timeInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.neutral[300],
    borderRadius: radii.sm,
    paddingHorizontal: 8,
    paddingVertical: 6,
    fontSize: 12,
    color: colors.neutral[900],
    textAlign: 'center',
  },
  timeSep: { fontSize: 12, color: colors.neutral[500] },
  dayToggle: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: radii.sm },
  dayOpen: { backgroundColor: colors.brand[50] },
  dayClosed: { backgroundColor: '#fee2e2' },
  dayToggleText: { fontSize: 11, fontWeight: '700', color: colors.neutral[800] },
  saveBtn: {
    backgroundColor: colors.brand[600],
    borderRadius: radii.lg,
    paddingVertical: 14,
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  saveBtnText: { color: '#ffffff', fontSize: 14, fontWeight: '800' },
  switchAccountBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#eef2ff',
    borderWidth: 1,
    borderColor: '#c7d2fe',
    borderRadius: radii.lg,
    paddingVertical: 12,
    marginBottom: spacing.sm,
  },
  switchAccountText: { color: colors.accent.indigo, fontSize: 13, fontWeight: '700' },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
    borderRadius: radii.lg,
    paddingVertical: 12,
  },
  logoutText: { color: colors.status.error, fontSize: 13, fontWeight: '700' },
});
