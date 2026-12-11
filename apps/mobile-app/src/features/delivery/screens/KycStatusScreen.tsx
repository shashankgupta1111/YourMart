import React from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { UserRole } from '@yourmart/shared-types';
import { Icon } from '../../../components';
import { colors, radii, spacing, theme, typography } from '../../../theme';
import { DeliveryPartnerProfile } from '../api/deliveryApi';
import { useSessionRegistryStore } from '../../../stores/sessionRegistryStore';
import { mobileAuthService } from '../../../services/authService';

export interface KycStatusScreenProps {
  partner: DeliveryPartnerProfile;
  isRefreshing?: boolean;
  onRefreshStatus: () => void;
}

export function KycStatusScreen({
  partner,
  isRefreshing = false,
  onRefreshStatus,
}: KycStatusScreenProps) {
  const openAccountSelector = useSessionRegistryStore((state) => state.openAccountSelector);
  const deliverySession = useSessionRegistryStore(
    (state) => state.sessions[UserRole.DELIVERY_PARTNER],
  );

  async function handleSignOut() {
    await mobileAuthService.logoutAccount(UserRole.DELIVERY_PARTNER);
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.statusCard} testID="kyc-pending-card">
        <View style={styles.iconCircle}>
          <Icon name="clock" size={30} color={colors.accent.amberDark} />
        </View>
        <View style={styles.pendingPill}>
          <Text style={styles.pendingPillText}>KYC VERIFICATION PENDING</Text>
        </View>
        <Text style={styles.title}>Your Partner Profile Is Under Review</Text>
        <Text style={styles.subtitle}>
          Our operations team is verifying your delivery partner credentials. Once approved,
          your dispatch feed and earnings dashboard will unlock automatically.
        </Text>

        <View style={styles.metaBox}>
          <View style={styles.metaRow}>
            <Text style={styles.metaLabel}>Partner ID</Text>
            <Text style={styles.metaValue}>{partner.id.slice(0, 8).toUpperCase()}</Text>
          </View>
          <View style={styles.metaRow}>
            <Text style={styles.metaLabel}>Vehicle Type</Text>
            <Text style={styles.metaValue}>{partner.vehicleType || 'BIKE'}</Text>
          </View>
          <View style={[styles.metaRow, styles.metaRowLast]}>
            <Text style={styles.metaLabel}>Mobile Number</Text>
            <Text style={styles.metaValue}>
              {deliverySession?.user.phone ? `+91 ${deliverySession.user.phone}` : 'Verified'}
            </Text>
          </View>
        </View>

        <TouchableOpacity
          testID="refresh-kyc-status-button"
          style={styles.primaryButton}
          onPress={onRefreshStatus}
          disabled={isRefreshing}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel="Check Approval Status"
        >
          {isRefreshing ? (
            <ActivityIndicator size="small" color="#ffffff" />
          ) : (
            <View style={styles.buttonContent}>
              <Icon name="refresh" size={16} color="#ffffff" />
              <Text style={styles.primaryButtonText}>Check Approval Status</Text>
            </View>
          )}
        </TouchableOpacity>
      </View>

      <View style={styles.footerActions}>
        <TouchableOpacity
          testID="kyc-status-switch-workspace"
          style={styles.secondaryButton}
          onPress={() => void openAccountSelector()}
          activeOpacity={0.85}
        >
          <Text style={styles.secondaryButtonText}>Switch Workspace</Text>
        </TouchableOpacity>

        <TouchableOpacity
          testID="kyc-status-logout"
          style={styles.logoutButton}
          onPress={() => void handleSignOut()}
          activeOpacity={0.85}
        >
          <Text style={styles.logoutButtonText}>Sign Out Delivery</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.surface.background,
  },
  content: {
    padding: spacing.md,
    gap: spacing.md,
    paddingBottom: spacing.xl,
  },
  statusCard: {
    backgroundColor: '#ffffff',
    borderRadius: radii.xl,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: '#fde68a',
    alignItems: 'center',
  },
  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#fffbeb',
    borderWidth: 1,
    borderColor: '#fde68a',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  pendingPill: {
    backgroundColor: '#fef3c7',
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
    borderRadius: radii.full,
    marginBottom: spacing.sm,
  },
  pendingPillText: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.accent.amberDark,
    letterSpacing: 0.5,
  },
  title: {
    fontSize: typography.fontSize.heading,
    fontWeight: '800',
    color: colors.neutral[900],
    textAlign: 'center',
  },
  subtitle: {
    fontSize: typography.fontSize.body,
    color: colors.neutral[600],
    textAlign: 'center',
    lineHeight: 20,
    marginTop: spacing.xs,
    marginBottom: spacing.md,
  },
  metaBox: {
    width: '100%',
    backgroundColor: colors.neutral[50],
    borderRadius: radii.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    marginBottom: spacing.md,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.neutral[200],
  },
  metaRowLast: {
    borderBottomWidth: 0,
    paddingBottom: 0,
  },
  metaLabel: {
    fontSize: typography.fontSize.caption,
    color: colors.neutral[500],
    fontWeight: '600',
  },
  metaValue: {
    fontSize: typography.fontSize.caption,
    color: colors.neutral[900],
    fontWeight: '700',
  },
  primaryButton: {
    width: '100%',
    backgroundColor: colors.brand[600],
    borderRadius: radii.lg,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  primaryButtonText: {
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
