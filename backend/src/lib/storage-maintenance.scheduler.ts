import { storageService } from './storage';
import { PropertyService } from '../modules/property/property.service';
import { logger } from './logger';

export interface StorageMaintenanceConfig {
  intervalMs?: number; // default: 15 minutes (900,000 ms)
  stagedImageExpiryMs?: number; // default: 24 hours (86,400,000 ms)
  outboxBatchSize?: number; // default: 20
  processingLeaseMs?: number; // default: 5 minutes (300,000 ms)
}

export class StorageMaintenanceScheduler {
  private timer: NodeJS.Timeout | null = null;
  private isRunning = false;
  private isExecuting = false;
  private config: Required<StorageMaintenanceConfig>;

  constructor(config?: StorageMaintenanceConfig) {
    this.config = {
      intervalMs: config?.intervalMs ?? 15 * 60 * 1000,
      stagedImageExpiryMs: config?.stagedImageExpiryMs ?? 24 * 60 * 60 * 1000,
      outboxBatchSize: config?.outboxBatchSize ?? 20,
      processingLeaseMs: config?.processingLeaseMs ?? 5 * 60 * 1000,
    };
  }

  /**
   * Execute a single maintenance iteration.
   * Prevents overlapping executions within the same Node.js process.
   * Catches errors so failures do not crash the API server.
   */
  async runMaintenanceCycle(): Promise<{
    stagedCleanup: { inspected: number; cleaned: number; preserved: number };
    outboxDrain: { processed: number; succeeded: number; failed: number };
  } | null> {
    if (this.isExecuting) {
      logger.warn('Previous maintenance cycle still running. Skipping iteration to prevent overlap', {
        category: 'STORAGE_MAINTENANCE_SKIPPED',
      });
      return null;
    }

    this.isExecuting = true;
    try {
      // 1. Recover and drain storage deletion outbox (processes PENDING, FAILED, and stale PROCESSING)
      const outboxDrain = await storageService.processDeletionOutbox({
        batchSize: this.config.outboxBatchSize,
        processingLeaseMs: this.config.processingLeaseMs,
      });

      // 2. Safely clean up abandoned staged images older than expiry cutoff
      const stagedCleanup = await PropertyService.cleanupAbandonedStagedImages({
        olderThanMs: this.config.stagedImageExpiryMs,
        batchSize: this.config.outboxBatchSize,
      });

      return { stagedCleanup, outboxDrain };
    } catch (err) {
      logger.error('Error during maintenance cycle', {
        category: 'STORAGE_MAINTENANCE_FAILED',
        error: err instanceof Error ? err.message : String(err),
      });
      return null;
    } finally {
      this.isExecuting = false;
    }
  }

  /**
   * Start the recurring timer.
   */
  start(): void {
    if (this.isRunning) return;
    this.isRunning = true;

    // Trigger an initial run shortly after startup (e.g. 5 seconds) to recover any crash remnants
    setTimeout(() => {
      if (this.isRunning) {
        this.runMaintenanceCycle().catch((err) => {
          logger.error('Initial startup storage maintenance cycle failed', {
            category: 'STORAGE_MAINTENANCE_FAILED',
            error: err instanceof Error ? err.message : String(err),
          });
        });
      }
    }, 5000).unref();

    this.timer = setInterval(() => {
      this.runMaintenanceCycle().catch((err) => {
        logger.error('Scheduled storage maintenance cycle failed', {
          category: 'STORAGE_MAINTENANCE_FAILED',
          error: err instanceof Error ? err.message : String(err),
        });
      });
    }, this.config.intervalMs);

    // unref allows Node process to exit gracefully without waiting for interval timer
    this.timer.unref();
  }

  /**
   * Stop the recurring timer during graceful shutdown.
   */
  stop(): void {
    this.isRunning = false;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  getStatus(): { isRunning: boolean; isExecuting: boolean; intervalMs: number } {
    return {
      isRunning: this.isRunning,
      isExecuting: this.isExecuting,
      intervalMs: this.config.intervalMs,
    };
  }
}

export const storageMaintenanceScheduler = new StorageMaintenanceScheduler();
