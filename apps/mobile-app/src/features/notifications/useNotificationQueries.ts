import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MobileAccountType } from '@yourmart/shared-types';
import { useSessionRegistryStore } from '../../stores/sessionRegistryStore';
import {
  ListNotificationsParams,
  MarkAllReadResponse,
  NotificationRecord,
  notificationsApi,
  NotificationsListResponse,
  UnreadCountResponse,
} from './notificationsApi';

export const notificationQueryKeys = {
  all: (accountType: MobileAccountType | null) => ['notifications', accountType] as const,
  list: (
    accountType: MobileAccountType | null,
    params: ListNotificationsParams = {},
  ) =>
    [
      'notifications',
      accountType,
      'list',
      params.page ?? 1,
      params.limit ?? 20,
      params.unreadOnly ?? false,
    ] as const,
  unreadCount: (accountType: MobileAccountType | null) =>
    ['notifications', accountType, 'unread-count'] as const,
};

export function useNotificationsQuery(params: ListNotificationsParams = {}) {
  const activeAccountType = useSessionRegistryStore((state) => state.activeAccountType);

  return useQuery<NotificationsListResponse>({
    queryKey: notificationQueryKeys.list(activeAccountType, params),
    queryFn: () => {
      if (!activeAccountType) {
        return Promise.resolve({
          items: [],
          meta: { page: 1, limit: 20, total: 0, totalPages: 0 },
        });
      }
      return notificationsApi.listNotifications(activeAccountType, params);
    },
    enabled: Boolean(activeAccountType),
  });
}

export function useUnreadNotificationCountQuery() {
  const activeAccountType = useSessionRegistryStore((state) => state.activeAccountType);

  return useQuery<UnreadCountResponse>({
    queryKey: notificationQueryKeys.unreadCount(activeAccountType),
    queryFn: () => {
      if (!activeAccountType) {
        return Promise.resolve({ unreadCount: 0 });
      }
      return notificationsApi.getUnreadCount(activeAccountType);
    },
    enabled: Boolean(activeAccountType),
  });
}

export function useMarkNotificationReadMutation() {
  const queryClient = useQueryClient();
  const activeAccountType = useSessionRegistryStore((state) => state.activeAccountType);

  return useMutation<NotificationRecord, unknown, string>({
    mutationFn: (notificationId: string) => {
      if (!activeAccountType) {
        return Promise.reject(new Error('No active account session'));
      }
      return notificationsApi.markAsRead(activeAccountType, notificationId);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: notificationQueryKeys.all(activeAccountType),
      });
    },
  });
}

export function useMarkAllNotificationsReadMutation() {
  const queryClient = useQueryClient();
  const activeAccountType = useSessionRegistryStore((state) => state.activeAccountType);

  return useMutation<MarkAllReadResponse, unknown, void>({
    mutationFn: () => {
      if (!activeAccountType) {
        return Promise.reject(new Error('No active account session'));
      }
      return notificationsApi.markAllAsRead(activeAccountType);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: notificationQueryKeys.all(activeAccountType),
      });
    },
  });
}
