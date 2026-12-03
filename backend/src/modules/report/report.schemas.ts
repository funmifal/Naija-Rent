import { z } from 'zod';

export const REPORT_REASONS = [
  'FRAUD',
  'SPAM',
  'HARASSMENT',
  'INAPPROPRIATE_CONTENT',
  'INACCURATE_INFORMATION',
  'UNAVAILABLE_LISTING',
  'IMPERSONATION',
  'OTHER',
] as const;

export const createReportSchema = z
  .object({
    propertyId: z.string().uuid({ message: 'Property ID must be a valid UUID' }).optional(),
    reportedUserId: z.string().uuid({ message: 'Reported user ID must be a valid UUID' }).optional(),
    reason: z.enum(REPORT_REASONS, {
      errorMap: () => ({
        message: `Reason must be one of: ${REPORT_REASONS.join(', ')}`,
      }),
    }),
    description: z
      .string()
      .trim()
      .max(2000, 'Description cannot exceed 2000 characters')
      .optional()
      .default(''),
  })
  .refine(
    (data) =>
      (data.propertyId && !data.reportedUserId) ||
      (!data.propertyId && data.reportedUserId),
    {
      message: 'Exactly one target must be provided: either propertyId or reportedUserId',
      path: ['target'],
    }
  );

export const reportIdParamSchema = z.object({
  id: z.string().uuid({ message: 'Report ID must be a valid UUID' }),
});

export const adminReportQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  status: z.enum(['PENDING', 'UNDER_REVIEW', 'RESOLVED', 'DISMISSED']).optional(),
  reason: z.enum(REPORT_REASONS).optional(),
  targetType: z.enum(['PROPERTY', 'USER']).optional(),
  search: z.string().trim().min(1).optional(),
  sortBy: z.enum(['createdAt', 'updatedAt', 'status']).default('createdAt'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
});

export const updateReportStatusSchema = z.object({
  status: z.enum(['PENDING', 'UNDER_REVIEW', 'RESOLVED', 'DISMISSED'], {
    errorMap: () => ({
      message: "Status must be one of: 'PENDING', 'UNDER_REVIEW', 'RESOLVED', 'DISMISSED'",
    }),
  }),
  resolutionNotes: z.string().trim().max(1000).optional(),
});

export type CreateReportInput = z.infer<typeof createReportSchema>;
export type ReportIdParam = z.infer<typeof reportIdParamSchema>;
export type AdminReportQueryParams = z.infer<typeof adminReportQuerySchema>;
export type UpdateReportStatusInput = z.infer<typeof updateReportStatusSchema>;
