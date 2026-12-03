import { z } from 'zod';

const SAFE_REDIRECT_URL_REGEX = /^(https?:\/\/|houserental:\/\/|exp:\/\/)/i;

export const billingCycleSchema = z.enum(['monthly', 'yearly']);

export const initializeSubscriptionSchema = z.object({
  billingCycle: billingCycleSchema,
  redirectUrl: z
    .string()
    .trim()
    .max(500, 'Redirect URL is too long')
    .refine((val) => SAFE_REDIRECT_URL_REGEX.test(val), {
      message: 'Redirect URL must use https, http, houserental, or exp scheme',
    })
    .optional(),
});

export type InitializeSubscriptionInput = z.infer<typeof initializeSubscriptionSchema>;

export const verifyPaymentParamsSchema = z.object({
  reference: z
    .string()
    .trim()
    .min(6, 'Payment reference is invalid')
    .max(120, 'Payment reference is invalid')
    .regex(/^[A-Za-z0-9_-]+$/, 'Payment reference contains invalid characters'),
});

export type VerifyPaymentParams = z.infer<typeof verifyPaymentParamsSchema>;

export const verifyPaymentQuerySchema = z.object({
  transaction_id: z
    .string()
    .trim()
    .regex(/^[0-9]+$/, 'Transaction ID must be numeric')
    .optional(),
  transactionId: z
    .string()
    .trim()
    .regex(/^[0-9]+$/, 'Transaction ID must be numeric')
    .optional(),
});

export type VerifyPaymentQuery = z.infer<typeof verifyPaymentQuerySchema>;

export const changeSubscriptionPlanSchema = z.object({
  targetPlan: z.enum(['free', 'monthly', 'yearly']),
  reason: z.string().trim().max(500, 'Reason must be at most 500 characters').optional(),
});

export type ChangeSubscriptionPlanInput = z.infer<typeof changeSubscriptionPlanSchema>;

export const cancelSubscriptionSchema = z.object({
  reason: z.string().trim().max(500, 'Reason must be at most 500 characters').optional(),
});

export type CancelSubscriptionInput = z.infer<typeof cancelSubscriptionSchema>;
