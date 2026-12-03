import { ApiClient } from '../src/services/api/apiClient';
import { secureStore } from '../src/services/storage/secureStore';

export async function runOptionalAuthRemediationTests(): Promise<{
  name: string;
  passed: boolean;
  error?: string;
}> {
  const originalFetch = global.fetch;

  try {
    const testBaseUrl = 'https://api.test.houserental.ng/api/v1';

    // =========================================================================
    // Test 1: Guest request (no access token available)
    // =========================================================================
    {
      const client = new ApiClient(testBaseUrl);
      await secureStore.clearTokens();
      client.setAuthToken(null);

      let capturedHeaders: Record<string, string> | undefined;

      global.fetch = async (_input: RequestInfo | URL, init?: RequestInit) => {
        capturedHeaders = init?.headers as Record<string, string>;
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            data: { id: 'prop_guest', title: 'Guest Discovery Property' },
          }),
        } as unknown as Response;
      };

      const res = await client.get<{ id: string; title: string }>('/properties/prop_guest', {
        requiresAuth: false,
      });

      if (!res.success || res.data?.id !== 'prop_guest') {
        throw new Error(`Test 1 Failed: Expected guest property data, got ${JSON.stringify(res)}`);
      }

      if (capturedHeaders?.['Authorization'] || capturedHeaders?.['authorization']) {
        throw new Error(
          `Test 1 Failed: Authorization header must not be attached for unauthenticated guest requests`
        );
      }
    }

    // =========================================================================
    // Test 2: Valid optional token (authenticated request with valid token)
    // =========================================================================
    {
      const client = new ApiClient(testBaseUrl);
      const validToken = 'valid_access_token_abc';
      await secureStore.setTokens({
        accessToken: validToken,
        refreshToken: 'valid_refresh_token_abc',
      });
      client.setAuthToken(validToken);

      let capturedHeaders: Record<string, string> | undefined;

      global.fetch = async (_input: RequestInfo | URL, init?: RequestInit) => {
        capturedHeaders = init?.headers as Record<string, string>;
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            data: { id: 'prop_valid', title: 'Lekki Duplex', isFavourited: true },
          }),
        } as unknown as Response;
      };

      const res = await client.get<{ id: string; isFavourited: boolean }>('/properties/prop_valid', {
        requiresAuth: false,
      });

      if (!res.success || !res.data?.isFavourited) {
        throw new Error(
          `Test 2 Failed: Expected isFavourited: true with valid token, got ${JSON.stringify(res)}`
        );
      }

      if (capturedHeaders?.['Authorization'] !== `Bearer ${validToken}`) {
        throw new Error(
          `Test 2 Failed: Expected Authorization: Bearer ${validToken}, got ${capturedHeaders?.['Authorization']}`
        );
      }
    }

    // =========================================================================
    // Test 3: Expired optional token fallback (AUDIT-F3-01 core defect remediation)
    // =========================================================================
    {
      const client = new ApiClient(testBaseUrl);
      const expiredToken = 'expired_access_token_def';
      const validRefreshToken = 'valid_refresh_token_def';

      await secureStore.setTokens({
        accessToken: expiredToken,
        refreshToken: validRefreshToken,
      });
      client.setAuthToken(expiredToken);

      let sessionExpiredCalled = false;
      const unsubscribe = client.onSessionExpired(() => {
        sessionExpiredCalled = true;
      });

      const callLog: Array<{ url: string; authHeader?: string }> = [];

      global.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input.toString();
        const headers = init?.headers as Record<string, string>;
        const authHeader = headers?.['Authorization'] || headers?.['authorization'];
        callLog.push({ url, authHeader });

        // Attempt 1: Token is expired, backend returns 401
        if (authHeader === `Bearer ${expiredToken}`) {
          return {
            ok: false,
            status: 401,
            json: async () => ({
              success: false,
              error: { code: 'UNAUTHORIZED', message: 'jwt expired' },
            }),
          } as unknown as Response;
        }

        // Attempt 2: Anonymous retry without Authorization header succeeds
        if (!authHeader) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              success: true,
              data: { id: 'prop_fallback', title: 'Ikoyi Villa', isFavourited: false },
            }),
          } as unknown as Response;
        }

        throw new Error(`Unexpected fetch call with authHeader: ${authHeader}`);
      };

      try {
        const res = await client.get<{ id: string; isFavourited: boolean }>(
          '/properties/prop_fallback',
          { requiresAuth: false }
        );

        if (!res.success || res.data?.id !== 'prop_fallback') {
          throw new Error(
            `Test 3 Failed: Anonymous fallback failed to return property data: ${JSON.stringify(res)}`
          );
        }

        if (res.data?.isFavourited !== false) {
          throw new Error(`Test 3 Failed: Expected isFavourited: false on anonymous fallback`);
        }

        if (callLog.length !== 2) {
          throw new Error(`Test 3 Failed: Expected exactly 2 fetch calls, got ${callLog.length}`);
        }

        if (callLog[0].authHeader !== `Bearer ${expiredToken}`) {
          throw new Error(`Test 3 Failed: Call 1 must include expired token`);
        }

        if (callLog[1].authHeader !== undefined) {
          throw new Error(`Test 3 Failed: Call 2 must be anonymous without Authorization`);
        }

        if (sessionExpiredCalled) {
          throw new Error(
            `Test 3 Failed (AUDIT-F3-01 DEFECT): onSessionExpired MUST NOT be triggered on optional-auth 401`
          );
        }

        // Ensure stored tokens in hardware secure store were NOT cleared
        const remainingTokens = await secureStore.getTokens();
        if (
          remainingTokens?.accessToken !== expiredToken ||
          remainingTokens?.refreshToken !== validRefreshToken
        ) {
          throw new Error(
            `Test 3 Failed: SecureStore tokens must remain intact during optional auth fallback`
          );
        }
      } finally {
        unsubscribe();
      }
    }

    // =========================================================================
    // Test 4: Anonymous retry failure (retry fails safely, no infinite loops)
    // =========================================================================
    {
      const client = new ApiClient(testBaseUrl);
      const expiredToken = 'expired_access_token_ghi';

      await secureStore.setTokens({
        accessToken: expiredToken,
        refreshToken: 'valid_refresh_token_ghi',
      });
      client.setAuthToken(expiredToken);

      let sessionExpiredCalled = false;
      const unsubscribe = client.onSessionExpired(() => {
        sessionExpiredCalled = true;
      });

      let fetchCallCount = 0;

      global.fetch = async (_input: RequestInfo | URL, init?: RequestInit) => {
        fetchCallCount++;
        const headers = init?.headers as Record<string, string>;
        const authHeader = headers?.['Authorization'];

        // Both authenticated and anonymous retry return 401
        return {
          ok: false,
          status: 401,
          json: async () => ({
            success: false,
            error: {
              code: 'UNAUTHORIZED',
              message: authHeader ? 'Token expired' : 'Unauthorized anonymous access',
            },
          }),
        } as unknown as Response;
      };

      try {
        const res = await client.get('/properties/prop_restricted', { requiresAuth: false });

        if (res.success) {
          throw new Error(`Test 4 Failed: Expected failure, but got success`);
        }

        if (fetchCallCount !== 2) {
          throw new Error(
            `Test 4 Failed: Expected exactly 2 fetch calls (initial + 1 anonymous retry), got ${fetchCallCount}`
          );
        }

        if (sessionExpiredCalled) {
          throw new Error(
            `Test 4 Failed: onSessionExpired must NOT be called even if anonymous retry fails with 401`
          );
        }

        // Storage tokens must remain untouched
        const remainingTokens = await secureStore.getTokens();
        if (!remainingTokens) {
          throw new Error(`Test 4 Failed: Stored credentials were inappropriately deleted`);
        }
      } finally {
        unsubscribe();
      }
    }

    // =========================================================================
    // Test 5: Required-auth request regression (Mode A remains intact)
    // =========================================================================
    {
      const client = new ApiClient(testBaseUrl);
      const expiredReqToken = 'expired_req_token_555';
      const validRefreshToken = 'refresh_token_555';
      const newAccessToken = 'fresh_access_token_555';
      const newRefreshToken = 'fresh_refresh_token_555';

      await secureStore.setTokens({
        accessToken: expiredReqToken,
        refreshToken: validRefreshToken,
      });
      client.setAuthToken(expiredReqToken);

      let refreshDispatched = false;
      let retriedWithNewToken = false;

      global.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input.toString();
        const headers = init?.headers as Record<string, string>;
        const authHeader = headers?.['Authorization'];

        if (url.includes('/auth/refresh')) {
          refreshDispatched = true;
          return {
            ok: true,
            status: 200,
            json: async () => ({
              success: true,
              data: {
                accessToken: newAccessToken,
                refreshToken: newRefreshToken,
              },
            }),
          } as unknown as Response;
        }

        if (url.includes('/auth/me')) {
          if (authHeader === `Bearer ${expiredReqToken}`) {
            return {
              ok: false,
              status: 401,
              json: async () => ({
                success: false,
                error: { code: 'UNAUTHORIZED', message: 'Token expired' },
              }),
            } as unknown as Response;
          }

          if (authHeader === `Bearer ${newAccessToken}`) {
            retriedWithNewToken = true;
            return {
              ok: true,
              status: 200,
              json: async () => ({
                success: true,
                data: { id: 'usr_mode_a', email: 'modea@test.com' },
              }),
            } as unknown as Response;
          }
        }

        throw new Error(`Unexpected URL in Test 5: ${url}`);
      };

      const res = await client.get<{ id: string; email: string }>('/auth/me', {
        requiresAuth: true,
      });

      if (!res.success || res.data?.id !== 'usr_mode_a') {
        throw new Error(
          `Test 5 Failed: Required-auth request did not succeed after refresh: ${JSON.stringify(res)}`
        );
      }

      if (!refreshDispatched) {
        throw new Error(`Test 5 Failed: /auth/refresh was not invoked for required-auth request`);
      }

      if (!retriedWithNewToken) {
        throw new Error(
          `Test 5 Failed: Request was not retried with fresh token on required-auth mode`
        );
      }

      const storedTokens = await secureStore.getTokens();
      if (
        storedTokens?.accessToken !== newAccessToken ||
        storedTokens?.refreshToken !== newRefreshToken
      ) {
        throw new Error(`Test 5 Failed: SecureStore was not updated with refreshed tokens`);
      }
    }

    // =========================================================================
    // Test 6: Concurrent requests (multiple concurrent optional-auth 401s)
    // =========================================================================
    {
      const client = new ApiClient(testBaseUrl);
      const expiredToken = 'expired_concurrent_token_666';

      await secureStore.setTokens({
        accessToken: expiredToken,
        refreshToken: 'valid_refresh_666',
      });
      client.setAuthToken(expiredToken);

      let sessionExpiredCalled = false;
      const unsubscribe = client.onSessionExpired(() => {
        sessionExpiredCalled = true;
      });

      let totalFetchCalls = 0;

      global.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
        totalFetchCalls++;
        const url = typeof input === 'string' ? input : input.toString();
        const headers = init?.headers as Record<string, string>;
        const authHeader = headers?.['Authorization'];

        // Initial attempt with expired token fails with 401
        if (authHeader === `Bearer ${expiredToken}`) {
          return {
            ok: false,
            status: 401,
            json: async () => ({
              success: false,
              error: { code: 'UNAUTHORIZED', message: 'Token expired' },
            }),
          } as unknown as Response;
        }

        // Anonymous retry succeeds
        if (!authHeader) {
          const propId = url.split('/').pop() || 'unknown';
          return {
            ok: true,
            status: 200,
            json: async () => ({
              success: true,
              data: { id: propId, title: `Property ${propId}` },
            }),
          } as unknown as Response;
        }

        throw new Error(`Unexpected request in Test 6: ${url}`);
      };

      try {
        const [res1, res2, res3] = await Promise.all([
          client.get<{ id: string }>('/properties/p1', { requiresAuth: false }),
          client.get<{ id: string }>('/properties/p2', { requiresAuth: false }),
          client.get<{ id: string }>('/properties/p3', { requiresAuth: false }),
        ]);

        if (!res1.success || !res2.success || !res3.success) {
          throw new Error('Test 6 Failed: Not all concurrent optional-auth requests succeeded');
        }

        if (res1.data?.id !== 'p1' || res2.data?.id !== 'p2' || res3.data?.id !== 'p3') {
          throw new Error('Test 6 Failed: Response data mismatch in concurrent requests');
        }

        // Exactly 3 initial (401) + 3 anonymous retries (200) = 6 fetch calls
        if (totalFetchCalls !== 6) {
          throw new Error(
            `Test 6 Failed: Expected exactly 6 fetch calls for 3 concurrent requests, got ${totalFetchCalls}`
          );
        }

        if (sessionExpiredCalled) {
          throw new Error(
            `Test 6 Failed: onSessionExpired must not be called during concurrent optional fallback`
          );
        }
      } finally {
        unsubscribe();
      }
    }

    // =========================================================================
    // Test 7: Header preservation (custom headers, query params, body preserved)
    // =========================================================================
    {
      const client = new ApiClient(testBaseUrl);
      const expiredToken = 'expired_header_token_777';

      await secureStore.setTokens({
        accessToken: expiredToken,
        refreshToken: 'valid_refresh_777',
      });
      client.setAuthToken(expiredToken);

      const recordedRequests: Array<{
        url: string;
        headers: Record<string, string>;
        body?: unknown;
      }> = [];

      global.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input.toString();
        const headers = init?.headers as Record<string, string>;
        const body = init?.body;

        recordedRequests.push({ url, headers, body });

        if (headers?.['Authorization'] === `Bearer ${expiredToken}`) {
          return {
            ok: false,
            status: 401,
            json: async () => ({
              success: false,
              error: { code: 'UNAUTHORIZED', message: 'Token expired' },
            }),
          } as unknown as Response;
        }

        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            data: { preserved: true },
          }),
        } as unknown as Response;
      };

      const res = await client.post<{ preserved: boolean }>(
        '/properties/search?city=Lagos&minPrice=50000',
        { query: 'apartment' },
        {
          requiresAuth: false,
          customHeaders: {
            'X-Custom-Filter': 'verified-only',
            'X-Client-Platform': 'mobile-ios',
          },
        }
      );

      if (!res.success || !res.data?.preserved) {
        throw new Error(`Test 7 Failed: Request did not succeed: ${JSON.stringify(res)}`);
      }

      if (recordedRequests.length !== 2) {
        throw new Error(
          `Test 7 Failed: Expected exactly 2 requests, got ${recordedRequests.length}`
        );
      }

      const retryReq = recordedRequests[1];

      // Check query parameters in URL
      if (!retryReq.url.includes('/properties/search?city=Lagos&minPrice=50000')) {
        throw new Error(`Test 7 Failed: Query parameters lost in retry URL: ${retryReq.url}`);
      }

      // Check custom headers preserved
      if (retryReq.headers['X-Custom-Filter'] !== 'verified-only') {
        throw new Error(
          `Test 7 Failed: Custom header X-Custom-Filter was lost: ${JSON.stringify(retryReq.headers)}`
        );
      }
      if (retryReq.headers['X-Client-Platform'] !== 'mobile-ios') {
        throw new Error(
          `Test 7 Failed: Custom header X-Client-Platform was lost: ${JSON.stringify(retryReq.headers)}`
        );
      }

      // Check standard headers preserved
      if (retryReq.headers['Content-Type'] !== 'application/json') {
        throw new Error(`Test 7 Failed: Content-Type was lost`);
      }
      if (retryReq.headers['Accept'] !== 'application/json') {
        throw new Error(`Test 7 Failed: Accept header was lost`);
      }
      if (!retryReq.headers['X-Request-Id']) {
        throw new Error(`Test 7 Failed: X-Request-Id was lost`);
      }

      // Check Authorization is strictly absent
      if (retryReq.headers['Authorization'] || retryReq.headers['authorization']) {
        throw new Error(`Test 7 Failed: Authorization header was not stripped for anonymous retry`);
      }

      // Check request body preserved
      if (retryReq.body !== JSON.stringify({ query: 'apartment' })) {
        throw new Error(`Test 7 Failed: Body was lost or corrupted: ${retryReq.body}`);
      }
    }

    // =========================================================================
    // Test 8: No stale credential restoration (session cleared in flight)
    // =========================================================================
    {
      const client = new ApiClient(testBaseUrl);
      const expiredToken = 'expired_token_test_8';

      await secureStore.setTokens({
        accessToken: expiredToken,
        refreshToken: 'valid_refresh_8',
      });
      client.setAuthToken(expiredToken);

      global.fetch = async (_input: RequestInfo | URL, init?: RequestInit) => {
        const headers = init?.headers as Record<string, string>;
        const authHeader = headers?.['Authorization'];

        if (authHeader) {
          // While the first request is failing, simulate user logging out
          await secureStore.clearTokens();
          client.setAuthToken(null);

          return {
            ok: false,
            status: 401,
            json: async () => ({
              success: false,
              error: { code: 'UNAUTHORIZED', message: 'Token expired' },
            }),
          } as unknown as Response;
        }

        // Anonymous retry
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            data: { id: 'prop_unauthenticated' },
          }),
        } as unknown as Response;
      };

      const res = await client.get('/properties/prop_unauthenticated', { requiresAuth: false });

      if (!res.success) {
        throw new Error(`Test 8 Failed: Expected anonymous retry to succeed`);
      }

      // Verify that the anonymous retry did NOT restore credentials
      const tokensAfter = await secureStore.getTokens();
      if (tokensAfter !== null) {
        throw new Error(
          `Test 8 Failed: Stale credentials were restored to SecureStore: ${JSON.stringify(tokensAfter)}`
        );
      }

      if (client.getAuthToken() !== null) {
        throw new Error(`Test 8 Failed: Client in-memory auth token was restored`);
      }
    }

    return {
      name: 'AUDIT-F3-01: Optional-Auth Token Handling & Anonymous Fallback',
      passed: true,
    };
  } catch (err) {
    return {
      name: 'AUDIT-F3-01: Optional-Auth Token Handling & Anonymous Fallback',
      passed: false,
      error: (err as Error).message,
    };
  } finally {
    global.fetch = originalFetch;
  }
}
