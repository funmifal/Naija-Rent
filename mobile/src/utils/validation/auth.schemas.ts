import { z } from 'zod';

/**
 * House Rental — Mobile Authentication Validation Schemas
 *
 * Strictly matches backend rules in `backend/src/modules/auth/auth.schemas.ts`.
 */

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.string().email('Please enter a valid email address').max(255));

export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters long')
  .max(128, 'Password must not exceed 128 characters')
  .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
  .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
  .regex(/[0-9]/, 'Password must contain at least one number')
  .regex(/[^A-Za-z0-9]/, 'Password must contain at least one special character');

export interface PasswordRequirementItem {
  key: 'minLength' | 'lowercase' | 'uppercase' | 'number' | 'specialChar';
  label: string;
  met: boolean;
}

export function getPasswordRequirementsStatus(password: string): PasswordRequirementItem[] {
  return [
    {
      key: 'lowercase',
      label: 'Password must contain a lowercase letter',
      met: /[a-z]/.test(password),
    },
    {
      key: 'uppercase',
      label: 'Password must contain an uppercase letter',
      met: /[A-Z]/.test(password),
    },
    {
      key: 'number',
      label: 'Password must contain a number',
      met: /[0-9]/.test(password),
    },
    {
      key: 'specialChar',
      label: 'Password must contain a special character(#@>^)',
      met: /[^A-Za-z0-9]/.test(password),
    },
    {
      key: 'minLength',
      label: 'Minimum Of 8 Characters',
      met: password.length >= 8,
    },
  ];
}

export function getUnmetPasswordRequirements(password: string): PasswordRequirementItem[] {
  return getPasswordRequirementsStatus(password).filter((req) => !req.met);
}

export function getActivePasswordRequirement(password: string): PasswordRequirementItem | null {
  if (password.length === 0) return null;
  const unmet = getUnmetPasswordRequirements(password);
  return unmet[0] ?? null;
}

export const NAME_LETTERS_ONLY_ERROR = 'Name Must Use Only Letters';
export const NAME_MIN_WORDS_ERROR = 'Please enter at least 2 names (first and last name)';
export const NAME_LETTERS_ONLY_REGEX = /^[A-Za-z ]+$/;

export function normalizeFullName(value: string): string {
  return value.trim().replace(/ +/g, ' ');
}

export function extractNameWords(value: string): string[] {
  const normalized = normalizeFullName(value);
  return normalized.length > 0 ? normalized.split(' ') : [];
}

/**
 * Checks whether the name has at least two words:
 * verifies whitespace after the last character of the first word
 * and ensures another word follows it.
 */
export function hasSecondWordAfterFirst(value: string): boolean {
  const trimmedStart = value.replace(/^ +/, '');
  const firstSpaceIdx = trimmedStart.indexOf(' ');
  if (firstSpaceIdx <= 0) return false;
  return trimmedStart.slice(firstSpaceIdx).trim().length > 0;
}

export function validateNameLettersOnly(value: string): string | undefined {
  if (value.trim().length === 0) return undefined;
  return NAME_LETTERS_ONLY_REGEX.test(value) ? undefined : NAME_LETTERS_ONLY_ERROR;
}

export function validateFullName(value: string): string | undefined {
  const lettersError = validateNameLettersOnly(value);
  if (lettersError) return lettersError;

  if (value.trim().length === 0) return undefined;

  if (!hasSecondWordAfterFirst(value) || extractNameWords(value).length < 2) {
    return NAME_MIN_WORDS_ERROR;
  }

  return undefined;
}

export const EMAIL_LIVE_INVALID_ERROR = 'Enter A Valid Email Address';
export const EMAIL_DOMAIN_STARTED_REGEX = /^[^\s@]+@[^\s@]+$/;

export function validateEmailLive(value: string): string | undefined {
  const trimmed = value.trim();
  if (trimmed.length === 0) return undefined;
  return EMAIL_DOMAIN_STARTED_REGEX.test(trimmed) ? undefined : EMAIL_LIVE_INVALID_ERROR;
}

export function validateEmailField(value: string): string | undefined {
  if (value.trim().length === 0) return undefined;
  const result = emailSchema.safeParse(value);
  return result.success
    ? undefined
    : result.error.issues[0]?.message || 'Please enter a valid email address';
}

export function validatePasswordField(value: string): string | undefined {
  if (value.trim().length === 0) return undefined;
  const result = passwordSchema.safeParse(value);
  return result.success ? undefined : result.error.issues[0]?.message || 'Invalid password';
}

export function validateConfirmPasswordField(value: string, password: string): string | undefined {
  if (value.trim().length === 0) return undefined;
  return value === password ? undefined : 'Passwords do not match';
}

export const registerSchema = z
  .object({
    name: z
      .string()
      .transform((val) => normalizeFullName(val))
      .refine((val) => val.length === 0 || NAME_LETTERS_ONLY_REGEX.test(val), {
        message: NAME_LETTERS_ONLY_ERROR,
      })
      .refine((val) => val.length === 0 || (hasSecondWordAfterFirst(val) && extractNameWords(val).length >= 2), {
        message: NAME_MIN_WORDS_ERROR,
      })
      .pipe(
        z
          .string()
          .min(2, 'Name must be at least 2 characters')
          .max(150, 'Name must not exceed 150 characters')
      ),
    email: emailSchema,
    phone: z
      .string()
      .trim()
      .regex(/^\+?[0-9\s\-()]{7,20}$/, 'Invalid phone number format')
      .optional()
      .or(z.literal(''))
      .transform((val) => (val && val.length > 0 ? val.replace(/[\s\-()]/g, '') : null)),
    role: z.enum(['TENANT', 'LANDLORD', 'AGENT'], {
      errorMap: () => ({
        message: 'Please select a valid account role (Tenant, Landlord, or Agent)',
      }),
    }),
    password: passwordSchema,
    confirmPassword: z.string().min(1, 'Please confirm your password'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export type RegisterFormValues = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Password is required'),
});

export type LoginFormValues = z.infer<typeof loginSchema>;

export const forgotPasswordSchema = z.object({
  email: emailSchema,
});

export type ForgotPasswordFormValues = z.infer<typeof forgotPasswordSchema>;

export const resetPasswordSchema = z
  .object({
    token: z.string().min(1, 'Reset token is required'),
    newPassword: passwordSchema,
    confirmPassword: z.string().min(1, 'Please confirm your new password'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export type ResetPasswordFormValues = z.infer<typeof resetPasswordSchema>;

export const verifyEmailSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^[0-9]{6}$/, 'Verification code must be a 6-digit number'),
});

export type VerifyEmailFormValues = z.infer<typeof verifyEmailSchema>;

export const resendVerificationSchema = z.object({
  email: emailSchema.optional(),
});

export type ResendVerificationFormValues = z.infer<typeof resendVerificationSchema>;
