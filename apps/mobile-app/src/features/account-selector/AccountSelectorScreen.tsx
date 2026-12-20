import React, { useState } from 'react';
import {
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MobileAccountType, UserRole } from '@yourmart/shared-types';
import { Icon, ILLUSTRATIONS } from '../../components/Icon';
import { WORKSPACE_META, colors, radii, spacing, theme, typography } from '../../theme';
import { AccountSelectorStackParamList } from '../../navigation/types';
import { useSessionRegistryStore } from '../../stores/sessionRegistryStore';
import { mobileAuthService } from '../../services/authService';

type Props = NativeStackScreenProps<AccountSelectorStackParamList, 'AccountSelector'>;

export function AccountSelectorScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const sessions = useSessionRegistryStore((state) => state.sessions);
  const switchWorkspace = useSessionRegistryStore((state) => state.switchWorkspace);
  const [busyRole, setBusyRole] = useState<MobileAccountType | null>(null);

  const customerMeta = WORKSPACE_META[UserRole.CUSTOMER];
  const customerSession = sessions[UserRole.CUSTOMER] ?? null;
  const customerBusy = busyRole === UserRole.CUSTOMER;

  const partnerRoles: ReadonlyArray<{
    role: MobileAccountType;
    illustration: typeof ILLUSTRATIONS.deliveryScooter;
    shortSubtitle: string;
    openLabel: string;
  }> = [
    {
      role: UserRole.DELIVERY_PARTNER,
      illustration: ILLUSTRATIONS.deliveryScooter,
      shortSubtitle: 'Claim nearby trips & track rider earnings',
      openLabel: 'Open Rider App',
    },
    {
      role: UserRole.VENDOR,
      illustration: ILLUSTRATIONS.shopFront,
      shortSubtitle: 'Sign in with your approved merchant account',
      openLabel: 'Open Merchant App',
    },
  ];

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
        styles.scrollContent,
        {
          paddingBottom: Math.max(insets.bottom + spacing.xl, spacing.xl),
        },
      ]}
      showsVerticalScrollIndicator={false}
    >
      {/* Premium Brand Hero */}
      <View
        style={[
          styles.heroBanner,
          { paddingTop: Math.max(insets.top + spacing.md, spacing.xl) },
        ]}
      >
        <View style={styles.heroTopRow}>
          <View style={styles.logoPill}>
            <Icon name="cart" size={16} color={colors.brand[700]} />
            <Text style={styles.logoText}>YourMart</Text>
          </View>
          <View style={styles.fastBadge}>
            <Icon name="zap" size={13} color={colors.accent.amber} />
            <Text style={styles.fastBadgeText}>15-Min Delivery</Text>
          </View>
        </View>

        <View style={styles.heroBodyRow}>
          <View style={styles.heroCopy}>
            <Text style={styles.title}>Fresh Groceries,{'\n'}Delivered Fast</Text>
            <Text style={styles.subtitle}>
              Shop daily essentials from trusted neighbourhood stores right at your doorstep.
            </Text>
          </View>
          <View style={styles.heroArtCircle}>
            <Image
              source={ILLUSTRATIONS.groceryBag}
              style={styles.heroArtImage}
              resizeMode="contain"
            />
          </View>
        </View>
      </View>

      <View style={styles.body}>
        {/* Primary Featured Customer Card */}
        <View
          style={[styles.primaryCard, theme.shadow.elevated]}
          testID={`workspace-card-${UserRole.CUSTOMER}`}
        >
          <TouchableOpacity
            onPress={() => {
              void handleSelectWorkspace(UserRole.CUSTOMER);
            }}
            disabled={customerBusy}
            activeOpacity={0.9}
            accessibilityRole="button"
            accessibilityLabel={`Continue as ${customerMeta.title}`}
          >
            <View style={styles.primaryCardHeader}>
              <View style={styles.primaryIconBox}>
                <Image
                  source={ILLUSTRATIONS.groceryBag}
                  style={styles.primaryIllus}
                  resizeMode="contain"
                />
              </View>

              <View style={styles.primaryCopy}>
                <View style={styles.titleRow}>
                  <Text style={styles.primaryTitle}>{customerMeta.title}</Text>
                  {customerSession ? (
                    <View
                      style={styles.signedInBadge}
                      testID={`signed-in-badge-${UserRole.CUSTOMER}`}
                    >
                      <Icon name="check" size={11} color={colors.brand[700]} />
                      <Text style={styles.signedInText}>
                        {customerSession.user.phone}
                      </Text>
                    </View>
                  ) : (
                    <View style={styles.recommendedBadge}>
                      <Text style={styles.recommendedBadgeText}>Shopper</Text>
                    </View>
                  )}
                </View>
                <Text style={styles.primarySubtitle}>{customerMeta.subtitle}</Text>
              </View>
            </View>

            <View style={styles.primaryHighlights}>
              <View style={styles.highlightChip}>
                <Icon name="zap" size={12} color={colors.brand[700]} />
                <Text style={styles.highlightText}>15 min delivery</Text>
              </View>
              <View style={styles.highlightChip}>
                <Icon name="store" size={12} color={colors.brand[700]} />
                <Text style={styles.highlightText}>Verified local stores</Text>
              </View>
            </View>

            {!customerSession ? (
              <View style={styles.primaryCtaBtn}>
                <Text style={styles.primaryCtaText}>Start Shopping</Text>
                <Icon name="arrow-right" size={16} color="#ffffff" />
              </View>
            ) : null}
          </TouchableOpacity>

          {customerSession ? (
            <View style={styles.slotActions}>
              <TouchableOpacity
                style={styles.primaryCtaBtnFlex}
                onPress={() => {
                  void handleSelectWorkspace(UserRole.CUSTOMER);
                }}
                disabled={customerBusy}
                testID={`open-workspace-${UserRole.CUSTOMER}`}
              >
                <Text style={styles.primaryCtaText}>Continue Shopping</Text>
                <Icon name="arrow-right" size={15} color="#ffffff" />
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.slotSignOutBtn}
                onPress={() => {
                  void handleSignOutSlot(UserRole.CUSTOMER);
                }}
                disabled={customerBusy}
                testID={`logout-slot-${UserRole.CUSTOMER}`}
              >
                <Text style={styles.slotSignOutText}>Sign Out</Text>
              </TouchableOpacity>
            </View>
          ) : null}
        </View>

        {/* Subtle Secondary Partner Section (Delivery Partner & Vendor Partner) */}
        <View style={styles.secondarySection}>
          <View style={styles.dividerRow}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerLabel}>PARTNER ACCESS</Text>
            <View style={styles.dividerLine} />
          </View>

          {partnerRoles.map(({ role, illustration, shortSubtitle, openLabel }) => {
            const partnerMeta = WORKSPACE_META[role];
            const partnerSession = sessions[role] ?? null;
            const partnerBusy = busyRole === role;

            return (
              <View
                key={role}
                style={styles.secondaryCard}
                testID={`workspace-card-${role}`}
              >
                <TouchableOpacity
                  onPress={() => {
                    void handleSelectWorkspace(role);
                  }}
                  disabled={partnerBusy}
                  activeOpacity={0.8}
                  accessibilityRole="button"
                  accessibilityLabel={`Continue as ${partnerMeta.title}`}
                >
                  <View style={styles.secondaryRow}>
                    <View
                      style={[
                        styles.secondaryIconBox,
                        {
                          backgroundColor: partnerMeta.accentBg,
                          borderColor: partnerMeta.accentBorder,
                        },
                      ]}
                    >
                      <Image
                        source={illustration}
                        style={styles.secondaryIllus}
                        resizeMode="contain"
                      />
                    </View>

                    <View style={styles.secondaryCopy}>
                      <View style={styles.titleRow}>
                        <Text style={styles.secondaryTitle}>
                          {partnerMeta.title}
                        </Text>
                        {partnerSession ? (
                          <View
                            style={styles.signedInBadgeSubtle}
                            testID={`signed-in-badge-${role}`}
                          >
                            <Icon name="check" size={10} color={colors.brand[700]} />
                            <Text style={styles.signedInTextSubtle}>
                              {partnerSession.user.phone}
                            </Text>
                          </View>
                        ) : null}
                      </View>
                      <Text style={styles.secondarySubtitle} numberOfLines={1}>
                        {shortSubtitle}
                      </Text>
                    </View>

                    <Icon name="arrow-right" size={14} color={colors.neutral[400]} />
                  </View>
                </TouchableOpacity>

                {partnerSession ? (
                  <View style={styles.secondarySlotActions}>
                    <TouchableOpacity
                      style={styles.secondaryOpenBtn}
                      onPress={() => {
                        void handleSelectWorkspace(role);
                      }}
                      disabled={partnerBusy}
                      testID={`open-workspace-${role}`}
                    >
                      <Text style={styles.secondaryOpenText}>{openLabel}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.secondarySignOutBtn}
                      onPress={() => {
                        void handleSignOutSlot(role);
                      }}
                      disabled={partnerBusy}
                      testID={`logout-slot-${role}`}
                    >
                      <Text style={styles.secondarySignOutText}>Sign Out</Text>
                    </TouchableOpacity>
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f4f7f6',
  },
  scrollContent: {
    flexGrow: 1,
  },
  heroBanner: {
    backgroundColor: colors.brand[800],
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xl + 16,
    borderBottomLeftRadius: 30,
    borderBottomRightRadius: 30,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  logoPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#ffffff',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: radii.full,
  },
  logoText: {
    color: colors.brand[800],
    fontSize: typography.fontSize.body,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  fastBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255,255,255,0.14)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radii.full,
  },
  fastBadgeText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '700',
  },
  heroBodyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  heroCopy: {
    flex: 1,
    gap: 8,
  },
  title: {
    fontSize: 27,
    fontWeight: '800',
    color: '#ffffff',
    letterSpacing: -0.5,
    lineHeight: 33,
  },
  subtitle: {
    fontSize: 13,
    color: colors.brand[100],
    lineHeight: 19,
  },
  heroArtCircle: {
    width: 78,
    height: 78,
    borderRadius: 26,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroArtImage: {
    width: 56,
    height: 56,
  },
  body: {
    flex: 1,
    paddingHorizontal: spacing.md,
    marginTop: -24,
    justifyContent: 'space-between',
    gap: spacing.xl,
  },
  primaryCard: {
    backgroundColor: '#ffffff',
    borderRadius: 24,
    padding: spacing.lg,
    borderWidth: 1.5,
    borderColor: colors.brand[200],
    gap: spacing.md,
  },
  primaryCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  primaryIconBox: {
    width: 68,
    height: 68,
    borderRadius: 22,
    backgroundColor: colors.brand[50],
    borderWidth: 1,
    borderColor: colors.brand[200],
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryIllus: {
    width: 46,
    height: 46,
  },
  primaryCopy: {
    flex: 1,
    gap: 4,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  primaryTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: colors.neutral[900],
  },
  recommendedBadge: {
    backgroundColor: colors.brand[50],
    borderWidth: 1,
    borderColor: colors.brand[200],
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: radii.full,
  },
  recommendedBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.brand[700],
  },
  signedInBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.brand[50],
    borderWidth: 1,
    borderColor: colors.brand[200],
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radii.full,
  },
  signedInText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.brand[700],
  },
  primarySubtitle: {
    fontSize: 13,
    color: colors.neutral[600],
    lineHeight: 18,
  },
  primaryHighlights: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: spacing.md,
  },
  highlightChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.neutral[50],
    borderWidth: 1,
    borderColor: colors.neutral[200],
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radii.full,
  },
  highlightText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.neutral[700],
  },
  primaryCtaBtn: {
    marginTop: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.brand[600],
    paddingVertical: 15,
    borderRadius: 16,
  },
  primaryCtaBtnFlex: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: colors.brand[600],
    paddingVertical: 13,
    borderRadius: 14,
  },
  primaryCtaText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '800',
  },
  slotActions: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.neutral[100],
  },
  slotSignOutBtn: {
    paddingHorizontal: spacing.md,
    paddingVertical: 13,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#fecaca',
    backgroundColor: '#fef2f2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  slotSignOutText: {
    color: colors.status.error,
    fontSize: 13,
    fontWeight: '700',
  },
  secondarySection: {
    marginTop: spacing.md,
    gap: spacing.sm,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.xs,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: colors.neutral[200],
  },
  dividerLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.neutral[400],
    letterSpacing: 1,
  },
  secondaryCard: {
    backgroundColor: 'rgba(255,255,255,0.72)',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    gap: spacing.sm,
  },
  secondaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  secondaryIconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#fffbeb',
    borderWidth: 1,
    borderColor: '#fde68a',
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryIllus: {
    width: 24,
    height: 24,
  },
  secondaryCopy: {
    flex: 1,
    gap: 2,
  },
  secondaryTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.neutral[700],
  },
  secondarySubtitle: {
    fontSize: 11,
    color: colors.neutral[500],
  },
  signedInBadgeSubtle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: colors.brand[50],
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radii.full,
  },
  signedInTextSubtle: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.brand[700],
  },
  secondarySlotActions: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingTop: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.neutral[100],
  },
  secondaryOpenBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: colors.neutral[800],
    alignItems: 'center',
  },
  secondaryOpenText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700',
  },
  secondarySignOutBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    backgroundColor: '#ffffff',
    alignItems: 'center',
  },
  secondarySignOutText: {
    color: colors.neutral[600],
    fontSize: 12,
    fontWeight: '600',
  },
});
