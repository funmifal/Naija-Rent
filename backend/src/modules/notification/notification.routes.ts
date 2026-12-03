import { Router } from 'express';
import { requireAuth } from '../../middleware/auth';
import { validateRequest } from '../../middleware/validate';
import { NotificationController } from './notification.controller';
import {
  notificationIdParamSchema,
  notificationQuerySchema,
} from './notification.schemas';

export const notificationRouter = Router();

// All notification routes require authenticated user context
notificationRouter.use(requireAuth);

// ==============================================================================
// 1. Static Named Routes (must precede /:id)
// ==============================================================================

// Retrieve unread notification count badge
notificationRouter.get(
  '/unread-count',
  NotificationController.getUnreadCount
);

// Mark all notifications as read
notificationRouter.patch(
  '/read-all',
  NotificationController.markAllAsRead
);

// Convenience POST for mark all as read
notificationRouter.post(
  '/read-all',
  NotificationController.markAllAsRead
);

// Retrieve user notifications (supports pagination & read/unread filtering)
notificationRouter.get(
  '/',
  validateRequest({ query: notificationQuerySchema }),
  NotificationController.list
);

// ==============================================================================
// 2. Individual Notification Routes (/:id)
// ==============================================================================

// Mark single notification as read
notificationRouter.patch(
  '/:id/read',
  validateRequest({ params: notificationIdParamSchema }),
  NotificationController.markAsRead
);

// Retrieve single notification detail
notificationRouter.get(
  '/:id',
  validateRequest({ params: notificationIdParamSchema }),
  NotificationController.getById
);

// Delete single notification
notificationRouter.delete(
  '/:id',
  validateRequest({ params: notificationIdParamSchema }),
  NotificationController.delete
);
