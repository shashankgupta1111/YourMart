import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  ScrollView,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { UserRole } from '@yourmart/shared-types';
import { sendOtpSchema } from '@yourmart/validation';
import { normalizePhoneNumber } from '@yourmart/shared-utils';
import { Icon } from '../../components/Icon';
import { WORKSPACE_META, colors, radii, spacing, typography } from '../../theme';
import { AuthStackParamList } from '../../navigation/types';
import { extractApiErrorMessage, mobileAuthService } from '../../services/authService';

type Props = NativeStackScreenProps<AuthStackParamList, 'PhoneEntry'>;

export function PhoneEntryScreen({ navigation, route }: Props) {
  const accountType = route.params?.accountType ?? UserRole.CUSTOMER;
  const meta = WORKSPACE_META[accountType];

  const [phoneInput, setPhoneInput] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSendOtp = async () => {
    const normalized = normalizePhoneNumber(phoneInput.trim());
    const validation = sendOtpSchema.safeParse({
      phone: normalized,
      accountType,
    });

    if (!validation.success) {
      const firstIssue = validation.error.issues[0];
      setErrorMessage(
        firstIssue?.message ?? 'Please enter a valid 10-digit Indian mobile number',
      );
      return;
    }

    setErrorMessage(null);
    setSubmitting(true);

    try {
      const result = await mobileAuthService.sendOtp({
        phone: validation.data.phone,
        accountType,
      });
      navigation.navigate('OtpVerify', {
        accountType,
        phone: validation.data.phone,
        cooldownSeconds: result.cooldownSeconds,
        devOtp: result.devOtp,
      });
    } catch (error: unknown) {
      setErrorMessage(
        extractApiErrorMessage(error, 'Unable to send OTP. Please try again.'),
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <View
          style={[
            styles.roleBanner,
            { backgroundColor: meta.accentBg, borderColor: meta.accentBorder },
          ]}
        >
          <Icon name={meta.iconName} size={20} color={meta.accentColor} />
          <View style={styles.roleBannerText}>
            <Text style={[styles.roleTitle, { color: meta.accentColor }]}>
              Sign in as {meta.title}
            </Text>
            <Text style={styles.roleSubtitle}>
              Scoped exclusively to your {accountType} workspace
            </Text>
          </View>
        </View>

        <Text style={styles.heading}>Enter mobile number</Text>
        <Text style={styles.helper}>
          We will send a 6-digit one-time verification code via SMS.
        </Text>

        <View style={styles.inputRow}>
          <View style={styles.countryPrefix}>
            <Text style={styles.prefixText}>+91</Text>
          </View>
          <TextInput
            style={styles.input}
            value={phoneInput}
            onChangeText={(value) => {
              setPhoneInput(value);
              if (errorMessage) {
                setErrorMessage(null);
              }
            }}
            placeholder="9876543210"
            placeholderTextColor={colors.neutral[400]}
            keyboardType="phone-pad"
            maxLength={13}
            autoFocus
            editable={!submitting}
            testID="phone-input"
          />
        </View>

        {errorMessage ? (
          <View style={styles.errorBox} testID="phone-error">
            <Icon name="alert" size={16} color={colors.status.error} />
            <Text style={styles.errorText}>{errorMessage}</Text>
          </View>
        ) : null}

        <TouchableOpacity
          style={[styles.submitButton, submitting && styles.submitDisabled]}
          onPress={() => {
            void handleSendOtp();
          }}
          disabled={submitting}
          activeOpacity={0.85}
          testID="send-otp-button"
        >
          {submitting ? (
            <ActivityIndicator color="#ffffff" />
          ) : (
            <Text style={styles.submitText}>Send OTP</Text>
          )}
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  content: {
    flexGrow: 1,
    padding: spacing.lg,
    gap: spacing.md,
  },
  roleBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radii.lg,
    borderWidth: 1,
  },
  roleBannerText: {
    flex: 1,
    gap: 2,
  },
  roleTitle: {
    fontSize: typography.fontSize.subheading,
    fontWeight: '700',
  },
  roleSubtitle: {
    fontSize: typography.fontSize.caption,
    color: colors.neutral[600],
  },
  heading: {
    fontSize: typography.fontSize.title,
    fontWeight: '800',
    color: colors.neutral[900],
    marginTop: spacing.sm,
  },
  helper: {
    fontSize: typography.fontSize.body,
    color: colors.neutral[600],
    lineHeight: 20,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  countryPrefix: {
    paddingHorizontal: spacing.md,
    paddingVertical: 14,
    backgroundColor: colors.neutral[100],
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.neutral[200],
  },
  prefixText: {
    fontSize: typography.fontSize.subheading,
    fontWeight: '700',
    color: colors.neutral[800],
  },
  input: {
    flex: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: 14,
    fontSize: typography.fontSize.subheading,
    fontWeight: '600',
    color: colors.neutral[900],
    backgroundColor: colors.neutral[50],
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.neutral[300],
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
    borderRadius: radii.md,
    padding: spacing.sm,
  },
  errorText: {
    flex: 1,
    fontSize: typography.fontSize.caption,
    color: colors.status.error,
    fontWeight: '600',
  },
  submitButton: {
    marginTop: spacing.sm,
    backgroundColor: colors.brand[600],
    paddingVertical: 15,
    borderRadius: radii.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitDisabled: {
    opacity: 0.7,
  },
  submitText: {
    color: '#ffffff',
    fontSize: typography.fontSize.subheading,
    fontWeight: '700',
  },
});
