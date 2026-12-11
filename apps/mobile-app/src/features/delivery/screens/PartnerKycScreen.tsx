import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { UserRole } from '@yourmart/shared-types';
import { Icon } from '../../../components';
import { colors, radii, spacing, theme, typography } from '../../../theme';
import {
  DELIVERY_VEHICLE_OPTIONS,
  DeliveryVehicleType,
  extractDeliveryErrorMessage,
} from '../api/deliveryApi';
import { useRegisterPartnerMutation } from '../hooks/useDeliveryQueries';
import { useSessionRegistryStore } from '../../../stores/sessionRegistryStore';
import { mobileAuthService } from '../../../services/authService';

export interface PartnerKycScreenProps {
  onRegistered?: () => void;
}

export function PartnerKycScreen({ onRegistered }: PartnerKycScreenProps) {
  const [selectedVehicle, setSelectedVehicle] = useState<DeliveryVehicleType>('BIKE');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const registerMutation = useRegisterPartnerMutation();
  const openAccountSelector = useSessionRegistryStore((state) => state.openAccountSelector);
  const deliverySession = useSessionRegistryStore(
    (state) => state.sessions[UserRole.DELIVERY_PARTNER],
  );

  async function handleSubmit() {
    setErrorMessage(null);
    try {
      await registerMutation.mutateAsync({
        vehicleType: selectedVehicle,
        vehicleNumber: vehicleNumber.trim() || undefined,
      });
      onRegistered?.();
    } catch (error) {
      setErrorMessage(
        extractDeliveryErrorMessage(
          error,
          'Unable to submit delivery partner profile. Please try again.',
        ),
      );
    }
  }

  async function handleSignOut() {
    await mobileAuthService.logoutAccount(UserRole.DELIVERY_PARTNER);
  }

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.heroCard}>
          <View style={styles.heroIconWrap}>
            <Icon name="bike" size={26} color={colors.accent.amberDark} />
          </View>
          <Text style={styles.heroTitle}>Delivery Partner Onboarding</Text>
          <Text style={styles.heroSubtitle}>
            Select your delivery vehicle to create your partner profile. Admin approval is
            required before you can go online and claim hyperlocal orders.
          </Text>
          {deliverySession?.user.phone ? (
            <Text style={styles.phoneBadge}>
              Registered Mobile: +91 {deliverySession.user.phone}
            </Text>
          ) : null}
        </View>

        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Choose Vehicle Type</Text>
          <View style={styles.optionList}>
            {DELIVERY_VEHICLE_OPTIONS.map((option) => {
              const isSelected = selectedVehicle === option.type;
              return (
                <TouchableOpacity
                  key={option.type}
                  testID={`vehicle-option-${option.type}`}
                  style={[styles.optionCard, isSelected && styles.optionCardSelected]}
                  onPress={() => setSelectedVehicle(option.type)}
                  activeOpacity={0.85}
                  accessibilityRole="button"
                  accessibilityLabel={option.label}
                >
                  <View style={styles.optionTextWrap}>
                    <Text
                      style={[
                        styles.optionLabel,
                        isSelected && styles.optionLabelSelected,
                      ]}
                    >
                      {option.label}
                    </Text>
                    <Text style={styles.optionSubtitle}>{option.subtitle}</Text>
                  </View>
                  <View
                    style={[styles.radioCircle, isSelected && styles.radioCircleSelected]}
                  >
                    {isSelected ? <Icon name="check" size={13} color="#ffffff" /> : null}
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={styles.inputLabel}>Vehicle Registration Number (Optional)</Text>
          <TextInput
            testID="vehicle-number-input"
            style={styles.input}
            placeholder="e.g. KA01AB1234"
            placeholderTextColor={colors.neutral[400]}
            autoCapitalize="characters"
            maxLength={20}
            value={vehicleNumber}
            onChangeText={setVehicleNumber}
          />

          {errorMessage ? (
            <View style={styles.errorBanner} testID="partner-kyc-error">
              <Icon name="alert" size={16} color={colors.status.error} />
              <Text style={styles.errorText}>{errorMessage}</Text>
            </View>
          ) : null}

          <TouchableOpacity
            testID="submit-partner-kyc-button"
            style={[
              styles.submitButton,
              registerMutation.isPending && styles.submitButtonDisabled,
            ]}
            onPress={() => void handleSubmit()}
            disabled={registerMutation.isPending}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel="Submit Partner Registration"
          >
            {registerMutation.isPending ? (
              <ActivityIndicator size="small" color="#ffffff" />
            ) : (
              <Text style={styles.submitButtonText}>Submit for KYC Verification</Text>
            )}
          </TouchableOpacity>
        </View>

        <View style={styles.footerActions}>
          <TouchableOpacity
            testID="kyc-switch-workspace-button"
            style={styles.secondaryButton}
            onPress={() => void openAccountSelector()}
            activeOpacity={0.85}
          >
            <Text style={styles.secondaryButtonText}>Switch Workspace</Text>
          </TouchableOpacity>

          <TouchableOpacity
            testID="kyc-logout-button"
            style={styles.logoutButton}
            onPress={() => void handleSignOut()}
            activeOpacity={0.85}
          >
            <Text style={styles.logoutButtonText}>Sign Out Delivery</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: {
    flex: 1,
    backgroundColor: theme.surface.background,
  },
  content: {
    padding: spacing.md,
    gap: spacing.md,
    paddingBottom: spacing.xl,
  },
  heroCard: {
    backgroundColor: '#ffffff',
    borderRadius: radii.xl,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: '#fde68a',
    alignItems: 'center',
  },
  heroIconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#fffbeb',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  heroTitle: {
    fontSize: typography.fontSize.title,
    fontWeight: '800',
    color: colors.neutral[900],
    textAlign: 'center',
  },
  heroSubtitle: {
    fontSize: typography.fontSize.body,
    color: colors.neutral[600],
    textAlign: 'center',
    lineHeight: 20,
    marginTop: spacing.xs,
  },
  phoneBadge: {
    marginTop: spacing.sm,
    fontSize: typography.fontSize.caption,
    fontWeight: '700',
    color: colors.accent.amberDark,
    backgroundColor: '#fffbeb',
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radii.full,
  },
  sectionCard: {
    backgroundColor: '#ffffff',
    borderRadius: radii.xl,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.neutral[200],
  },
  sectionTitle: {
    fontSize: typography.fontSize.subheading,
    fontWeight: '800',
    color: colors.neutral[900],
    marginBottom: spacing.sm,
  },
  optionList: {
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  optionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing.md,
    borderRadius: radii.lg,
    borderWidth: 1.5,
    borderColor: colors.neutral[200],
    backgroundColor: colors.neutral[50],
  },
  optionCardSelected: {
    borderColor: colors.brand[600],
    backgroundColor: colors.brand[50],
  },
  optionTextWrap: {
    flex: 1,
    paddingRight: spacing.sm,
  },
  optionLabel: {
    fontSize: typography.fontSize.body,
    fontWeight: '700',
    color: colors.neutral[900],
  },
  optionLabelSelected: {
    color: colors.brand[800],
  },
  optionSubtitle: {
    fontSize: typography.fontSize.caption,
    color: colors.neutral[500],
    marginTop: 2,
  },
  radioCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.neutral[300],
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioCircleSelected: {
    borderColor: colors.brand[600],
    backgroundColor: colors.brand[600],
  },
  inputLabel: {
    fontSize: typography.fontSize.caption,
    fontWeight: '700',
    color: colors.neutral[700],
    marginBottom: spacing.xs,
  },
  input: {
    backgroundColor: colors.neutral[50],
    borderWidth: 1,
    borderColor: colors.neutral[300],
    borderRadius: radii.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    fontSize: typography.fontSize.body,
    color: colors.neutral[900],
    fontWeight: '600',
    marginBottom: spacing.md,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
    borderRadius: radii.md,
    padding: spacing.sm,
    marginBottom: spacing.md,
  },
  errorText: {
    flex: 1,
    fontSize: typography.fontSize.caption,
    color: colors.status.error,
    fontWeight: '600',
  },
  submitButton: {
    backgroundColor: colors.brand[600],
    borderRadius: radii.lg,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitButtonDisabled: {
    opacity: 0.65,
  },
  submitButtonText: {
    color: '#ffffff',
    fontSize: typography.fontSize.body,
    fontWeight: '800',
  },
  footerActions: {
    gap: spacing.sm,
  },
  secondaryButton: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: colors.neutral[300],
    borderRadius: radii.lg,
    paddingVertical: 12,
    alignItems: 'center',
  },
  secondaryButtonText: {
    fontSize: typography.fontSize.body,
    fontWeight: '700',
    color: colors.neutral[800],
  },
  logoutButton: {
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
    borderRadius: radii.lg,
    paddingVertical: 12,
    alignItems: 'center',
  },
  logoutButtonText: {
    fontSize: typography.fontSize.body,
    fontWeight: '700',
    color: colors.status.error,
  },
});
