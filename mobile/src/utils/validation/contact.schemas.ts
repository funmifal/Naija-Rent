import { z } from 'zod';

/**
 * House Rental — In-App Contact Host Inquiry Validation Schema
 * Matches backend contactHostSchema in backend/src/modules/property/property.schemas.ts:
 * - min: 5 characters
 * - max: 1000 characters
 * - whitespace-trimmed
 * - optional phone number with format verification
 */
export const contactInquirySchema = z.object({
  message: z
    .string()
    .trim()
    .min(5, 'Message must be at least 5 characters')
    .max(1000, 'Message cannot exceed 1000 characters'),
  phone: z
    .string()
    .trim()
    .optional()
    .refine((val) => !val || /^[+0-9\s\-()]{7,20}$/.test(val), {
      message: 'Please enter a valid phone number',
    }),
});

export type ContactInquiryFormData = z.infer<typeof contactInquirySchema>;
