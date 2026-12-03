import { ApiClient } from '../src/services/api/apiClient';
import { secureStore } from '../src/services/storage/secureStore';

export async function runTokenRefreshMutexTests(): Promise<{ name: string; passed: boolean; error?: string }> {
  const originalFetch = global.fetch;

  try {
    const testBaseUrl = 'https://api.test.houserental.ng/api/v1';
    const client = new ApiClient(testBaseUrl);

    // Setup initial tokens
    await secureStore.setTokens({
      accessToken: 'expired_access_token_111',
      refreshToken: 'valid_refresh_token_222',
    });
    client.setAuthToken('expired_access_token_111');

    // 1. Single 401 triggering refresh & automatic retry
    let refreshCalls = 0;
    let endpointCalls = 0;

    global.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();

      if (url.includes('/auth/refresh')) {
        refreshCalls++;
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            data: {
              accessToken: 'rotated_access_token_333',
              refreshToken: 'rotated_refresh_token_444',
            },
          }),
        } as unknown as Response;
      }

      if (url.includes('/properties')) {
        endpointCalls++;
        const authHeader = (init?.headers as Record<string, string>)?.['Authorization'];
        if (authHeader === 'Bearer expired_access_token_111') {
          return {
            ok: false,
            status: 401,
            json: async () => ({
              success: false,
              error: { code: 'UNAUTHORIZED', message: 'Access token expired' },
            }),
          } as unknown as Response;
        }

        if (authHeader === 'Bearer rotated_access_token_333') {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              success: true,
              data: [{ id: 'p1', title: 'Lekki Duplex' }],
            }),
          } as unknown as Response;
        }
      }

      throw new Error(`Unexpected fetch call: ${url}`);
    };

    const res = await client.get<Array<{ id: string }>>('/properties');

    if (!res.success || !res.data || res.data[0].id !== 'p1') {
      throw new Error(`Single refresh retry failed: ${JSON.stringify(res)}`);
    }

    if (refreshCalls !== 1) {
      throw new Error(`Expected exactly 1 refresh call, got ${refreshCalls}`);
    }

    // Verify storage was rotated
    const storedTokens = await secureStore.getTokens();
    if (
      storedTokens?.accessToken !== 'rotated_access_token_333' ||
      storedTokens?.refreshToken !== 'rotated_refresh_token_444'
    ) {
      throw new Error(`SecureStore was not updated with rotated tokens: ${JSON.stringify(storedTokens)}`);
    }

    // 2. Concurrency Mutex: 5 simultaneous requests hitting 401
    // Reset state with expired token
    await secureStore.setTokens({
      accessToken: 'expired_access_token_concurrency',
      refreshToken: 'valid_refresh_token_concurrency',
    });
    client.setAuthToken('expired_access_token_concurrency');

    let concurrentRefreshCalls = 0;
    let concurrentEndpointCalls = 0;

    global.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();

      if (url.includes('/auth/refresh')) {
        concurrentRefreshCalls++;
        // Simulate real-world network latency to test concurrency queueing
        await new Promise((resolve) => setTimeout(resolve, 25));
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            data: {
              accessToken: 'fresh_concurrent_access_555',
              refreshToken: 'fresh_concurrent_refresh_666',
            },
          }),
        } as unknown as Response;
      }

      if (url.includes('/concurrent-test')) {
        concurrentEndpointCalls++;
        const authHeader = (init?.headers as Record<string, string>)?.['Authorization'];

        if (authHeader === 'Bearer expired_access_token_concurrency') {
          return {
            ok: false,
            status: 401,
            json: async () => ({
              success: false,
              error: { code: 'UNAUTHORIZED', message: 'Token expired' },
            }),
          } as unknown as Response;
        }

        if (authHeader === 'Bearer fresh_concurrent_access_555') {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              success: true,
              data: { status: 'OK' },
            }),
          } as unknown as Response;
        }
      }

      throw new Error(`Unexpected fetch call in concurrency test: ${url}`);
    };

    // Dispatch 5 parallel requests
    const promises = [
      client.get<{ status: string }>('/concurrent-test'),
      client.get<{ status: string }>('/concurrent-test'),
      client.get<{ status: string }>('/concurrent-test'),
      client.get<{ status: string }>('/concurrent-test'),
      client.get<{ status: string }>('/concurrent-test'),
    ];

    const concurrentResults = await Promise.all(promises);

    // Verify all 5 succeeded
    for (const r of concurrentResults) {
      if (!r.success || r.data?.status !== 'OK') {
        throw new Error(`A concurrent request failed: ${JSON.stringify(r)}`);
      }
    }

    // CRITICAL: Exactly 1 refresh call must have occurred!
    if (concurrentRefreshCalls !== 1) {
      throw new Error(
        `CONCURRENCY VIOLATION: Expected exactly 1 refresh call for 5 requests, but got ${concurrentRefreshCalls}`
      );
    }

    // 3. Refresh failure (e.g. refresh token expired or family reuse compromised)
    let sessionExpiredNotified = false;
    let sessionExpiredReason: string | undefined;

    const unsubscribe = client.onSessionExpired((reason) => {
      sessionExpiredNotified = true;
      sessionExpiredReason = reason;
    });

    global.fetch = async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();

      if (url.includes('/auth/refresh')) {
        return {
          ok: false,
          status: 401,
          json: async () => ({
            success: false,
            error: {
              code: 'UNAUTHORIZED',
              message: 'Invalid refresh token: session compromised',
            },
          }),
        } as unknown as Response;
      }

      return {
        ok: false,
        status: 401,
        json: async () => ({
          success: false,
          error: { code: 'UNAUTHORIZED', message: 'Access token expired' },
        }),
      } as unknown as Response;
    };

    const failRes = await client.get('/protected-resource');

    if (failRes.success) {
      throw new Error('Expected request to fail when refresh token is compromised');
    }

    if (!sessionExpiredNotified) {
      throw new Error('Expected onSessionExpired to be notified when refresh fails');
    }

    if (!sessionExpiredReason?.includes('compromised')) {
      throw new Error(`Expected reason to mention compromised session, got: ${sessionExpiredReason}`);
    }

    // Tokens must be wiped from storage
    const clearedTokens = await secureStore.getTokens();
    if (clearedTokens !== null) {
      throw new Error('Expected tokens to be cleared from storage on refresh compromise');
    }

    unsubscribe();

    return { name: 'Refresh Concurrency Mutex & Token Rotation', passed: true };
  } catch (err) {
    return { name: 'Refresh Concurrency Mutex & Token Rotation', passed: false, error: (err as Error).message };
  } finally {
    global.fetch = originalFetch;
  }
}
