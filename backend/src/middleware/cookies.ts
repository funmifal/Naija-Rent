import { Request, Response, NextFunction } from 'express';

export type CookieMap = Record<string, string>;

function parseCookieHeader(header: string | undefined): CookieMap {
  const out: CookieMap = {};
  if (!header) return out;
  const parts = header.split(';');
  for (const part of parts) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const name = part.slice(0, idx).trim();
    const rawVal = part.slice(idx + 1).trim();
    if (!name) continue;
    try {
      out[name] = decodeURIComponent(rawVal);
    } catch {
      out[name] = rawVal;
    }
  }
  return out;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      cookies?: CookieMap;
      authTransport?: 'bearer' | 'cookie';
    }
  }
}

export function cookieParserMiddleware(req: Request, _res: Response, next: NextFunction): void {
  req.cookies = parseCookieHeader(req.headers.cookie);
  next();
}

export interface CookieOptions {
  httpOnly?: boolean;
  secure?: boolean;
  sameSite?: 'lax' | 'strict' | 'none';
  path?: string;
  domain?: string;
  maxAgeMs?: number;
}

function serializeCookie(name: string, value: string, options: CookieOptions = {}): string {
  const segments = [`${name}=${encodeURIComponent(value)}`];
  if (options.maxAgeMs !== undefined) {
    segments.push(`Max-Age=${Math.max(0, Math.floor(options.maxAgeMs / 1000))}`);
  }
  if (options.domain) segments.push(`Domain=${options.domain}`);
  segments.push(`Path=${options.path || '/'}`);
  if (options.secure) segments.push('Secure');
  if (options.httpOnly) segments.push('HttpOnly');
  const sameSite = options.sameSite ?? 'lax';
  segments.push(`SameSite=${sameSite.charAt(0).toUpperCase()}${sameSite.slice(1)}`);
  return segments.join('; ');
}

export function appendSetCookie(res: Response, name: string, value: string, options: CookieOptions = {}): void {
  const cookie = serializeCookie(name, value, options);
  const existing = res.getHeader('Set-Cookie');
  if (!existing) {
    res.setHeader('Set-Cookie', cookie);
  } else if (Array.isArray(existing)) {
    res.setHeader('Set-Cookie', [...existing, cookie]);
  } else {
    res.setHeader('Set-Cookie', [String(existing), cookie]);
  }
}

export function clearCookie(res: Response, name: string, options: CookieOptions = {}): void {
  appendSetCookie(res, name, '', { ...options, maxAgeMs: 0 });
}

export function getCookie(req: Request, name: string): string | undefined {
  return req.cookies?.[name];
}
