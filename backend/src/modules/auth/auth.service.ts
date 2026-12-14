import { randomUUID, timingSafeEqual } from 'crypto';
import { User } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { env } from '../../config/env';
import { hashPassword, verifyPassword } from '../../utils/password';
import {
  generateAccessToken,
  generateRawRefreshToken,
  generateRawResetToken,
  hashToken,
} from '../../utils/token';
import { DemoLoginInput } from './auth.schemas';
import { hashVerificationCode } from '../../utils/verification-code';
import {
  ConflictError,
  UnauthorizedError,
  BadRequestError,
  NotFoundError,
  ForbiddenError,
} from '../../utils/app-error';
import {
  RegisterInput,
  LoginInput,
  ForgotPasswordInput,
  ResetPasswordInput,
  VerifyEmailInput,
  ResendVerificationInput,
  UpdateProfileInput,
  ChangePasswordInput,
} from './auth.schemas';
import {
  AuthSessionResponse,
  TokenRefreshResponse,
  SafeUser,
  toSafeUser,
} from './auth.types';
import { emailService, IEmailService } from '../../lib/email';
import { emailVerificationWorker } from '../../lib/email/verification-job.worker';
import { logger } from '../../lib/logger';

const MAX_VERIFICATION_ATTEMPTS = 5;

function constantTimeHashMatch(expectedHex: string, candidateHex: string): boolean {
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  const candidateBuf = Buffer.from(candidateHex, 'hex');
  return expectedBuf.length === candidateBuf.length && timingSafeEqual(expectedBuf, candidateBuf);
}

export class AuthService {
  private emailService: IEmailService;

  constructor(customEmailService?: IEmailService) {
    this.emailService = customEmailService || emailService;
  }

  private async issueSessionTokens(
    user: User,
    ipAddress?: string,
    deviceInfo?: string
  ): Promise<AuthSessionResponse> {
    const accessToken = generateAccessToken({
      sub: user.id,
      email: user.email,
      role: user.role,
    });

    const rawRefreshToken = generateRawRefreshToken();
    const tokenHash = hashToken(rawRefreshToken);
    const family = randomUUID();
    const expiresAt = new Date(Date.now() + env.JWT_REFRESH_EXPIRATION_DAYS * 24 * 60 * 60 * 1000);

    await prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash,
        family,
        ipAddress,
        deviceInfo,
        expiresAt,
      },
    });

    const latestSub = await prisma.subscription.findFirst({
      where: { userId: user.id },
      orderBy: { updatedAt: 'desc' },
      select: {
        billingCycle: true,
        status: true,
        currentPeriodEnd: true,
        cancellationReason: true,
      },
    });

    return {
      user: toSafeUser(user, latestSub),
      accessToken,
      refreshToken: rawRefreshToken,
    };
  }

  /**
   * Registers a new user (TENANT, LANDLORD, or AGENT) with unverified email status,
   * enqueues a background verification code job, and issues an initial session.
   */
  async register(
    input: RegisterInput,
    ipAddress?: string,
    deviceInfo?: string
  ): Promise<AuthSessionResponse> {
    const email = input.email.trim().toLowerCase();

    const existingUser = await prisma.user.findUnique({
      where: { email },
    });

    if (existingUser) {
      throw new ConflictError('An account with this email already exists');
    }

    const passwordHash = await hashPassword(input.password);

    const user = await prisma.user.create({
      data: {
        email,
        passwordHash,
        name: input.name,
        phone: input.phone,
        role: input.role,
        isEmailVerified: false,
      },
    });

    await emailVerificationWorker.enqueueVerificationJob({
      userId: user.id,
      recipientEmail: user.email,
      recipientName: user.name,
    });

    logger.info('User registered and verification job queued', {
      category: 'REGISTER_PENDING_VERIFICATION',
      userId: user.id,
      role: user.role,
    });

    return this.issueSessionTokens(user, ipAddress, deviceInfo);
  }

  /**
   * Verifies the authenticated user's email address against the temporary EmailVerified record,
   * enforces expiry and brute-force attempt limits, and deletes the temporary EmailVerified record(s)
   * once verified (or expired/locked out).
   */
  async verifyEmail(userId: string, input: VerifyEmailInput): Promise<SafeUser> {
    const candidateCode = input.code.trim();
    const now = new Date();

    const outcome = await prisma.$transaction(async (tx) => {
      const user = await tx.user.findUnique({ where: { id: userId } });

      if (!user) {
        return { status: 'NO_USER' as const };
      }

      if (user.isSuspended) {
        return { status: 'SUSPENDED' as const };
      }

      if (user.isEmailVerified) {
        await tx.emailVerified.deleteMany({ where: { userId } });
        return { status: 'ALREADY_VERIFIED' as const };
      }

      const record = await tx.emailVerified.findFirst({
        where: { userId },
        orderBy: { createdAt: 'desc' },
      });

      if (!record) {
        return { status: 'NOT_FOUND' as const };
      }

      if (record.expiresAt < now) {
        await tx.emailVerified.deleteMany({ where: { userId } });
        return { status: 'EXPIRED' as const };
      }

      if (record.attemptCount >= MAX_VERIFICATION_ATTEMPTS) {
        await tx.emailVerified.deleteMany({ where: { userId } });
        return { status: 'LOCKED_OUT' as const };
      }

      const candidateHash = hashVerificationCode(userId, candidateCode);
      if (!constantTimeHashMatch(record.codeHash, candidateHash)) {
        const nextAttemptCount = record.attemptCount + 1;
        if (nextAttemptCount >= MAX_VERIFICATION_ATTEMPTS) {
          await tx.emailVerified.deleteMany({ where: { userId } });
          return { status: 'LOCKED_OUT' as const };
        }
        await tx.emailVerified.update({
          where: { id: record.id },
          data: { attemptCount: nextAttemptCount },
        });
        return {
          status: 'INVALID_CODE' as const,
          remainingAttempts: MAX_VERIFICATION_ATTEMPTS - nextAttemptCount,
        };
      }

      // Single-use claim: delete temporary EmailVerified record(s) once valid code matches
      const deleted = await tx.emailVerified.deleteMany({
        where: { id: record.id, userId },
      });

      if (deleted.count !== 1) {
        return { status: 'NOT_FOUND' as const };
      }

      await tx.emailVerified.deleteMany({ where: { userId } });
      await tx.emailVerificationLinkToken.deleteMany({ where: { userId } });

      await tx.emailVerificationJob.updateMany({
        where: { userId, status: { in: ['PENDING', 'FAILED'] } },
        data: { status: 'COMPLETED', processedAt: now },
      });

      const updatedUser = await tx.user.update({
        where: { id: userId },
        data: {
          isEmailVerified: true,
          emailVerifiedAt: user.emailVerifiedAt ?? now,
        },
      });

      return { status: 'VERIFIED' as const, user: updatedUser };
    });

    switch (outcome.status) {
      case 'NO_USER':
        throw new UnauthorizedError('User account no longer exists');
      case 'SUSPENDED':
        throw new ForbiddenError('Your account has been suspended. Please contact support.');
      case 'ALREADY_VERIFIED':
        throw new BadRequestError('Your email address is already verified.');
      case 'NOT_FOUND':
        throw new BadRequestError(
          'No active verification code found. Please request a new verification code.'
        );
      case 'EXPIRED':
        throw new BadRequestError(
          'Your verification code has expired. Please request a new verification code.'
        );
      case 'LOCKED_OUT':
        throw new BadRequestError(
          'Too many invalid verification attempts. Please request a new verification code.'
        );
      case 'INVALID_CODE':
        throw new BadRequestError(
          `Invalid verification code. You have ${outcome.remainingAttempts} attempt(s) remaining.`
        );
      case 'VERIFIED':
        logger.info('Email address verified and temporary EmailVerified record deleted', {
          category: 'EMAIL_VERIFIED',
          userId: outcome.user.id,
        });
        return toSafeUser(outcome.user);
    }
  }

  /**
   * Queues a fresh verification code background job for an unverified account.
   * Uses a generic response to prevent account enumeration.
   */
  async resendVerificationEmail(
    input: ResendVerificationInput,
    authenticatedEmail?: string
  ): Promise<{
    success: boolean;
    message: string;
  }> {
    const rawEmail = authenticatedEmail ?? input.email;
    if (!rawEmail) {
      throw new BadRequestError('Email address is required');
    }

    const email = rawEmail.trim().toLowerCase();
    const genericResponse = {
      success: true,
      message:
        'If an unverified account exists for that email address, a fresh verification code has been queued for delivery.',
    };

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || user.isSuspended || user.isEmailVerified) {
      return genericResponse;
    }

    await emailVerificationWorker.enqueueVerificationJob({
      userId: user.id,
      recipientEmail: user.email,
      recipientName: user.name,
    });

    return genericResponse;
  }

  /**
   * Validates a verification link token WITHOUT consuming it.
   * Used by GET link-open flows so email scanners/previews cannot verify accounts.
   */
  async validateEmailLinkToken(rawToken: string): Promise<{ valid: boolean }> {
    const tokenHash = hashToken(rawToken.trim());
    const now = new Date();
    const record = await prisma.emailVerificationLinkToken.findUnique({
      where: { tokenHash },
      include: { user: { select: { isSuspended: true } } },
    });
    if (!record || record.usedAt || record.expiresAt < now || !record.user || record.user.isSuspended) {
      return { valid: false };
    }
    return { valid: true };
  }

  /**
   * Verifies email using a secure single-use verification link token.
   * The token is bound to a user record and is invalidated on use/expiry.
   * This MUST only be called from an explicit user-confirmed POST action.
   */
  async verifyEmailLinkToken(rawToken: string): Promise<SafeUser> {
    const tokenHash = hashToken(rawToken.trim());
    const now = new Date();

    const outcome = await prisma.$transaction(async (tx) => {
      const record = await tx.emailVerificationLinkToken.findUnique({
        where: { tokenHash },
        include: { user: true },
      });

      if (!record) return { status: 'NOT_FOUND' as const };
      if (record.usedAt) return { status: 'USED' as const };
      if (record.expiresAt < now) {
        await tx.emailVerificationLinkToken.deleteMany({ where: { userId: record.userId } });
        return { status: 'EXPIRED' as const };
      }

      const user = record.user;
      if (!user) return { status: 'NO_USER' as const };
      if (user.isSuspended) return { status: 'SUSPENDED' as const };

      // single-use claim
      const claimed = await tx.emailVerificationLinkToken.updateMany({
        where: { id: record.id, usedAt: null },
        data: { usedAt: now },
      });
      if (claimed.count !== 1) return { status: 'USED' as const };

      // invalidate all other link tokens and code records for this user
      await tx.emailVerificationLinkToken.deleteMany({
        where: { userId: user.id, NOT: { id: record.id } },
      });
      await tx.emailVerified.deleteMany({ where: { userId: user.id } });
      await tx.emailVerificationJob.updateMany({
        where: { userId: user.id, status: { in: ['PENDING', 'FAILED'] } },
        data: { status: 'COMPLETED', processedAt: now },
      });

      if (user.isEmailVerified) {
        await tx.emailVerificationLinkToken.deleteMany({ where: { userId: user.id } });
        return { status: 'ALREADY_VERIFIED' as const, user };
      }

      const updatedUser = await tx.user.update({
        where: { id: user.id },
        data: { isEmailVerified: true, emailVerifiedAt: user.emailVerifiedAt ?? now },
      });
      await tx.emailVerificationLinkToken.deleteMany({ where: { userId: user.id } });
      return { status: 'VERIFIED' as const, user: updatedUser };
    });

    switch (outcome.status) {
      case 'NO_USER':
        throw new UnauthorizedError('User account no longer exists');
      case 'SUSPENDED':
        throw new ForbiddenError('Your account has been suspended. Please contact support.');
      case 'NOT_FOUND':
        throw new BadRequestError('Invalid or expired verification link. Please request a new verification email.');
      case 'USED':
        throw new BadRequestError('This verification link has already been used. Please sign in or request a new verification email.');
      case 'EXPIRED':
        throw new BadRequestError('Your verification link has expired. Please request a new verification email.');
      case 'ALREADY_VERIFIED':
        return toSafeUser(outcome.user as User);
      case 'VERIFIED':
        logger.info('Email verified via secure link token', { category: 'EMAIL_VERIFIED_LINK', userId: (outcome.user as User).id });
        return toSafeUser(outcome.user as User);
    }
  }

  /**
   * Issues a normal session for an explicitly configured demo account.
   * No password is accepted from the client. Backend env gates access.
   */
  async loginDemoUser(input: DemoLoginInput, ipAddress?: string, deviceInfo?: string): Promise<AuthSessionResponse> {
    if (env.DEMO_ACCESS_ENABLED !== 'true') {
      throw new ForbiddenError('Demo access is not enabled.');
    }

    const demoEmail = (input.role === 'TENANT' ? env.DEMO_TENANT_EMAIL : env.DEMO_LANDLORD_EMAIL).trim().toLowerCase();
    const user = await prisma.user.findUnique({ where: { email: demoEmail } });
    if (!user || user.isSuspended) {
      throw new NotFoundError('Demo account');
    }
    if (!user.isDemo) {
      throw new ForbiddenError('Configured demo account is invalid.');
    }
    if (user.role !== input.role) {
      throw new ForbiddenError('Configured demo account role mismatch.');
    }

    logger.info('Demo session issued', { category: 'DEMO_LOGIN_SUCCESS', userId: user.id, role: user.role });
    return this.issueSessionTokens(user, ipAddress, deviceInfo);
  }

  /**
   * Authenticates user credentials and generates a new session.
   * Unverified users receive a session and are gated on the dashboard until email verification completes.
   */
  async login(
    input: LoginInput,
    ipAddress?: string,
    deviceInfo?: string
  ): Promise<AuthSessionResponse> {
    const email = input.email.trim().toLowerCase();

    const user = await prisma.user.findUnique({
      where: { email },
    });

    // Generic response if user does not exist
    if (!user) {
      logger.warn('User authentication failed: email not found', { category: 'LOGIN_FAILED' });
      throw new UnauthorizedError('Invalid email or password');
    }

    if (user.isSuspended) {
      logger.warn('User authentication failed: account suspended', { category: 'LOGIN_FAILED', userId: user.id });
      throw new UnauthorizedError('Your account has been suspended. Please contact support.');
    }

    const isPasswordValid = await verifyPassword(user.passwordHash, input.password);
    if (!isPasswordValid) {
      logger.warn('User authentication failed: invalid password', { category: 'LOGIN_FAILED' });
      throw new UnauthorizedError('Invalid email or password');
    }

    const session = await this.issueSessionTokens(user, ipAddress, deviceInfo);

    logger.info('User authentication succeeded', {
      category: 'LOGIN_SUCCESS',
      userId: user.id,
      role: user.role,
      isEmailVerified: user.isEmailVerified,
    });

    return session;
  }

  /**
   * Rotates an active refresh token and returns a new access/refresh token pair.
   * Enforces reuse detection across token families per .agents/rules/security.md.
   */
  async refreshTokens(
    rawRefreshToken: string,
    ipAddress?: string,
    deviceInfo?: string
  ): Promise<TokenRefreshResponse> {
    const candidateHash = hashToken(rawRefreshToken);

    const tokenRecord = await prisma.refreshToken.findUnique({
      where: { tokenHash: candidateHash },
      include: { user: true },
    });

    if (!tokenRecord) {
      throw new UnauthorizedError('Invalid refresh token');
    }

    // REUSE / RACE HANDLING:
    // - If token is already revoked, it may be a legitimate multi-tab race (two tabs refreshed at once)
    //   or a real replay attack. We distinguish using a short grace window AND presence of a successor
    //   active token in the same family (proof of rotation).
    // - Real reuse (outside grace window OR no rotation successor): revoke entire family (compromise response).
    // - Concurrent-tab race (inside grace window with successor): do NOT revoke family; reject this attempt
    //   so the client can retry with the latest cookie/rotated token already issued by the winning tab.
    if (tokenRecord.isRevoked) {
      const revokedAgoMs = Date.now() - tokenRecord.updatedAt.getTime();
      const ROTATION_GRACE_MS = 30_000;
      if (revokedAgoMs >= 0 && revokedAgoMs <= ROTATION_GRACE_MS) {
        const successor = await prisma.refreshToken.findFirst({
          where: {
            family: tokenRecord.family,
            isRevoked: false,
            expiresAt: { gt: new Date() },
            createdAt: { gte: tokenRecord.updatedAt },
          },
          select: { id: true },
        });
        if (successor) {
          logger.warn('Refresh token replay within rotation grace window with active successor (likely multi-tab race); not revoking family', {
            category: 'REFRESH_TOKEN_CONCURRENT_REUSE_GRACE',
            userId: tokenRecord.userId,
            family: tokenRecord.family,
          });
          throw new UnauthorizedError('Refresh token already rotated. Please retry.');
        }
      }

      logger.warn(`[Security Alert] Reused refresh token detected for user ${tokenRecord.userId}. Revoking family ${tokenRecord.family}.`, {
        category: 'REFRESH_TOKEN_REUSE_DETECTED',
        userId: tokenRecord.userId,
        family: tokenRecord.family,
      });
      await prisma.refreshToken.updateMany({
        where: { family: tokenRecord.family },
        data: { isRevoked: true },
      });
      throw new UnauthorizedError('Invalid refresh token: session compromised');
    }

    // Check expiration
    if (tokenRecord.expiresAt < new Date()) {
      await prisma.refreshToken.update({
        where: { id: tokenRecord.id },
        data: { isRevoked: true },
      });
      throw new UnauthorizedError('Refresh token expired');
    }

    if (tokenRecord.user.isSuspended) {
      throw new UnauthorizedError('Account is suspended');
    }

    // Token Rotation (atomic claim): mark current token revoked only if still active.
    // This prevents double-rotation when multiple browser tabs refresh concurrently.
    const newRawRefreshToken = generateRawRefreshToken();
    const newTokenHash = hashToken(newRawRefreshToken);
    const newExpiresAt = new Date(Date.now() + env.JWT_REFRESH_EXPIRATION_DAYS * 24 * 60 * 60 * 1000);

    const rotated = await prisma.$transaction(async (tx) => {
      const claim = await tx.refreshToken.updateMany({
        where: { id: tokenRecord.id, isRevoked: false },
        data: { isRevoked: true },
      });

      if (claim.count !== 1) {
        // Lost the race - another request rotated this token first.
        return { ok: false as const };
      }

      await tx.refreshToken.create({
        data: {
          userId: tokenRecord.userId,
          tokenHash: newTokenHash,
          family: tokenRecord.family,
          ipAddress,
          deviceInfo,
          expiresAt: newExpiresAt,
        },
      });

      return { ok: true as const };
    });

    if (!rotated.ok) {
      // Concurrent rotation race: another tab won. Do not revoke family.
      logger.warn('Refresh token rotation lost race (concurrent tab); safe no-op rejection', {
        category: 'REFRESH_TOKEN_ROTATION_RACE',
        userId: tokenRecord.userId,
        family: tokenRecord.family,
      });
      throw new UnauthorizedError('Refresh token already rotated. Please retry.');
    }

    // Generate fresh access token
    const accessToken = generateAccessToken({
      sub: tokenRecord.user.id,
      email: tokenRecord.user.email,
      role: tokenRecord.user.role,
    });

    return {
      accessToken,
      refreshToken: newRawRefreshToken,
    };
  }

  /**
   * Logs out the session by revoking the specified refresh token.
   */
  async logout(rawRefreshToken?: string): Promise<{ success: boolean; message: string }> {
    if (rawRefreshToken) {
      const candidateHash = hashToken(rawRefreshToken);
      await prisma.refreshToken.updateMany({
        where: { tokenHash: candidateHash, isRevoked: false },
        data: { isRevoked: true },
      });
    }

    logger.info('User session logged out successfully', {
      category: 'LOGOUT_SUCCESS',
    });

    return {
      success: true,
      message: 'Logged out successfully',
    };
  }

  /**
   * Initiates password reset flow. Does not leak account existence.
   */
  async forgotPassword(input: ForgotPasswordInput): Promise<{ success: boolean; message: string; debugResetToken?: string }> {
    const email = input.email.trim().toLowerCase();
    const user = await prisma.user.findUnique({
      where: { email },
    });

    // Safe generic message whether user exists or not
    const genericResponse = {
      success: true,
      message: 'If that email address is associated with an account, password reset instructions have been sent.',
    };

    logger.info('Password reset requested', {
      category: 'PASSWORD_RESET_REQUESTED',
    });

    // Demo accounts cannot reset passwords; return generic response to avoid enumeration.
    if (!user || user.isSuspended || user.isDemo) {
      return genericResponse;
    }

    // Invalidate prior unused tokens
    await prisma.passwordResetToken.updateMany({
      where: { userId: user.id, isUsed: false },
      data: { isUsed: true },
    });

    // Generate new reset token
    const rawResetToken = generateRawResetToken();
    const tokenHash = hashToken(rawResetToken);
    const expiresAt = new Date(Date.now() + env.PASSWORD_RESET_EXPIRATION_MINUTES * 60 * 1000);

    const createdToken = await prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash,
        expiresAt,
      },
    });

    // Reset URL construction via WHATWG URL API (AUDIT-SEC-P2-04)
    // Parameter restriction: contains only the raw reset token query parameter.
    // Never include user email, user ID, or any other personal information in the reset URL.
    const resetUrlObj = new URL(env.PASSWORD_RESET_URL_BASE);
    resetUrlObj.searchParams.set('token', rawResetToken);
    const resetUrl = resetUrlObj.toString();

    // Dispatch password reset email via configured email service
    try {
      await this.emailService.sendPasswordResetEmail({
        to: user.email,
        recipientName: user.name,
        resetUrl,
        expiresInMinutes: env.PASSWORD_RESET_EXPIRATION_MINUTES,
      });

      logger.info('Password reset email sent successfully', {
        category: 'PASSWORD_RESET_EMAIL_SENT',
      });
    } catch {
      // Email dispatch failed: attempt immediate token rollback in database to prevent orphaned active tokens (AUDIT-SEC-P2-02, AUDIT-SEC-P2-03)
      try {
        await prisma.passwordResetToken.update({
          where: { id: createdToken.id },
          data: { isUsed: true },
        });

        logger.warn(
          '[Security Notice] EMAIL_DELIVERY_FAILED: Password reset email dispatch failed. Reset token successfully invalidated in database.',
          { category: 'EMAIL_DELIVERY_FAILED' }
        );
      } catch (dbError) {
        logger.error(
          '[Security Alert] EMAIL_DELIVERY_FAILED_TOKEN_INVALIDATION_FAILED: Password reset email dispatch failed AND secondary token invalidation in database failed.',
          {
            category: 'EMAIL_DELIVERY_FAILED_TOKEN_INVALIDATION_FAILED',
            errorName: dbError instanceof Error ? dbError.name : 'DatabaseError',
          }
        );
      }

      // Return generic response without debugResetToken on delivery failure (prevents account enumeration)
      return genericResponse;
    }

    // In development and test environments, provide token for testing without an external mail provider
    const isDevOrTest = env.NODE_ENV === 'development' || env.NODE_ENV === 'test';

    return {
      ...genericResponse,
      ...(isDevOrTest ? { debugResetToken: rawResetToken } : {}),
    };
  }

  /**
   * Completes password reset using a valid, single-use token.
   */
  async resetPassword(input: ResetPasswordInput): Promise<{ success: boolean; message: string }> {
    const candidateHash = hashToken(input.token);

    const tokenRecord = await prisma.passwordResetToken.findUnique({
      where: { tokenHash: candidateHash },
      include: { user: true },
    });

    if (!tokenRecord || tokenRecord.isUsed || tokenRecord.expiresAt < new Date()) {
      throw new BadRequestError('Invalid or expired password reset token');
    }

    // Hash new password with Argon2id
    const newPasswordHash = await hashPassword(input.newPassword);

    await prisma.$transaction(async (tx) => {
      // 1. Update user password
      await tx.user.update({
        where: { id: tokenRecord.userId },
        data: { passwordHash: newPasswordHash },
      });

      // 2. Mark reset token as used (single use enforcement)
      await tx.passwordResetToken.update({
        where: { id: tokenRecord.id },
        data: { isUsed: true },
      });

      // 3. Invalidate all active sessions for security
      await tx.refreshToken.updateMany({
        where: { userId: tokenRecord.userId, isRevoked: false },
        data: { isRevoked: true },
      });
    });

    logger.info('Password reset completed successfully', {
      category: 'PASSWORD_RESET_COMPLETED',
      userId: tokenRecord.userId,
    });

    return {
      success: true,
      message: 'Password has been successfully reset. Please log in with your new password.',
    };
  }

  /**
   * Retrieves profile for the authenticated user.
   */
  async getProfile(userId: string): Promise<SafeUser> {
    const [user, latestSub] = await Promise.all([
      prisma.user.findUnique({ where: { id: userId } }),
      prisma.subscription.findFirst({
        where: { userId },
        orderBy: { updatedAt: 'desc' },
        select: {
          billingCycle: true,
          status: true,
          currentPeriodEnd: true,
          cancellationReason: true,
        },
      }),
    ]);

    if (!user) {
      throw new NotFoundError('User', userId);
    }

    return toSafeUser(user, latestSub);
  }

  /**
   * Updates profile information (name, phone, avatarUrl) for the authenticated user (FR-01).
   * Strictly prevents changing role, email, isSuspended, or other account fields.
   */
  async updateProfile(userId: string, input: UpdateProfileInput): Promise<SafeUser> {
    const user = await prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new NotFoundError('User', userId);
    }

    if (user.isSuspended) {
      throw new ForbiddenError('Suspended accounts cannot update their profile.');
    }
    if (user.isDemo) {
      throw new ForbiddenError('Demo accounts cannot modify profile information.');
    }

    const updated = await prisma.user.update({
      where: { id: userId },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.phone !== undefined ? { phone: input.phone } : {}),
        ...(input.avatarUrl !== undefined ? { avatarUrl: input.avatarUrl } : {}),
      },
    });

    return toSafeUser(updated);
  }

  /**
   * Changes the authenticated user's password and revokes all active sessions (FR-01).
   */
  async changePassword(
    userId: string,
    input: ChangePasswordInput
  ): Promise<{ success: boolean; message: string }> {
    const user = await prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new NotFoundError('User', userId);
    }

    if (user.isSuspended) {
      throw new ForbiddenError('Suspended accounts cannot change their password.');
    }
    if (user.isDemo) {
      throw new ForbiddenError('Demo accounts cannot change passwords.');
    }

    // Verify current password against stored Argon2id hash
    const isValid = await verifyPassword(user.passwordHash, input.currentPassword);
    if (!isValid) {
      throw new BadRequestError('Current password is incorrect');
    }

    // Hash new password using Argon2id
    const newPasswordHash = await hashPassword(input.newPassword);

    await prisma.$transaction(async (tx) => {
      // 1. Update user password
      await tx.user.update({
        where: { id: userId },
        data: { passwordHash: newPasswordHash },
      });

      // 2. Session Security: Revoke all existing refresh-token sessions for the user
      await tx.refreshToken.updateMany({
        where: { userId, isRevoked: false },
        data: { isRevoked: true },
      });
    });

    return {
      success: true,
      message: 'Password has been successfully changed. Please log in with your new password.',
    };
  }
}

export const authService = new AuthService();
