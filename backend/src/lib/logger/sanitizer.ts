/**
 * Security-focused log sanitizer that prevents accidental leakage of:
 * - Passwords and password hashes
 * - JWT access tokens and refresh tokens
 * - Password reset tokens and reset URLs
 * - Cloudinary, Resend, and Flutterwave API keys / secrets
 * - Raw authorization headers, cookies, and bearer tokens
 * - Recipient email addresses in security/operational failure logs
 */

const SENSITIVE_KEY_PATTERNS = [
  /password/i,
  /passwordhash/i,
  /secret/i,
  /apikey/i,
  /api_key/i,
  /token/i,
  /refreshtoken/i,
  /accesstoken/i,
  /resettoken/i,
  /authorization/i,
  /cookie/i,
  /set-cookie/i,
  /card/i,
  /creditcard/i,
  /cvv/i,
  /pan/i,
  /pin/i,
  /credential/i,
  /privatekey/i,
  /certificate/i,
];

const BEARER_TOKEN_REGEX = /bearer\s+[a-zA-Z0-9_.-]+/gi;
const JWT_TOKEN_REGEX = /eyJ[a-zA-Z0-9_-]{8,}\.eyJ[a-zA-Z0-9_-]{8,}\.[a-zA-Z0-9_-]+/g;
const URL_QUERY_TOKEN_REGEX = /([?&](?:token|accessToken|refreshToken|resetToken|api_key|apiKey)=)[^&]+/gi;
const EMAIL_REGEX = /([a-zA-Z0-9._%+-]+)@([a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/g;

/**
 * Masks an email address to protect PII in operational logs.
 * Example: 'test.user@example.com' -> 't***@example.com'
 */
export function maskEmail(email: string): string {
  if (!email || typeof email !== 'string') return '';
  const parts = email.split('@');
  if (parts.length !== 2) return '[REDACTED_EMAIL]';
  const [local, domain] = parts;
  if (!local || !domain) return '[REDACTED_EMAIL]';
  const firstChar = local.charAt(0);
  return `${firstChar}***@${domain}`;
}

/**
 * Sanitizes a string value by redacting known token patterns and sensitive substrings.
 */
export function sanitizeString(val: string): string {
  let sanitized = val;
  if (BEARER_TOKEN_REGEX.test(sanitized)) {
    sanitized = sanitized.replace(BEARER_TOKEN_REGEX, 'Bearer [REDACTED]');
  }
  if (JWT_TOKEN_REGEX.test(sanitized)) {
    sanitized = sanitized.replace(JWT_TOKEN_REGEX, '[REDACTED_JWT]');
  }
  if (URL_QUERY_TOKEN_REGEX.test(sanitized)) {
    sanitized = sanitized.replace(URL_QUERY_TOKEN_REGEX, '$1[REDACTED]');
  }
  if (EMAIL_REGEX.test(sanitized)) {
    sanitized = sanitized.replace(EMAIL_REGEX, (_match, local, domain) => {
      const firstChar = (local as string).charAt(0);
      return `${firstChar}***@${domain}`;
    });
  }
  return sanitized;
}

/**
 * Redacts email addresses in a string when anonymization/PII protection is required.
 */
export function redactEmailsInString(val: string): string {
  return val.replace(EMAIL_REGEX, '[REDACTED_EMAIL]');
}

/**
 * Deeply sanitizes arbitrary metadata objects before log serialization.
 * Strips sensitive keys, circular references, masks emails, and limits object depth.
 */
export function sanitizeContext(
  obj: unknown,
  depth = 0,
  seen = new WeakSet<object>(),
  environment?: string
): unknown {
  if (depth > 6) {
    return '[MAX_DEPTH_REACHED]';
  }

  if (obj === null || obj === undefined) {
    return obj;
  }

  if (typeof obj === 'string') {
    return sanitizeString(obj);
  }

  if (typeof obj === 'number' || typeof obj === 'boolean' || typeof obj === 'bigint') {
    return obj;
  }

  if (obj instanceof Error) {
    const isProd = environment === 'production' || process.env.NODE_ENV === 'production';
    return {
      name: obj.name,
      message: sanitizeString(obj.message),
      ...(isProd ? {} : { stack: sanitizeString(obj.stack || '') }),
    };
  }

  if (Array.isArray(obj)) {
    return obj.map((item) => sanitizeContext(item, depth + 1, seen, environment));
  }

  if (typeof obj === 'object') {
    if (seen.has(obj as object)) {
      return '[CIRCULAR]';
    }
    seen.add(obj as object);

    const result: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(obj)) {
      const isSensitiveKey = SENSITIVE_KEY_PATTERNS.some((pattern) => pattern.test(key));
      if (isSensitiveKey) {
        if (val !== null && typeof val === 'object') {
          result[key] = sanitizeContext(val, depth + 1, seen, environment);
        } else {
          result[key] = '[REDACTED]';
        }
      } else if (typeof val === 'string' && /email|recipient/i.test(key) && val.includes('@')) {
        result[key] = maskEmail(val);
      } else {
        result[key] = sanitizeContext(val, depth + 1, seen, environment);
      }
    }
    return result;
  }

  return String(obj);
}

/**
 * Alias for sanitizeContext for backward and test compatibility.
 */
export const sanitizeLogContext = sanitizeContext;
