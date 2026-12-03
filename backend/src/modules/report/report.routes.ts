import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth';
import { validateRequest } from '../../middleware/validate';
import { reportRateLimiter } from '../../middleware/rate-limiter';
import { reportController } from './report.controller';
import {
  adminReportQuerySchema,
  createReportSchema,
  reportIdParamSchema,
  updateReportStatusSchema,
} from './report.schemas';

/**
 * Public Report Router
 * Base Path: /api/v1/reports
 */
export const reportRouter = Router();

// Submit report (Authenticated users of any role: TENANT, LANDLORD, AGENT, ADMIN)
reportRouter.post(
  '/',
  requireAuth,
  reportRateLimiter,
  validateRequest({ body: createReportSchema }),
  reportController.createReport
);

/**
 * Admin Report Router
 * Base Path: /api/v1/admin/reports
 */
export const adminReportRouter = Router();

// All admin report routes require authentication and ADMIN role
adminReportRouter.use(requireAuth, requireRole('ADMIN'));

// 1. List reports queue
adminReportRouter.get(
  '/',
  validateRequest({ query: adminReportQuerySchema }),
  reportController.listAdminReports
);

// 2. Report details inspection
adminReportRouter.get(
  '/:id',
  validateRequest({ params: reportIdParamSchema }),
  reportController.getAdminReportDetails
);

// 3. Update report status
adminReportRouter.patch(
  '/:id',
  validateRequest({ params: reportIdParamSchema, body: updateReportStatusSchema }),
  reportController.updateAdminReportStatus
);
