import { Request, Response, NextFunction } from 'express';
import { JsonWebTokenError, TokenExpiredError } from 'jsonwebtoken';
import { verifyAccessToken } from '../utils/token';
import { UnauthorizedError, ForbiddenError } from '../utils/app-error';
import { prisma } from '../lib/prisma';

// Declaration merging for Express Request to attach trusted auth user context
/* eslint-disable @typescript-eslint/no-namespace */
declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        email: string;
        role: string;
        isDemo?: boolean;
      };
      authTransport?: 'bearer' | 'cookie';
    }
  }
}
/* eslint-enable @typescript-eslint/no-namespace */

/**
 * Reusable Authentication Middleware.
 * Validates the JWT Bearer token and verifies user status in the database.
 * If user is suspended, immediately blocks request with 403 Forbidden.
 * Attaches trusted user identity to req.user.
 */
export async function requireAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization;
  let token: string | undefined;
  let transport: 'bearer' | 'cookie' | undefined;

  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.substring(7).trim();
    transport = 'bearer';
  } else if (req.cookies?.hr_access) {
    token = req.cookies.hr_access;
    transport = 'cookie';
  }

  if (!token) {
    return next(new UnauthorizedError('Authentication token is required'));
  }

  try {
    const payload = verifyAccessToken(token);

    // Immediate Suspension Enforcement & User Validity Check
    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        email: true,
        role: true,
        isSuspended: true,
        isDemo: true,
      },
    });

    if (!user) {
      return next(new UnauthorizedError('User account no longer exists'));
    }

    if (user.isSuspended) {
      return next(new ForbiddenError('Your account has been suspended. Please contact support.'));
    }

    // Attach trusted server-side authentication context
    req.user = {
      id: user.id,
      email: user.email,
      role: user.role,
      isDemo: user.isDemo === true,
    };
    req.authTransport = transport;

    next();
  } catch (error) {
    if (error instanceof TokenExpiredError) {
      return next(new UnauthorizedError('Authentication token has expired'));
    }
    if (error instanceof JsonWebTokenError) {
      return next(new UnauthorizedError('Invalid authentication token'));
    }
    if (error instanceof ForbiddenError || error instanceof UnauthorizedError) {
      return next(error);
    }
    return next(new UnauthorizedError('Authentication failed'));
  }
}

/**
 * Optional Authentication Middleware.
 * If a valid Bearer token is present, checks user validity and attaches trusted context to req.user.
 * If no authorization header is provided, leaves req.user undefined and continues.
 * If token belongs to a suspended user, rejects with 403 Forbidden.
 * If an invalid or expired token is provided, passes UnauthorizedError.
 */
export async function optionalAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next();
  }

  const token = authHeader.substring(7).trim();
  if (!token) {
    return next();
  }

  try {
    const payload = verifyAccessToken(token);

    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        email: true,
        role: true,
        isSuspended: true,
        isDemo: true,
      },
    });

    if (!user) {
      return next(new UnauthorizedError('User account no longer exists'));
    }

    if (user.isSuspended) {
      return next(new ForbiddenError('Your account has been suspended. Please contact support.'));
    }

    req.user = {
      id: user.id,
      email: user.email,
      role: user.role,
      isDemo: user.isDemo === true,
    };
    next();
  } catch (error) {
    if (error instanceof TokenExpiredError) {
      return next(new UnauthorizedError('Authentication token has expired'));
    }
    if (error instanceof JsonWebTokenError) {
      return next(new UnauthorizedError('Invalid authentication token'));
    }
    if (error instanceof ForbiddenError || error instanceof UnauthorizedError) {
      return next(error);
    }
    return next(new UnauthorizedError('Authentication failed'));
  }
}

/**
 * Role-Based Access Control (RBAC) Middleware.
 * Enforces role restrictions using the trusted authenticated context.
 */
export function requireRole(...allowedRoles: string[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      throw new UnauthorizedError('Authentication required');
    }

    if (!allowedRoles.includes(req.user.role)) {
      throw new ForbiddenError(
        `Forbidden: Role '${req.user.role}' is not authorized to access this resource`
      );
    }

    next();
  };
}
