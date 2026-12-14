/**
 * House Rental — Authentication & Session Types
 *
 * Source of truth strictly matching backend Prisma models, DTOs, and session contracts.
 */

export type UserRole = 'TENANT' | 'LANDLORD' | 'AGENT' | 'ADMIN';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: UserRole;
  avatarUrl: string | null;
  isSuspended: boolean;
  isEmailVerified?: boolean;
  isDemo?: boolean;
  planTier?: 'FREE' | 'PRO';
  activeBillingCycle?: 'monthly' | 'yearly' | null;
  subscriptionStatus?: string | null;
  currentPeriodEnd?: string | null;
  cancellationReason?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface VerifyEmailResponse {
  user: AuthUser;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export interface AuthSessionResponse {
  user: AuthUser;
  accessToken: string;
  refreshToken: string;
  csrfToken?: string; // web cookie-auth CSRF bootstrap token (Phase 2)
}

export interface TokenRefreshResponse {
  accessToken: string;
  refreshToken: string;
  csrfToken?: string; // web cookie-auth CSRF bootstrap token (Phase 2)
}

export type SessionStatus =
  | 'INITIAL_LOADING'
  | 'UNAUTHENTICATED'
  | 'AUTHENTICATED'
  | 'SUSPENDED'
  | 'SESSION_EXPIRED'
  | 'OFFLINE_RETRY';

export interface AuthState {
  status: SessionStatus;
  user: AuthUser | null;
  accessToken: string | null;
  error: string | null;
  isOffline: boolean;
}

export interface AuthContextValue {
  user: AuthUser | null;
  status: SessionStatus;
  isAuthenticated: boolean;
  isLoading: boolean;
  isSuspended: boolean;
  isOffline: boolean;
  error: string | null;
  paymentSuccessAlert: string | null;
  showPaymentSuccessAlert: (message: string) => void;
  dismissPaymentSuccessAlert: () => void;
  setSession: (user: AuthUser, tokens: AuthTokens) => Promise<void>;
  updateUser: (user: AuthUser) => void;
  clearSession: () => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<AuthUser | null>;
  retryBootstrap: () => Promise<void>;
}
