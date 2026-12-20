import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { IncomingRingAlertData } from '../services/orderRingtone';
import { colors, radii, spacing, typography } from '../theme';
import { Icon } from './Icon';

export interface IncomingOrderRingModalProps {
  alert: IncomingRingAlertData | null;
  onAcknowledge: () => void;
  onSilence: () => void;
}

export function IncomingOrderRingModal({
  alert,
  onAcknowledge,
  onSilence,
}: IncomingOrderRingModalProps) {
  const pulseAnim = useRef(new Animated.Value(0)).current;
  const bellShakeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!alert) {
      return undefined;
    }

    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 900,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 0,
          duration: 150,
          useNativeDriver: true,
        }),
      ]),
    );

    const shakeLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(bellShakeAnim, {
          toValue: 1,
          duration: 110,
          useNativeDriver: true,
        }),
        Animated.timing(bellShakeAnim, {
          toValue: -1,
          duration: 110,
          useNativeDriver: true,
        }),
        Animated.timing(bellShakeAnim, {
          toValue: 1,
          duration: 110,
          useNativeDriver: true,
        }),
        Animated.timing(bellShakeAnim, {
          toValue: 0,
          duration: 500,
          useNativeDriver: true,
        }),
      ]),
    );

    pulseLoop.start();
    shakeLoop.start();

    return () => {
      pulseLoop.stop();
      shakeLoop.stop();
      pulseAnim.setValue(0);
      bellShakeAnim.setValue(0);
    };
  }, [alert, bellShakeAnim, pulseAnim]);

  if (!alert) {
    return null;
  }

  const isVendor = alert.kind === 'VENDOR_NEW_ORDER';
  const accentColor = isVendor ? colors.brand[600] : colors.status.success;
  const softAccentBg = isVendor ? colors.brand[50] : '#edfbf5';
  const iconName = isVendor ? 'bell' : 'bike';
  const badgeText = isVendor ? 'NEW STORE ORDER' : 'INCOMING DELIVERY';
  const ctaLabel = isVendor ? 'Stop Ring & View Order' : 'Stop Ring & View Delivery';

  const ringScale = pulseAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.75],
  });
  const ringOpacity = pulseAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.55, 0],
  });
  const bellRotate = bellShakeAnim.interpolate({
    inputRange: [-1, 1],
    outputRange: ['-14deg', '14deg'],
  });

  return (
    <Modal
      visible={Boolean(alert)}
      transparent
      animationType="fade"
      onRequestClose={onSilence}
      statusBarTranslucent
    >
      <View style={styles.backdrop} testID="incoming-order-ring-modal">
        <View style={styles.card}>
          <View style={[styles.eyebrowPill, { backgroundColor: softAccentBg }]}>
            <Text style={[styles.eyebrowText, { color: accentColor }]}>{badgeText}</Text>
          </View>

          <View style={styles.ringVisualWrap}>
            <Animated.View
              style={[
                styles.pulseWave,
                {
                  backgroundColor: accentColor,
                  opacity: ringOpacity,
                  transform: [{ scale: ringScale }],
                },
              ]}
            />
            <Animated.View
              style={[
                styles.iconCircle,
                {
                  backgroundColor: accentColor,
                  transform: [{ rotate: bellRotate }],
                },
              ]}
            >
              <Icon name={iconName} size={34} color="#ffffff" />
            </Animated.View>
          </View>

          <Text style={styles.title}>{alert.title}</Text>
          <Text style={styles.subtitle}>{alert.subtitle}</Text>

          {alert.orderNumber || alert.amountLabel ? (
            <View style={styles.metaRow}>
              {alert.orderNumber ? (
                <View style={styles.metaChip}>
                  <Text style={styles.metaChipLabel}>ORDER</Text>
                  <Text style={styles.metaChipValue}>{alert.orderNumber}</Text>
                </View>
              ) : null}
              {alert.amountLabel ? (
                <View style={styles.metaChip}>
                  <Text style={styles.metaChipLabel}>{isVendor ? 'ORDER TOTAL' : 'PAYOUT'}</Text>
                  <Text style={[styles.metaChipValue, { color: accentColor }]}>
                    {alert.amountLabel}
                  </Text>
                </View>
              ) : null}
            </View>
          ) : null}

          <TouchableOpacity
            style={[styles.primaryBtn, { backgroundColor: accentColor }]}
            activeOpacity={0.9}
            onPress={onAcknowledge}
            testID="incoming-ring-acknowledge-button"
          >
            <Text style={styles.primaryBtnText}>{ctaLabel}</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.silenceBtn}
            activeOpacity={0.8}
            onPress={onSilence}
            testID="incoming-ring-silence-button"
          >
            <Text style={styles.silenceBtnText}>Silence Ring</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(23, 26, 41, 0.78)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: '#ffffff',
    borderRadius: 26,
    padding: spacing.lg,
    alignItems: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.3,
    shadowRadius: 24,
    elevation: 18,
  },
  eyebrowPill: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: radii.full,
    marginBottom: spacing.lg,
  },
  eyebrowText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.9,
  },
  ringVisualWrap: {
    width: 110,
    height: 110,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  pulseWave: {
    position: 'absolute',
    width: 78,
    height: 78,
    borderRadius: 39,
  },
  iconCircle: {
    width: 78,
    height: 78,
    borderRadius: 39,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 4,
    borderColor: '#ffffff',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 8,
  },
  title: {
    fontSize: typography.fontSize.title - 2,
    fontWeight: '900',
    color: colors.neutral[900],
    textAlign: 'center',
  },
  subtitle: {
    fontSize: typography.fontSize.body,
    color: colors.neutral[600],
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 20,
  },
  metaRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.md,
    width: '100%',
  },
  metaChip: {
    flex: 1,
    backgroundColor: colors.neutral[50],
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    paddingVertical: 10,
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  metaChipLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
    color: colors.neutral[500],
  },
  metaChipValue: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.neutral[900],
    marginTop: 2,
  },
  primaryBtn: {
    width: '100%',
    minHeight: 52,
    borderRadius: radii.lg,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.lg,
    paddingHorizontal: spacing.md,
  },
  primaryBtnText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  silenceBtn: {
    width: '100%',
    minHeight: 46,
    borderRadius: radii.lg,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.sm,
    backgroundColor: colors.neutral[100],
  },
  silenceBtnText: {
    color: colors.neutral[700],
    fontSize: 14,
    fontWeight: '700',
  },
});
