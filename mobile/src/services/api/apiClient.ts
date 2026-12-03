import { ENV } from '../../config/env';
import { ApiResponse, RequestOptions, ApiErrorDetail } from '../../types/api.types';
import { TokenRefreshResponse } from '../../types/auth.types';
import { secureStore } from '../storage/secureStore';

/**
 * House Rental — Centralized API Client with Refresh Concurrency Mutex
 *
 * Implements:
 * - Environment-based base URL
 * - Request correlation (X-Request-Id: req_<timestamp>_<random>) strictly matching SAFE_REQUEST_ID_REGEX
 * - Bearer authorization header injection (Authorization: Bearer <token>)
 * - Standardized error normalization matching backend contracts
 * - Concurrency-safe access token refresh queue & mutex lock
 * - Prevention of token family reuse and infinite refresh loops
 * - Network error handling without premature session destruction
 * - Session invalidation notifications
 */

function generateRequestId(): string {
  const timestamp = Date.now();
  const random = Math.random().toString(36).substring(2, 9);
  return `req_${timestamp}_${random}`;
}

export type SessionExpiredListener = (reason?: string) => void;

export class ApiClient {
  private baseUrl: string;
  private authToken: string | null = null;
  private sessionExpiredListeners: Set<SessionExpiredListener> = new Set();

  // Concurrency mutex state for token refresh
  private isRefreshing = false;
  private refreshPromise: Promise<string | null> | null = null;

  constructor(baseUrl?: string) {
    this.baseUrl = baseUrl || ENV.API_BASE_URL;
  }

  setBaseUrl(url: string): void {
    this.baseUrl = url.replace(/\/+$/, '');
  }

  getBaseUrl(): string {
    return this.baseUrl;
  }

  setAuthToken(token: string | null): void {
    this.authToken = token;
  }

  getAuthToken(): string | null {
    return this.authToken;
  }

  onSessionExpired(listener: SessionExpiredListener): () => void {
    this.sessionExpiredListeners.add(listener);
    return () => {
      this.sessionExpiredListeners.delete(listener);
    };
  }

  private notifySessionExpired(reason?: string): void {
    this.sessionExpiredListeners.forEach((listener) => {
      try {
        listener(reason);
      } catch {
        // Listener error ignored
      }
    });
  }

  private async resolveToken(): Promise<string | null> {
    if (this.authToken) {
      return this.authToken;
    }
    const token = await secureStore.getAccessToken();
    if (token) {
      this.authToken = token;
    }
    return token;
  }

  private isAuthBypassEndpoint(endpoint: string): boolean {
    const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
    return (
      cleanEndpoint.startsWith('/auth/refresh') ||
      cleanEndpoint.startsWith('/auth/login') ||
      cleanEndpoint.startsWith('/auth/register') ||
      cleanEndpoint.startsWith('/auth/forgot-password') ||
      cleanEndpoint.startsWith('/auth/reset-password')
    );
  }

  /**
   * Concurrency-safe token refresh execution.
   * Exactly one network refresh request is dispatched while concurrent requests wait.
   */
  private async executeTokenRefresh(): Promise<string | null> {
    if (this.isRefreshing && this.refreshPromise) {
      return this.refreshPromise;
    }

    this.isRefreshing = true;
    this.refreshPromise = (async () => {
      try {
        const refreshToken = await secureStore.getRefreshToken();
        if (!refreshToken) {
          await secureStore.clearTokens();
          this.setAuthToken(null);
          this.notifySessionExpired('No refresh token available');
          return null;
        }

        const refreshUrl = `${this.baseUrl}/auth/refresh`;
        const requestId = generateRequestId();

        const response = await fetch(refreshUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            'X-Request-Id': requestId,
          },
          body: JSON.stringify({ refreshToken }),
        });

        const responseJson = await response.json().catch(() => null);

        if (!response.ok || !responseJson?.success) {
          const errorMsg =
            responseJson?.error?.message || 'Session expired or invalidated by server';
          // Clean up invalid or compromised tokens immediately
          await secureStore.clearTokens();
          this.setAuthToken(null);
          this.notifySessionExpired(errorMsg);
          return null;
        }

        const tokenData = responseJson.data as TokenRefreshResponse;
        if (!tokenData?.accessToken || !tokenData?.refreshToken) {
          await secureStore.clearTokens();
          this.setAuthToken(null);
          this.notifySessionExpired('Invalid token payload received from server');
          return null;
        }

        // Atomically update hardware-backed secure storage with rotated credentials
        await secureStore.setTokens({
          accessToken: tokenData.accessToken,
          refreshToken: tokenData.refreshToken,
        });
        this.setAuthToken(tokenData.accessToken);

        return tokenData.accessToken;
      } catch {
        // Network connection dropped during refresh: do NOT destroy local credentials
        return null;
      } finally {
        this.isRefreshing = false;
        this.refreshPromise = null;
      }
    })();

    return this.refreshPromise;
  }

  async request<T>(
    endpoint: string,
    options: RequestOptions = {},
    isRetry = false
  ): Promise<ApiResponse<T>> {
    const formattedEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
    const url = `${this.baseUrl}${formattedEndpoint}`;
    const requestId = generateRequestId();

    // If a refresh is currently executing and this request requires auth, wait for it
    if (
      this.isRefreshing &&
      this.refreshPromise &&
      options.requiresAuth !== false &&
      !this.isAuthBypassEndpoint(endpoint)
    ) {
      const refreshedToken = await this.refreshPromise;
      if (!refreshedToken) {
        return {
          success: false,
          error: {
            code: 'UNAUTHORIZED',
            message: 'Session expired. Please log in again.',
            status: 401,
          },
        };
      }
    }

    const isFormData =
      typeof FormData !== 'undefined' && options.body instanceof FormData;

    const headers: Record<string, string> = {
      ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
      Accept: 'application/json',
      'X-Request-Id': requestId,
      ...(options.customHeaders || {}),
      ...((options.headers as Record<string, string>) || {}),
    };

    // Attach Bearer token if available (and not an anonymous fallback retry)
    const isAnonymousRetry = options.requiresAuth === false && isRetry;
    if (!isAnonymousRetry) {
      // If a refresh is in progress, optional-auth requests proceed anonymously
      // to avoid attaching a known-expired token and incurring an unnecessary 401
      const shouldAttachToken = !(options.requiresAuth === false && this.isRefreshing);
      const token = shouldAttachToken ? await this.resolveToken() : null;
      if (token && !headers['Authorization'] && !headers['authorization']) {
        headers['Authorization'] = `Bearer ${token}`;
      }
    }

    try {
      const response = await fetch(url, {
        ...options,
        headers,
      });

      const responseJson = await response.json().catch(() => null);

      if (!response.ok) {
        const errorData = responseJson?.error;
        const normalizedError: ApiErrorDetail = {
          code: errorData?.code || `HTTP_${response.status}`,
          message: errorData?.message || response.statusText || 'An unexpected error occurred',
          details: errorData?.details,
          status: response.status,
        };

        // 1. Check for immediate Account Suspension
        if (
          normalizedError.code === 'ACCOUNT_SUSPENDED' ||
          normalizedError.message.includes('suspended')
        ) {
          this.notifySessionExpired(normalizedError.message);
          return { success: false, error: normalizedError };
        }

        // 2A. Mode B: Optional Auth 401 Handling — Fallback to Anonymous Request
        if (
          response.status === 401 &&
          options.requiresAuth === false &&
          !isRetry
        ) {
          // If an Authorization header was attached, retry once anonymously without it
          const hadAuth = Boolean(headers['Authorization'] || headers['authorization']);
          if (hadAuth) {
            const retriedHeaders = { ...headers };
            delete retriedHeaders['Authorization'];
            delete retriedHeaders['authorization'];

            const retriedCustomHeaders = { ...(options.customHeaders || {}) };
            delete retriedCustomHeaders['Authorization'];
            delete retriedCustomHeaders['authorization'];

            const cleanOptionsHeaders = {
              ...((options.headers as Record<string, string>) || {}),
            };
            delete cleanOptionsHeaders['Authorization'];
            delete cleanOptionsHeaders['authorization'];

            return this.request<T>(
              endpoint,
              {
                ...options,
                headers: {
                  ...retriedHeaders,
                  ...cleanOptionsHeaders,
                },
                customHeaders: retriedCustomHeaders,
              },
              true // isRetry = true prevents loop and marks anonymous retry
            );
          }

          // If sent without auth and still received 401, return error without session expiration
          return {
            success: false,
            error: normalizedError,
          };
        }

        // 2B. Mode A: Required Auth 401 Unauthorized handling with Concurrency Mutex Refresh
        if (
          response.status === 401 &&
          options.requiresAuth !== false &&
          !isRetry &&
          !this.isAuthBypassEndpoint(endpoint)
        ) {
          const newAccessToken = await this.executeTokenRefresh();

          if (newAccessToken) {
            // Retry request with fresh access token
            const retriedHeaders = {
              ...headers,
              Authorization: `Bearer ${newAccessToken}`,
            };
            return this.request<T>(
              endpoint,
              {
                ...options,
                headers: retriedHeaders,
              },
              true
            );
          } else {
            return {
              success: false,
              error: {
                code: 'UNAUTHORIZED',
                message: normalizedError.message || 'Session expired. Please log in again.',
                status: 401,
              },
            };
          }
        }

        // 3. For any other 401 or non-retriable failure (only if requiresAuth !== false)
        if (response.status === 401 && !isRetry && options.requiresAuth !== false) {
          this.notifySessionExpired(normalizedError.message);
        }

        return {
          success: false,
          error: normalizedError,
        };
      }

      // Backend envelopes data in { success: true, data: T } or { success: true, message: string }
      let payload: unknown = responseJson;
      if (responseJson && responseJson.data !== undefined) {
        payload = responseJson.data;
      }

      return {
        success: true,
        data: payload as T,
        ...(responseJson?.meta ? { meta: responseJson.meta } : {}),
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Network connection error';
      return {
        success: false,
        error: {
          code: 'NETWORK_ERROR',
          message: `Unable to connect to server: ${message}`,
          status: 0,
        },
      };
    }
  }

  async get<T>(endpoint: string, options?: RequestOptions): Promise<ApiResponse<T>> {
    return this.request<T>(endpoint, { ...options, method: 'GET' });
  }

  async post<T>(
    endpoint: string,
    body?: unknown,
    options?: RequestOptions
  ): Promise<ApiResponse<T>> {
    return this.request<T>(endpoint, {
      ...options,
      method: 'POST',
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  }

  async patch<T>(
    endpoint: string,
    body?: unknown,
    options?: RequestOptions
  ): Promise<ApiResponse<T>> {
    return this.request<T>(endpoint, {
      ...options,
      method: 'PATCH',
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  }

  async delete<T>(endpoint: string, options?: RequestOptions): Promise<ApiResponse<T>> {
    return this.request<T>(endpoint, { ...options, method: 'DELETE' });
  }

  async upload<T>(
    endpoint: string,
    formData: FormData,
    options?: RequestOptions
  ): Promise<ApiResponse<T>> {
    return this.request<T>(endpoint, {
      ...options,
      method: options?.method || 'POST',
      body: formData,
      requiresAuth: options?.requiresAuth !== undefined ? options.requiresAuth : true,
    });
  }

  async checkHealth(): Promise<ApiResponse<{ status: string; database?: { status: string } }>> {
    return this.get('/health', { requiresAuth: false });
  }
}

export const apiClient = new ApiClient();
