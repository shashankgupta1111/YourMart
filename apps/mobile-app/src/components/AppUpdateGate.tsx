import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AppState,
  AppStateStatus,
  Linking,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { colors, radii, spacing, theme } from '../theme';
import { Icon } from './Icon';
import {
  checkMobileAppUpdate,
  CURRENT_APP_VERSION,
  dismissSoftUpdateVersion,
  getDismissedSoftUpdateVersion,
  MobileUpdateCheckResponse,
} from '../services/appVersionService';

export interface AppUpdateGateProps {
  currentVersion?: string;
}

const MIN_CHECK_INTERVAL_MS = 5 * 60_000; // Avoid redundant API calls on rapid app switches

export function AppUpdateGate({
  currentVersion = CURRENT_APP_VERSION,
}: AppUpdateGateProps) {
  const [updateInfo, setUpdateInfo] = useState<MobileUpdateCheckResponse | null>(null);
  const [visible, setVisible] = useState(false);
  const lastCheckAtRef = useRef<number>(0);
  const isMountedRef = useRef(true);

  const runCheck = useCallback(
    async (force = false) => {
      const now = Date.now();
      if (!force && now - lastCheckAtRef.current < MIN_CHECK_INTERVAL_MS) {
        return;
      }
      lastCheckAtRef.current = now;

      const result = await checkMobileAppUpdate(currentVersion);
      if (!isMountedRef.current) {
        return;
      }

      if (!result || result.updateType === 'NONE') {
        setVisible(false);
        setUpdateInfo(null);
        return;
      }

      if (result.updateType === 'SOFT') {
        const dismissedVersion = await getDismissedSoftUpdateVersion();
        if (!isMountedRef.current) {
          return;
        }
        if (dismissedVersion === result.latestVersion) {
          setVisible(false);
          return;
        }
      }

      setUpdateInfo(result);
      setVisible(true);
    },
    [currentVersion],
  );

  useEffect(() => {
    isMountedRef.current = true;
    void runCheck(true);

    const subscription = AppState.addEventListener(
      'change',
      (nextState: AppStateStatus) => {
        if (nextState === 'active') {
          void runCheck(false);
        }
      },
    );

    return () => {
      isMountedRef.current = false;
      subscription.remove();
    };
  }, [runCheck]);

  if (!visible || !updateInfo || updateInfo.updateType === 'NONE') {
    return null;
  }

  const isForce = updateInfo.updateType === 'FORCE';

  const handleOpenStore = async () => {
    if (!updateInfo.storeUrl || !/^https:\/\//i.test(updateInfo.storeUrl.trim())) {
      return;
    }
    try {
      const safeUrl = updateInfo.storeUrl.trim();
      const supported = await Linking.canOpenURL(safeUrl);
      if (supported) {
        await Linking.openURL(safeUrl);
      }
    } catch {
      // Ignore linking failures on simulators without store apps installed
    }
  };

  const handleDismissSoft = async () => {
    if (isForce) {
      return;
    }
    await dismissSoftUpdateVersion(updateInfo.latestVersion);
    setVisible(false);
  };

  return (
    <Modal
      visible={visible}
      transparent
      hardwareAccelerated
      animationType="fade"
      statusBarTranslucent
      onRequestClose={() => {
        if (!isForce) {
          void handleDismissSoft();
        }
      }}
      testID={isForce ? 'force-update-modal' : 'soft-update-modal'}
    >
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View
            style={[
              styles.iconCircle,
              isForce ? styles.iconCircleForce : styles.iconCircleSoft,
            ]}
          >
            <Icon
              name={isForce ? 'alert' : 'zap'}
              size={30}
              color={isForce ? colors.status.error : colors.brand[700]}
            />
          </View>

          <View
            style={[
              styles.badge,
              isForce ? styles.badgeForce : styles.badgeSoft,
            ]}
          >
            <Text
              style={[
                styles.badgeText,
                isForce ? styles.badgeTextForce : styles.badgeTextSoft,
              ]}
            >
              {isForce ? 'REQUIRED UPDATE' : 'NEW UPDATE AVAILABLE'}
            </Text>
          </View>

          <Text style={styles.title} testID="app-update-title">
            {updateInfo.title}
          </Text>

          <Text style={styles.message} testID="app-update-message">
            {updateInfo.message}
          </Text>

          <View style={styles.versionRow}>
            <View style={styles.versionPill}>
              <Text style={styles.versionLabel}>Current</Text>
              <Text style={styles.versionValue}>v{updateInfo.currentVersion}</Text>
            </View>
            <Icon name="arrow-right" size={14} color={colors.neutral[400]} />
            <View style={[styles.versionPill, styles.versionPillTarget]}>
              <Text style={styles.versionLabel}>
                {isForce ? 'Minimum' : 'Latest'}
              </Text>
              <Text style={[styles.versionValue, styles.versionValueTarget]}>
                v{isForce ? updateInfo.minSupportedVersion : updateInfo.latestVersion}
              </Text>
            </View>
          </View>

          <TouchableOpacity
            style={[
              styles.primaryBtn,
              isForce ? styles.primaryBtnForce : styles.primaryBtnSoft,
            ]}
            onPress={() => void handleOpenStore()}
            activeOpacity={0.9}
            testID="app-update-now-button"
          >
            <Text style={styles.primaryBtnText}>Update Now</Text>
            <Icon name="arrow-right" size={15} color="#ffffff" />
          </TouchableOpacity>

          {!isForce ? (
            <TouchableOpacity
              style={styles.laterBtn}
              onPress={() => void handleDismissSoft()}
              activeOpacity={0.8}
              testID="app-update-later-button"
            >
              <Text style={styles.laterBtnText}>Maybe Later</Text>
            </TouchableOpacity>
          ) : (
            <Text style={styles.forceFootnote}>
              Please update to continue shopping on YourMart.
            </Text>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: '#ffffff',
    borderRadius: 24,
    padding: spacing.lg,
    alignItems: 'center',
    ...theme.shadow.elevated,
  },
  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  iconCircleForce: {
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
  },
  iconCircleSoft: {
    backgroundColor: colors.brand[50],
    borderWidth: 1,
    borderColor: colors.brand[200],
  },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.full,
    marginBottom: spacing.sm,
  },
  badgeForce: {
    backgroundColor: '#fef2f2',
  },
  badgeSoft: {
    backgroundColor: '#fffbeb',
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  badgeTextForce: {
    color: colors.status.error,
  },
  badgeTextSoft: {
    color: colors.accent.amberDark,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    color: colors.neutral[900],
    textAlign: 'center',
    marginBottom: 8,
  },
  message: {
    fontSize: 14,
    color: colors.neutral[600],
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: spacing.md,
  },
  versionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    marginBottom: spacing.lg,
  },
  versionPill: {
    backgroundColor: colors.neutral[100],
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
    alignItems: 'center',
  },
  versionPillTarget: {
    backgroundColor: colors.brand[50],
    borderWidth: 1,
    borderColor: colors.brand[200],
  },
  versionLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.neutral[500],
    textTransform: 'uppercase',
  },
  versionValue: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.neutral[800],
    marginTop: 1,
  },
  versionValueTarget: {
    color: colors.brand[700],
  },
  primaryBtn: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: 14,
  },
  primaryBtnForce: {
    backgroundColor: colors.status.error,
  },
  primaryBtnSoft: {
    backgroundColor: colors.brand[600],
  },
  primaryBtnText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '800',
  },
  laterBtn: {
    width: '100%',
    paddingVertical: 12,
    marginTop: spacing.xs,
    alignItems: 'center',
  },
  laterBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.neutral[500],
  },
  forceFootnote: {
    fontSize: 12,
    color: colors.neutral[400],
    textAlign: 'center',
    marginTop: spacing.sm,
  },
});
