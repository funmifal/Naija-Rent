import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth';
import { validateRequest } from '../../middleware/validate';
import { DashboardController } from './dashboard.controller';
import { dashboardQuerySchema } from './dashboard.schemas';

export const dashboardRouter = Router();

// Strictly restricted to Landlords, Agents, and Admins (RBAC Invariant)
dashboardRouter.use(requireAuth, requireRole('LANDLORD', 'AGENT', 'ADMIN'));

dashboardRouter.get(
  '/',
  validateRequest({ query: dashboardQuerySchema }),
  DashboardController.getSummary
);
