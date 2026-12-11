import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { UserRole, VerificationStatus } from '@yourmart/shared-types';
import { Icon } from '../../../components/Icon';
import { colors, radii, spacing, typography } from '../../../theme';
import { useSessionRegistryStore } from '../../../stores/sessionRegistryStore';
import { mobileAuthService } from '../../../services/authService';
import { VendorProfile } from '../api/vendorApi';

export interface KycStatusScreenProps {
  profile: VendorProfile;
  isRefreshing?: boolean;
  onRefresh: () => void;
  onEditKyc: () => void;
}

export function KycStatusScreen({
  profile,
  isRefreshing = false,
  onRefresh,
  onEditKyc,
}: KycStatusScreenProps) {
  const insets = useSafeAreaInsets();
  const openAccountSelector = useSessionRegistryStore((s) => s.openAccountSelector);

  const isRejected = profile.verificationStatus === VerificationStatus.REJECTED;

  return (
    <ScrollView
      style={[styles.container, { paddingTop: insets.top > 0 ? insets.top : spacing.md }]}
      contentContainerStyle={styles.content}
      testID="vendor-kyc-status-screen"
    >
      <View
        style={[
          styles.bannerCard,
          isRejected ? styles.bannerRejected : styles.bannerPending,
        ]}
        testID="kyc-status-banner"
      >
        <View style={styles.bannerHeader}>
          <Icon
            name={isRejected ? 'alert' : 'clock'}
            size={24}
            color={isRejected ? colors.status.error : colors.accent.amberDark}
          />
          <Text
            style={[
              styles.bannerBadge,
              { color: isRejected ? colors.status.error : colors.accent.amberDark },
            ]}
          >
            {isRejected ? 'KYC REJECTED' : 'VERIFICATION IN PROGRESS'}
          </Text>
        </View>
        <Text style={styles.bannerTitle}>
          {isRejected
            ? 'Action required on your merchant application'
            : 'Your merchant account is under review'}
        </Text>
        <Text style={styles.bannerMessage}>
          {isRejected
            ? profile.rejectionReason ||
              'Our compliance team could not verify one or more submitted details. Please edit and resubmit.'
            : 'Our operations team is verifying your GSTIN, PAN, and KYC documents. You will unlock your merchant dashboard as soon as approval completes.'}
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Submitted Business Profile</Text>
        <View style={styles.detailRow}>
          <Text style={styles.detailLabel}>Business Name</Text>
          <Text style={styles.detailValue}>{profile.businessName}</Text>
        </View>
        <View style={styles.detailRow}>
          <Text style={styles.detailLabel}>Owner Name</Text>
          <Text style={styles.detailValue}>{profile.ownerName}</Text>
        </View>
        <View style={styles.detailRow}>
          <Text style={styles.detailLabel}>GSTIN</Text>
          <Text style={styles.detailValue}>{profile.gstin || 'Not provided'}</Text>
        </View>
        <View style={styles.detailRow}>
          <Text style={styles.detailLabel}>PAN</Text>
          <Text style={styles.detailValue}>{profile.pan || 'Not provided'}</Text>
        </View>
        <View style={styles.detailRow}>
          <Text style={styles.detailLabel}>Uploaded Documents</Text>
          <Text style={styles.detailValue}>{profile.documents?.length ?? 0}</Text>
        </View>
      </View>

      <View style={styles.actionsColumn}>
        <TouchableOpacity
          style={styles.primaryBtn}
          onPress={onRefresh}
          disabled={isRefreshing}
          testID="kyc-refresh-status-button"
        >
          <Icon name="refresh" size={16} color="#ffffff" />
          <Text style={styles.primaryBtnText}>
            {isRefreshing ? 'Checking Status...' : 'Check Verification Status'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.secondaryBtn}
          onPress={onEditKyc}
          testID="kyc-edit-resubmit-button"
        >
          <Text style={styles.secondaryBtnText}>
            {isRejected ? 'Edit & Resubmit Application' : 'Upload Additional Documents'}
          </Text>
        </TouchableOpacity>
      </View>

      <View style={styles.footerRow}>
        <TouchableOpacity
          style={styles.footerLinkBtn}
          onPress={() => {
            void openAccountSelector();
          }}
        >
          <Text style={styles.footerLinkText}>Switch Account</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.footerLogoutBtn}
          onPress={() => {
            void mobileAuthService.logoutAccount(UserRole.VENDOR);
          }}
        >
          <Text style={styles.footerLogoutText}>Sign Out Vendor</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.neutral[50] },
  content: { padding: spacing.md, paddingBottom: 40 },
  bannerCard: {
    borderRadius: radii.xl,
    padding: spacing.lg,
    borderWidth: 1,
    marginBottom: spacing.md,
  },
  bannerPending: {
    backgroundColor: '#fffbeb',
    borderColor: '#fde68a',
  },
  bannerRejected: {
    backgroundColor: '#fef2f2',
    borderColor: '#fecaca',
  },
  bannerHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  bannerBadge: { fontSize: 11, fontWeight: '800', letterSpacing: 0.6 },
  bannerTitle: { fontSize: typography.fontSize.subheading, fontWeight: '800', color: colors.neutral[900] },
  bannerMessage: { fontSize: 13, color: colors.neutral[700], marginTop: 6, lineHeight: 19 },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: radii.xl,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    marginBottom: spacing.md,
  },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: colors.neutral[900], marginBottom: spacing.sm },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.neutral[100],
  },
  detailLabel: { fontSize: 13, color: colors.neutral[500] },
  detailValue: { fontSize: 13, fontWeight: '700', color: colors.neutral[900] },
  actionsColumn: { gap: spacing.sm, marginBottom: spacing.md },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.brand[600],
    borderRadius: radii.lg,
    paddingVertical: 13,
  },
  primaryBtnText: { color: '#ffffff', fontSize: 14, fontWeight: '800' },
  secondaryBtn: {
    backgroundColor: '#eef2ff',
    borderWidth: 1,
    borderColor: '#c7d2fe',
    borderRadius: radii.lg,
    paddingVertical: 12,
    alignItems: 'center',
  },
  secondaryBtnText: { color: colors.accent.indigo, fontSize: 13, fontWeight: '700' },
  footerRow: { flexDirection: 'row', gap: spacing.sm },
  footerLinkBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.neutral[300],
    borderRadius: radii.lg,
    paddingVertical: 12,
    alignItems: 'center',
    backgroundColor: '#ffffff',
  },
  footerLinkText: { fontSize: 13, fontWeight: '700', color: colors.neutral[700] },
  footerLogoutBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#fecaca',
    borderRadius: radii.lg,
    paddingVertical: 12,
    alignItems: 'center',
    backgroundColor: '#fef2f2',
  },
  footerLogoutText: { fontSize: 13, fontWeight: '700', color: colors.status.error },
});
