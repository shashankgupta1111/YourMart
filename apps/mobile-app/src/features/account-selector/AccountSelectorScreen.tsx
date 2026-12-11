import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
} from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MobileAccountType, UserRole } from '@yourmart/shared-types';
import { Icon } from '../../components/Icon';
import { WORKSPACE_META, colors, radii, spacing, theme, typography } from '../../theme';
import { AccountSelectorStackParamList } from '../../navigation/types';
import { useSessionRegistryStore } from '../../stores/sessionRegistryStore';
import { mobileAuthService } from '../../services/authService';

type Props = NativeStackScreenProps<AccountSelectorStackParamList, 'AccountSelector'>;

const ORDERED_WORKSPACES: readonly MobileAccountType[] = [
  UserRole.CUSTOMER,
  UserRole.VENDOR,
  UserRole.DELIVERY_PARTNER,
];

export function AccountSelectorScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const sessions = useSessionRegistryStore((state) => state.sessions);
  const switchWorkspace = useSessionRegistryStore((state) => state.switchWorkspace);
  const [busyRole, setBusyRole] = useState<MobileAccountType | null>(null);

  const handleSelectWorkspace = async (accountType: MobileAccountType) => {
    const existing = sessions[accountType] ?? null;
    if (existing) {
      setBusyRole(accountType);
      try {
        const switched = await switchWorkspace(accountType);
        if (switched) {
          return;
        }
      } finally {
        setBusyRole(null);
      }
    }

    navigation.navigate('Auth', {
      screen: 'PhoneEntry',
      params: { accountType },
    });
  };

  const handleSignOutSlot = async (accountType: MobileAccountType) => {
    setBusyRole(accountType);
    try {
      await mobileAuthService.logoutAccount(accountType);
    } finally {
      setBusyRole(null);
    }
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[
        styles.content,
        {
          paddingTop: Math.max(insets.top + spacing.md, spacing.xl),
          paddingBottom: Math.max(insets.bottom + spacing.lg, spacing.xl),
        },
      ]}
    >
      <View style={styles.header}>
        <View style={styles.logoPill}>
          <Icon name="cart" size={20} color="#ffffff" />
          <Text style={styles.logoText}>YourMart</Text>
        </View>
        <Text style={styles.title}>Choose Your Workspace</Text>
        <Text style={styles.subtitle}>
          Customer, Vendor, and Delivery sessions stay strictly isolated — even with
          the same phone number.
        </Text>
      </View>

      <View style={styles.cards}>
        {ORDERED_WORKSPACES.map((accountType) => {
          const meta = WORKSPACE_META[accountType];
          const session = sessions[accountType] ?? null;
          const isBusy = busyRole === accountType;

          return (
            <View
              key={accountType}
              style={[styles.card, theme.shadow.card]}
              testID={`workspace-card-${accountType}`}
            >
              <TouchableOpacity
                onPress={() => {
                  void handleSelectWorkspace(accountType);
                }}
                disabled={isBusy}
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityLabel={`Continue as ${meta.title}`}
              >
                <View style={styles.cardTopRow}>
                  <View
                    style={[
                      styles.iconContainer,
                      {
                        backgroundColor: meta.accentBg,
                        borderColor: meta.accentBorder,
                      },
                    ]}
                  >
                    <Icon name={meta.iconName} size={24} color={meta.accentColor} />
                  </View>

                  <View style={styles.cardBody}>
                    <View style={styles.titleRow}>
                      <Text style={styles.cardTitle}>{meta.title}</Text>
                      {session ? (
                        <View
                          style={styles.signedInBadge}
                          testID={`signed-in-badge-${accountType}`}
                        >
                          <Icon name="check" size={12} color={colors.brand[700]} />
                          <Text style={styles.signedInText}>
                            Signed in • {session.user.phone}
                          </Text>
                        </View>
                      ) : (
                        <View style={styles.roleBadge}>
                          <Text style={styles.roleBadgeText}>{meta.badgeLabel}</Text>
                        </View>
                      )}
                    </View>
                    <Text style={styles.cardSubtitle}>{meta.subtitle}</Text>
                  </View>

                  <Icon name="arrow-right" size={18} color={colors.neutral[400]} />
                </View>
              </TouchableOpacity>

              {session ? (
                <View style={styles.slotActions}>
                  <TouchableOpacity
                    style={[
                      styles.slotPrimaryBtn,
                      { backgroundColor: meta.accentColor },
                    ]}
                    onPress={() => {
                      void handleSelectWorkspace(accountType);
                    }}
                    disabled={isBusy}
                    testID={`open-workspace-${accountType}`}
                  >
                    <Text style={styles.slotPrimaryText}>Open Workspace</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.slotSignOutBtn}
                    onPress={() => {
                      void handleSignOutSlot(accountType);
                    }}
                    disabled={isBusy}
                    testID={`logout-slot-${accountType}`}
                  >
                    <Text style={styles.slotSignOutText}>Sign Out</Text>
                  </TouchableOpacity>
                </View>
              ) : null}
            </View>
          );
        })}
      </View>

      <View style={styles.securityNote}>
        <Icon name="shield" size={16} color={colors.brand[700]} />
        <Text style={styles.securityText}>
          Independent JWT tokens & isolated data caches per account type
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.neutral[50],
  },
  content: {
    paddingHorizontal: spacing.lg,
    gap: spacing.lg,
  },
  header: {
    gap: spacing.sm,
  },
  logoPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.brand[700],
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: radii.full,
  },
  logoText: {
    color: '#ffffff',
    fontSize: typography.fontSize.body,
    fontWeight: '800',
  },
  title: {
    fontSize: typography.fontSize.title,
    fontWeight: '800',
    color: colors.neutral[900],
    marginTop: spacing.xs,
  },
  subtitle: {
    fontSize: typography.fontSize.body,
    color: colors.neutral[600],
    lineHeight: 20,
  },
  cards: {
    gap: spacing.md,
  },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: radii.xl,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    gap: spacing.md,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  iconContainer: {
    width: 52,
    height: 52,
    borderRadius: radii.lg,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardBody: {
    flex: 1,
    gap: 4,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  cardTitle: {
    fontSize: typography.fontSize.subheading,
    fontWeight: '700',
    color: colors.neutral[900],
  },
  roleBadge: {
    backgroundColor: colors.neutral[100],
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radii.full,
  },
  roleBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.neutral[600],
  },
  signedInBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.brand[50],
    borderWidth: 1,
    borderColor: colors.brand[200],
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radii.full,
  },
  signedInText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.brand[700],
  },
  cardSubtitle: {
    fontSize: typography.fontSize.caption,
    color: colors.neutral[500],
    lineHeight: 17,
  },
  slotActions: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingTop: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.neutral[100],
  },
  slotPrimaryBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: radii.md,
    alignItems: 'center',
  },
  slotPrimaryText: {
    color: '#ffffff',
    fontSize: typography.fontSize.caption,
    fontWeight: '700',
  },
  slotSignOutBtn: {
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: '#fecaca',
    backgroundColor: '#fef2f2',
    alignItems: 'center',
  },
  slotSignOutText: {
    color: colors.status.error,
    fontSize: typography.fontSize.caption,
    fontWeight: '700',
  },
  securityNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.brand[50],
    borderWidth: 1,
    borderColor: colors.brand[200],
    padding: spacing.md,
    borderRadius: radii.lg,
  },
  securityText: {
    flex: 1,
    fontSize: typography.fontSize.caption,
    color: colors.brand[800],
    fontWeight: '600',
  },
});
