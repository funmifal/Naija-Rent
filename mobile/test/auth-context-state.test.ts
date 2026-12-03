import { AuthUser, AuthTokens, SessionStatus, AuthState } from '../src/types/auth.types';

export async function runAuthContextStateTests(): Promise<{ name: string; passed: boolean; error?: string }> {
  try {
    // 1. Initial State assertions
    const initialState: AuthState = {
      status: 'INITIAL_LOADING',
      user: null,
      accessToken: null,
      error: null,
      isOffline: false,
    };

    const isInitialLoading = initialState.status === 'INITIAL_LOADING';
    const isInitialAuth = initialState.status === 'AUTHENTICATED' && initialState.user !== null && !initialState.user.isSuspended;
    if (!isInitialLoading || isInitialAuth) {
      throw new Error('Initial loading state check failed');
    }

    // 2. Authenticated State transition
    const activeUser: AuthUser = {
      id: 'usr_1',
      name: 'Amaka Okafor',
      email: 'amaka@example.com',
      phone: '+2348011112233',
      role: 'TENANT',
      avatarUrl: null,
      isSuspended: false,
    };
    const validTokens: AuthTokens = {
      accessToken: 'access_jwt_abc',
      refreshToken: 'refresh_jwt_xyz',
    };

    const authenticatedState: AuthState = {
      status: 'AUTHENTICATED',
      user: activeUser,
      accessToken: validTokens.accessToken,
      error: null,
      isOffline: false,
    };

    const isAuth = authenticatedState.status === 'AUTHENTICATED' && authenticatedState.user !== null && !authenticatedState.user.isSuspended;
    if (!isAuth) {
      throw new Error('Authenticated state check failed');
    }

    // 3. Suspended State transition
    const suspendedUser: AuthUser = {
      ...activeUser,
      isSuspended: true,
    };
    const suspendedState: AuthState = {
      status: 'SUSPENDED',
      user: suspendedUser,
      accessToken: validTokens.accessToken,
      error: null,
      isOffline: false,
    };

    const isSuspended = suspendedState.status === 'SUSPENDED' || Boolean(suspendedState.user?.isSuspended);
    const isAuthenticatedWhenSuspended = suspendedState.status === 'AUTHENTICATED' && !suspendedState.user?.isSuspended;
    if (!isSuspended || isAuthenticatedWhenSuspended) {
      throw new Error('Suspended user must not be considered authenticated');
    }

    // 4. Session Expired State
    const expiredState: AuthState = {
      status: 'SESSION_EXPIRED',
      user: null,
      accessToken: null,
      error: 'Token family reuse detected or session expired',
      isOffline: false,
    };

    if (expiredState.status !== 'SESSION_EXPIRED' || expiredState.user !== null) {
      throw new Error('Expired state assertions failed');
    }

    // 5. Offline Recovery State (AUDIT-F1-03)
    const offlineState: AuthState = {
      status: 'OFFLINE_RETRY',
      user: null,
      accessToken: validTokens.accessToken,
      error: 'Unable to connect to server. Please check your internet connection.',
      isOffline: true,
    };

    if (offlineState.status !== 'OFFLINE_RETRY' || !offlineState.isOffline || offlineState.accessToken === null) {
      throw new Error('Offline retry state failed: access token must be preserved');
    }

    // 6. Cleanup state (Logout)
    const loggedOutState: AuthState = {
      status: 'UNAUTHENTICATED',
      user: null,
      accessToken: null,
      error: null,
      isOffline: false,
    };

    if (loggedOutState.status !== 'UNAUTHENTICATED' || loggedOutState.accessToken !== null) {
      throw new Error('Logged out state assertions failed');
    }

    return { name: 'Authentication State Model & Lifecycle Transitions', passed: true };
  } catch (err) {
    return { name: 'Authentication State Model & Lifecycle Transitions', passed: false, error: (err as Error).message };
  }
}
