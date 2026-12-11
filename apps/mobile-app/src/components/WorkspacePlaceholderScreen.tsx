import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MobileAccountType } from '@yourmart/shared-types';
import { WORKSPACE_META, colors, radii, spacing, theme, typography } from '../theme';
import { Icon, IconName } from './Icon';
import { useSessionRegistryStore } from '../stores/sessionRegistryStore';
import { mobileAuthService } from '../services/authService';

export interface WorkspacePlaceholderScreenProps {
  accountType: MobileAccountType;
  title: string;
  description: string;
  icon?: IconName;
  phaseNote?: string;
}

export function WorkspacePlaceholderScreen({
  accountType,
  title,
  description,
  icon,
  phaseNote = 'Phase 2 Navigation Shell — Ready for Phase 3 screen migration',
}: WorkspacePlaceholderScreenProps) {
  const insets = useSafeAreaInsets();
  const session = useSessionRegistryStore((state) => state.sessions[accountType]);
  const openAccountSelector = useSessionRegistryStore(
    (state) => state.openAccountSelector,
  );
  const meta = WORKSPACE_META[accountType];

  const handleSwitchWorkspace = () => {
    void openAccountSelector();
  };

  const handleSignOut = () => {
    void mobileAuthService.logoutAccount(accountType);
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[
        styles.content,
        { paddingTop: Math.max(insets.top, spacing.md) },
      ]}
    >
      <View
        style={[
          styles.badge,
          { backgroundColor: meta.accentBg, borderColor: meta.accentBorder },
        ]}
      >
        <Icon name={icon ?? meta.iconName} size={18} color={meta.accentColor} />
        <Text style={[styles.badgeText, { color: meta.accentColor }]}>
          {meta.title} Workspace
        </Text>
      </View>

      <Text style={styles.title}>{title}</Text>
      <Text style={styles.description}>{description}</Text>

      <View style={[styles.card, theme.shadow.card]}>
        <Text style={styles.cardHeading}>Active Session Isolation Context</Text>
        <View style={styles.metaRow}>
          <Text style={styles.metaLabel}>Account Role</Text>
          <Text style={styles.metaValue}>{accountType}</Text>
        </View>
        <View style={styles.metaRow}>
          <Text style={styles.metaLabel}>Phone</Text>
          <Text style={styles.metaValue}>{session?.user.phone ?? '—'}</Text>
        </View>
        <View style={styles.metaRow}>
          <Text style={styles.metaLabel}>User ID</Text>
          <Text style={styles.metaValue} numberOfLines={1}>
            {session?.user.id ?? '—'}
          </Text>
        </View>
        <View style={styles.phasePill}>
          <Text style={styles.phaseText}>{phaseNote}</Text>
        </View>
      </View>

      <View style={styles.actions}>
        <TouchableOpacity
          style={styles.primaryButton}
          onPress={handleSwitchWorkspace}
          activeOpacity={0.85}
          testID="switch-workspace-button"
        >
          <Icon name="user" size={18} color="#ffffff" />
          <Text style={styles.primaryButtonText}>Switch Workspace</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.outlineButton}
          onPress={handleSignOut}
          activeOpacity={0.85}
          testID="sign-out-role-button"
        >
          <Icon name="log-out" size={18} color={colors.status.error} />
          <Text style={styles.outlineButtonText}>Sign Out {meta.title}</Text>
        </TouchableOpacity>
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
    padding: spacing.lg,
    gap: spacing.md,
  },
  badge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radii.full,
    borderWidth: 1,
  },
  badgeText: {
    fontSize: typography.fontSize.caption,
    fontWeight: '700',
  },
  title: {
    fontSize: typography.fontSize.title,
    fontWeight: '800',
    color: colors.neutral[900],
  },
  description: {
    fontSize: typography.fontSize.body,
    color: colors.neutral[600],
    lineHeight: 21,
  },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: radii.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    gap: spacing.sm,
  },
  cardHeading: {
    fontSize: typography.fontSize.subheading,
    fontWeight: '700',
    color: colors.neutral[900],
    marginBottom: spacing.xs,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
    borderBottomWidth: 1,
    borderBottomColor: colors.neutral[100],
  },
  metaLabel: {
    fontSize: typography.fontSize.caption,
    color: colors.neutral[500],
    fontWeight: '600',
  },
  metaValue: {
    fontSize: typography.fontSize.body,
    color: colors.neutral[800],
    fontWeight: '600',
    maxWidth: '62%',
  },
  phasePill: {
    marginTop: spacing.xs,
    backgroundColor: colors.brand[50],
    borderRadius: radii.md,
    padding: spacing.sm,
    borderWidth: 1,
    borderColor: colors.brand[200],
  },
  phaseText: {
    fontSize: typography.fontSize.caption,
    color: colors.brand[800],
    fontWeight: '600',
  },
  actions: {
    marginTop: spacing.sm,
    gap: spacing.sm,
  },
  primaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    backgroundColor: colors.brand[600],
    paddingVertical: 14,
    borderRadius: radii.lg,
  },
  primaryButtonText: {
    color: '#ffffff',
    fontSize: typography.fontSize.subheading,
    fontWeight: '700',
  },
  outlineButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    backgroundColor: '#ffffff',
    paddingVertical: 14,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: '#fecaca',
  },
  outlineButtonText: {
    color: colors.status.error,
    fontSize: typography.fontSize.body,
    fontWeight: '700',
  },
});
