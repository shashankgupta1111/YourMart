import React, { useEffect, useState } from 'react';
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
import { verifyOtpSchema } from '@yourmart/validation';
import { OTP_RESEND_COOLDOWN_SECONDS } from '@yourmart/shared-constants';
import { Icon } from '../../components/Icon';
import { WORKSPACE_META, colors, radii, spacing, typography } from '../../theme';
import { AuthStackParamList } from '../../navigation/types';
import { extractApiErrorMessage, mobileAuthService } from '../../services/authService';

type Props = NativeStackScreenProps<AuthStackParamList, 'OtpVerify'>;

export function OtpVerifyScreen({ route }: Props) {
  const { accountType, phone, cooldownSeconds, devOtp } = route.params;
  const meta = WORKSPACE_META[accountType];

  const [otp, setOtp] = useState('');
  const [activeDevOtp, setActiveDevOtp] = useState<string | undefined>(devOtp);
  const [secondsRemaining, setSecondsRemaining] = useState<number>(
    cooldownSeconds ?? OTP_RESEND_COOLDOWN_SECONDS,
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);

  useEffect(() => {
    if (secondsRemaining <= 0) {
      return;
    }

    const timer = setInterval(() => {
      setSecondsRemaining((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);

    return () => clearInterval(timer);
  }, [secondsRemaining]);

  const handleVerify = async () => {
    const cleanedOtp = otp.replace(/\D/g, '');
    const validation = verifyOtpSchema.safeParse({
      phone,
      otp: cleanedOtp,
      accountType,
    });

    if (!validation.success) {
      const firstIssue = validation.error.issues[0];
      setErrorMessage(firstIssue?.message ?? 'OTP must be exactly 6 digits');
      return;
    }

    setErrorMessage(null);
    setVerifying(true);

    try {
      await mobileAuthService.verifyOtpAndSignIn({
        phone: validation.data.phone,
        otp: validation.data.otp,
        accountType,
      });
    } catch (error: unknown) {
      setErrorMessage(
        extractApiErrorMessage(error, 'Invalid or expired OTP. Please try again.'),
      );
    } finally {
      setVerifying(false);
    }
  };

  const handleResend = async () => {
    if (secondsRemaining > 0 || resending) {
      return;
    }

    setErrorMessage(null);
    setResending(true);

    try {
      const result = await mobileAuthService.sendOtp({ phone, accountType });
      setSecondsRemaining(result.cooldownSeconds ?? OTP_RESEND_COOLDOWN_SECONDS);
      setActiveDevOtp(result.devOtp);
    } catch (error: unknown) {
      setErrorMessage(
        extractApiErrorMessage(error, 'Could not resend OTP right now.'),
      );
    } finally {
      setResending(false);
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
            styles.rolePill,
            { backgroundColor: meta.accentBg, borderColor: meta.accentBorder },
          ]}
        >
          <Icon name={meta.iconName} size={16} color={meta.accentColor} />
          <Text style={[styles.roleText, { color: meta.accentColor }]}>
            {meta.title} Verification
          </Text>
        </View>

        <Text style={styles.heading}>Verify OTP</Text>
        <Text style={styles.helper}>
          Enter the 6-digit verification code sent to +91 {phone}
        </Text>

        {activeDevOtp ? (
          <View style={styles.devOtpBanner} testID="dev-otp-banner">
            <Text style={styles.devOtpText}>Dev OTP: {activeDevOtp}</Text>
          </View>
        ) : null}

        <TextInput
          style={styles.otpInput}
          value={otp}
          onChangeText={(value) => {
            setOtp(value.replace(/\D/g, '').slice(0, 6));
            if (errorMessage) {
              setErrorMessage(null);
            }
          }}
          placeholder="••••••"
          placeholderTextColor={colors.neutral[300]}
          keyboardType="number-pad"
          maxLength={6}
          autoFocus
          editable={!verifying}
          testID="otp-input"
        />

        {errorMessage ? (
          <View style={styles.errorBox} testID="otp-error">
            <Icon name="alert" size={16} color={colors.status.error} />
            <Text style={styles.errorText}>{errorMessage}</Text>
          </View>
        ) : null}

        <TouchableOpacity
          style={[styles.verifyButton, verifying && styles.buttonDisabled]}
          onPress={() => {
            void handleVerify();
          }}
          disabled={verifying}
          activeOpacity={0.85}
          testID="verify-otp-button"
        >
          {verifying ? (
            <ActivityIndicator color="#ffffff" />
          ) : (
            <Text style={styles.verifyText}>Verify & Enter Workspace</Text>
          )}
        </TouchableOpacity>

        <View style={styles.resendRow}>
          {secondsRemaining > 0 ? (
            <Text style={styles.cooldownText} testID="resend-countdown">
              Resend OTP in {secondsRemaining}s
            </Text>
          ) : (
            <TouchableOpacity
              onPress={() => {
                void handleResend();
              }}
              disabled={resending}
              testID="resend-otp-button"
            >
              <Text style={styles.resendLink}>
                {resending ? 'Sending...' : 'Resend OTP'}
              </Text>
            </TouchableOpacity>
          )}
        </View>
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
  rolePill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radii.full,
    borderWidth: 1,
  },
  roleText: {
    fontSize: typography.fontSize.caption,
    fontWeight: '700',
  },
  heading: {
    fontSize: typography.fontSize.title,
    fontWeight: '800',
    color: colors.neutral[900],
  },
  helper: {
    fontSize: typography.fontSize.body,
    color: colors.neutral[600],
  },
  devOtpBanner: {
    backgroundColor: '#fef3c7',
    borderWidth: 1,
    borderColor: '#fde68a',
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  devOtpText: {
    fontSize: typography.fontSize.caption,
    fontWeight: '700',
    color: '#92400e',
  },
  otpInput: {
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: 12,
    textAlign: 'center',
    color: colors.neutral[900],
    backgroundColor: colors.neutral[50],
    borderWidth: 1,
    borderColor: colors.neutral[300],
    borderRadius: radii.lg,
    paddingVertical: 16,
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
  verifyButton: {
    backgroundColor: colors.brand[600],
    paddingVertical: 15,
    borderRadius: radii.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonDisabled: {
    opacity: 0.7,
  },
  verifyText: {
    color: '#ffffff',
    fontSize: typography.fontSize.subheading,
    fontWeight: '700',
  },
  resendRow: {
    alignItems: 'center',
    paddingTop: spacing.xs,
  },
  cooldownText: {
    fontSize: typography.fontSize.body,
    color: colors.neutral[500],
    fontWeight: '500',
  },
  resendLink: {
    fontSize: typography.fontSize.body,
    color: colors.brand[600],
    fontWeight: '700',
  },
});
