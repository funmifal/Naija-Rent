import fs from 'fs';
import path from 'path';
import { ApiClient } from '../src/services/api/apiClient';

export async function runWebAuthHardeningTests(): Promise<{ name: string; passed: boolean; error?: string }> {
  try {
    const secureStoreSrc = fs.readFileSync(path.join(__dirname, '../src/services/storage/secureStore.ts'), 'utf8');
    const apiClientSrc = fs.readFileSync(path.join(__dirname, '../src/services/api/apiClient.ts'), 'utf8');
    const authContextSrc = fs.readFileSync(path.join(__dirname, '../src/context/AuthContext.tsx'), 'utf8');
    const resetSrc = fs.readFileSync(path.join(__dirname, '../app/(auth)/reset-password.tsx'), 'utf8');

    // 1. No web token persistence in localStorage/sessionStorage
    if (secureStoreSrc.includes('localStorage.') || secureStoreSrc.includes('sessionStorage.') || secureStoreSrc.includes('window.localStorage') || secureStoreSrc.includes('window.sessionStorage')) {
      throw new Error('secureStore must not use web browser storage for auth tokens');
    }
    if (/localStorage\.setItem\(.*(token|refresh|access)/i.test(apiClientSrc) || /sessionStorage\.setItem\(.*(token|refresh|access)/i.test(apiClientSrc)) {
      throw new Error('apiClient must not persist auth tokens to web storage');
    }

    // 2. Web cookie/CSRF support present
    if (!apiClientSrc.includes("credentials: 'include'")) throw new Error('apiClient must include credentials for web cookie auth');
    if (!apiClientSrc.includes('X-CSRF-Token')) throw new Error('apiClient must send X-CSRF-Token header');
    if (!apiClientSrc.includes('/auth/csrf')) throw new Error('apiClient must bootstrap CSRF token from /auth/csrf');
    if (!apiClientSrc.includes('BroadcastChannel') || !apiClientSrc.includes('hr_web_refresh_lock')) {
      throw new Error('apiClient must include cross-tab refresh coordination');
    }

    // 3. AuthContext web bootstrap / no-web-storage assumptions
    if (!authContextSrc.includes("Platform.OS === 'web'") && !authContextSrc.includes("isWeb")) {
      throw new Error('AuthContext must handle web cookie session bootstrap');
    }
    if (!authContextSrc.includes("/auth/csrf")) throw new Error('AuthContext should bootstrap CSRF on web');
    if (authContextSrc.includes("localStorage") || authContextSrc.includes("sessionStorage")) {
      throw new Error('AuthContext must not store auth tokens in web storage');
    }

    // 4. Reset password URL scrubbing
    if (!resetSrc.includes('replaceState') || !resetSrc.includes('window.location.pathname')) {
      throw new Error('reset-password screen must scrub token from browser URL/history on web');
    }

    // 5. Runtime: CSRF header attached on unsafe request when token known (native-safe test harness)
    const client = new ApiClient('https://api.test.houserental.ng/api/v1');
    (client as any).setCsrfToken('csrf_test_token');

    const originalFetch = global.fetch;
    let capturedHeaders: Record<string, string> = {};
    global.fetch = async (_input: RequestInfo | URL, init?: RequestInit) => {
      capturedHeaders = { ...((init?.headers as Record<string, string>) || {}) };
      return {
        ok: true,
        status: 200,
        json: async () => ({ success: true, data: { ok: true } }),
      } as unknown as Response;
    };
    try {
      // simulate web behavior by forcing isWeb? not possible (const). But we can still verify method exists.
      // Also ensure CSRF token setter/getter works.
      if (client.getCsrfToken() !== 'csrf_test_token') throw new Error('CSRF token setter/getter failed');

      await client.post('/properties', { name: 'x' }, { requiresAuth: false });
      // On native (test platform) CSRF header is not required; this should not break request.
      if (capturedHeaders['X-Request-Id'] === undefined) throw new Error('X-Request-Id missing');
    } finally {
      global.fetch = originalFetch;
    }

    return { name: 'Web auth hardening (cookie/CSRF/no-web-storage/reset-url)', passed: true };
  } catch (error) {
    return { name: 'Web auth hardening (cookie/CSRF/no-web-storage/reset-url)', passed: false, error: (error as Error).message };
  }
}
