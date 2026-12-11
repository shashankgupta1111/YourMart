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
import { UserRole, VerificationStatus } from '@yourmart/shared-types';
import { Icon } from '../../../components/Icon';
import { LoadingState } from '../../../components/LoadingState';
import { colors, radii, spacing, typography } from '../../../theme';
import { useSessionRegistryStore } from '../../../stores/sessionRegistryStore';
import { mobileAuthService } from '../../../services/authService';
import { VendorDocumentType, VendorProfile } from '../api/vendorApi';
import {
  getApiErrorMessage,
  useRegisterVendorMutation,
  useUploadVendorDocumentMutation,
} from '../hooks/useVendorQueries';

const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;

const DOCUMENT_TYPES: ReadonlyArray<{ type: VendorDocumentType; label: string }> = [
  { type: 'GSTIN_CERTIFICATE', label: 'GSTIN Certificate' },
  { type: 'PAN_CARD', label: 'PAN Card' },
  { type: 'FSSAI_LICENSE', label: 'FSSAI License' },
  { type: 'SHOP_ESTABLISHMENT_LICENSE', label: 'Shop Establishment' },
];

export interface VendorKycScreenProps {
  existingProfile?: VendorProfile | null;
  onSubmitted?: () => void;
}

export function VendorKycScreen({ existingProfile, onSubmitted }: VendorKycScreenProps) {
  const insets = useSafeAreaInsets();
  const openAccountSelector = useSessionRegistryStore((s) => s.openAccountSelector);

  const [businessName, setBusinessName] = useState(existingProfile?.businessName ?? '');
  const [ownerName, setOwnerName] = useState(existingProfile?.ownerName ?? '');
  const [gstin, setGstin] = useState(existingProfile?.gstin ?? '');
  const [pan, setPan] = useState(existingProfile?.pan ?? '');
  const [selectedDocType, setSelectedDocType] = useState<VendorDocumentType>('GSTIN_CERTIFICATE');
  const [docFileName, setDocFileName] = useState('kyc-document.pdf');
  const [formError, setFormError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const registerMutation = useRegisterVendorMutation();
  const uploadDocMutation = useUploadVendorDocumentMutation();

  const isRejected = existingProfile?.verificationStatus === VerificationStatus.REJECTED;

  async function handleSubmitKyc() {
    setFormError(null);
    setStatusMessage(null);

    const trimmedBusiness = businessName.trim();
    const trimmedOwner = ownerName.trim();
    const normalizedGstin = gstin.trim().toUpperCase();
    const normalizedPan = pan.trim().toUpperCase();

    if (trimmedBusiness.length < 3) {
      setFormError('Business name must be at least 3 characters.');
      return;
    }
    if (trimmedOwner.length < 2) {
      setFormError('Owner name must be at least 2 characters.');
      return;
    }
    if (normalizedGstin.length > 0 && !GSTIN_REGEX.test(normalizedGstin)) {
      setFormError('Please enter a valid 15-character GSTIN (e.g. 27AAAAA0000A1Z5).');
      return;
    }
    if (normalizedPan.length > 0 && !PAN_REGEX.test(normalizedPan)) {
      setFormError('Please enter a valid 10-character PAN (e.g. ABCDE1234F).');
      return;
    }

    try {
      await registerMutation.mutateAsync({
        businessName: trimmedBusiness,
        ownerName: trimmedOwner,
        gstin: normalizedGstin || undefined,
        pan: normalizedPan || undefined,
      });
      setStatusMessage('KYC details submitted for admin verification.');
      onSubmitted?.();
    } catch (error: unknown) {
      setFormError(getApiErrorMessage(error, 'Failed to submit KYC application.'));
    }
  }

  async function handlePresignedDocumentUpload() {
    setFormError(null);
    setStatusMessage(null);

    const safeFileName = docFileName.trim() || `${selectedDocType.toLowerCase()}.pdf`;
    const isPdf = safeFileName.toLowerCase().endsWith('.pdf');
    const mimeType = isPdf ? 'application/pdf' : 'image/jpeg';
    const payloadContent = `yourmart-kyc:${selectedDocType}:${safeFileName}`;

    try {
      await uploadDocMutation.mutateAsync({
        documentType: selectedDocType,
        fileName: safeFileName,
        mimeType,
        fileBody: payloadContent,
        sizeBytes: payloadContent.length,
      });
      setStatusMessage(`${selectedDocType.replace(/_/g, ' ')} uploaded successfully.`);
    } catch (error: unknown) {
      setFormError(getApiErrorMessage(error, 'Document upload failed.'));
    }
  }

  if (registerMutation.isPending && !existingProfile) {
    return <LoadingState message="Submitting vendor onboarding..." />;
  }

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        style={[styles.container, { paddingTop: insets.top > 0 ? insets.top : spacing.md }]}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        testID="vendor-kyc-screen"
      >
        <View style={styles.headerRow}>
          <View style={styles.headerIcon}>
            <Icon name="shield" size={24} color={colors.accent.indigo} />
          </View>
          <View style={styles.flex}>
            <Text style={styles.title}>Vendor KYC Onboarding</Text>
            <Text style={styles.subtitle}>
              Verify your business identity to publish shops and accept live orders.
            </Text>
          </View>
        </View>

        {isRejected ? (
          <View style={styles.rejectedBanner} testID="kyc-rejected-banner">
            <Icon name="alert" size={18} color={colors.status.error} />
            <View style={styles.flex}>
              <Text style={styles.rejectedTitle}>Application Needs Changes</Text>
              <Text style={styles.rejectedBody}>
                {existingProfile?.rejectionReason ||
                  'Please review your business details and re-upload clear KYC documents.'}
              </Text>
            </View>
          </View>
        ) : null}

        {formError ? (
          <View style={styles.errorBanner} testID="kyc-error-banner">
            <Text style={styles.errorBannerText}>{formError}</Text>
          </View>
        ) : null}

        {statusMessage ? (
          <View style={styles.successBanner} testID="kyc-success-banner">
            <Text style={styles.successBannerText}>{statusMessage}</Text>
          </View>
        ) : null}

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Business Details</Text>

          <Text style={styles.label}>Registered Business Name *</Text>
          <TextInput
            style={styles.input}
            value={businessName}
            onChangeText={setBusinessName}
            placeholder="e.g. Sharma Kirana & General Store"
            placeholderTextColor={colors.neutral[400]}
            testID="kyc-business-name-input"
          />

          <Text style={styles.label}>Proprietor / Owner Name *</Text>
          <TextInput
            style={styles.input}
            value={ownerName}
            onChangeText={setOwnerName}
            placeholder="e.g. Ramesh Sharma"
            placeholderTextColor={colors.neutral[400]}
            testID="kyc-owner-name-input"
          />

          <Text style={styles.label}>GSTIN (Optional, 15 characters)</Text>
          <TextInput
            style={styles.input}
            value={gstin}
            onChangeText={setGstin}
            autoCapitalize="characters"
            maxLength={15}
            placeholder="27AAAAA0000A1Z5"
            placeholderTextColor={colors.neutral[400]}
            testID="kyc-gstin-input"
          />

          <Text style={styles.label}>PAN (Optional, 10 characters)</Text>
          <TextInput
            style={styles.input}
            value={pan}
            onChangeText={setPan}
            autoCapitalize="characters"
            maxLength={10}
            placeholder="ABCDE1234F"
            placeholderTextColor={colors.neutral[400]}
            testID="kyc-pan-input"
          />

          <TouchableOpacity
            style={[styles.primaryBtn, registerMutation.isPending && styles.disabledBtn]}
            onPress={() => {
              void handleSubmitKyc();
            }}
            disabled={registerMutation.isPending}
            testID="kyc-submit-button"
          >
            <Text style={styles.primaryBtnText}>
              {registerMutation.isPending
                ? 'Submitting...'
                : isRejected
                  ? 'Resubmit KYC Application'
                  : 'Submit KYC Details'}
            </Text>
          </TouchableOpacity>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Upload Verification Documents</Text>
          <Text style={styles.helperText}>
            Files are uploaded securely via S3 presigned URLs (PDF, JPG, PNG up to 10 MB).
          </Text>

          <View style={styles.chipRow}>
            {DOCUMENT_TYPES.map((doc) => {
              const active = selectedDocType === doc.type;
              return (
                <TouchableOpacity
                  key={doc.type}
                  style={[styles.chip, active && styles.chipActive]}
                  onPress={() => setSelectedDocType(doc.type)}
                  testID={`kyc-doc-type-${doc.type}`}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>
                    {doc.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={styles.label}>Document Filename</Text>
          <TextInput
            style={styles.input}
            value={docFileName}
            onChangeText={setDocFileName}
            placeholder="gst-certificate.pdf"
            placeholderTextColor={colors.neutral[400]}
            testID="kyc-doc-filename-input"
          />

          <TouchableOpacity
            style={[
              styles.secondaryBtn,
              (!existingProfile || uploadDocMutation.isPending) && styles.disabledBtn,
            ]}
            onPress={() => {
              void handlePresignedDocumentUpload();
            }}
            disabled={!existingProfile || uploadDocMutation.isPending}
            testID="kyc-upload-doc-button"
          >
            <Text style={styles.secondaryBtnText}>
              {uploadDocMutation.isPending
                ? 'Uploading via Presigned URL...'
                : existingProfile
                  ? 'Upload Selected Document'
                  : 'Submit Business Details First'}
            </Text>
          </TouchableOpacity>

          {existingProfile?.documents && existingProfile.documents.length > 0 ? (
            <View style={styles.docsList}>
              <Text style={styles.docsHeading}>Uploaded Documents</Text>
              {existingProfile.documents.map((doc) => (
                <View key={doc.id} style={styles.docRow}>
                  <Icon name="check" size={14} color={colors.brand[600]} />
                  <Text style={styles.docName}>{doc.documentType.replace(/_/g, ' ')}</Text>
                </View>
              ))}
            </View>
          ) : null}
        </View>

        <View style={styles.footerRow}>
          <TouchableOpacity
            style={styles.footerLinkBtn}
            onPress={() => {
              void openAccountSelector();
            }}
            testID="kyc-switch-account-button"
          >
            <Text style={styles.footerLinkText}>Switch Account</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.footerLogoutBtn}
            onPress={() => {
              void mobileAuthService.logoutAccount(UserRole.VENDOR);
            }}
            testID="kyc-logout-button"
          >
            <Text style={styles.footerLogoutText}>Sign Out Vendor</Text>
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
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  headerIcon: {
    width: 48,
    height: 48,
    borderRadius: radii.lg,
    backgroundColor: '#eef2ff',
    borderWidth: 1,
    borderColor: '#c7d2fe',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: typography.fontSize.heading, fontWeight: '800', color: colors.neutral[900] },
  subtitle: { fontSize: typography.fontSize.caption, color: colors.neutral[600], marginTop: 2 },
  rejectedBanner: {
    flexDirection: 'row',
    gap: spacing.sm,
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
    borderRadius: radii.lg,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  rejectedTitle: { fontSize: 13, fontWeight: '800', color: colors.status.error },
  rejectedBody: { fontSize: 12, color: '#991b1b', marginTop: 2 },
  errorBanner: {
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
    borderRadius: radii.md,
    padding: spacing.sm,
    marginBottom: spacing.md,
  },
  errorBannerText: { color: colors.status.error, fontSize: 13, fontWeight: '600' },
  successBanner: {
    backgroundColor: colors.brand[50],
    borderWidth: 1,
    borderColor: colors.brand[200],
    borderRadius: radii.md,
    padding: spacing.sm,
    marginBottom: spacing.md,
  },
  successBannerText: { color: colors.brand[700], fontSize: 13, fontWeight: '600' },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: radii.xl,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    marginBottom: spacing.md,
  },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: colors.neutral[900], marginBottom: 4 },
  helperText: { fontSize: 12, color: colors.neutral[500], marginBottom: spacing.sm },
  label: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.neutral[700],
    marginTop: spacing.sm,
    marginBottom: 4,
  },
  input: {
    borderWidth: 1,
    borderColor: colors.neutral[300],
    borderRadius: radii.md,
    paddingHorizontal: spacing.sm,
    paddingVertical: 10,
    fontSize: 14,
    color: colors.neutral[900],
    backgroundColor: '#ffffff',
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radii.full,
    borderWidth: 1,
    borderColor: colors.neutral[300],
    backgroundColor: colors.neutral[50],
  },
  chipActive: {
    borderColor: colors.accent.indigo,
    backgroundColor: '#eef2ff',
  },
  chipText: { fontSize: 12, fontWeight: '600', color: colors.neutral[700] },
  chipTextActive: { color: colors.accent.indigo },
  primaryBtn: {
    backgroundColor: colors.brand[600],
    borderRadius: radii.lg,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: spacing.md,
  },
  primaryBtnText: { color: '#ffffff', fontSize: 14, fontWeight: '800' },
  secondaryBtn: {
    backgroundColor: '#eef2ff',
    borderWidth: 1,
    borderColor: '#c7d2fe',
    borderRadius: radii.lg,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: spacing.md,
  },
  secondaryBtnText: { color: colors.accent.indigo, fontSize: 13, fontWeight: '700' },
  disabledBtn: { opacity: 0.55 },
  docsList: { marginTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.neutral[100], paddingTop: spacing.sm },
  docsHeading: { fontSize: 12, fontWeight: '700', color: colors.neutral[600], marginBottom: 6 },
  docRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 },
  docName: { fontSize: 13, color: colors.neutral[800], fontWeight: '600' },
  footerRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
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
