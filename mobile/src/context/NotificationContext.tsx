import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
} from 'react';
import { useAuth } from './AuthContext';
import { notificationService } from '../services/api/notificationService';
import { NotificationResponse } from '../types/notification.types';

export interface NotificationContextType {
  notifications: NotificationResponse[];
  unreadCount: number;
  isLoading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  markAsRead: (id: string) => Promise<{ success: boolean; error?: string }>;
  markAllAsRead: () => Promise<{ success: boolean; count?: number; error?: string }>;
  deleteNotification: (id: string) => Promise<{ success: boolean; error?: string }>;
}

const NotificationContext = createContext<NotificationContextType | undefined>(undefined);

export const NotificationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const [notifications, setNotifications] = useState<NotificationResponse[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const isAuthenticated = Boolean(user && !user.isSuspended);

  const refresh = useCallback(async () => {
    if (!isAuthenticated) {
      setNotifications([]);
      setUnreadCount(0);
      setError(null);
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const [listRes, countRes] = await Promise.all([
        notificationService.listNotifications({ page: 1, limit: 50 }),
        notificationService.getUnreadCount(),
      ]);

      if (listRes.success && listRes.data) {
        setNotifications(listRes.data);
      } else {
        setError(listRes.error?.message || 'Failed to load notifications');
      }

      if (countRes.success && countRes.data) {
        setUnreadCount(countRes.data.unreadCount);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Network error loading notifications';
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  }, [isAuthenticated]);

  // Synchronize with auth state changes
  useEffect(() => {
    if (isAuthenticated) {
      refresh();
    } else {
      setNotifications([]);
      setUnreadCount(0);
      setError(null);
    }
  }, [isAuthenticated, refresh]);

  // Mark single notification as read
  const markAsRead = useCallback(
    async (id: string): Promise<{ success: boolean; error?: string }> => {
      // Optimistic update
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, isRead: true, readAt: new Date().toISOString() } : n))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));

      const res = await notificationService.markAsRead(id);
      if (!res.success) {
        // Rollback / refresh on error
        refresh();
        return {
          success: false,
          error: res.error?.message || 'Failed to mark notification as read',
        };
      }

      return { success: true };
    },
    [refresh]
  );

  // Mark all notifications as read
  const markAllAsRead = useCallback(async (): Promise<{
    success: boolean;
    count?: number;
    error?: string;
  }> => {
    // Optimistic update
    setNotifications((prev) =>
      prev.map((n) => ({ ...n, isRead: true, readAt: n.readAt || new Date().toISOString() }))
    );
    setUnreadCount(0);

    const res = await notificationService.markAllAsRead();
    if (!res.success) {
      refresh();
      return {
        success: false,
        error: res.error?.message || 'Failed to mark all as read',
      };
    }

    return { success: true, count: res.data?.count };
  }, [refresh]);

  // Delete notification
  const deleteNotification = useCallback(
    async (id: string): Promise<{ success: boolean; error?: string }> => {
      const target = notifications.find((n) => n.id === id);
      const wasUnread = target && !target.isRead;

      // Optimistic removal
      setNotifications((prev) => prev.filter((n) => n.id !== id));
      if (wasUnread) {
        setUnreadCount((prev) => Math.max(0, prev - 1));
      }

      const res = await notificationService.deleteNotification(id);
      if (!res.success) {
        refresh();
        return {
          success: false,
          error: res.error?.message || 'Failed to delete notification',
        };
      }

      return { success: true };
    },
    [notifications, refresh]
  );

  const value = useMemo(
    () => ({
      notifications,
      unreadCount,
      isLoading,
      error,
      refresh,
      markAsRead,
      markAllAsRead,
      deleteNotification,
    }),
    [
      notifications,
      unreadCount,
      isLoading,
      error,
      refresh,
      markAsRead,
      markAllAsRead,
      deleteNotification,
    ]
  );

  return <NotificationContext.Provider value={value}>{children}</NotificationContext.Provider>;
};

export const useNotifications = (): NotificationContextType => {
  const context = useContext(NotificationContext);
  if (!context) {
    throw new Error('useNotifications must be used within a NotificationProvider');
  }
  return context;
};
