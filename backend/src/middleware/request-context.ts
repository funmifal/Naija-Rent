import { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import { logger, ILogger } from '../lib/logger';

/* eslint-disable @typescript-eslint/no-namespace */
declare global {
  namespace Express {
    interface Request {
      id?: string;
      requestId?: string;
      logger?: ILogger;
    }
  }
}

/**
 * Validates incoming client X-Request-Id headers.
 * Must be a safe alphanumeric identifier with hyphens/underscores between 8 and 64 characters.
 * Rejects arbitrary unbounded, script-bearing, or secret-bearing strings.
 */
const SAFE_REQUEST_ID_REGEX = /^[a-zA-Z0-9_-]{8,64}$/;

export function generateRequestId(): string {
  return `req_${crypto.randomUUID()}`;
}

export function isValidRequestId(id: unknown): id is string {
  return typeof id === 'string' && SAFE_REQUEST_ID_REGEX.test(id);
}

/**
 * Middleware that guarantees every HTTP request possesses a verified, bounded request ID.
 * Sets the request ID on req.id, req.requestId, res header 'X-Request-Id', and initializes req.logger.
 */
export function requestIdMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const incomingId = req.headers['x-request-id'];
  let requestId: string;

  if (isValidRequestId(incomingId)) {
    requestId = incomingId;
  } else {
    requestId = generateRequestId();
  }

  req.id = requestId;
  req.requestId = requestId;
  req.logger = logger.child({ requestId });

  res.setHeader('X-Request-Id', requestId);
  next();
}

/**
 * Structured HTTP boundary request logging middleware.
 * Records method, safe sanitized path, status code, and execution duration in milliseconds.
 * Strictly redacts query parameters, request bodies, authorization headers, and cookies.
 */
export function httpLoggingMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const start = process.hrtime.bigint();

  res.on('finish', () => {
    const end = process.hrtime.bigint();
    const durationMs = Math.round((Number(end - start) / 1_000_000) * 100) / 100;

    // Sanitize path by removing all query parameters to prevent token or PII exposure
    const rawUrl = req.originalUrl || req.url || '';
    const safePath = rawUrl.split('?')[0] || req.path;

    const statusCode = res.statusCode;
    const logData = {
      requestId: req.id,
      method: req.method,
      path: safePath,
      statusCode,
      durationMs,
      category: 'HTTP_REQUEST_COMPLETED',
    };

    if (statusCode >= 500) {
      logger.error('HTTP request failed with server error', logData);
    } else if (statusCode >= 400) {
      logger.warn('HTTP request returned client error', logData);
    } else {
      logger.info('HTTP request completed', logData);
    }
  });

  next();
}
