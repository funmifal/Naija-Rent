import { apiClient } from './apiClient';
import { ApiResponse } from '../../types/api.types';
import {
  AuthSessionResponse,
  VerifyEmailResponse,
  TokenRefreshResponse,
  AuthUser,
} from '../../types/auth.types';

export interface RegisterPayload {
  email: string;
  password: string;
  name: string;
  phone?: string | null;
  role: 'TENANT' | 'LANDLORD' | 'AGENT';
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface ForgotPasswordPayload {
  email: string;
}

export interface ResetPasswordPayload {
  token: string;
  newPassword: string;
}

export interface LogoutResponse {
  success: boolean;
  message: string;
}

export interface GenericMessageResponse {
  success: boolean;
  message: string;
  debugResetToken?: string;
  debugVerificationToken?: string;
  verificationUrl?: string;
}

/**
 * House Rental — Dedicated Authentication API Service
 *
 * Integrates directly with backend Express routes under `/api/v1/auth/`.
 */
export const authService = {
  /**
   * Registers a new account, enqueues a verification code job, and returns the initial session.
   */
  async register(payload: RegisterPayload): Promise<ApiResponse<AuthSessionResponse>> {
    return apiClient.post<AuthSessionResponse>('/auth/register', payload, {
      requiresAuth: false,
    });
  },

  /**
   * Completes email verification using the 6-digit code sent via background job.
   */
  async verifyEmail(code: string): Promise<ApiResponse<VerifyEmailResponse>> {
    return apiClient.post<VerifyEmailResponse>(
      '/auth/verify-email',
      { code: code.trim() },
      { requiresAuth: true }
    );
  },

  /** Validates a verification link token without consuming it (safe for link-open GET). */
  async validateEmailLink(token: string): Promise<ApiResponse<{ requiresConfirmation: boolean }>> {
    return apiClient.get<{ requiresConfirmation: boolean }>(
      `/auth/verify-email-link?token=${encodeURIComponent(token)}`,
      { requiresAuth: false }
    );
  },

  /** Confirms verification using a secure single-use link token (explicit user action). */
  async verifyEmailLink(token: string): Promise<ApiResponse<VerifyEmailResponse>> {
    return apiClient.post<VerifyEmailResponse>(
      '/auth/verify-email-link',
      { token },
      { requiresAuth: false }
    );
  },

  /** Backend-controlled demo sign-in (no public password). */
  async demoLogin(role: 'TENANT' | 'LANDLORD'): Promise<ApiResponse<AuthSessionResponse>> {
    return apiClient.post<AuthSessionResponse>(
      '/auth/demo-login',
      { role },
      { requiresAuth: false }
    );
  },

  /**
   * Resends a fresh 6-digit verification code via background job.
   */
  async resendVerification(email?: string): Promise<ApiResponse<GenericMessageResponse>> {
    return apiClient.post<GenericMessageResponse>(
      '/auth/resend-verification',
      email ? { email: email.trim().toLowerCase() } : {},
      { requiresAuth: !email }
    );
  },

  /**
   * Authenticates user with email and password.
   * Backend returns HTTP 200 with AuthSessionResponse.
   */
  async login(payload: LoginPayload): Promise<ApiResponse<AuthSessionResponse>> {
    return apiClient.post<AuthSessionResponse>('/auth/login', payload, {
      requiresAuth: false,
    });
  },

  /**
   * Rotates refresh token and issues fresh access token.
   */
  async refreshToken(refreshToken: string): Promise<ApiResponse<TokenRefreshResponse>> {
    return apiClient.post<TokenRefreshResponse>(
      '/auth/refresh',
      { refreshToken },
      { requiresAuth: false }
    );
  },

  /**
   * Invalidates active session on the backend.
   */
  async logout(refreshToken?: string): Promise<ApiResponse<LogoutResponse>> {
    return apiClient.post<LogoutResponse>(
      '/auth/logout',
      refreshToken ? { refreshToken } : {},
      { requiresAuth: true }
    );
  },

  /**
   * Requests password reset email dispatch.
   * Returns generic message to prevent account enumeration.
   */
  async forgotPassword(payload: ForgotPasswordPayload): Promise<ApiResponse<GenericMessageResponse>> {
    return apiClient.post<GenericMessageResponse>('/auth/forgot-password', payload, {
      requiresAuth: false,
    });
  },

  /**
   * Completes password reset using single-use reset token.
   */
  async resetPassword(payload: ResetPasswordPayload): Promise<ApiResponse<GenericMessageResponse>> {
    return apiClient.post<GenericMessageResponse>('/auth/reset-password', payload, {
      requiresAuth: false,
    });
  },

  /**
   * Fetches latest sanitized profile from trusted JWT context.
   */
  async getProfile(): Promise<ApiResponse<AuthUser>> {
    return apiClient.get<AuthUser>('/auth/me', { requiresAuth: true });
  },
};
