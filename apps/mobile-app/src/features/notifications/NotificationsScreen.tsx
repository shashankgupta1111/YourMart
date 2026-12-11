import React, { useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MobileAccountType } from '@yourmart/shared-types';
import { EmptyState, ErrorState, Icon, LoadingState } from '../../components';
import { colors, radii, spacing, theme, WORKSPACE_META } from '../../theme';
import {
  NotificationRoutePayload,
  resolveNotificationRoute,
} from '../../services/notifications';
import { useSessionRegistryStore } from '../../stores/sessionRegistryStore';
import { PendingDeepLinkRoute } from '../../types/session';
import { NotificationRecord } from './notificationsApi';
import {
  useMarkAllNotificationsReadMutation,
  useMarkNotificationReadMutation,
  useNotificationsQuery,
  useUnreadNotificationCountQuery,
} from './useNotificationQueries';

interface PendingSwitchPrompt {
  targetAccountType: MobileAccountType;
  route: PendingDeepLinkRoute;
  title: string;
}

export function NotificationBellBadge({
  onPress,
  testID = 'header-notifications-button',
}: {
  onPress: () => void;
  testID?: string;
}) {
  const unreadQuery = useUnreadNotificationCountQuery();
  const unreadCount = unreadQuery.data?.unreadCount ?? 0;

  return (
    <TouchableOpacity
      onPress={onPress}
      style={styles.bellBtn}
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel="Notifications"
    >
      <Icon name="bell" size={20} color={colors.neutral[800]} />
      {unreadCount > 0 ? (
        <View style={styles.bellBadge} testID={`${testID}-badge`}>
          <Text style={styles.bellBadgeText}>
            {unreadCount > 99 ? '99+' : String(unreadCount)}
          </Text>
        </View>
      ) : null}
    </TouchableOpacity>
  );
}

export function NotificationsScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<{
    navigate: (screen: string, params?: Record<string, string>) => void;
  }>();

  const activeAccountType = useSessionRegistryStore((state) => state.activeAccountType);
  const sessions = useSessionRegistryStore((state) => state.sessions);
  const switchWorkspace = useSessionRegistryStore((state) => state.switchWorkspace);
  const setPendingDeepLink = useSessionRegistryStore((state) => state.setPendingDeepLink);

  const [unreadOnly, setUnreadOnly] = useState(false);
  const [switchPrompt, setSwitchPrompt] = useState<PendingSwitchPrompt | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  const listQuery = useNotificationsQuery({ page: 1, limit: 30, unreadOnly });
  const unreadQuery = useUnreadNotificationCountQuery();
  const markReadMutation = useMarkNotificationReadMutation();
  const markAllMutation = useMarkAllNotificationsReadMutation();

  const handleOpenNotification = async (item: NotificationRecord) => {
    setStatusNote(null);

    if (!item.isRead) {
      try {
        await markReadMutation.mutateAsync(item.id);
      } catch {
        // Still allow navigation even if mark-read fails transiently
      }
    }

    const payload: NotificationRoutePayload = {
      ...(item.data ?? {}),
      notificationId: item.id,
      type: item.type,
      targetAccountType:
        typeof item.data?.targetAccountType === 'string'
          ? item.data.targetAccountType
          : item.accountType,
    };

    const resolution = resolveNotificationRoute(payload, activeAccountType, sessions);
    if (resolution.action === 'NAVIGATE_DIRECT') {
      navigation.navigate(resolution.route.routeName, resolution.route.params);
      return;
    }

    if (resolution.action === 'SWITCH_AND_NAVIGATE') {
      setSwitchPrompt({
        targetAccountType: resolution.targetAccountType,
        route: resolution.route,
        title: item.title,
      });
      return;
    }

    if (resolution.action === 'QUEUE_UNTIL_AUTH') {
      setPendingDeepLink(resolution.route);
      setStatusNote(
        `Sign in to your ${WORKSPACE_META[resolution.targetAccountType].title} account to open this alert.`,
      );
    }
  };

  const handleConfirmSwitch = async () => {
    if (!switchPrompt) {
      return;
    }
    const { targetAccountType, route } = switchPrompt;
    setSwitchPrompt(null);
    setPendingDeepLink(route);
    await switchWorkspace(targetAccountType);
  };

  if (listQuery.isLoading) {
    return (
      <LoadingState
        variant="skeleton"
        skeletonCount={4}
        message="Loading notifications..."
      />
    );
  }

  if (listQuery.isError) {
    return (
      <ErrorState
        title="Could not load notifications"
        message="Please check your connection and try again."
        onRetry={() => {
          void listQuery.refetch();
        }}
      />
    );
  }

  const items = listQuery.data?.items ?? [];
  const unreadCount = unreadQuery.data?.unreadCount ?? 0;

  return (
    <ScrollView
      style={[
        styles.container,
        { paddingTop: insets.top > 0 ? insets.top : spacing.sm },
      ]}
      contentContainerStyle={styles.content}
      testID="notifications-screen"
    >
      <View style={styles.headerRow}>
        <View>
          <Text style={styles.title}>Notifications</Text>
          <Text style={styles.subtitle} testID="notifications-unread-summary">
            {unreadCount} unread in {activeAccountType ?? 'workspace'}
          </Text>
        </View>

        <TouchableOpacity
          style={[
            styles.markAllBtn,
            (unreadCount === 0 || markAllMutation.isPending) && styles.disabledBtn,
          ]}
          disabled={unreadCount === 0 || markAllMutation.isPending}
          onPress={() => {
            void markAllMutation.mutateAsync();
          }}
          testID="notifications-mark-all-read"
        >
          <Text style={styles.markAllText}>
            {markAllMutation.isPending ? 'Updating...' : 'Mark All Read'}
          </Text>
        </TouchableOpacity>
      </View>

      <View style={styles.filterRow}>
        <TouchableOpacity
          style={[styles.filterChip, !unreadOnly && styles.filterChipActive]}
          onPress={() => setUnreadOnly(false)}
          testID="notifications-filter-all"
        >
          <Text style={[styles.filterText, !unreadOnly && styles.filterTextActive]}>
            All
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.filterChip, unreadOnly && styles.filterChipActive]}
          onPress={() => setUnreadOnly(true)}
          testID="notifications-filter-unread"
        >
          <Text style={[styles.filterText, unreadOnly && styles.filterTextActive]}>
            Unread ({unreadCount})
          </Text>
        </TouchableOpacity>
      </View>

      {statusNote ? (
        <View style={styles.infoBanner} testID="notifications-status-note">
          <Text style={styles.infoBannerText}>{statusNote}</Text>
        </View>
      ) : null}

      {switchPrompt ? (
        <View style={styles.promptCard} testID="notification-switch-prompt">
          <Text style={styles.promptTitle}>
            Switch to {WORKSPACE_META[switchPrompt.targetAccountType].title}?
          </Text>
          <Text style={styles.promptBody}>
            "{switchPrompt.title}" belongs to your{' '}
            {WORKSPACE_META[switchPrompt.targetAccountType].title} workspace.
          </Text>
          <View style={styles.promptActions}>
            <TouchableOpacity
              style={styles.promptCancelBtn}
              onPress={() => setSwitchPrompt(null)}
              testID="notification-switch-cancel"
            >
              <Text style={styles.promptCancelText}>Stay Here</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.promptConfirmBtn}
              onPress={() => {
                void handleConfirmSwitch();
              }}
              testID="notification-switch-confirm"
            >
              <Text style={styles.promptConfirmText}>Switch Workspace</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : null}

      {items.length === 0 ? (
        <EmptyState
          icon="bell"
          title={unreadOnly ? 'No unread notifications' : 'No notifications yet'}
          description="Order updates, payment confirmations, and dispatch alerts will appear here."
        />
      ) : (
        items.map((item) => (
          <TouchableOpacity
            key={item.id}
            style={[styles.card, !item.isRead && styles.cardUnread]}
            onPress={() => {
              void handleOpenNotification(item);
            }}
            testID={`notification-item-${item.id}`}
          >
            <View style={styles.cardHeader}>
              <View style={styles.cardTitleRow}>
                {!item.isRead ? <View style={styles.unreadDot} /> : null}
                <Text style={styles.cardTitle}>{item.title}</Text>
              </View>
              <Text style={styles.cardType}>{item.type}</Text>
            </View>
            <Text style={styles.cardBody}>{item.body}</Text>
            <Text style={styles.cardTime}>
              {new Date(item.createdAt).toLocaleString()}
            </Text>
          </TouchableOpacity>
        ))
      )}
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
    paddingBottom: spacing.xl,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    color: colors.neutral[900],
  },
  subtitle: {
    fontSize: 13,
    color: colors.neutral[500],
    marginTop: 2,
  },
  markAllBtn: {
    backgroundColor: colors.brand[600],
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderRadius: radii.md,
  },
  disabledBtn: {
    opacity: 0.5,
  },
  markAllText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700',
  },
  filterRow: {
    flexDirection: 'row',
    gap: spacing.xs,
    marginBottom: spacing.md,
  },
  filterChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radii.full,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    backgroundColor: '#ffffff',
  },
  filterChipActive: {
    borderColor: colors.brand[600],
    backgroundColor: colors.brand[50],
  },
  filterText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.neutral[600],
  },
  filterTextActive: {
    color: colors.brand[700],
  },
  infoBanner: {
    backgroundColor: '#eff6ff',
    borderColor: '#bfdbfe',
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.sm,
    marginBottom: spacing.md,
  },
  infoBannerText: {
    fontSize: 13,
    color: '#1e40af',
  },
  promptCard: {
    backgroundColor: '#fffbeb',
    borderColor: '#fde68a',
    borderWidth: 1,
    borderRadius: radii.lg,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  promptTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.neutral[900],
  },
  promptBody: {
    fontSize: 13,
    color: colors.neutral[700],
    marginTop: 4,
  },
  promptActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  promptCancelBtn: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.neutral[300],
    backgroundColor: '#ffffff',
  },
  promptCancelText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.neutral[700],
  },
  promptConfirmBtn: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderRadius: radii.md,
    backgroundColor: colors.brand[600],
  },
  promptConfirmText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#ffffff',
  },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  cardUnread: {
    borderColor: colors.brand[300],
    backgroundColor: colors.brand[50],
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    flex: 1,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.brand[600],
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.neutral[900],
    flexShrink: 1,
  },
  cardType: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.neutral[500],
    marginLeft: spacing.xs,
  },
  cardBody: {
    fontSize: 13,
    color: colors.neutral[700],
    lineHeight: 18,
  },
  cardTime: {
    fontSize: 11,
    color: colors.neutral[400],
    marginTop: spacing.xs,
  },
  bellBtn: {
    padding: spacing.xs,
    marginRight: spacing.xs,
    position: 'relative',
  },
  bellBadge: {
    position: 'absolute',
    top: 2,
    right: 2,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: colors.status.error,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  bellBadgeText: {
    color: '#ffffff',
    fontSize: 9,
    fontWeight: '700',
  },
});
