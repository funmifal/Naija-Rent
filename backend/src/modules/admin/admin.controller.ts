import { Request, Response, NextFunction } from 'express';
import { adminService } from './admin.service';
import { AdminUserQueryParams, SuspendUserInput } from './admin.schemas';
import { AuthUserContext } from '../auth/auth.types';

export class AdminController {
  async listUsers(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const params = req.query as unknown as AdminUserQueryParams;
      const { users, total } = await adminService.listUsers(params);

      const totalPages = Math.ceil(total / params.limit) || 1;

      res.status(200).json({
        success: true,
        data: users,
        meta: {
          page: params.page,
          limit: params.limit,
          total,
          totalPages,
          hasNextPage: params.page < totalPages,
          hasPrevPage: params.page > 1,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async getUserDetails(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const result = await adminService.getUserDetails(id);

      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  async suspendUser(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const input = req.body as SuspendUserInput;
      const authUser = req.user as AuthUserContext;

      const result = await adminService.suspendUser(authUser, id, input);

      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  async unsuspendUser(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const authUser = req.user as AuthUserContext;

      const result = await adminService.unsuspendUser(authUser, id);

      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }
}

export const adminController = new AdminController();
