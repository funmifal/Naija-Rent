import { Request, Response, NextFunction } from 'express';
import { NotificationService } from './notification.service';
import { AuthUserContext } from '../auth/auth.types';

export class NotificationController {
  /**
   * GET /api/v1/notifications
   */
  static async list(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const authUser = req.user as AuthUserContext;
      const result = await NotificationService.getUserNotifications(authUser.id, req.query);
      res.status(200).json({
        success: true,
        data: result.data,
        meta: result.meta,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/notifications/unread-count
   */
  static async getUnreadCount(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const authUser = req.user as AuthUserContext;
      const result = await NotificationService.getUnreadCount(authUser.id);
      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * PATCH /api/v1/notifications/read-all
   */
  static async markAllAsRead(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const authUser = req.user as AuthUserContext;
      const result = await NotificationService.markAllAsRead(authUser.id);
      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/notifications/:id
   */
  static async getById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const authUser = req.user as AuthUserContext;
      const notification = await NotificationService.getNotificationById(
        req.params.id,
        authUser.id
      );
      res.status(200).json({
        success: true,
        data: notification,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * PATCH /api/v1/notifications/:id/read
   */
  static async markAsRead(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const authUser = req.user as AuthUserContext;
      const notification = await NotificationService.markAsRead(
        req.params.id,
        authUser.id
      );
      res.status(200).json({
        success: true,
        data: notification,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * DELETE /api/v1/notifications/:id
   */
  static async delete(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const authUser = req.user as AuthUserContext;
      const result = await NotificationService.deleteNotification(
        req.params.id,
        authUser.id
      );
      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }
}
