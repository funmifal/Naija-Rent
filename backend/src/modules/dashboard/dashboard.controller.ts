import { Request, Response, NextFunction } from 'express';
import { DashboardService } from './dashboard.service';
import { AuthUserContext } from '../auth/auth.types';

export class DashboardController {
  /**
   * GET /api/v1/dashboard
   */
  static async getSummary(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const authUser = req.user as AuthUserContext;
      const summary = await DashboardService.getSummary(authUser, req.query);
      res.status(200).json({
        success: true,
        data: summary,
      });
    } catch (error) {
      next(error);
    }
  }
}
