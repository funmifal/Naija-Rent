import { z } from 'zod';

/**
 * Password complexity rule per .agents/rules/security.md:
 * - Minimum 8 characters
 * - At least one uppercase letter
 * - At least one lowercase letter
 * - At least one number
 * - At least one symbol
 */
export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters long')
  .max(128, 'Password must not exceed 128 characters')
  .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
  .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
  .regex(/[0-9]/, 'Password must contain at least one number')
  .regex(/[^A-Za-z0-9]/, 'Password must contain at least one special character');

const NAME_LETTERS_ONLY_REGEX = /^[A-Za-z ]+$/;
const NAME_LETTERS_ONLY_ERROR = 'Name Must Use Only Letters';
const NAME_MIN_WORDS_ERROR = 'Please enter at least 2 names (first and last name)';

function normalizeFullName(value: string): string {
  return value.trim().replace(/ +/g, ' ');
}

function hasAtLeastTwoWords(value: string): boolean {
  const trimmedStart = value.replace(/^ +/, '');
  const firstSpaceIdx = trimmedStart.indexOf(' ');
  if (firstSpaceIdx <= 0) return false;
  return trimmedStart.slice(firstSpaceIdx).trim().length > 0;
}

export const fullNameSchema = z
  .string()
  .transform((val) => normalizeFullName(val))
  .refine((val) => val.length === 0 || NAME_LETTERS_ONLY_REGEX.test(val), {
    message: NAME_LETTERS_ONLY_ERROR,
  })
  .refine((val) => val.length === 0 || (hasAtLeastTwoWords(val) && val.split(' ').length >= 2), {
    message: NAME_MIN_WORDS_ERROR,
  })
  .pipe(z.string().min(2, 'Name must be at least 2 characters').max(150));

const normalizedEmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.string().email('Invalid email address').max(255));

export const registerSchema = z.object({
  email: normalizedEmailSchema,
  password: passwordSchema,
  name: fullNameSchema,
  phone: z.string().max(20).optional().nullable(),
  role: z
    .enum(['TENANT', 'LANDLORD', 'AGENT'], {
      errorMap: () => ({
        message: 'Public registration only permits TENANT, LANDLORD, or AGENT roles',
      }),
    })
    .default('TENANT'),
});

export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email: normalizedEmailSchema,
  password: z.string().min(1, 'Password is required'),
});

export type LoginInput = z.infer<typeof loginSchema>;

export const refreshTokenSchema = z.object({
  // Optional for web cookie-auth flow (refresh token is read from HttpOnly cookie).
  // Mobile continues to send refreshToken in the JSON body.
  refreshToken: z.string().min(1, 'Refresh token is required').optional(),
});

export type RefreshTokenInput = z.infer<typeof refreshTokenSchema>;

export const forgotPasswordSchema = z.object({
  email: normalizedEmailSchema,
});

export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;

export const resetPasswordSchema = z.object({
  token: z.string().min(1, 'Reset token is required'),
  newPassword: passwordSchema,
});

export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;

export const verifyEmailSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^[0-9]{6}$/, 'Verification code must be a 6-digit number'),
});

export type VerifyEmailInput = z.infer<typeof verifyEmailSchema>;

export const verifyEmailLinkSchema = z.object({
  token: z.string().min(16, 'Verification token is required').max(512),
});

export type VerifyEmailLinkInput = z.infer<typeof verifyEmailLinkSchema>;

export const demoLoginSchema = z.object({
  role: z.enum(['TENANT', 'LANDLORD']),
});

export type DemoLoginInput = z.infer<typeof demoLoginSchema>;

export const resendVerificationSchema = z.object({
  email: normalizedEmailSchema.optional(),
});

export type ResendVerificationInput = z.infer<typeof resendVerificationSchema>;

export const updateProfileSchema = z
  .object({
    name: fullNameSchema.optional(),
    phone: z
      .string()
      .trim()
      .regex(/^\+?[0-9\s\-()]{7,20}$/, 'Invalid phone number format')
      .nullable()
      .optional()
      .transform((val) => {
        if (val === null || val === undefined) return val;
        const cleaned = val.replace(/[\s\-()]/g, '');
        return cleaned.length > 0 ? cleaned : null;
      }),
    avatarUrl: z.string().url('Avatar URL must be a valid URL').nullable().optional(),
  })
  .strict()
  .refine(
    (data) => Object.keys(data).length > 0 && Object.values(data).some((val) => val !== undefined),
    {
      message: 'At least one field (name, phone, or avatarUrl) must be provided for update.',
    }
  );

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required'),
    newPassword: passwordSchema,
    confirmPassword: z.string().min(1, 'Confirm password is required'),
  })
  .strict()
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'New password and confirmation password do not match',
    path: ['confirmPassword'],
  })
  .refine((data) => data.currentPassword !== data.newPassword, {
    message: 'New password must be different from current password',
    path: ['newPassword'],
  });

export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
