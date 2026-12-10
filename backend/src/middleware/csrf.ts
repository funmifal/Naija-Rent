import crypto from 'crypto';
import { Request, Response, NextFunction } from 'express';
import { env } from '../config/env';
import { ForbiddenError } from '../utils/app-error';
import { appendSetCookie, getCookie } from './cookies';

export const CSRF_COOKIE_NAME = 'hr_csrf';
export const CSRF_HEADER_NAME = 'x-csrf-token';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function isProduction(): boolean {
  return env.NODE_ENV === 'production';
}

function shouldUseSecureCookies(): boolean {
  if (env.COOKIE_SECURE === 'true') return true;
  if (env.COOKIE_SECURE === 'false') return false;
  return isProduction();
}

export function issueCsrfCookie(req: Request, res: Response): string {
  const existing = getCookie(req, CSRF_COOKIE_NAME);
  const token = existing && existing.length >= 32 ? existing : crypto.randomBytes(32).toString('hex');
  appendSetCookie(res, CSRF_COOKIE_NAME, token, {
    httpOnly: false, // must be readable by web client to send as header (double-submit pattern)
    secure: shouldUseSecureCookies(),
    sameSite: env.COOKIE_SAMESITE,
    path: '/',
    domain: env.COOKIE_DOMAIN?.trim() || undefined,
    // session-ish; keep aligned with refresh window
    maxAgeMs: env.JWT_REFRESH_EXPIRATION_DAYS * 24 * 60 * 60 * 1000,
  });
  // also expose on request for downstream
  if (!req.cookies) req.cookies = {};
  req.cookies[CSRF_COOKIE_NAME] = token;
  return token;
}

export function getOrCreateCsrfToken(req: Request, res: Response): string {
  return issueCsrfCookie(req, res);
}

function isCookieAuthenticatedRequest(req: Request): boolean {
  // If bearer is present, treat as API/mobile bearer auth (not CSRF-vulnerable via browser cookies).
  const auth = req.headers.authorization;
  if (auth && auth.startsWith('Bearer ')) return false;
  return Boolean(getCookie(req, 'hr_access') || getCookie(req, 'hr_refresh'));
}

/**
 * CSRF protection for browser cookie-authenticated requests.
 * - Only enforced when request is cookie-authenticated (no Bearer token).
 * - Uses double-submit cookie: CSRF cookie value must match X-CSRF-Token header.
 * - Safe methods are exempt.
 * - Webhook/callback routes are mounted/handled separately (and webhook has signature verification).
 */
export function csrfProtection(req: Request, res: Response, next: NextFunction): void {
  if (SAFE_METHODS.has(req.method.toUpperCase())) {
    // Ensure CSRF cookie exists for web clients
    if (!getCookie(req, CSRF_COOKIE_NAME)) {
      // don't force-set on every GET; but cheap and helps SPA bootstrap
      issueCsrfCookie(req, res);
    }
    return next();
  }

  if (!isCookieAuthenticatedRequest(req)) {
    return next();
  }

  const cookieToken = getCookie(req, CSRF_COOKIE_NAME);
  const headerToken = req.header(CSRF_HEADER_NAME);

  if (!cookieToken || !headerToken) {
    return next(new ForbiddenError('CSRF token missing'));
  }

  const a = Buffer.from(cookieToken, 'utf8');
  const b = Buffer.from(headerToken, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return next(new ForbiddenError('Invalid CSRF token'));
  }

  return next();
}
