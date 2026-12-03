import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth';
import { validateRequest } from '../../middleware/validate';
import { ViewingRequestController } from './viewing-request.controller';
import {
  createViewingRequestSchema,
  respondViewingRequestSchema,
  updateViewingRequestStatusSchema,
  viewingRequestIdParamSchema,
  viewingRequestQuerySchema,
} from './viewing-request.schemas';

export const viewingRequestRouter = Router();

// ==============================================================================
// 1. Static Named Routes (must precede /:id)
// ==============================================================================

// Create viewing request (Tenant only)
viewingRequestRouter.post(
  '/',
  requireAuth,
  requireRole('TENANT'),
  validateRequest({ body: createViewingRequestSchema }),
  ViewingRequestController.create
);

// Tenant viewing requests list
viewingRequestRouter.get(
  '/my-requests',
  requireAuth,
  requireRole('TENANT', 'ADMIN'),
  validateRequest({ query: viewingRequestQuerySchema }),
  ViewingRequestController.listTenantRequests
);

// Landlord / Agent inbound requests list
viewingRequestRouter.get(
  '/inbound',
  requireAuth,
  requireRole('LANDLORD', 'AGENT', 'ADMIN'),
  validateRequest({ query: viewingRequestQuerySchema }),
  ViewingRequestController.listInboundRequests
);

// ==============================================================================
// 2. Individual Viewing Request Actions (/:id/*)
// ==============================================================================

// Accept request (Landlord / Agent / Admin)
viewingRequestRouter.post(
  '/:id/accept',
  requireAuth,
  requireRole('LANDLORD', 'AGENT', 'ADMIN'),
  validateRequest({ params: viewingRequestIdParamSchema, body: respondViewingRequestSchema }),
  ViewingRequestController.accept
);

// Reject request (Landlord / Agent / Admin)
viewingRequestRouter.post(
  '/:id/reject',
  requireAuth,
  requireRole('LANDLORD', 'AGENT', 'ADMIN'),
  validateRequest({ params: viewingRequestIdParamSchema, body: respondViewingRequestSchema }),
  ViewingRequestController.reject
);

// Cancel request (Tenant / Admin)
viewingRequestRouter.post(
  '/:id/cancel',
  requireAuth,
  requireRole('TENANT', 'ADMIN'),
  validateRequest({ params: viewingRequestIdParamSchema }),
  ViewingRequestController.cancel
);

// Mark inspection completed (Landlord / Agent / Admin)
viewingRequestRouter.post(
  '/:id/complete',
  requireAuth,
  requireRole('LANDLORD', 'AGENT', 'ADMIN'),
  validateRequest({ params: viewingRequestIdParamSchema, body: respondViewingRequestSchema }),
  ViewingRequestController.complete
);

// Generalized status patch
viewingRequestRouter.patch(
  '/:id/status',
  requireAuth,
  validateRequest({ params: viewingRequestIdParamSchema, body: updateViewingRequestStatusSchema }),
  ViewingRequestController.updateStatus
);

// Get single viewing request by ID (enforces data isolation & address privacy)
viewingRequestRouter.get(
  '/:id',
  requireAuth,
  validateRequest({ params: viewingRequestIdParamSchema }),
  ViewingRequestController.getById
);
