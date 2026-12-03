import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { AppError } from '../utils/app-error';
import { env } from '../config/env';
import { logger } from '../lib/logger';

export function errorHandler(
  err: Error,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  const isProduction = env.NODE_ENV === 'production';
  const requestId = req.id;

  // 1. Handle Known Domain Application Errors
  if (err instanceof AppError) {
    logger.warn(`Application error: ${err.message}`, {
      requestId,
      category: 'APP_ERROR',
      code: err.code,
      statusCode: err.statusCode,
      details: err.details,
    });

    res.status(err.statusCode).json({
      success: false,
      error: {
        code: err.code,
        message: err.message,
        ...(err.details ? { details: err.details } : {}),
      },
    });
    return;
  }

  // 2. Handle Zod Runtime Validation Errors
  if (err instanceof ZodError) {
    logger.warn('Validation error', {
      requestId,
      category: 'VALIDATION_ERROR',
      statusCode: 422,
      errorCount: err.errors.length,
    });

    res.status(422).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Validation failed',
        details: err.errors.map((issue) => ({
          field: issue.path.join('.'),
          message: issue.message,
        })),
      },
    });
    return;
  }

  // 3. Handle Unexpected Server Errors
  logger.error('Unhandled server error', {
    requestId,
    category: 'INTERNAL_SERVER_ERROR',
    statusCode: 500,
    error: {
      name: err.name,
      message: err.message,
      ...(isProduction ? {} : { stack: err.stack }),
    },
  });

  res.status(500).json({
    success: false,
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: isProduction ? 'An unexpected server error occurred' : err.message,
      ...(isProduction ? {} : { stack: err.stack }),
    },
  });
}
