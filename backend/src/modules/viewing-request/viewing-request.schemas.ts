import { z } from 'zod';

export const viewingRequestStatusEnum = z.enum([
  'PENDING',
  'ACCEPTED',
  'REJECTED',
  'CANCELLED',
  'COMPLETED',
]);

export const createViewingRequestSchema = z.object({
  propertyId: z.string().uuid('Property ID must be a valid UUID'),
  requestedAt: z
    .string()
    .datetime({ message: 'requestedAt must be a valid ISO 8601 UTC datetime string' })
    .refine((val) => new Date(val).getTime() > Date.now(), {
      message: 'Viewing request date must be strictly in the future',
    }),
  message: z.string().max(1000, 'Message cannot exceed 1000 characters').optional(),
});

export const respondViewingRequestSchema = z.object({
  hostNotes: z.string().max(1000, 'Host notes cannot exceed 1000 characters').optional(),
});

export const updateViewingRequestStatusSchema = z.object({
  status: z.enum(['ACCEPTED', 'REJECTED', 'CANCELLED', 'COMPLETED']),
  hostNotes: z.string().max(1000, 'Host notes cannot exceed 1000 characters').optional(),
});

export const viewingRequestQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  status: viewingRequestStatusEnum.optional(),
  propertyId: z.string().uuid().optional(),
});

export const viewingRequestIdParamSchema = z.object({
  id: z.string().uuid('Viewing request ID must be a valid UUID'),
});
