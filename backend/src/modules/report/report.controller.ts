import { Request, Response, NextFunction } from 'express';
import { reportService } from './report.service';
import {
  AdminReportQueryParams,
  CreateReportInput,
  UpdateReportStatusInput,
} from './report.schemas';
import { AuthUserContext } from '../auth/auth.types';

export class ReportController {
  async createReport(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const authUser = req.user as AuthUserContext;
      const input = req.body as CreateReportInput;

      const result = await reportService.createReport(authUser, input);

      res.status(201).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  async listAdminReports(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const params = req.query as unknown as AdminReportQueryParams;
      const { reports, total } = await reportService.listAdminReports(params);

      const totalPages = Math.ceil(total / params.limit) || 1;

      res.status(200).json({
        success: true,
        data: reports,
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

  async getAdminReportDetails(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const result = await reportService.getAdminReportDetails(id);

      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  async updateAdminReportStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const authUser = req.user as AuthUserContext;
      const input = req.body as UpdateReportStatusInput;

      const result = await reportService.updateAdminReportStatus(authUser, id, input);

      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }
}

export const reportController = new ReportController();
