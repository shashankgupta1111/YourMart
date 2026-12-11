import { MobileAccountType } from '@yourmart/shared-types';
import { getApiClientForAccount } from '../../services/apiClientFactory';

export interface NotificationRecord {
  id: string;
  userId: string;
  accountType: MobileAccountType;
  title: string;
  body: string;
  type: string;
  data?: Record<string, unknown> | null;
  isRead: boolean;
  readAt?: string | null;
  createdAt: string;
}

export interface NotificationPaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface NotificationsListResponse {
  items: NotificationRecord[];
  meta: NotificationPaginationMeta;
}

export interface UnreadCountResponse {
  unreadCount: number;
}

export interface MarkAllReadResponse {
  updatedCount: number;
}

export interface ListNotificationsParams {
  page?: number;
  limit?: number;
  unreadOnly?: boolean;
}

export const notificationsApi = {
  async listNotifications(
    accountType: MobileAccountType,
    params: ListNotificationsParams = {},
  ): Promise<NotificationsListResponse> {
    const client = getApiClientForAccount(accountType);
    const response = await client.get<NotificationsListResponse>('/notifications', {
      params: {
        page: params.page ?? 1,
        limit: params.limit ?? 20,
        unreadOnly: params.unreadOnly ?? false,
      },
    });
    return response.data;
  },

  async getUnreadCount(accountType: MobileAccountType): Promise<UnreadCountResponse> {
    const client = getApiClientForAccount(accountType);
    const response = await client.get<UnreadCountResponse>('/notifications/unread-count');
    return response.data;
  },

  async markAsRead(
    accountType: MobileAccountType,
    notificationId: string,
  ): Promise<NotificationRecord> {
    const client = getApiClientForAccount(accountType);
    const response = await client.patch<NotificationRecord>(
      `/notifications/${notificationId}/read`,
    );
    return response.data;
  },

  async markAllAsRead(accountType: MobileAccountType): Promise<MarkAllReadResponse> {
    const client = getApiClientForAccount(accountType);
    const response = await client.patch<MarkAllReadResponse>('/notifications/read-all');
    return response.data;
  },
};
