import { prisma } from '../../lib/prisma';
import { BadRequestError, ForbiddenError, NotFoundError } from '../../utils/app-error';
import { AuthUserContext, toSafeUser } from '../auth/auth.types';
import {
  AdminUserQueryParams,
  SuspendUserInput,
} from './admin.schemas';
import {
  AdminUserListItem,
  AdminUserDetailsResponse,
  AdminPropertyStatusCounts,
  SuspendUserResult,
  UnsuspendUserResult,
} from './admin.types';

/**
 * In-process asynchronous mutex to serialize critical administrative lifecycle operations.
 * Prevents concurrent TOCTOU race conditions and SQLite multi-connection write-lock collisions
 * without requiring external distributed lock infrastructure.
 */
class AsyncMutex {
  private queue: Promise<void> = Promise.resolve();

  async runExclusive<T>(fn: () => Promise<T>): Promise<T> {
    let release: () => void;
    const waitPromise = new Promise<void>((resolve) => {
      release = resolve;
    });

    const previousQueue = this.queue;
    this.queue = previousQueue.then(() => waitPromise, () => waitPromise);

    await previousQueue;
    try {
      return await fn();
    } finally {
      release!();
    }
  }
}

const adminSuspensionMutex = new AsyncMutex();

export class AdminService {
  /**
   * Lists registered users with pagination, filtering, searching, and sorting.
   */
  async listUsers(
    params: AdminUserQueryParams
  ): Promise<{ users: AdminUserListItem[]; total: number }> {
    const { page, limit, search, role, isSuspended, sortBy, sortOrder } = params;
    const skip = (page - 1) * limit;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const where: any = {};

    if (search) {
      where.OR = [
        { name: { contains: search } },
        { email: { contains: search } },
      ];
    }

    if (role) {
      where.role = role;
    }

    if (typeof isSuspended === 'boolean') {
      where.isSuspended = isSuspended;
    }

    const [rawUsers, total] = await Promise.all([
      prisma.user.findMany({
        where,
        skip,
        take: limit,
        orderBy: { [sortBy]: sortOrder },
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          role: true,
          avatarUrl: true,
          isSuspended: true,
          isEmailVerified: true,
          planTier: true,
          createdAt: true,
          updatedAt: true,
          _count: {
            select: {
              propertiesCreated: true,
            },
          },
        },
      }),
      prisma.user.count({ where }),
    ]);

    const users: AdminUserListItem[] = rawUsers.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      phone: u.phone,
      role: u.role,
      avatarUrl: u.avatarUrl,
      isSuspended: u.isSuspended,
      isEmailVerified: u.isEmailVerified,
      isDemo: (u as unknown as { isDemo?: boolean }).isDemo === true,
      planTier: u.planTier,
      createdAt: u.createdAt,
      updatedAt: u.updatedAt,
      propertiesCount: u._count.propertiesCreated,
    }));

    return { users, total };
  }

  /**
   * Retrieves single user details including property catalog and status breakdown.
   * Preserves address privacy by strictly omitting exact addresses and coordinates.
   */
  async getUserDetails(userId: string): Promise<AdminUserDetailsResponse> {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        avatarUrl: true,
        isSuspended: true,
        isEmailVerified: true,
        isDemo: true,
        planTier: true,
        createdAt: true,
        updatedAt: true,
        propertiesCreated: {
          select: {
            id: true,
            title: true,
            propertyType: true,
            rentalPeriod: true,
            price: true,
            displayAddress: true,
            neighborhood: true,
            city: true,
            state: true,
            bedrooms: true,
            bathrooms: true,
            toilets: true,
            status: true,
            featured: true,
            verified: true,
            createdAt: true,
            updatedAt: true,
            images: {
              select: {
                id: true,
                imageUrl: true,
                displayOrder: true,
                isCover: true,
              },
              orderBy: { displayOrder: 'asc' },
            },
          },
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!user) {
      throw new NotFoundError('User', userId);
    }

    const statusCounts: AdminPropertyStatusCounts = {
      DRAFT: 0,
      PENDING_REVIEW: 0,
      PUBLISHED: 0,
      UNAVAILABLE: 0,
      RENTED: 0,
      REJECTED: 0,
      ARCHIVED: 0,
    };

    for (const prop of user.propertiesCreated) {
      if (prop.status in statusCounts) {
        statusCounts[prop.status as keyof AdminPropertyStatusCounts]++;
      }
    }

    const { propertiesCreated, ...safeUserData } = user;

    return {
      user: toSafeUser(safeUserData as unknown as import('@prisma/client').User),
      propertySummary: {
        total: propertiesCreated.length,
        statusCounts,
      },
      properties: propertiesCreated,
    };
  }

  /**
   * Suspends a user account and atomically revokes all active refresh tokens.
   * Enforces self-suspension and last active administrator safeguards.
   */
  async suspendUser(
    authUser: AuthUserContext,
    targetUserId: string,
    input: SuspendUserInput
  ): Promise<SuspendUserResult> {
    // 1. Safeguard: Admin cannot suspend themselves
    if (authUser.id === targetUserId) {
      throw new BadRequestError('Administrators cannot suspend their own account.');
    }

    return adminSuspensionMutex.runExclusive(async () => {
      // 2. Atomic database transaction: lookup, validation, safeguard, suspension, session revocation, notification
      const result = await prisma.$transaction(async (tx) => {
        // Safeguard: Check if the calling administrator was suspended concurrently
        const callingAdmin = await tx.user.findUnique({
          where: { id: authUser.id },
          select: { isSuspended: true },
        });
        if (callingAdmin?.isSuspended) {
          throw new ForbiddenError('Your account has been suspended. Please contact support.');
        }

        // Fetch target user inside transaction
        const targetUser = await tx.user.findUnique({
          where: { id: targetUserId },
          select: {
            id: true,
            email: true,
            role: true,
            isSuspended: true,
          },
        });

        if (!targetUser) {
          throw new NotFoundError('User', targetUserId);
        }

        if (targetUser.isSuspended) {
          throw new BadRequestError('User is already suspended.');
        }

        // Safeguard: Prevent suspending the last active administrator
        if (targetUser.role === 'ADMIN') {
          const activeAdminCount = await tx.user.count({
            where: { role: 'ADMIN', isSuspended: false },
          });
          if (activeAdminCount <= 1) {
            throw new BadRequestError('Cannot suspend the last active administrator on the platform.');
          }
        }

        const updatedUser = await tx.user.update({
          where: { id: targetUserId },
          data: { isSuspended: true },
        });

        const revokedResult = await tx.refreshToken.updateMany({
          where: {
            userId: targetUserId,
            isRevoked: false,
          },
          data: {
            isRevoked: true,
          },
        });

        // Issue notification to user
        await tx.notification.create({
          data: {
            userId: targetUserId,
            type: 'ACCOUNT_SUSPENDED',
            title: 'Account Suspended',
            message:
              input.reason ||
              'Your account has been suspended by an administrator. Please contact support.',
            data: JSON.stringify({
              suspendedBy: authUser.id,
              suspendedAt: new Date().toISOString(),
              reason: input.reason || null,
            }),
          },
        });

        return {
          user: toSafeUser(updatedUser),
          revokedTokensCount: revokedResult.count,
        };
      });

      return {
        user: result.user,
        revokedTokensCount: result.revokedTokensCount,
        message: 'User has been suspended and all active sessions have been revoked.',
      };
    });
  }

  /**
   * Reinstates a suspended user account.
   * Previously revoked refresh tokens remain revoked; the user must re-authenticate.
   */
  async unsuspendUser(
    authUser: AuthUserContext,
    targetUserId: string
  ): Promise<UnsuspendUserResult> {
    return adminSuspensionMutex.runExclusive(async () => {
      const updatedUser = await prisma.$transaction(async (tx) => {
        const targetUser = await tx.user.findUnique({
          where: { id: targetUserId },
          select: {
            id: true,
            email: true,
            role: true,
            isSuspended: true,
          },
        });

        if (!targetUser) {
          throw new NotFoundError('User', targetUserId);
        }

        if (!targetUser.isSuspended) {
          throw new BadRequestError('User is not currently suspended.');
        }

        const user = await tx.user.update({
          where: { id: targetUserId },
          data: { isSuspended: false },
        });

        // Issue reinstatement notification
        await tx.notification.create({
          data: {
            userId: targetUserId,
            type: 'ACCOUNT_RESTORED',
            title: 'Account Restored',
            message: 'Your account has been reinstated by an administrator. You may now log in.',
            data: JSON.stringify({
              restoredBy: authUser.id,
              restoredAt: new Date().toISOString(),
            }),
          },
        });

        return toSafeUser(user);
      });

      return {
        user: updatedUser,
        message: 'User has been reinstated. The user must log in to establish a new session.',
      };
    });
  }
}

export const adminService = new AdminService();
