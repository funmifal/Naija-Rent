import { secureStore } from '../src/services/storage/secureStore';
import { apiClient } from '../src/services/api/apiClient';

export async function runOfflineBootstrapTests(): Promise<{ name: string; passed: boolean; error?: string }> {
  const originalFetch = global.fetch;

  try {
    // 1. Offline Network Failure during Bootstrap (AUDIT-F1-03)
    await secureStore.setTokens({
      accessToken: 'offline_preserved_access_jwt',
      refreshToken: 'offline_preserved_refresh_jwt',
    });
    apiClient.setAuthToken('offline_preserved_access_jwt');

    // Simulate network connection failure
    global.fetch = async () => {
      throw new Error('TypeError: Network request failed');
    };

    const meOfflineRes = await apiClient.get('/auth/me');

    if (meOfflineRes.success) {
      throw new Error('Expected network failure to return failure');
    }

    if (meOfflineRes.error?.code !== 'NETWORK_ERROR') {
      throw new Error(`Expected NETWORK_ERROR code, got ${meOfflineRes.error?.code}`);
    }

    // CRITICAL: Credentials MUST remain intact in secure storage during network failure!
    const preservedTokens = await secureStore.getTokens();
    if (!preservedTokens || preservedTokens.accessToken !== 'offline_preserved_access_jwt') {
      throw new Error('REGRESSION: Credentials were wiped on network failure! Tokens must be preserved.');
    }

    // 2. Server explicitly rejects token (401)
    global.fetch = async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();

      if (url.includes('/auth/refresh')) {
        return {
          ok: false,
          status: 401,
          json: async () => ({
            success: false,
            error: { code: 'UNAUTHORIZED', message: 'Refresh token expired' },
          }),
        } as unknown as Response;
      }

      return {
        ok: false,
        status: 401,
        json: async () => ({
          success: false,
          error: { code: 'UNAUTHORIZED', message: 'Invalid token' },
        }),
      } as unknown as Response;
    };

    const rejectedRes = await apiClient.get('/auth/me');
    if (rejectedRes.success) {
      throw new Error('Expected rejected token to fail');
    }

    // When backend explicitly confirms invalid credentials, tokens MUST be cleared
    const clearedTokens = await secureStore.getTokens();
    if (clearedTokens !== null) {
      throw new Error('Expected tokens to be cleared when server rejects session');
    }

    // 3. Valid Session Restoration
    await secureStore.setTokens({
      accessToken: 'valid_access_token_restored',
      refreshToken: 'valid_refresh_token_restored',
    });
    apiClient.setAuthToken('valid_access_token_restored');

    global.fetch = async () => {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          success: true,
          data: {
            id: 'u_100',
            name: 'Emeka Eze',
            email: 'emeka@example.com',
            role: 'TENANT',
            phone: '+2348033334444',
            avatarUrl: null,
            isSuspended: false,
          },
        }),
      } as unknown as Response;
    };

    const validMe = await apiClient.get<{ id: string; role: string }>('/auth/me');
    if (!validMe.success || validMe.data?.id !== 'u_100') {
      throw new Error(`Expected valid session to restore user, got: ${JSON.stringify(validMe)}`);
    }

    // 4. Suspended User Session
    global.fetch = async () => {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          success: true,
          data: {
            id: 'u_suspended',
            name: 'Suspended User',
            email: 'suspended@example.com',
            role: 'TENANT',
            phone: null,
            avatarUrl: null,
            isSuspended: true,
          },
        }),
      } as unknown as Response;
    };

    const suspendedMe = await apiClient.get<{ isSuspended: boolean }>('/auth/me');
    if (!suspendedMe.success || !suspendedMe.data?.isSuspended) {
      throw new Error('Expected suspended user to be detected');
    }

    await secureStore.clearTokens();

    return { name: 'Offline Bootstrap & Session Restoration (AUDIT-F1-03)', passed: true };
  } catch (err) {
    return { name: 'Offline Bootstrap & Session Restoration (AUDIT-F1-03)', passed: false, error: (err as Error).message };
  } finally {
    global.fetch = originalFetch;
  }
}
