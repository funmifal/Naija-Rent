import { Platform } from 'react-native';
import { ENV } from '../../config/env';
import { ApiResponse, RequestOptions, ApiErrorDetail } from '../../types/api.types';
import { TokenRefreshResponse } from '../../types/auth.types';
import { secureStore } from '../storage/secureStore';

/**
 * House Rental — Centralized API Client
 *
 * Native (iOS/Android): Bearer token auth with SecureStore + refresh-token rotation mutex.
 * Web: HttpOnly cookie auth (credentials included), CSRF double-submit header on unsafe
 *      requests, and safe cross-tab refresh coordination via BroadcastChannel + localStorage lock.
 *
 * Security:
 * - No auth tokens persisted in localStorage/sessionStorage on web.
 * - Refresh uses backend cookies on web; no refresh token read from web storage.
 * - Native refresh token remains in SecureStore only.
 */

function generateRequestId(): string {
  const timestamp = Date.now();
  const random = Math.random().toString(36).substring(2, 9);
  return `req_${timestamp}_${random}`;
}

export type SessionExpiredListener = (reason?: string) => void;

const isWeb = Platform.OS === 'web';
const CSRF_HEADER = 'X-CSRF-Token';
const WEB_REFRESH_LOCK_KEY = 'hr_web_refresh_lock';
const WEB_REFRESH_RESULT_KEY = 'hr_web_refresh_result';
const WEB_REFRESH_CHANNEL = 'hr_auth_refresh';

type WebRefreshMessage =
  | { type: 'refresh-started' }
  | { type: 'refresh-success'; at: number }
  | { type: 'refresh-failed'; reason?: string; at: number };

function safeLocalStorageGet(key: string): string | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeLocalStorageSet(key: string, value: string): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(key, value);
  } catch {
    // ignore (storage may be blocked)
  }
}

function safeLocalStorageRemove(key: string): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

export class ApiClient {
  private baseUrl: string;
  private authToken: string | null = null;
  private sessionExpiredListeners: Set<SessionExpiredListener> = new Set();

  // Concurrency mutex state for token refresh (per tab/runtime)
  private isRefreshing = false;
  private refreshPromise: Promise<string | null> | null = null;

  // Web CSRF token (memory only). Backend also sets hr_csrf cookie.
  private csrfToken: string | null = null;

  // Web cross-tab coordination
  private webRefreshChannel: BroadcastChannel | null = null;
  private webRefreshWaiters: Array<(ok: boolean) => void> = [];

  constructor(baseUrl?: string) {
    this.baseUrl = baseUrl || ENV.API_BASE_URL;
    if (isWeb) {
      this.initWebRefreshChannel();
    }
  }

  private initWebRefreshChannel(): void {
    try {
      if (typeof BroadcastChannel === 'undefined') return;
      this.webRefreshChannel = new BroadcastChannel(WEB_REFRESH_CHANNEL);
      this.webRefreshChannel.onmessage = (event: MessageEvent<WebRefreshMessage>) => {
        const msg = event.data;
        if (!msg || typeof msg !== 'object') return;
        if (msg.type === 'refresh-success') {
          this.resolveWebRefreshWaiters(true);
        } else if (msg.type === 'refresh-failed') {
          this.resolveWebRefreshWaiters(false);
        }
      };
    } catch {
      this.webRefreshChannel = null;
    }
  }

  private resolveWebRefreshWaiters(ok: boolean): void {
    const waiters = this.webRefreshWaiters.splice(0, this.webRefreshWaiters.length);
    for (const w of waiters) {
      try { w(ok); } catch { /* ignore */ }
    }
  }

  private notifyWebRefresh(msg: WebRefreshMessage): void {
    try {
      this.webRefreshChannel?.postMessage(msg);
    } catch {
      // ignore
    }
    if (msg.type === 'refresh-success' || msg.type === 'refresh-failed') {
      safeLocalStorageSet(WEB_REFRESH_RESULT_KEY, JSON.stringify(msg));
    }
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

  setCsrfToken(token: string | null): void {
    this.csrfToken = token;
  }

  getCsrfToken(): string | null {
    return this.csrfToken;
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
      cleanEndpoint.startsWith('/auth/reset-password') ||
      cleanEndpoint.startsWith('/auth/csrf')
    );
  }

  private isUnsafeMethod(method?: string): boolean {
    const m = (method || 'GET').toUpperCase();
    return !(m === 'GET' || m === 'HEAD' || m === 'OPTIONS');
  }

  private async ensureWebCsrfToken(): Promise<string | null> {
    if (this.csrfToken) return this.csrfToken;
    try {
      if (typeof document !== 'undefined' && document.cookie) {
        const match = document.cookie.match(/(?:^|;\s*)hr_csrf=([^;]+)/);
        if (match && match[1]) {
          this.csrfToken = decodeURIComponent(match[1]);
          return this.csrfToken;
        }
      }
    } catch {
      // ignore
    }
    try {
      const res = await fetch(`${this.baseUrl}/auth/csrf`, {
        method: 'GET',
        credentials: 'include',
        headers: { Accept: 'application/json', 'X-Request-Id': generateRequestId() },
      });
      const json = await res.json().catch(() => null);
      const token = json?.data?.csrfToken;
      if (res.ok && typeof token === 'string' && token) {
        this.csrfToken = token;
        return token;
      }
    } catch {
      // ignore
    }
    return this.csrfToken;
  }

  private waitForWebRefreshResult(timeoutMs = 10000): Promise<boolean> {
    return new Promise((resolve) => {
      let settled = false;
      const finish = (ok: boolean) => {
        if (settled) return;
        settled = true;
        try { window.removeEventListener('storage', onStorage); } catch { /* ignore */ }
        clearTimeout(timer);
        resolve(ok);
      };
      const onStorage = (e: StorageEvent) => {
        if (e.key !== WEB_REFRESH_RESULT_KEY || !e.newValue) return;
        try {
          const msg = JSON.parse(e.newValue) as WebRefreshMessage;
          if (msg?.type === 'refresh-success') finish(true);
          if (msg?.type === 'refresh-failed') finish(false);
        } catch { /* ignore */ }
      };
      try { window.addEventListener('storage', onStorage); } catch { /* ignore */ }
      this.webRefreshWaiters.push((ok) => finish(ok));
      const timer = setTimeout(() => {
        const lock = safeLocalStorageGet(WEB_REFRESH_LOCK_KEY);
        finish(!lock);
      }, timeoutMs);
    });
  }

  private tryAcquireWebRefreshLock(): boolean {
    try {
      const now = Date.now();
      const raw = safeLocalStorageGet(WEB_REFRESH_LOCK_KEY);
      if (raw) {
        const lock = JSON.parse(raw) as { at?: number };
        if (lock?.at && now - lock.at < 15000) {
          return false;
        }
      }
      const token = `${now}_${Math.random().toString(36).slice(2)}`;
      safeLocalStorageSet(WEB_REFRESH_LOCK_KEY, JSON.stringify({ at: now, token }));
      const confirmRaw = safeLocalStorageGet(WEB_REFRESH_LOCK_KEY);
      const confirm = confirmRaw ? (JSON.parse(confirmRaw) as { token?: string }) : null;
      return confirm?.token === token;
    } catch {
      return true;
    }
  }

  private releaseWebRefreshLock(): void {
    safeLocalStorageRemove(WEB_REFRESH_LOCK_KEY);
  }

  private async executeTokenRefresh(): Promise<string | null> {
    if (this.isRefreshing && this.refreshPromise) {
      return this.refreshPromise;
    }
    this.isRefreshing = true;
    this.refreshPromise = (async () => {
      try {
        if (isWeb) return await this.executeWebTokenRefresh();
        return await this.executeNativeTokenRefresh();
      } finally {
        this.isRefreshing = false;
        this.refreshPromise = null;
      }
    })();
    return this.refreshPromise;
  }

  private async executeNativeTokenRefresh(): Promise<string | null> {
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
        const errorMsg = responseJson?.error?.message || 'Session expired or invalidated by server';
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
      await secureStore.setTokens({ accessToken: tokenData.accessToken, refreshToken: tokenData.refreshToken });
      this.setAuthToken(tokenData.accessToken);
      return tokenData.accessToken;
    } catch {
      return null;
    }
  }

  private async executeWebTokenRefresh(): Promise<string | null> {
    const acquired = this.tryAcquireWebRefreshLock();
    if (!acquired) {
      const ok = await this.waitForWebRefreshResult(10000);
      return ok ? 'cookie-session' : null;
    }
    this.notifyWebRefresh({ type: 'refresh-started' });
    try {
      const csrf = await this.ensureWebCsrfToken();
      const refreshUrl = `${this.baseUrl}/auth/refresh`;
      const requestId = generateRequestId();
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'X-Request-Id': requestId,
      };
      if (csrf) headers[CSRF_HEADER] = csrf;
      const response = await fetch(refreshUrl, {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({}),
      });
      const responseJson = await response.json().catch(() => null);
      if (!response.ok || !responseJson?.success) {
        const message = responseJson?.error?.message || 'Session expired or invalidated by server';
        if (response.status === 401 && typeof message === 'string' && message.toLowerCase().includes('already rotated')) {
          this.notifyWebRefresh({ type: 'refresh-success', at: Date.now() });
          return 'cookie-session';
        }
        this.setAuthToken(null);
        this.setCsrfToken(null);
        await secureStore.clearTokens();
        this.notifyWebRefresh({ type: 'refresh-failed', reason: message, at: Date.now() });
        this.notifySessionExpired(message);
        return null;
      }
      const tokenData = (responseJson.data || {}) as Partial<TokenRefreshResponse> & { csrfToken?: string };
      if (typeof tokenData.csrfToken === 'string' && tokenData.csrfToken) {
        this.setCsrfToken(tokenData.csrfToken);
      }
      this.setAuthToken('cookie-session');
      this.notifyWebRefresh({ type: 'refresh-success', at: Date.now() });
      return 'cookie-session';
    } catch {
      this.notifyWebRefresh({ type: 'refresh-failed', reason: 'network', at: Date.now() });
      return null;
    } finally {
      this.releaseWebRefreshLock();
    }
  }

  async request<T>(endpoint: string, options: RequestOptions = {}, isRetry = false): Promise<ApiResponse<T>> {
    const formattedEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
    const url = `${this.baseUrl}${formattedEndpoint}`;
    const requestId = generateRequestId();

    if (this.isRefreshing && this.refreshPromise && options.requiresAuth !== false && !this.isAuthBypassEndpoint(endpoint)) {
      const refreshedToken = await this.refreshPromise;
      if (!refreshedToken) {
        return { success: false, error: { code: 'UNAUTHORIZED', message: 'Session expired. Please log in again.', status: 401 } };
      }
    }

    const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
    const headers: Record<string, string> = {
      ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
      Accept: 'application/json',
      'X-Request-Id': requestId,
      ...(options.customHeaders || {}),
      ...((options.headers as Record<string, string>) || {}),
    };

    if (isWeb) {
      const method = (options.method || 'GET').toString().toUpperCase();
      const needsCsrf = this.isUnsafeMethod(method);
      if (needsCsrf) {
        const csrf = this.csrfToken || await this.ensureWebCsrfToken();
        if (csrf && !headers[CSRF_HEADER] && !headers['x-csrf-token']) {
          headers[CSRF_HEADER] = csrf;
        }
      }
    }

    const isAnonymousRetry = options.requiresAuth === false && isRetry;
    if (!isWeb && !isAnonymousRetry) {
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
        ...(isWeb ? { credentials: 'include' as RequestCredentials } : {}),
      });
      const responseJson = await response.json().catch(() => null);

      if (isWeb) {
        const csrf = responseJson?.data?.csrfToken;
        if (typeof csrf === 'string' && csrf) this.setCsrfToken(csrf);
      }

      if (!response.ok) {
        const errorData = responseJson?.error;
        const normalizedError: ApiErrorDetail = {
          code: errorData?.code || `HTTP_${response.status}`,
          message: errorData?.message || response.statusText || 'An unexpected error occurred',
          details: errorData?.details,
          status: response.status,
        };

        if (normalizedError.code === 'ACCOUNT_SUSPENDED' || normalizedError.message.includes('suspended')) {
          this.notifySessionExpired(normalizedError.message);
          return { success: false, error: normalizedError };
        }

        if (response.status === 401 && options.requiresAuth === false && !isRetry) {
          const hadAuth = Boolean(headers['Authorization'] || headers['authorization']);
          if (hadAuth && !isWeb) {
            const retriedHeaders = { ...headers };
            delete retriedHeaders['Authorization'];
            delete retriedHeaders['authorization'];
            const retriedCustomHeaders = { ...(options.customHeaders || {}) };
            delete retriedCustomHeaders['Authorization'];
            delete retriedCustomHeaders['authorization'];
            const cleanOptionsHeaders = { ...((options.headers as Record<string, string>) || {}) };
            delete cleanOptionsHeaders['Authorization'];
            delete cleanOptionsHeaders['authorization'];
            return this.request<T>(endpoint, { ...options, headers: { ...retriedHeaders, ...cleanOptionsHeaders }, customHeaders: retriedCustomHeaders }, true);
          }
          if (isWeb) {
            const newSession = await this.executeTokenRefresh();
            if (newSession) return this.request<T>(endpoint, options, true);
          }
          return { success: false, error: normalizedError };
        }

        if (response.status === 401 && options.requiresAuth !== false && !isRetry && !this.isAuthBypassEndpoint(endpoint)) {
          const newAccessToken = await this.executeTokenRefresh();
          if (newAccessToken) {
            const retriedHeaders = { ...headers };
            if (!isWeb) {
              retriedHeaders['Authorization'] = `Bearer ${newAccessToken}`;
            } else {
              const csrf = this.csrfToken || await this.ensureWebCsrfToken();
              if (csrf) retriedHeaders[CSRF_HEADER] = csrf;
            }
            return this.request<T>(endpoint, { ...options, headers: retriedHeaders }, true);
          }
          return { success: false, error: { code: 'UNAUTHORIZED', message: normalizedError.message || 'Session expired. Please log in again.', status: 401 } };
        }

        if (response.status === 401 && !isRetry && options.requiresAuth !== false) {
          this.notifySessionExpired(normalizedError.message);
        }

        return { success: false, error: normalizedError };
      }

      let payload: unknown = responseJson;
      if (responseJson && responseJson.data !== undefined) {
        payload = responseJson.data;
      }
      return { success: true, data: payload as T, ...(responseJson?.meta ? { meta: responseJson.meta } : {}) };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Network connection error';
      return { success: false, error: { code: 'NETWORK_ERROR', message: `Unable to connect to server: ${message}`, status: 0 } };
    }
  }

  async get<T>(endpoint: string, options?: RequestOptions): Promise<ApiResponse<T>> {
    return this.request<T>(endpoint, { ...options, method: 'GET' });
  }

  async post<T>(endpoint: string, body?: unknown, options?: RequestOptions): Promise<ApiResponse<T>> {
    return this.request<T>(endpoint, { ...options, method: 'POST', body: body !== undefined ? JSON.stringify(body) : undefined });
  }

  async patch<T>(endpoint: string, body?: unknown, options?: RequestOptions): Promise<ApiResponse<T>> {
    return this.request<T>(endpoint, { ...options, method: 'PATCH', body: body !== undefined ? JSON.stringify(body) : undefined });
  }

  async delete<T>(endpoint: string, options?: RequestOptions): Promise<ApiResponse<T>> {
    return this.request<T>(endpoint, { ...options, method: 'DELETE' });
  }

  async upload<T>(endpoint: string, formData: FormData, options?: RequestOptions): Promise<ApiResponse<T>> {
    return this.request<T>(endpoint, { ...options, method: options?.method || 'POST', body: formData, requiresAuth: options?.requiresAuth !== undefined ? options.requiresAuth : true });
  }

  async checkHealth(): Promise<boolean> {
    try {
      const healthUrl = this.baseUrl.replace(/\/api\/v\d+$/, '') + '/health';
      const response = await fetch(healthUrl, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        ...(isWeb ? { credentials: 'include' as RequestCredentials } : {}),
      });
      return response.ok;
    } catch {
      return false;
    }
  }
}

export const apiClient = new ApiClient();
