import { Server } from 'http';
import { disconnectDatabase } from './prisma';
import { storageMaintenanceScheduler } from './storage-maintenance.scheduler';
import { emailVerificationWorker } from './email/verification-job.worker';
import { logger } from './logger';

export interface ShutdownOptions {
  timeoutMs?: number;
  exitProcess?: boolean;
}

export class LifecycleManager {
  private isShuttingDown = false;
  private server: Server | null = null;
  private shutdownPromise: Promise<void> | null = null;

  public setServer(server: Server): void {
    this.server = server;
  }

  public getServer(): Server | null {
    return this.server;
  }

  public getIsShuttingDown(): boolean {
    return this.isShuttingDown;
  }

  public resetState(): void {
    this.isShuttingDown = false;
    this.shutdownPromise = null;
    this.server = null;
  }

  /**
   * Sanitizes an error message or stack trace by stripping secrets, Bearer tokens,
   * passwords, or Cloudinary keys before console output.
   */
  public sanitizeErrorMessage(errorOrReason: unknown): string {
    const raw =
      errorOrReason instanceof Error
        ? errorOrReason.stack || errorOrReason.message
        : String(errorOrReason);

    return raw
      .replace(/Bearer\s+[A-Za-z0-9-_=.]+/gi, 'Bearer [REDACTED]')
      .replace(/(password|secret|key|apiKey|apiSecret)=['"][^'"]+['"]/gi, '$1="[REDACTED]"');
  }

  /**
   * Initiates graceful shutdown. Idempotent: multiple calls return the same in-flight shutdown promise.
   */
  public async handleShutdown(
    signal: string,
    exitCode = 0,
    options: ShutdownOptions = {}
  ): Promise<void> {
    if (this.isShuttingDown) {
      logger.warn('Shutdown already in progress. Ignoring duplicate signal', {
        category: 'SERVER_SHUTDOWN_DUPLICATE_SIGNAL',
        signal,
      });
      return this.shutdownPromise || Promise.resolve();
    }

    this.isShuttingDown = true;
    logger.info('Initiating graceful shutdown', {
      category: 'SERVER_SHUTDOWN_INITIATED',
      signal,
      exitCode,
    });

    const timeoutMs = options.timeoutMs ?? 10000;
    const shouldExit = options.exitProcess ?? true;

    // Hard termination timeout
    let timer: NodeJS.Timeout | null = null;
    if (shouldExit) {
      timer = setTimeout(() => {
        logger.error(`Forced termination: Active connections failed to close within ${timeoutMs}ms`, {
          category: 'SERVER_SHUTDOWN_TIMEOUT',
          timeoutMs,
        });
        process.exit(exitCode !== 0 ? exitCode : 1);
      }, timeoutMs);
      timer.unref();
    }

    this.shutdownPromise = (async () => {
      try {
        // 1. Stop background workers immediately
        storageMaintenanceScheduler.stop();
        emailVerificationWorker.stop();
        logger.info('Background workers stopped', {
          category: 'STORAGE_MAINTENANCE_STOPPED',
        });

        // 2. Close HTTP server so no new connections are accepted
        if (this.server && this.server.listening) {
          await new Promise<void>((resolve) => {
            this.server!.close((err) => {
              if (err) {
                logger.error('Error closing HTTP server', {
                  category: 'HTTP_SERVER_CLOSE_FAILED',
                  error: err.message,
                });
              } else {
                logger.info('HTTP server stopped accepting connections', {
                  category: 'HTTP_SERVER_CLOSED',
                });
              }
              resolve();
            });
          });
        }

        // 3. Gracefully disconnect Prisma Client
        await disconnectDatabase();
        logger.info('Database connections closed cleanly', {
          category: 'DATABASE_DISCONNECTED',
        });
      } catch (err) {
        logger.error('Error during graceful shutdown', {
          category: 'SERVER_SHUTDOWN_FAILED',
          error: err instanceof Error ? err.message : String(err),
        });
      } finally {
        if (timer) clearTimeout(timer);
        if (shouldExit) {
          logger.info('Process termination complete', {
            category: 'SERVER_PROCESS_TERMINATED',
            exitCode,
          });
          process.exit(exitCode);
        }
      }
    })();

    return this.shutdownPromise;
  }
}

export const lifecycleManager = new LifecycleManager();
