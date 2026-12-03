import { z } from 'zod';
import { REPORT_REASONS } from '../../types/report.types';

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

export const updateReportStatusSchema = z.object({
  status: z.enum(['PENDING', 'UNDER_REVIEW', 'RESOLVED', 'DISMISSED'], {
    errorMap: () => ({
      message: "Status must be one of: 'PENDING', 'UNDER_REVIEW', 'RESOLVED', 'DISMISSED'",
    }),
  }),
  resolutionNotes: z.string().trim().max(1000, 'Resolution notes cannot exceed 1000 characters').optional(),
});
