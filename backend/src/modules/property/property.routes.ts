import { Router } from 'express';
import { requireAuth, requireRole, optionalAuth } from '../../middleware/auth';
import { validateRequest } from '../../middleware/validate';
import { propertyImageUploadMiddleware } from '../../middleware/upload';
import { uploadRateLimiter, propertySearchRateLimiter } from '../../middleware/rate-limiter';
import { PropertyController } from './property.controller';
import {
  addImageSchema,
  contactHostSchema,
  createPropertySchema,
  moderateListingSchema,
  moderatePendingEditsSchema,
  propertyIdParamSchema,
  propertyImageParamsSchema,
  propertyQuerySchema,
  submitPendingEditsSchema,
  updateDraftPropertySchema,
  updateStatusSchema,
  withdrawPendingEditsSchema,
} from './property.schemas';

export const propertyRouter = Router();

// ==============================================================================
// 1. Static Named Routes (MUST be registered before /:id)
// ==============================================================================

// Public amenities master catalog
propertyRouter.get('/amenities', PropertyController.listAmenities);

// Public properties search feed (PUBLISHED only). optionalAuth enables demo-data isolation.
propertyRouter.get(
  '/',
  optionalAuth,
  propertySearchRateLimiter,
  validateRequest({ query: propertyQuerySchema }),
  PropertyController.listPublic
);

// Landlord / Agent portfolio listings
propertyRouter.get(
  '/my-listings',
  requireAuth,
  requireRole('LANDLORD', 'AGENT', 'ADMIN'),
  validateRequest({ query: propertyQuerySchema }),
  PropertyController.listOwner
);

// Administrator moderation pending queue
propertyRouter.get(
  '/moderation-queue',
  requireAuth,
  requireRole('ADMIN'),
  validateRequest({ query: propertyQuerySchema }),
  PropertyController.listModerationQueue
);

// Create new property listing (DRAFT for landlord/agent, PUBLISHED for admin)
propertyRouter.post(
  '/',
  requireAuth,
  requireRole('LANDLORD', 'AGENT', 'ADMIN'),
  validateRequest({ body: createPropertySchema }),
  PropertyController.create
);

// ==============================================================================
// 2. Listing Operations & Lifecycle Transitions (/:id/*)
// ==============================================================================

// Submit listing for administrator review (DRAFT / REJECTED -> PENDING_REVIEW)
propertyRouter.post(
  '/:id/submit',
  requireAuth,
  requireRole('LANDLORD', 'AGENT', 'ADMIN'),
  validateRequest({ params: propertyIdParamSchema }),
  PropertyController.submitForReview
);

// Withdraw listing submission back to draft (PENDING_REVIEW -> DRAFT)
propertyRouter.post(
  '/:id/withdraw',
  requireAuth,
  requireRole('LANDLORD', 'AGENT', 'ADMIN'),
  validateRequest({ params: propertyIdParamSchema }),
  PropertyController.withdrawSubmission
);

// Administrator moderation decision (APPROVE / REJECT)
propertyRouter.post(
  '/:id/moderate',
  requireAuth,
  requireRole('ADMIN'),
  validateRequest({ params: propertyIdParamSchema, body: moderateListingSchema }),
  PropertyController.moderateListing
);

// Operational status update (RENTED, UNAVAILABLE, PUBLISHED)
propertyRouter.patch(
  '/:id/status',
  requireAuth,
  requireRole('LANDLORD', 'AGENT', 'ADMIN'),
  validateRequest({ params: propertyIdParamSchema, body: updateStatusSchema }),
  PropertyController.updateStatus
);

// Staged edits submission on live listing (Section 7.4 Operation 1)
propertyRouter.post(
  '/:id/pending-edits',
  requireAuth,
  requireRole('LANDLORD', 'AGENT'),
  validateRequest({ params: propertyIdParamSchema, body: submitPendingEditsSchema }),
  PropertyController.submitPendingEdits
);

// Owner withdrawal of staged edits (Section 7.4 Operation A)
propertyRouter.post(
  '/:id/pending-edits/withdraw',
  requireAuth,
  requireRole('LANDLORD', 'AGENT'),
  validateRequest({ params: propertyIdParamSchema, body: withdrawPendingEditsSchema }),
  PropertyController.withdrawPendingEdits
);

// Administrator approval or rejection of staged edits (Section 7.4 Operations B & C)
propertyRouter.post(
  '/:id/pending-edits/moderate',
  requireAuth,
  requireRole('ADMIN'),
  validateRequest({ params: propertyIdParamSchema, body: moderatePendingEditsSchema }),
  PropertyController.moderatePendingEdits
);

// ==============================================================================
// 3. Gallery Image Routes
// ==============================================================================

propertyRouter.post(
  '/:id/images',
  requireAuth,
  requireRole('LANDLORD', 'AGENT', 'ADMIN'),
  uploadRateLimiter,
  propertyImageUploadMiddleware,
  validateRequest({ params: propertyIdParamSchema, body: addImageSchema }),
  PropertyController.addImage
);

propertyRouter.post(
  '/:id/images/stage',
  requireAuth,
  requireRole('LANDLORD', 'AGENT'),
  uploadRateLimiter,
  propertyImageUploadMiddleware,
  validateRequest({ params: propertyIdParamSchema }),
  PropertyController.stageImage
);

propertyRouter.post(
  '/:id/images/upload',
  requireAuth,
  requireRole('LANDLORD', 'AGENT', 'ADMIN'),
  uploadRateLimiter,
  propertyImageUploadMiddleware,
  validateRequest({ params: propertyIdParamSchema, body: addImageSchema }),
  PropertyController.addImage
);

propertyRouter.delete(
  '/:id/images/:imageId',
  requireAuth,
  requireRole('LANDLORD', 'AGENT', 'ADMIN'),
  validateRequest({ params: propertyImageParamsSchema }),
  PropertyController.deleteImage
);

propertyRouter.patch(
  '/:id/images/:imageId/cover',
  requireAuth,
  requireRole('LANDLORD', 'AGENT', 'ADMIN'),
  validateRequest({ params: propertyImageParamsSchema }),
  PropertyController.setCoverImage
);

// ==============================================================================
// 4. Single Property ID Routes
// ==============================================================================

// Permitted contact info for property host (FR-11)
propertyRouter.get(
  '/:id/contact',
  requireAuth,
  requireRole('TENANT', 'ADMIN'),
  validateRequest({ params: propertyIdParamSchema }),
  PropertyController.getContactInfo
);

// In-app contact inquiry submission (FR-11)
propertyRouter.post(
  '/:id/contact',
  requireAuth,
  requireRole('TENANT', 'ADMIN'),
  validateRequest({ params: propertyIdParamSchema, body: contactHostSchema }),
  PropertyController.contactHost
);

// Public or authorized property details retrieval (checks address privacy)
propertyRouter.get(
  '/:id',
  optionalAuth,
  validateRequest({ params: propertyIdParamSchema }),
  PropertyController.getById
);

// Direct update to draft listing
propertyRouter.patch(
  '/:id',
  requireAuth,
  requireRole('LANDLORD', 'AGENT', 'ADMIN'),
  validateRequest({ params: propertyIdParamSchema, body: updateDraftPropertySchema }),
  PropertyController.updateDraft
);

// Archive property listing (Soft deletion compliance invariant)
propertyRouter.delete(
  '/:id',
  requireAuth,
  requireRole('LANDLORD', 'AGENT', 'ADMIN'),
  validateRequest({ params: propertyIdParamSchema }),
  PropertyController.archive
);
