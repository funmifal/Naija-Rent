import { z } from 'zod';

/**
 * House Rental — Viewing Request Validation Schemas
 * Strictly matches backend validation in backend/src/modules/viewing-request/viewing-request.schemas.ts
 */

export const viewingRequestStatusEnum = z.enum([
  'PENDING',
  'ACCEPTED',
  'REJECTED',
  'CANCELLED',
  'COMPLETED',
]);

/**
 * Validates request creation input:
 * - propertyId: UUID
 * - requestedAt: ISO 8601 UTC datetime strictly in the future
 * - message: optional string up to 1000 characters
 */
export const createViewingRequestSchema = z.object({
  propertyId: z.string().uuid('Property ID must be a valid UUID'),
  requestedAt: z
    .string()
    .datetime({ message: 'Viewing date must be a valid ISO 8601 UTC datetime string' })
    .refine(
      (val) => {
        const time = new Date(val).getTime();
        return !isNaN(time) && time > Date.now();
      },
      {
        message: 'Viewing request date must be strictly in the future',
      }
    ),
  message: z
    .string()
    .max(1000, 'Message cannot exceed 1000 characters')
    .optional(),
});

export type CreateViewingRequestFormData = z.infer<typeof createViewingRequestSchema>;

/**
 * Validates host response input (accept, reject, complete):
 * - hostNotes: optional string up to 1000 characters
 */
export const respondViewingRequestSchema = z.object({
  hostNotes: z
    .string()
    .max(1000, 'Host notes cannot exceed 1000 characters')
    .optional(),
});

export type RespondViewingRequestFormData = z.infer<typeof respondViewingRequestSchema>;

/**
 * Validates generalized status update
 */
export const updateViewingRequestStatusSchema = z.object({
  status: z.enum(['ACCEPTED', 'REJECTED', 'CANCELLED', 'COMPLETED']),
  hostNotes: z
    .string()
    .max(1000, 'Host notes cannot exceed 1000 characters')
    .optional(),
});
