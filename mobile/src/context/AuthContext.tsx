import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Platform } from 'react-native';
import {
  AuthUser,
  AuthTokens,
  SessionStatus,
  AuthState,
  AuthContextValue,
} from '../types/auth.types';
import { secureStore } from '../services/storage/secureStore';
import { apiClient } from '../services/api/apiClient';

const AuthContext = createContext<AuthContextValue | undefined>(undefined);
const isWeb = Platform.OS === 'web';

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<AuthState>({
    status: 'INITIAL_LOADING',
    user: null,
    accessToken: null,
    error: null,
    isOffline: false,
  });
  const [paymentSuccessAlert, setPaymentSuccessAlert] = useState<string | null>(null);
  const paymentAlertTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const dismissPaymentSuccessAlert = useCallback(() => {
    if (paymentAlertTimerRef.current) {
      clearTimeout(paymentAlertTimerRef.current);
      paymentAlertTimerRef.current = null;
    }
    setPaymentSuccessAlert(null);
  }, []);

  const showPaymentSuccessAlert = useCallback((message: string) => {
    if (paymentAlertTimerRef.current) {
      clearTimeout(paymentAlertTimerRef.current);
    }
    setPaymentSuccessAlert(message);
    paymentAlertTimerRef.current = setTimeout(() => {
      paymentAlertTimerRef.current = null;
      setPaymentSuccessAlert(null);
    }, 5000);
  }, []);

  useEffect(() => {
    return () => {
      if (paymentAlertTimerRef.current) {
        clearTimeout(paymentAlertTimerRef.current);
      }
    };
  }, []);

  // Saves credentials (native SecureStore) / establishes web cookie session state
  const setSession = useCallback(async (user: AuthUser, tokens: AuthTokens) => {
    try {
      if (!isWeb) {
        await secureStore.setTokens(tokens);
        apiClient.setAuthToken(tokens.accessToken);
      } else {
        // Web: tokens are held in HttpOnly cookies by backend; never persist tokens in web storage.
        apiClient.setAuthToken('cookie-session');
        const csrfToken = (tokens as unknown as { csrfToken?: string }).csrfToken;
        if (csrfToken) {
          apiClient.setCsrfToken(csrfToken);
        }
      }

      const status: SessionStatus = user.isSuspended ? 'SUSPENDED' : 'AUTHENTICATED';
      setState({
        status,
        user,
        accessToken: isWeb ? 'cookie-session' : tokens.accessToken,
        error: null,
        isOffline: false,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to save session credentials';
      setState((prev) => ({ ...prev, error: message }));
    }
  }, []);

  const updateUser = useCallback((nextUser: AuthUser) => {
    const status: SessionStatus = nextUser.isSuspended ? 'SUSPENDED' : 'AUTHENTICATED';
    setState((prev) => ({
      ...prev,
      user: nextUser,
      status,
      isOffline: false,
    }));
  }, []);

  const clearSession = useCallback(async () => {
    try {
      await secureStore.clearTokens();
    } catch {
      // Ignore storage errors on cleanup
    } finally {
      apiClient.setAuthToken(null);
      apiClient.setCsrfToken(null);
      setState({
        status: 'UNAUTHENTICATED',
        user: null,
        accessToken: null,
        error: null,
        isOffline: false,
      });
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      if (isWeb) {
        // Web: backend reads refresh token from HttpOnly cookie; CSRF header is attached by apiClient.
        await apiClient.post('/auth/logout', {}, { requiresAuth: false }).catch(() => null);
      } else {
        const refreshToken = await secureStore.getRefreshToken();
        if (refreshToken) {
          await apiClient
            .post('/auth/logout', { refreshToken }, { requiresAuth: true })
            .catch(() => null);
        }
      }
    } finally {
      await clearSession();
    }
  }, [clearSession]);

  const refreshProfile = useCallback(async (): Promise<AuthUser | null> => {
    const response = await apiClient.get<AuthUser>('/auth/me');
    if (response.success && response.data) {
      const freshUser = response.data;
      const status: SessionStatus = freshUser.isSuspended ? 'SUSPENDED' : 'AUTHENTICATED';
      setState((prev) => ({
        ...prev,
        user: freshUser,
        status,
        isOffline: false,
      }));
      return freshUser;
    }
    return null;
  }, []);

  // Primary Bootstrap & Session Restoration Routine (addresses AUDIT-F1-03)
  const bootstrap = useCallback(async () => {
    setState((prev) => ({
      ...prev,
      status: 'INITIAL_LOADING',
      error: null,
    }));

    try {
      if (!isWeb) {
        const tokens = await secureStore.getTokens();

        if (!tokens || !tokens.accessToken) {
          setState({
            status: 'UNAUTHENTICATED',
            user: null,
            accessToken: null,
            error: null,
            isOffline: false,
          });
          return;
        }

        apiClient.setAuthToken(tokens.accessToken);
        const meResponse = await apiClient.get<AuthUser>('/auth/me');

        if (meResponse.success && meResponse.data) {
          const user = meResponse.data;
          const status: SessionStatus = user.isSuspended ? 'SUSPENDED' : 'AUTHENTICATED';
          setState({
            status,
            user,
            accessToken: tokens.accessToken,
            error: null,
            isOffline: false,
          });
          return;
        }

        if (meResponse.error?.code === 'NETWORK_ERROR' || meResponse.error?.status === 0) {
          // PRESERVE CREDENTIALS in secure storage. Do NOT force unauthenticated!
          setState((prev) => ({
            ...prev,
            status: 'OFFLINE_RETRY',
            accessToken: tokens.accessToken,
            isOffline: true,
            error: 'Unable to connect to server. Please check your internet connection.',
          }));
          return;
        }

        await secureStore.clearTokens();
        apiClient.setAuthToken(null);
        setState({
          status: 'SESSION_EXPIRED',
          user: null,
          accessToken: null,
          error: meResponse.error?.message || 'Session expired. Please log in again.',
          isOffline: false,
        });
        return;
      }

      // WEB: cookie-based session bootstrap (no tokens in web storage).
      // Ensure CSRF token is bootstrapped for subsequent unsafe requests.
      await apiClient.get<{ csrfToken: string }>('/auth/csrf', { requiresAuth: false }).catch(() => undefined);
      const meResponse = await apiClient.get<AuthUser>('/auth/me', { requiresAuth: true });

      if (meResponse.success && meResponse.data) {
        const user = meResponse.data;
        const status: SessionStatus = user.isSuspended ? 'SUSPENDED' : 'AUTHENTICATED';
        apiClient.setAuthToken('cookie-session');
        setState({
          status,
          user,
          accessToken: 'cookie-session',
          error: null,
          isOffline: false,
        });
        return;
      }

      if (meResponse.error?.code === 'NETWORK_ERROR' || meResponse.error?.status === 0) {
        setState((prev) => ({
          ...prev,
          status: 'OFFLINE_RETRY',
          isOffline: true,
          error: 'Unable to connect to server. Please check your internet connection.',
        }));
        return;
      }

      // 401 / no valid cookie session
      await secureStore.clearTokens();
      apiClient.setAuthToken(null);
      apiClient.setCsrfToken(null);
      setState({
        status: 'UNAUTHENTICATED',
        user: null,
        accessToken: null,
        error: null,
        isOffline: false,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to restore session';
      setState({
        status: 'UNAUTHENTICATED',
        user: null,
        accessToken: null,
        error: message,
        isOffline: false,
      });
    }
  }, []);

  useEffect(() => {
    let isMounted = true;

    bootstrap();

    // Listen for session expiration events emitted by apiClient
    const unsubscribeSession = apiClient.onSessionExpired((reason) => {
      if (isMounted) {
        clearSession().then(() => {
          setState((prev) => ({
            ...prev,
            status: 'SESSION_EXPIRED',
            error: reason || 'Your session has expired. Please sign in again.',
            isOffline: false,
          }));
        });
      }
    });

    return () => {
      isMounted = false;
      unsubscribeSession();
    };
  }, [bootstrap, clearSession]);

  const value: AuthContextValue = useMemo(() => {
    const isLoading = state.status === 'INITIAL_LOADING';
    const isAuthenticated =
      state.status === 'AUTHENTICATED' && state.user !== null && !state.user.isSuspended;
    const isSuspended = state.status === 'SUSPENDED' || Boolean(state.user?.isSuspended);
    const isOffline = state.status === 'OFFLINE_RETRY' || state.isOffline;

    return {
      user: state.user,
      status: state.status,
      isAuthenticated,
      isLoading,
      isSuspended,
      isOffline,
      error: state.error,
      paymentSuccessAlert,
      showPaymentSuccessAlert,
      dismissPaymentSuccessAlert,
      setSession,
      updateUser,
      clearSession,
      logout,
      refreshProfile,
      retryBootstrap: bootstrap,
    };
  }, [
    state,
    paymentSuccessAlert,
    showPaymentSuccessAlert,
    dismissPaymentSuccessAlert,
    setSession,
    updateUser,
    clearSession,
    logout,
    refreshProfile,
    bootstrap,
  ]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
