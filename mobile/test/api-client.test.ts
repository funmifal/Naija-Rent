import { ApiClient } from '../src/services/api/apiClient';

export async function runApiClientTests(): Promise<{ name: string; passed: boolean; error?: string }> {
  try {
    const client = new ApiClient('https://api.test.houserental.ng/api/v1');

    // 1. Base URL verification
    if (client.getBaseUrl() !== 'https://api.test.houserental.ng/api/v1') {
      throw new Error(`Base URL mismatch: ${client.getBaseUrl()}`);
    }

    // 2. Auth token assignment
    client.setAuthToken('bearer_token_xyz');
    if (client.getAuthToken() !== 'bearer_token_xyz') {
      throw new Error('setAuthToken failed');
    }

    // 3. Session expiration listener
    let sessionExpiredCalled = false;
    let expiredReason: string | undefined;

    const unsubscribe = client.onSessionExpired((reason) => {
      sessionExpiredCalled = true;
      expiredReason = reason;
    });

    // Mock fetch to simulate 401 response with error payload
    const originalFetch = global.fetch;
    try {
      global.fetch = async (_input: RequestInfo | URL, _init?: RequestInit) => {
        return {
          ok: false,
          status: 401,
          statusText: 'Unauthorized',
          json: async () => ({
            success: false,
            error: {
              code: 'ACCOUNT_SUSPENDED',
              message: 'Your account is suspended by an administrator',
            },
          }),
        } as unknown as Response;
      };

      const res = await client.get('/auth/me');

      if (res.success) {
        throw new Error('Expected 401 response to fail, but succeeded');
      }

      if (res.error?.code !== 'ACCOUNT_SUSPENDED') {
        throw new Error(`Expected error code ACCOUNT_SUSPENDED, got ${res.error?.code}`);
      }

      if (!sessionExpiredCalled) {
        throw new Error('Expected onSessionExpired listener to be triggered on 401');
      }

      if (expiredReason !== 'Your account is suspended by an administrator') {
        throw new Error(`Expected reason 'Your account is suspended by an administrator', got ${expiredReason}`);
      }
    } finally {
      global.fetch = originalFetch;
      unsubscribe();
    }

    // 4. Test network error handling
    try {
      global.fetch = async () => {
        throw new Error('Connection reset by peer');
      };

      const netRes = await client.get('/health', { requiresAuth: false });
      if (netRes.success) {
        throw new Error('Expected network error to fail');
      }
      if (netRes.error?.code !== 'NETWORK_ERROR') {
        throw new Error(`Expected code NETWORK_ERROR, got ${netRes.error?.code}`);
      }
    } finally {
      global.fetch = originalFetch;
    }

    return { name: 'API Client & Error Normalization', passed: true };
  } catch (err) {
    return { name: 'API Client & Error Normalization', passed: false, error: (err as Error).message };
  }
}
