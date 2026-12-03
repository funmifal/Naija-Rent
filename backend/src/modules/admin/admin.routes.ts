import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth';
import { validateRequest } from '../../middleware/validate';
import { adminController } from './admin.controller';
import { adminReportRouter } from '../report/report.routes';
import {
  adminUserQuerySchema,
  userIdParamSchema,
  suspendUserSchema,
} from './admin.schemas';

export const adminRouter = Router();

// All admin routes strictly enforce authentication and ADMIN role
adminRouter.use(requireAuth, requireRole('ADMIN'));

// Reports queue and moderation
adminRouter.use('/reports', adminReportRouter);

// 1. Directory of users
adminRouter.get(
  '/users',
  validateRequest({ query: adminUserQuerySchema }),
  adminController.listUsers
);

// 2. User details & property inventory
adminRouter.get(
  '/users/:id',
  validateRequest({ params: userIdParamSchema }),
  adminController.getUserDetails
);

// 3. Suspend user
adminRouter.post(
  '/users/:id/suspend',
  validateRequest({ params: userIdParamSchema, body: suspendUserSchema }),
  adminController.suspendUser
);

// 4. Unsuspend user
adminRouter.post(
  '/users/:id/unsuspend',
  validateRequest({ params: userIdParamSchema }),
  adminController.unsuspendUser
);
