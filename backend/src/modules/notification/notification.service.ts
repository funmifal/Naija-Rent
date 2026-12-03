import { prisma } from '../../lib/prisma';
import { NotFoundError } from '../../utils/app-error';
import {
  NotificationQueryParams,
  NotificationResponse,
  UnreadCountResponse,
} from './notification.types';

interface RawNotification {
  id: string;
  userId: string;
  type: string;
  title: string;
  message: string;
  data: string | null;
  readAt: Date | null;
  createdAt: Date;
}

export function serializeNotification(n: RawNotification): NotificationResponse {
  let parsedData: Record<string, unknown> | null = null;
  if (n.data) {
    try {
      parsedData = JSON.parse(n.data);
    } catch {
      parsedData = null;
    }
  }

  return {
    id: n.id,
    userId: n.userId,
    type: n.type,
    title: n.title,
    message: n.message,
    data: parsedData,
    readAt: n.readAt ? n.readAt.toISOString() : null,
    isRead: Boolean(n.readAt),
    createdAt: n.createdAt.toISOString(),
  };
}

export class NotificationService {
  /**
   * 1. Retrieve Authenticated User's Notifications
   * Scoped strictly to authenticated userId.
   * Supports filtering by read/unread status and notification type.
   */
  static async getUserNotifications(
    userId: string,
    params: NotificationQueryParams
  ) {
    const page = params.page || 1;
    const limit = Math.min(params.limit || 20, 50);
    const skip = (page - 1) * limit;

    const where: Record<string, unknown> = {
      userId,
    };

    if (params.isRead === true) {
      where.readAt = { not: null };
    } else if (params.isRead === false) {
      where.readAt = null;
    }

    if (params.type) {
      where.type = params.type;
    }

    const [total, notifications] = await prisma.$transaction([
      prisma.notification.count({ where }),
      prisma.notification.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const totalPages = Math.ceil(total / limit) || 1;

    return {
      data: notifications.map(serializeNotification),
      meta: {
        page,
        limit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1,
      },
    };
  }

  /**
   * 2. Retrieve Authenticated User's Unread Count
   * Leverages the @@index([userId, readAt]) for instant badge count calculation.
   */
  static async getUnreadCount(userId: string): Promise<UnreadCountResponse> {
    const unreadCount = await prisma.notification.count({
      where: {
        userId,
        readAt: null,
      },
    });

    return { unreadCount };
  }

  /**
   * 3. Retrieve Single Notification by ID
   * Enforces data isolation: unauthorized users receive a 404 Not Found.
   */
  static async getNotificationById(
    id: string,
    userId: string
  ): Promise<NotificationResponse> {
    const notification = await prisma.notification.findUnique({
      where: { id },
    });

    if (!notification || notification.userId !== userId) {
      throw new NotFoundError('Notification', id);
    }

    return serializeNotification(notification);
  }

  /**
   * 4. Mark Single Notification as Read
   * Scoped strictly to the authenticated user.
   */
  static async markAsRead(
    id: string,
    userId: string
  ): Promise<NotificationResponse> {
    const notification = await prisma.notification.findUnique({
      where: { id },
    });

    if (!notification || notification.userId !== userId) {
      throw new NotFoundError('Notification', id);
    }

    // Idempotent update: if already read, return existing state
    if (notification.readAt !== null) {
      return serializeNotification(notification);
    }

    const updated = await prisma.notification.update({
      where: { id },
      data: {
        readAt: new Date(),
      },
    });

    return serializeNotification(updated);
  }

  /**
   * 5. Mark All Notifications as Read
   * Updates all unread notifications for the authenticated user.
   */
  static async markAllAsRead(userId: string) {
    const result = await prisma.notification.updateMany({
      where: {
        userId,
        readAt: null,
      },
      data: {
        readAt: new Date(),
      },
    });

    return {
      count: result.count,
      message: 'All unread notifications marked as read.',
    };
  }

  /**
   * 6. Delete Notification
   * Scoped strictly to the authenticated user.
   */
  static async deleteNotification(id: string, userId: string) {
    const notification = await prisma.notification.findUnique({
      where: { id },
    });

    if (!notification || notification.userId !== userId) {
      throw new NotFoundError('Notification', id);
    }

    await prisma.notification.delete({
      where: { id },
    });

    return {
      success: true,
      message: 'Notification deleted.',
    };
  }
}
