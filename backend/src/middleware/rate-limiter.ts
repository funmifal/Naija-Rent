import { Request } from 'express';
import rateLimit from 'express-rate-limit';
import { env } from '../config/env';

interface AuthenticatedRequest extends Request {
  user?: {
    id: string;
    role: string;
    email: string;
  };
}

/**
 * Skip predicate:
 * In test environment, skips rate limits unless 'x-enforce-rate-limit: true' is passed.
 * This ensures existing functional integration suites run cleanly while allowing deterministic testing.
 */
const shouldSkip = (req: Request): boolean => {
  if (process.env.NODE_ENV === 'test' || env.NODE_ENV === 'test') {
    return req.headers['x-enforce-rate-limit'] !== 'true';
  }
  return false;
};

/**
 * Key generator:
 * Uses authenticated user ID when available to prevent IP hopping abuse.
 * Falls back to client IP derived strictly from socket address (untrusted headers ignored).
 */
const userOrIpKey = (prefix: string) => (req: Request): string => {
  const authReq = req as AuthenticatedRequest;
  if (authReq.user && authReq.user.id) {
    return `${prefix}:user:${authReq.user.id}`;
  }
  return `${prefix}:ip:${req.ip || req.socket.remoteAddress || 'unknown'}`;
};

/**
 * 1. Authentication Endpoints Rate Limiter (FR-01, FR-02)
 * Window: 15 minutes | Max: 15 requests
 */
export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  validate: false,
  skip: shouldSkip,
  keyGenerator: (req) => `auth:ip:${req.ip || req.socket.remoteAddress || 'unknown'}`,
  message: {
    success: false,
    error: {
      code: 'TOO_MANY_REQUESTS',
      message: 'Too many authentication attempts. Please try again after 15 minutes.',
    },
  },
});

/**
 * 2. Password Reset Requests Rate Limiter (FR-04)
 * Window: 1 hour | Max: 5 requests
 */
export const passwordResetRateLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  validate: false,
  skip: shouldSkip,
  keyGenerator: (req) => `reset:ip:${req.ip || req.socket.remoteAddress || 'unknown'}`,
  message: {
    success: false,
    error: {
      code: 'TOO_MANY_REQUESTS',
      message: 'Too many password reset requests. Please try again later.',
    },
  },
});

/**
 * 3. Property Image Uploads Rate Limiter (FR-P1-03 / DOS-HIGH-02)
 * Applied to POST /api/v1/properties/:id/images and POST /api/v1/properties/:id/images/stage
 * Window: 15 minutes | Max: 30 requests per authenticated user / IP
 * Applied BEFORE multipart parsing to prevent memory consumption and Cloudinary quota exhaustion.
 */
export const uploadRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  validate: false,
  skip: shouldSkip,
  keyGenerator: userOrIpKey('upload'),
  message: {
    success: false,
    error: {
      code: 'TOO_MANY_REQUESTS',
      message: 'Upload rate limit exceeded. Please try again after 15 minutes.',
    },
  },
});

/**
 * 4. Public Property Search Rate Limiter (FR-P1-03 / DOS-HIGH-02)
 * Applied to GET /api/v1/properties
 * Window: 1 minute | Max: 60 requests per IP
 * Discourages automated scraping and search DoS while allowing seamless browsing.
 */
export const propertySearchRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  validate: false,
  skip: shouldSkip,
  keyGenerator: (req) => `search:ip:${req.ip || req.socket.remoteAddress || 'unknown'}`,
  message: {
    success: false,
    error: {
      code: 'TOO_MANY_REQUESTS',
      message: 'Too many property search requests. Please slow down.',
    },
  },
});

/**
 * 5. Report Submissions Rate Limiter (FR-P1-03 / DOS-HIGH-02)
 * Applied to POST /api/v1/reports
 * Window: 15 minutes | Max: 10 reports per authenticated user / IP
 * Protects administration queues and database from malicious report flooding.
 */
export const reportRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  validate: false,
  skip: shouldSkip,
  keyGenerator: userOrIpKey('report'),
  message: {
    success: false,
    error: {
      code: 'TOO_MANY_REQUESTS',
      message: 'Too many report submissions. Please try again later.',
    },
  },
});

/**
 * 6. Payment & Subscription Checkout Rate Limiter (Financial Security)
 * Applied to POST /api/v1/payments/subscribe/initialize and GET /api/v1/payments/verify/:reference
 * Window: 15 minutes | Max: 10 requests per authenticated user / IP
 */
export const paymentRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  validate: false,
  skip: shouldSkip,
  keyGenerator: userOrIpKey('payment'),
  message: {
    success: false,
    error: {
      code: 'TOO_MANY_REQUESTS',
      message: 'Too many payment requests. Please wait a few minutes and try again.',
    },
  },
});

/**
 * 7. Payment Webhook Rate Limiter
 * Window: 5 minutes | Max: 120 requests per IP
 */
export const paymentWebhookRateLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  validate: false,
  skip: shouldSkip,
  keyGenerator: (req) => `payment-webhook:ip:${req.ip || req.socket.remoteAddress || 'unknown'}`,
  message: {
    success: false,
    error: {
      code: 'TOO_MANY_REQUESTS',
      message: 'Too many webhook requests.',
    },
  },
});
