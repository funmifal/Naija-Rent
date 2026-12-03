import { User } from '@prisma/client';

export type AppUserRole = 'TENANT' | 'LANDLORD' | 'AGENT' | 'ADMIN';

export interface SafeUser {
  id: string;
  email: string;
  name: string;
  phone: string | null;
  role: string;
  avatarUrl: string | null;
  isSuspended: boolean;
  isEmailVerified: boolean;
  planTier: string;
  activeBillingCycle?: 'monthly' | 'yearly' | null;
  subscriptionStatus?: string | null;
  currentPeriodEnd?: Date | null;
  cancellationReason?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface AuthSessionResponse {
  user: SafeUser;
  accessToken: string;
  refreshToken: string;
}

export interface TokenRefreshResponse {
  accessToken: string;
  refreshToken: string;
}

export interface AuthUserContext {
  id: string;
  email: string;
  role: string;
}

export interface ActiveSubscriptionSummary {
  billingCycle: string;
  status: string;
  currentPeriodEnd: Date;
  cancellationReason: string | null;
}

/**
 * Transforms a database User model into a sanitized SafeUser representation,
 * strictly omitting sensitive fields such as passwordHash.
 */
export function toSafeUser(user: User, subscription?: ActiveSubscriptionSummary | null): SafeUser {
  const activeCycle =
    user.planTier === 'PRO' && subscription?.status === 'ACTIVE'
      ? subscription.billingCycle === 'MONTHLY'
        ? 'monthly'
        : subscription.billingCycle === 'YEARLY'
          ? 'yearly'
          : null
      : null;

  return {
    id: user.id,
    email: user.email,
    name: user.name,
    phone: user.phone,
    role: user.role,
    avatarUrl: user.avatarUrl,
    isSuspended: user.isSuspended,
    isEmailVerified: user.isEmailVerified,
    planTier: user.planTier,
    activeBillingCycle: activeCycle,
    subscriptionStatus: subscription?.status ?? null,
    currentPeriodEnd: subscription?.currentPeriodEnd ?? null,
    cancellationReason: subscription?.cancellationReason ?? null,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

export { UpdateProfileInput, ChangePasswordInput } from './auth.schemas';
