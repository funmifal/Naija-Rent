import { apiClient } from './apiClient';
import { ApiResponse } from '../../types/api.types';
import {
  NotificationResponse,
  NotificationQueryParams,
  UnreadCountResponse,
  MarkAllReadResponse,
} from '../../types/notification.types';

/**
 * House Rental — Notifications API Service
 * Integrates directly with backend notification endpoints at /api/v1/notifications
 */
export const notificationService = {
  /**
   * 1. GET /api/v1/notifications
   * List user notifications with pagination and read/unread filtering
   */
  async listNotifications(
    params?: NotificationQueryParams
  ): Promise<ApiResponse<NotificationResponse[]>> {
    const query = new URLSearchParams();
    if (params?.page) query.append('page', String(params.page));
    if (params?.limit) query.append('limit', String(params.limit));
    if (params?.isRead !== undefined) query.append('isRead', String(params.isRead));
    if (params?.type) query.append('type', params.type);

    const queryString = query.toString();
    const endpoint = `/notifications${queryString ? `?${queryString}` : ''}`;

    return apiClient.request<NotificationResponse[]>(endpoint, {
      method: 'GET',
      requiresAuth: true,
    });
  },

  /**
   * 2. GET /api/v1/notifications/unread-count
   * Retrieve total number of unread notifications for badge display
   */
  async getUnreadCount(): Promise<ApiResponse<UnreadCountResponse>> {
    return apiClient.request<UnreadCountResponse>('/notifications/unread-count', {
      method: 'GET',
      requiresAuth: true,
    });
  },

  /**
   * 3. PATCH /api/v1/notifications/read-all
   * Mark all unread notifications as read
   */
  async markAllAsRead(): Promise<ApiResponse<MarkAllReadResponse>> {
    return apiClient.request<MarkAllReadResponse>('/notifications/read-all', {
      method: 'PATCH',
      requiresAuth: true,
    });
  },

  /**
   * 4. PATCH /api/v1/notifications/:id/read
   * Mark a single notification as read
   */
  async markAsRead(id: string): Promise<ApiResponse<NotificationResponse>> {
    return apiClient.request<NotificationResponse>(`/notifications/${id}/read`, {
      method: 'PATCH',
      requiresAuth: true,
    });
  },

  /**
   * 5. GET /api/v1/notifications/:id
   * Retrieve single notification detail
   */
  async getNotificationById(id: string): Promise<ApiResponse<NotificationResponse>> {
    return apiClient.request<NotificationResponse>(`/notifications/${id}`, {
      method: 'GET',
      requiresAuth: true,
    });
  },

  /**
   * 6. DELETE /api/v1/notifications/:id
   * Delete single notification
   */
  async deleteNotification(id: string): Promise<ApiResponse<{ success: boolean }>> {
    return apiClient.request<{ success: boolean }>(`/notifications/${id}`, {
      method: 'DELETE',
      requiresAuth: true,
    });
  },
};
