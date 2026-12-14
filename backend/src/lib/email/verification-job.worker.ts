import { prisma } from '../prisma';
import { env } from '../../config/env';
import { emailService, IEmailService } from './index';
import { logger } from '../logger';
import { generateVerificationCode, hashVerificationCode } from '../../utils/verification-code';
import { generateRawResetToken, hashToken } from '../../utils/token';

export interface VerificationJobConfig {
  intervalMs?: number;
  batchSize?: number;
  maxAttempts?: number;
}

/**
 * Persistent database-backed background job worker for sending
 * unique crypto.randomBytes(32) verification codes via Nodemailer.
 */
export class EmailVerificationWorker {
  private timer: NodeJS.Timeout | null = null;
  private isRunning = false;
  private isExecuting = false;
  private customEmailService?: IEmailService;
  private config: Required<VerificationJobConfig>;

  constructor(config?: VerificationJobConfig) {
    this.config = {
      intervalMs: config?.intervalMs ?? 15_000,
      batchSize: config?.batchSize ?? 20,
      maxAttempts: config?.maxAttempts ?? 3,
    };
  }

  public setEmailServiceOverride(service?: IEmailService): void {
    this.customEmailService = service;
  }

  /**
   * Enqueues a background verification email job for a user and schedules async execution.
   */
  async enqueueVerificationJob(params: {
    userId: string;
    recipientEmail: string;
    recipientName: string;
  }): Promise<{ jobId: string }> {
    await prisma.emailVerificationJob.updateMany({
      where: {
        userId: params.userId,
        status: { in: ['PENDING', 'FAILED'] },
      },
      data: {
        status: 'CANCELLED',
      },
    });

    const job = await prisma.emailVerificationJob.create({
      data: {
        userId: params.userId,
        recipientEmail: params.recipientEmail,
        recipientName: params.recipientName,
        status: 'PENDING',
        scheduledAt: new Date(),
      },
    });

    logger.info('Email verification background job enqueued', {
      category: 'EMAIL_VERIFICATION_JOB_ENQUEUED',
      jobId: job.id,
      userId: params.userId,
    });

    if (env.NODE_ENV !== 'test') {
      setImmediate(() => {
        void this.processPendingJobs();
      });
    }

    return { jobId: job.id };
  }

  /**
   * Processes due background email verification jobs atomically.
   * Generates a fresh unique verification code via crypto.randomBytes(32),
   * persists its SHA-256 hash, and dispatches via the active Nodemailer service.
   */
  async processPendingJobs(): Promise<{ processed: number; succeeded: number; failed: number }> {
    if (this.isExecuting) {
      return { processed: 0, succeeded: 0, failed: 0 };
    }

    this.isExecuting = true;
    let processed = 0;
    let succeeded = 0;
    let failed = 0;

    try {
      const dueJobs = await prisma.emailVerificationJob.findMany({
        where: {
          status: { in: ['PENDING', 'FAILED'] },
          attempts: { lt: this.config.maxAttempts },
          scheduledAt: { lte: new Date() },
        },
        orderBy: { createdAt: 'asc' },
        take: this.config.batchSize,
      });

      const mailer = this.customEmailService || emailService;

      for (const job of dueJobs) {
        const claimed = await prisma.emailVerificationJob.updateMany({
          where: {
            id: job.id,
            status: { in: ['PENDING', 'FAILED'] },
          },
          data: {
            status: 'PROCESSING',
            attempts: { increment: 1 },
          },
        });

        if (claimed.count !== 1) {
          continue;
        }

        processed++;
        const nextAttemptNumber = job.attempts + 1;

        try {
          const user = await prisma.user.findUnique({ where: { id: job.userId } });
          if (!user || user.isSuspended || user.isEmailVerified) {
            await prisma.emailVerificationJob.update({
              where: { id: job.id },
              data: { status: 'COMPLETED', processedAt: new Date() },
            });
            succeeded++;
            continue;
          }

          await prisma.emailVerified.deleteMany({
            where: { userId: user.id },
          });
          await prisma.emailVerificationLinkToken.deleteMany({
            where: { userId: user.id },
          });

          const verificationCode = generateVerificationCode();
          const codeHash = hashVerificationCode(user.id, verificationCode);
          const expiresAt = new Date(
            Date.now() + env.EMAIL_VERIFICATION_EXPIRATION_MINUTES * 60 * 1000
          );

          const verificationRecord = await prisma.emailVerified.create({
            data: {
              userId: user.id,
              codeHash,
              expiresAt,
            },
          });

          const rawLinkToken = generateRawResetToken();
          const linkTokenHash = hashToken(rawLinkToken);
          const linkRecord = await prisma.emailVerificationLinkToken.create({
            data: {
              userId: user.id,
              tokenHash: linkTokenHash,
              expiresAt,
            },
          });

          const verificationUrlObj = new URL(env.EMAIL_VERIFICATION_URL_BASE);
          verificationUrlObj.searchParams.set('token', rawLinkToken);
          const verificationUrl = verificationUrlObj.toString();

          try {
            await mailer.sendVerificationEmail({
              to: user.email,
              recipientName: user.name,
              verificationCode,
              verificationUrl,
              expiresInMinutes: env.EMAIL_VERIFICATION_EXPIRATION_MINUTES,
            });
          } catch (mailError) {
            await prisma.emailVerified
              .deleteMany({
                where: { id: verificationRecord.id },
              })
              .catch(() => null);
            await prisma.emailVerificationLinkToken
              .deleteMany({ where: { id: linkRecord.id } })
              .catch(() => null);
            throw mailError;
          }

          await prisma.emailVerificationJob.update({
            where: { id: job.id },
            data: {
              status: 'COMPLETED',
              lastError: null,
              processedAt: new Date(),
            },
          });

          logger.info('Email verification background job completed', {
            category: 'EMAIL_VERIFICATION_SENT',
            jobId: job.id,
            userId: user.id,
          });
          succeeded++;
        } catch (err) {
          const message = err instanceof Error ? err.message : 'Unknown email dispatch error';
          const retryDelayMs = nextAttemptNumber * 30_000;
          await prisma.emailVerificationJob.update({
            where: { id: job.id },
            data: {
              status: 'FAILED',
              lastError: message.slice(0, 500),
              scheduledAt: new Date(Date.now() + retryDelayMs),
            },
          });
          logger.warn('Email verification background job failed', {
            category: 'EMAIL_VERIFICATION_JOB_FAILED',
            jobId: job.id,
            attempt: nextAttemptNumber,
            error: message,
          });
          failed++;
        }
      }
    } finally {
      this.isExecuting = false;
    }

    return { processed, succeeded, failed };
  }

  start(): void {
    if (this.isRunning) return;
    this.isRunning = true;

    setTimeout(() => {
      if (this.isRunning) {
        void this.processPendingJobs();
      }
    }, 2000).unref();

    this.timer = setInterval(() => {
      void this.processPendingJobs();
    }, this.config.intervalMs);
    this.timer.unref();
  }

  stop(): void {
    this.isRunning = false;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
}

export const emailVerificationWorker = new EmailVerificationWorker();
