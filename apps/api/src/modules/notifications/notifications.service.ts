import {
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
  Optional,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { UserRole } from '@yourmart/shared-types';
import { PrismaService } from '../../core/database/prisma.service';
import {
  QUEUE_NAMES,
  QueuedJob,
  QueueService,
} from '../../core/queues/queue.service';
import { FcmService } from './fcm.service';
import { ListNotificationsQueryDto } from './dto';

export interface CreateNotificationInput {
  userId: string;
  accountType: UserRole;
  title: string;
  body: string;
  type: string;
  data?: Record<string, unknown>;
}

export interface PushDispatchJobPayload {
  notificationId: string;
  userId: string;
  accountType: UserRole;
  title: string;
  body: string;
  type: string;
  data?: Record<string, string>;
}

@Injectable()
export class NotificationsService implements OnModuleInit {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly fcmService: FcmService,
    @Optional() private readonly queueService?: QueueService,
  ) {}

  onModuleInit(): void {
    this.queueService?.registerProcessor<PushDispatchJobPayload>(
      QUEUE_NAMES.NOTIFICATIONS,
      async (job: QueuedJob<PushDispatchJobPayload>) => {
        await this.processPushJob(job.payload);
      },
    );
  }

  /**
   * Persist a Notification record in PostgreSQL and enqueue async FCM push delivery
   * to all active device tokens matching (userId, accountType).
   */
  async createAndSend(input: CreateNotificationInput) {
    const notification = await this.prisma.notification.create({
      data: {
        userId: input.userId,
        accountType: input.accountType,
        title: input.title,
        body: input.body,
        type: input.type,
        data: (input.data ?? undefined) as Prisma.InputJsonValue | undefined,
      },
    });

    const stringifiedData = this.stringifyData(input.data, {
      notificationId: notification.id,
      type: input.type,
      targetAccountType: input.accountType,
    });

    const jobPayload: PushDispatchJobPayload = {
      notificationId: notification.id,
      userId: input.userId,
      accountType: input.accountType,
      title: input.title,
      body: input.body,
      type: input.type,
      data: stringifiedData,
    };

    if (this.queueService) {
      await this.queueService.enqueue(
        QUEUE_NAMES.NOTIFICATIONS,
        `push-${notification.id}`,
        jobPayload,
        { delayMs: 0, maxAttempts: 3, backoffMs: 2_000 },
      );
    } else {
      await this.processPushJob(jobPayload);
    }

    return notification;
  }

  /**
   * Worker handler: loads active device tokens for (userId, accountType) and dispatches FCM push.
   */
  async processPushJob(payload: PushDispatchJobPayload): Promise<{
    sent: number;
    failed: number;
    deactivated: number;
  }> {
    const tokens = await this.prisma.deviceToken.findMany({
      where: {
        userId: payload.userId,
        accountType: payload.accountType,
        isActive: true,
      },
      select: {
        id: true,
        deviceToken: true,
      },
    });

    let sent = 0;
    let failed = 0;
    let deactivated = 0;

    for (const record of tokens) {
      const result = await this.fcmService.sendToToken({
        token: record.deviceToken,
        title: payload.title,
        body: payload.body,
        data: payload.data,
      });

      if (result.success) {
        sent += 1;
      } else {
        failed += 1;
        if (result.tokenInvalid) {
          deactivated += 1;
        }
      }
    }

    return { sent, failed, deactivated };
  }

  /**
   * Paginated notifications scoped strictly to (userId, accountType).
   */
  async listNotifications(
    userId: string,
    accountType: UserRole,
    query: ListNotificationsQueryDto,
  ) {
    const page = Math.max(Number(query.page) || 1, 1);
    const limit = Math.min(Math.max(Number(query.limit) || 20, 1), 100);
    const skip = (page - 1) * limit;

    const where: Prisma.NotificationWhereInput = {
      userId,
      accountType,
      ...(query.unreadOnly ? { isRead: false } : {}),
    };

    const [total, items] = await Promise.all([
      this.prisma.notification.count({ where }),
      this.prisma.notification.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    return {
      items,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Unread notification count scoped strictly to (userId, accountType).
   */
  async getUnreadCount(
    userId: string,
    accountType: UserRole,
  ): Promise<{ unreadCount: number }> {
    const unreadCount = await this.prisma.notification.count({
      where: {
        userId,
        accountType,
        isRead: false,
      },
    });

    return { unreadCount };
  }

  /**
   * Mark a single notification as read after verifying ownership by (userId, accountType).
   */
  async markAsRead(
    notificationId: string,
    userId: string,
    accountType: UserRole,
  ) {
    const notification = await this.prisma.notification.findUnique({
      where: { id: notificationId },
    });

    if (!notification) {
      throw new NotFoundException(`Notification ${notificationId} not found`);
    }

    if (
      notification.userId !== userId ||
      notification.accountType !== accountType
    ) {
      throw new ForbiddenException(
        'You do not have permission to update this notification',
      );
    }

    if (notification.isRead) {
      return notification;
    }

    return await this.prisma.notification.update({
      where: { id: notificationId },
      data: {
        isRead: true,
        readAt: new Date(),
      },
    });
  }

  /**
   * Mark all unread notifications for (userId, accountType) as read.
   */
  async markAllAsRead(
    userId: string,
    accountType: UserRole,
  ): Promise<{ updatedCount: number }> {
    const result = await this.prisma.notification.updateMany({
      where: {
        userId,
        accountType,
        isRead: false,
      },
      data: {
        isRead: true,
        readAt: new Date(),
      },
    });

    return { updatedCount: result.count };
  }

  private stringifyData(
    input: Record<string, unknown> | undefined,
    base: Record<string, string>,
  ): Record<string, string> {
    const out: Record<string, string> = { ...base };
    if (!input) {
      return out;
    }
    for (const [key, value] of Object.entries(input)) {
      if (value === undefined || value === null) {
        continue;
      }
      out[key] =
        typeof value === 'string' ? value : JSON.stringify(value);
    }
    return out;
  }
}
