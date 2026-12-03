/**
 * House Rental — Notification Types & Data Contracts
 * Base Path: /api/v1/notifications
 */

export type NotificationType =
  | 'LISTING_APPROVED'
  | 'LISTING_REJECTED'
  | 'VIEWING_REQUESTED'
  | 'VIEWING_ACCEPTED'
  | 'VIEWING_REJECTED'
  | 'VIEWING_CANCELLED'
  | 'ACCOUNT_SUSPENDED'
  | 'ACCOUNT_RESTORED'
  | 'REPORT_RESOLVED'
  | 'REPORT_DISMISSED'
  | 'SYSTEM';

export interface NotificationResponse {
  id: string;
  userId: string;
  type: NotificationType | string;
  title: string;
  message: string;
  data: Record<string, unknown> | null;
  readAt: string | null;
  isRead: boolean;
  createdAt: string;
}

export interface NotificationQueryParams {
  page?: number;
  limit?: number;
  isRead?: boolean;
  type?: string;
}

export interface UnreadCountResponse {
  unreadCount: number;
}

export interface MarkAllReadResponse {
  count: number;
}
