import { Router, Request, Response } from 'express';
import { prisma } from '../lib/prisma';
import { env } from '../config/env';
import { logger } from '../lib/logger';

export const healthRouter = Router();

healthRouter.get('/health', async (_req: Request, res: Response) => {
  try {
    // Verify database connectivity
    await prisma.$queryRaw`SELECT 1`;

    res.status(200).json({
      success: true,
      data: {
        status: 'healthy',
        timestamp: new Date().toISOString(),
        uptime: Math.floor(process.uptime()),
        environment: env.NODE_ENV,
        database: {
          status: 'connected',
        },
      },
    });
  } catch (error) {
    // Database connection failed
    logger.error('Health check database connectivity check failed', {
      category: 'HEALTH_CHECK_FAILED',
      error: error instanceof Error ? error.message : String(error),
    });
    res.status(503).json({
      success: false,
      error: {
        code: 'SERVICE_UNAVAILABLE',
        message: 'Database connectivity check failed',
        status: 'unhealthy',
      },
    });
  }
});
