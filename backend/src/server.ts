import { app } from './app';
import { env } from './config/env';
import { connectDatabase, disconnectDatabase } from './lib/prisma';
import { storageMaintenanceScheduler } from './lib/storage-maintenance.scheduler';
import { emailVerificationWorker } from './lib/email/verification-job.worker';
import { lifecycleManager } from './lib/lifecycle';
import { logger } from './lib/logger';

async function startServer(): Promise<void> {
  try {
    // 1. Connect to the database and configure WAL & busy_timeout before listening
    await connectDatabase();
    logger.info('Database connected successfully via Prisma (WAL mode enabled)', {
      category: 'SERVER_STARTUP',
    });

    // 2. Start HTTP Server
    const server = app.listen(env.PORT, () => {
      logger.info('House Rental API server running', {
        category: 'SERVER_STARTUP',
        port: env.PORT,
        environment: env.NODE_ENV,
        healthEndpoint: `/api/v1/health`,
      });
    });
    lifecycleManager.setServer(server);

    // 3. Start recurring storage maintenance & email verification background workers
    storageMaintenanceScheduler.start();
    emailVerificationWorker.start();
    logger.info('Background schedulers started cleanly', {
      category: 'SERVER_STARTUP',
      storageIntervalMs: 15 * 60 * 1000,
      emailWorkerIntervalMs: 15 * 1000,
    });
  } catch (error) {
    logger.error('Server startup failed', {
      category: 'SERVER_STARTUP_FAILED',
      error: error instanceof Error ? error.message : String(error),
    });
    await disconnectDatabase();
    process.exit(1);
  }
}

// OS Signals
process.on('SIGTERM', () => void lifecycleManager.handleShutdown('SIGTERM', 0));
process.on('SIGINT', () => void lifecycleManager.handleShutdown('SIGINT', 0));

// Process Crash Handlers (FR-P1-05 / OPS-HIGH-04)
process.on('unhandledRejection', (reason: unknown) => {
  const safeMessage = lifecycleManager.sanitizeErrorMessage(reason);
  logger.error('Unhandled Promise Rejection', {
    category: 'UNHANDLED_REJECTION',
    reason: safeMessage,
  });
  void lifecycleManager.handleShutdown('unhandledRejection', 1);
});

process.on('uncaughtException', (error: Error) => {
  const safeMessage = lifecycleManager.sanitizeErrorMessage(error);
  logger.error('Uncaught Exception', {
    category: 'UNCAUGHT_EXCEPTION',
    error: safeMessage,
  });
  void lifecycleManager.handleShutdown('uncaughtException', 1);
});

// Start the server if this file is executed directly
if (require.main === module) {
  void startServer();
}

export { startServer };
