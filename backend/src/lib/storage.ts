import { v2 as cloudinary } from 'cloudinary';
import crypto from 'crypto';
import { env } from '../config/env';
import { prisma } from './prisma';
import { logger } from './logger';

export interface UploadOptions {
  folder: string;
  publicId?: string;
  tags?: string[];
}

export interface UploadResult {
  url: string;
  publicId: string;
  format: string;
  bytes: number;
}

export interface DeletionOutboxOptions {
  batchSize?: number;
  processingLeaseMs?: number;
  maxAttempts?: number;
}

export interface IStorageService {
  uploadImage(buffer: Buffer, options: UploadOptions): Promise<UploadResult>;
  deleteImage(publicId: string): Promise<boolean>;
  processDeletionOutbox(
    optionsOrBatchSize?: number | DeletionOutboxOptions
  ): Promise<{ processed: number; succeeded: number; failed: number }>;
  triggerOutboxDrain(options?: DeletionOutboxOptions): void;
}

export class CloudinaryStorageService implements IStorageService {
  private isMockMode: boolean;
  private mockStorage = new Map<string, { buffer: Buffer; url: string; publicId: string }>();
  private failNextUpload = false;
  private failNextDelete = false;

  constructor(customConfig?: {
    nodeEnv?: string;
    cloudName?: string;
    apiKey?: string;
    apiSecret?: string;
    useMockStorage?: boolean;
  }) {
    const nodeEnv = customConfig?.nodeEnv ?? env.NODE_ENV;
    const cloudName = customConfig?.cloudName ?? env.CLOUDINARY_CLOUD_NAME;
    const apiKey = customConfig?.apiKey ?? env.CLOUDINARY_API_KEY;
    const apiSecret = customConfig?.apiSecret ?? env.CLOUDINARY_API_SECRET;
    const useMock = customConfig?.useMockStorage ?? (process.env.USE_MOCK_STORAGE === 'true');

    if (nodeEnv === 'production') {
      // In production, mock storage is strictly forbidden (FR-P1-02)
      if (
        !cloudName ||
        !apiKey ||
        !apiSecret ||
        cloudName === 'dev-cloud' ||
        cloudName === 'development-cloud' ||
        apiKey === 'dev-api-key' ||
        apiKey === 'development-api-key' ||
        apiSecret === 'dev-api-secret' ||
        apiSecret === 'development-api-secret'
      ) {
        throw new Error(
          'FATAL STORAGE ERROR: Production environment requires valid Cloudinary credentials (CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET). Mock storage fallback is strictly forbidden in production.'
        );
      }
      this.isMockMode = false;
    } else if (nodeEnv === 'test') {
      // Tests default to mock storage
      this.isMockMode = true;
    } else {
      // Development mode: mock storage is only enabled if explicitly configured or using dev placeholder credentials
      this.isMockMode =
        useMock ||
        cloudName === 'dev-cloud' ||
        cloudName === 'development-cloud' ||
        !apiKey;
    }

    if (!this.isMockMode) {
      cloudinary.config({
        cloud_name: cloudName,
        api_key: apiKey,
        api_secret: apiSecret,
        secure: true,
      });
    }
  }

  public setMockMode(enabled: boolean): void {
    if (enabled && env.NODE_ENV === 'production') {
      throw new Error(
        'SECURITY VIOLATION: In-memory mock storage cannot be enabled in production environment'
      );
    }
    this.isMockMode = enabled;
  }

  public setFailNextUpload(fail: boolean): void {
    this.failNextUpload = fail;
  }

  public setFailNextDelete(fail: boolean): void {
    this.failNextDelete = fail;
  }

  public getMockStorage(): Map<string, { buffer: Buffer; url: string; publicId: string }> {
    return this.mockStorage;
  }

  public clearMockStorage(): void {
    this.mockStorage.clear();
  }

  async uploadImage(buffer: Buffer, options: UploadOptions): Promise<UploadResult> {
    if (this.failNextUpload) {
      this.failNextUpload = false;
      throw new Error('Simulated storage upload failure for orphan cleanup testing');
    }

    if (this.isMockMode) {
      const publicId = options.publicId
        ? `${options.folder}/${options.publicId}`
        : `${options.folder}/${crypto.randomUUID()}`;
      const url = `https://res.cloudinary.com/${env.CLOUDINARY_CLOUD_NAME}/image/upload/v${Date.now()}/${publicId}.webp`;
      this.mockStorage.set(publicId, { buffer, url, publicId });
      return {
        url,
        publicId,
        format: 'webp',
        bytes: buffer.length,
      };
    }

    return new Promise((resolve, reject) => {
      const uploadStream = cloudinary.uploader.upload_stream(
        {
          folder: options.folder,
          public_id: options.publicId,
          resource_type: 'image',
          tags: options.tags,
        },
        (error, result) => {
          if (error || !result) {
            return reject(error || new Error('Cloudinary upload returned empty response'));
          }
          resolve({
            url: result.secure_url || result.url,
            publicId: result.public_id,
            format: result.format,
            bytes: result.bytes,
          });
        }
      );
      uploadStream.end(buffer);
    });
  }

  async deleteImage(publicId: string): Promise<boolean> {
    if (!publicId || typeof publicId !== 'string') {
      throw new Error('A valid, verified Cloudinary publicId is required for deletion');
    }

    if (this.failNextDelete) {
      this.failNextDelete = false;
      throw new Error('Simulated storage delete failure');
    }

    if (this.isMockMode) {
      const existed = this.mockStorage.has(publicId);
      this.mockStorage.delete(publicId);
      return existed;
    }

    try {
      const result = await cloudinary.uploader.destroy(publicId, {
        resource_type: 'image',
        invalidate: true,
      });
      return result.result === 'ok' || result.result === 'not found';
    } catch (err) {
      logger.error('Error deleting image from Cloudinary', {
        category: 'IMAGE_STORAGE_DELETE_FAILED',
        publicId,
        error: err instanceof Error ? err.message : String(err),
      });
      throw err;
    }
  }

  /**
   * Process pending records in the crash-safe StorageDeletionOutbox (SEC-03).
   * Concurrency-safe: atomically marks records as 'PROCESSING' before attempting deletion.
   * Crash-recovery (Finding B): reclaims stale 'PROCESSING' records whose lease has expired.
   * Idempotent: Deleting a nonexistent asset in Cloudinary returns 'not found' which is considered successful.
   * Removes completed outbox records upon verified deletion.
   */
  async processDeletionOutbox(
    optionsOrBatchSize?: number | DeletionOutboxOptions
  ): Promise<{ processed: number; succeeded: number; failed: number }> {
    const options: DeletionOutboxOptions =
      typeof optionsOrBatchSize === 'number'
        ? { batchSize: optionsOrBatchSize }
        : optionsOrBatchSize || {};

    const batchSize = options.batchSize ?? 20;
    const processingLeaseMs = options.processingLeaseMs ?? 5 * 60 * 1000; // 5 minutes default lease
    const maxAttempts = options.maxAttempts ?? 5;
    const staleThreshold = new Date(Date.now() - processingLeaseMs);

    // Finding B: Reclaim PENDING, FAILED, and stale PROCESSING records
    const entries = await prisma.storageDeletionOutbox.findMany({
      where: {
        OR: [
          { status: { in: ['PENDING', 'FAILED'] } },
          { status: 'PROCESSING', updatedAt: { lte: staleThreshold } },
        ],
        attempts: { lt: maxAttempts },
      },
      orderBy: { createdAt: 'asc' },
      take: batchSize,
    });

    let succeeded = 0;
    let failed = 0;

    for (const entry of entries) {
      const claimTimestamp = new Date();
      // Atomic CAS claim with updatedAt to prevent concurrent worker double-processing
      const claim = await prisma.storageDeletionOutbox.updateMany({
        where: {
          id: entry.id,
          status: entry.status,
          updatedAt: entry.updatedAt,
        },
        data: {
          status: 'PROCESSING',
          attempts: { increment: 1 },
          updatedAt: claimTimestamp,
        },
      });

      if (claim.count === 0) continue; // Concurrently claimed or updated by another worker

      try {
        await this.deleteImage(entry.publicId);
        // Verified deletion: purge outbox entry safely (deleteMany avoids throw if concurrently purged)
        await prisma.storageDeletionOutbox.deleteMany({
          where: { id: entry.id },
        });
        succeeded++;
      } catch (err: unknown) {
        // Safe lease protection: only mark FAILED if this worker still holds the lease claim timestamp.
        // If a newer worker reclaimed the record after lease expiration, this update matches 0 rows,
        // preventing the older worker from overwriting the newer worker's claim.
        await prisma.storageDeletionOutbox.updateMany({
          where: {
            id: entry.id,
            status: 'PROCESSING',
            updatedAt: claimTimestamp,
          },
          data: {
            status: 'FAILED',
            lastError: err instanceof Error ? err.message : 'Unknown deletion failure',
            updatedAt: new Date(),
          },
        });
        failed++;
      }
    }

    return { processed: entries.length, succeeded, failed };
  }

  /**
   * Fire-and-forget outbox trigger without blocking the HTTP request thread.
   */
  triggerOutboxDrain(options?: DeletionOutboxOptions): void {
    setImmediate(() => {
      this.processDeletionOutbox(options).catch((err) => {
        logger.error('Asynchronous outbox drain encountered an error', {
          category: 'IMAGE_STORAGE_DRAIN_FAILED',
          error: err instanceof Error ? err.message : String(err),
        });
      });
    });
  }
}

export const storageService = new CloudinaryStorageService();
