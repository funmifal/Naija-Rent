import dotenv from 'dotenv';
import path from 'path';
import { z } from 'zod';

// Ensure test environment uses test.db
if (process.env.NODE_ENV === 'test') {
  if (!process.env.DATABASE_URL || process.env.DATABASE_URL.includes('dev.db')) {
    process.env.DATABASE_URL = 'file:./test.db';
  }
}

// Load environment variables from backend/.env
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

// Re-check test environment in case dotenv populated dev.db
if (process.env.NODE_ENV === 'test') {
  if (!process.env.DATABASE_URL || process.env.DATABASE_URL.includes('dev.db')) {
    process.env.DATABASE_URL = 'file:./test.db';
  }
}

export const KNOWN_DEV_PLACEHOLDERS = [
  'dev_jwt_access_secret_key_at_least_32_chars_long_1234567890',
  'dev_jwt_refresh_secret_key_at_least_32_chars_long_1234567890',
  'development-cloud',
  'dev-cloud',
  'development-api-key',
  'dev-api-key',
  'development-api-secret',
  'dev-api-secret',
  'secret',
  'changeme',
  'change-me',
  'password',
  '12345678',
  'dev-resend-key',
  're_placeholder',
  'resend_api_key',
];

/**
 * Base environment schema with defaults for development and test.
 */
const baseEnvSchema = z.object({
  PORT: z.coerce.number().int().positive().default(5000),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required').default('file:./dev.db'),
  CORS_ORIGIN: z.string().default('http://localhost:3000,http://localhost:8081'),
  // Reverse proxy trust (set to 1/true when behind Nginx/Render/Heroku/etc. so req.ip and secure cookies work safely)
  TRUST_PROXY: z.string().default('false'),
  COOKIE_SECURE: z.enum(['true', 'false', 'auto']).default('auto'),
  COOKIE_DOMAIN: z.string().optional(),
  COOKIE_SAMESITE: z.enum(['lax', 'strict', 'none']).default('lax'),
  JWT_SECRET: z.string().default('dev_jwt_access_secret_key_at_least_32_chars_long_1234567890'),
  // Note: Refresh tokens are 40-byte cryptographically random hex strings hashed with SHA-256 in DB.
  // JWT_REFRESH_SECRET is kept optional for backward compatibility with existing env files.
  JWT_REFRESH_SECRET: z.string().optional(),
  JWT_ACCESS_EXPIRATION: z.string().default('15m'),
  JWT_REFRESH_EXPIRATION_DAYS: z.coerce.number().int().positive().default(7),
  PASSWORD_RESET_EXPIRATION_MINUTES: z.coerce.number().int().positive().default(15),
  CLOUDINARY_CLOUD_NAME: z.string().default('dev-cloud'),
  CLOUDINARY_API_KEY: z.string().default('dev-api-key'),
  CLOUDINARY_API_SECRET: z.string().default('dev-api-secret'),
  MAX_IMAGE_FILE_SIZE_BYTES: z.coerce.number().int().positive().default(5 * 1024 * 1024),
  USE_MOCK_STORAGE: z.enum(['true', 'false']).optional(),
  EMAIL_PROVIDER: z.enum(['nodemailer', 'resend', 'mock']).default('mock'),
  EMAIL_FROM: z.string().default('House Rental <noreply@houserental.ng>'),
  RESEND_API_KEY: z.string().optional(),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_SECURE: z.enum(['true', 'false']).default('false'),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  PASSWORD_RESET_URL_BASE: z.string().default('https://app.houserental.ng/reset-password'),
  EMAIL_VERIFICATION_EXPIRATION_HOURS: z.coerce.number().int().positive().default(24),
  EMAIL_VERIFICATION_EXPIRATION_MINUTES: z.coerce.number().int().positive().default(15),
  EMAIL_VERIFICATION_URL_BASE: z.string().default('https://app.houserental.ng/verify-email'),
  DEMO_ACCESS_ENABLED: z.enum(['true', 'false']).default('false'),
  DEMO_TENANT_EMAIL: z.string().email().default('demo-tenant@houserental.ng'),
  DEMO_LANDLORD_EMAIL: z.string().email().default('demo-landlord@houserental.ng'),
  FLUTTERWAVE_BASE_URL: z.string().default('https://api.flutterwave.com/v3'),
  FLUTTERWAVE_CURRENCY: z.string().default('NGN'),
  FLUTTERWAVE_PUBLIC_KEY: z.string().optional(),
  FLUTTERWAVE_SECRET_KEY: z.string().optional(),
  FLUTTERWAVE_ENCRYPTION_KEY: z.string().optional(),
  FLUTTERWAVE_WEBHOOK_SECRET_HASH: z.string().optional(),
  FLUTTERWAVE_MONTHLY_PLAN_ID: z.string().optional(),
  FLUTTERWAVE_YEARLY_PLAN_ID: z.string().optional(),
  FLUTTERWAVE_REDIRECT_URL: z.string().optional(),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error', 'silent']).default('info'),
});

export type EnvConfig = z.infer<typeof baseEnvSchema>;

export function parseTrustProxy(value: string | undefined): boolean | number | string {
  const raw = (value ?? 'false').trim().toLowerCase();
  if (raw === 'true') return true;
  if (raw === 'false' || raw === '') return false;
  if (/^\d+$/.test(raw)) return parseInt(raw, 10);
  return raw; // named proxy (e.g. loopback) - express accepts string
}



export interface ValidationErrorDetail {
  variable: string;
  message: string;
}

export interface EnvValidationResult {
  success: boolean;
  data?: EnvConfig;
  errors?: ValidationErrorDetail[];
}

/**
 * Validates environment variables with strict production security rules.
 * Never outputs secret values in error messages.
 */
export function validateEnv(rawEnv: Record<string, unknown>): EnvValidationResult {
  const isProduction = rawEnv.NODE_ENV === 'production';
  const errors: ValidationErrorDetail[] = [];

  // Parse against base schema
  const parsed = baseEnvSchema.safeParse(rawEnv);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      errors.push({
        variable: issue.path.join('.'),
        message: issue.message,
      });
    }
    return { success: false, errors };
  }

  const data = parsed.data;

  // Strict production security validations (FR-P1-01)
  if (isProduction) {
    // 0. CORS origin hardening (web cookie auth)
    const corsRaw = typeof rawEnv.CORS_ORIGIN === 'string' ? rawEnv.CORS_ORIGIN : data.CORS_ORIGIN;
    const corsOrigins = corsRaw.split(',').map((o) => o.trim()).filter(Boolean);
    if (corsOrigins.length === 0) {
      errors.push({ variable: 'CORS_ORIGIN', message: 'CORS_ORIGIN must include at least one allowed frontend origin in production' });
    }
    if (corsOrigins.some((o) => o === '*')) {
      errors.push({ variable: 'CORS_ORIGIN', message: 'CORS_ORIGIN cannot contain wildcard "*" in production when credentialed requests/cookies are used' });
    }
    for (const origin of corsOrigins) {
      try {
        const u = new URL(origin);
        if (u.protocol !== 'https:') {
          errors.push({ variable: 'CORS_ORIGIN', message: `CORS_ORIGIN "${origin}" must use https:// in production` });
        }
      } catch {
        errors.push({ variable: 'CORS_ORIGIN', message: `CORS_ORIGIN "${origin}" must be a valid absolute origin URL` });
      }
    }

    // 0b. Cookie/proxy hardening
    if (data.COOKIE_SECURE === 'false') {
      errors.push({ variable: 'COOKIE_SECURE', message: 'COOKIE_SECURE cannot be "false" in production (use "auto" or "true" over HTTPS)' });
    }
    if (data.COOKIE_SAMESITE === 'none' && data.COOKIE_SECURE !== 'false') {
      // SameSite=None requires Secure; auto/true satisfy this in prod, but we keep explicit note.
    }
    const trustProxyRaw = (typeof rawEnv.TRUST_PROXY === 'string' ? rawEnv.TRUST_PROXY : String(data.TRUST_PROXY)).trim().toLowerCase();
    if (trustProxyRaw === '' || trustProxyRaw === 'false' || trustProxyRaw === '0') {
      // Not an error (some direct deployments), but unsafe behind reverse proxy. Leave as warning via logs? no logging here.
      // Enforce safer default for common hosted setup by requiring explicit acknowledgement is not possible here; keep allowed.
    }

    // 1. JWT_SECRET verification
    const rawJwtSecret = typeof rawEnv.JWT_SECRET === 'string' ? rawEnv.JWT_SECRET.trim() : '';
    if (!rawJwtSecret) {
      errors.push({
        variable: 'JWT_SECRET',
        message: 'JWT_SECRET is mandatory in production and must be provided via environment variables',
      });
    } else {
      if (rawJwtSecret.length < 32) {
        errors.push({
          variable: 'JWT_SECRET',
          message: 'JWT_SECRET must be at least 32 characters long in production',
        });
      }

      const isPlaceholder = KNOWN_DEV_PLACEHOLDERS.some((p) =>
        rawJwtSecret.toLowerCase().includes(p.toLowerCase())
      );
      if (isPlaceholder) {
        errors.push({
          variable: 'JWT_SECRET',
          message: 'JWT_SECRET cannot use known development placeholders or weak default values in production',
        });
      }

      // Check character diversity (at least 8 distinct characters)
      const uniqueChars = new Set(rawJwtSecret).size;
      if (uniqueChars < 8) {
        errors.push({
          variable: 'JWT_SECRET',
          message: 'JWT_SECRET lacks sufficient entropy / character diversity in production',
        });
      }
    }

    // 2. Cloudinary credentials verification (FR-P1-02)
    const rawCloudName = typeof rawEnv.CLOUDINARY_CLOUD_NAME === 'string' ? rawEnv.CLOUDINARY_CLOUD_NAME.trim() : '';
    if (!rawCloudName || KNOWN_DEV_PLACEHOLDERS.includes(rawCloudName.toLowerCase())) {
      errors.push({
        variable: 'CLOUDINARY_CLOUD_NAME',
        message: 'CLOUDINARY_CLOUD_NAME must be a valid non-placeholder production cloud name',
      });
    }

    const rawApiKey = typeof rawEnv.CLOUDINARY_API_KEY === 'string' ? rawEnv.CLOUDINARY_API_KEY.trim() : '';
    if (!rawApiKey || KNOWN_DEV_PLACEHOLDERS.includes(rawApiKey.toLowerCase())) {
      errors.push({
        variable: 'CLOUDINARY_API_KEY',
        message: 'CLOUDINARY_API_KEY must be a valid non-placeholder production API key',
      });
    }

    const rawApiSecret = typeof rawEnv.CLOUDINARY_API_SECRET === 'string' ? rawEnv.CLOUDINARY_API_SECRET.trim() : '';
    if (!rawApiSecret || KNOWN_DEV_PLACEHOLDERS.includes(rawApiSecret.toLowerCase())) {
      errors.push({
        variable: 'CLOUDINARY_API_SECRET',
        message: 'CLOUDINARY_API_SECRET must be a valid non-placeholder production API secret',
      });
    }

    // 3. Forbid mock storage in production
    if (rawEnv.USE_MOCK_STORAGE === 'true') {
      errors.push({
        variable: 'USE_MOCK_STORAGE',
        message: 'USE_MOCK_STORAGE cannot be enabled in production environment',
      });
    }

    // 4. DATABASE_URL validation (provider-aware)
    const dbUrlLower = data.DATABASE_URL.toLowerCase().trim();
    const isSqliteUrl = dbUrlLower.startsWith('file:') || dbUrlLower.startsWith('sqlite:');
    const isPostgresUrl = dbUrlLower.startsWith('postgres://') || dbUrlLower.startsWith('postgresql://');

    if (!isSqliteUrl && !isPostgresUrl) {
      errors.push({
        variable: 'DATABASE_URL',
        message: 'DATABASE_URL must be a SQLite (file:) URL for local/test or a PostgreSQL (postgresql://) URL for production',
      });
    }

    if (dbUrlLower.includes('test.db') || dbUrlLower.includes('test.sqlite')) {
      errors.push({
        variable: 'DATABASE_URL',
        message: 'DATABASE_URL cannot point to a test database in production',
      });
    }

    // Production must use PostgreSQL (separate production schema/migrations).
    // SQLite remains supported for local development and automated tests only.
    if (isSqliteUrl) {
      errors.push({
        variable: 'DATABASE_URL',
        message: 'Production requires a PostgreSQL DATABASE_URL (postgresql://...). SQLite is reserved for local development/tests; use the PostgreSQL schema at prisma/postgresql/schema.prisma.',
      });
    }

    // 5. Production Email Configuration (FR-P2-01, AUDIT-SEC-P2-06)
    const rawEmailProvider = typeof rawEnv.EMAIL_PROVIDER === 'string' ? rawEnv.EMAIL_PROVIDER.trim() : data.EMAIL_PROVIDER;
    if (rawEmailProvider === 'mock') {
      errors.push({
        variable: 'EMAIL_PROVIDER',
        message: 'EMAIL_PROVIDER cannot be set to "mock" in production environment (nodemailer or resend provider required)',
      });
    } else if (rawEmailProvider === 'nodemailer') {
      const smtpChecks: Array<[string, unknown]> = [
        ['SMTP_HOST', rawEnv.SMTP_HOST],
        ['SMTP_USER', rawEnv.SMTP_USER],
        ['SMTP_PASS', rawEnv.SMTP_PASS],
      ];
      for (const [varName, rawVal] of smtpChecks) {
        const strVal = typeof rawVal === 'string' ? rawVal.trim() : '';
        if (!strVal) {
          errors.push({
            variable: varName,
            message: `${varName} is mandatory in production when EMAIL_PROVIDER is "nodemailer"`,
          });
        }
      }
    } else {
      const rawResendApiKey = typeof rawEnv.RESEND_API_KEY === 'string' ? rawEnv.RESEND_API_KEY.trim() : '';
      if (!rawResendApiKey) {
        errors.push({
          variable: 'RESEND_API_KEY',
          message: 'RESEND_API_KEY is mandatory in production and must be provided via environment variables',
        });
      } else {
        const isPlaceholder = KNOWN_DEV_PLACEHOLDERS.some((p) =>
          rawResendApiKey.toLowerCase().includes(p.toLowerCase())
        );
        if (isPlaceholder) {
          errors.push({
            variable: 'RESEND_API_KEY',
            message: 'RESEND_API_KEY cannot use known development placeholders or weak default values in production',
          });
        }
      }
    }

    const rawEmailFrom = typeof rawEnv.EMAIL_FROM === 'string' ? rawEnv.EMAIL_FROM.trim() : '';
    if (!rawEmailFrom) {
      errors.push({
        variable: 'EMAIL_FROM',
        message: 'EMAIL_FROM is mandatory in production and must be provided via environment variables',
      });
    } else {
      const emailRegex = /^(?:[^<@>]+<[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}>|[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})$/;
      if (!emailRegex.test(rawEmailFrom)) {
        errors.push({
          variable: 'EMAIL_FROM',
          message: 'EMAIL_FROM must be a valid email address (e.g. "noreply@domain.com") or display name format (e.g. "Name <noreply@domain.com>") in production',
        });
      }
    }

    // 6. Production Action URL Base verification (AUDIT-SEC-P2-04)
    const verifyBase = (typeof rawEnv.EMAIL_VERIFICATION_URL_BASE === 'string' ? rawEnv.EMAIL_VERIFICATION_URL_BASE.trim() : data.EMAIL_VERIFICATION_URL_BASE);
    try {
      const verifyUrl = new URL(verifyBase);
      if (verifyUrl.protocol !== 'https:') {
        errors.push({ variable: 'EMAIL_VERIFICATION_URL_BASE', message: 'EMAIL_VERIFICATION_URL_BASE must use https:// in production' });
      }
      if (verifyUrl.pathname.includes('/api/')) {
        errors.push({ variable: 'EMAIL_VERIFICATION_URL_BASE', message: 'EMAIL_VERIFICATION_URL_BASE must point to the frontend verify-email page, not a backend API URL' });
      }
    } catch {
      errors.push({ variable: 'EMAIL_VERIFICATION_URL_BASE', message: 'EMAIL_VERIFICATION_URL_BASE must be a valid absolute HTTPS URL in production' });
    }

    const urlChecks: Array<[string, string]> = [
      [
        'PASSWORD_RESET_URL_BASE',
        typeof rawEnv.PASSWORD_RESET_URL_BASE === 'string'
          ? rawEnv.PASSWORD_RESET_URL_BASE.trim()
          : data.PASSWORD_RESET_URL_BASE,
      ],
      [
        'EMAIL_VERIFICATION_URL_BASE',
        typeof rawEnv.EMAIL_VERIFICATION_URL_BASE === 'string'
          ? rawEnv.EMAIL_VERIFICATION_URL_BASE.trim()
          : data.EMAIL_VERIFICATION_URL_BASE,
      ],
    ];

    for (const [variable, rawUrlBase] of urlChecks) {
      try {
        const parsedUrl = new URL(rawUrlBase);
        if (parsedUrl.protocol !== 'https:') {
          errors.push({
            variable,
            message: `${variable} must use a secure HTTPS protocol in production`,
          });
        }
        if (parsedUrl.search && parsedUrl.search.length > 0) {
          errors.push({
            variable,
            message: `${variable} cannot contain pre-existing query parameters`,
          });
        }
        if (parsedUrl.hash && parsedUrl.hash.length > 0) {
          errors.push({
            variable,
            message: `${variable} cannot contain URL fragments (#)`,
          });
        }
      } catch {
        errors.push({
          variable,
          message: `${variable} must be a valid absolute URL`,
        });
      }
    }
  }

  if (errors.length > 0) {
    return { success: false, errors };
  }

  return { success: true, data };
}

// Execute validation on current process.env
const validated = validateEnv(process.env);

if (!validated.success) {
  console.error('❌ Environment configuration validation failed:');
  console.error(JSON.stringify(validated.errors, null, 2));
  process.exit(1);
}

export const env: EnvConfig = validated.data!;
