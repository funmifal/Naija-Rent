import { secureStore } from '../src/services/storage/secureStore';

export async function runSecureStoreTests(): Promise<{ name: string; passed: boolean; error?: string }> {
  try {
    // 1. Initial cleanup
    await secureStore.clearTokens();
    const initialTokens = await secureStore.getTokens();
    if (initialTokens !== null) {
      throw new Error(`Expected null tokens after clear, got ${JSON.stringify(initialTokens)}`);
    }

    // 2. Set individual tokens
    await secureStore.setAccessToken('test_access_jwt_123');
    const retrievedAccess = await secureStore.getAccessToken();
    if (retrievedAccess !== 'test_access_jwt_123') {
      throw new Error(`Expected test_access_jwt_123, got ${retrievedAccess}`);
    }

    await secureStore.setRefreshToken('test_refresh_jwt_456');
    const retrievedRefresh = await secureStore.getRefreshToken();
    if (retrievedRefresh !== 'test_refresh_jwt_456') {
      throw new Error(`Expected test_refresh_jwt_456, got ${retrievedRefresh}`);
    }

    // 3. Combined getTokens
    const tokens = await secureStore.getTokens();
    if (!tokens || tokens.accessToken !== 'test_access_jwt_123' || tokens.refreshToken !== 'test_refresh_jwt_456') {
      throw new Error(`Combined getTokens failed: ${JSON.stringify(tokens)}`);
    }

    // 4. SetTokens convenience
    await secureStore.setTokens({
      accessToken: 'new_access_token',
      refreshToken: 'new_refresh_token',
    });
    const updated = await secureStore.getTokens();
    if (updated?.accessToken !== 'new_access_token' || updated?.refreshToken !== 'new_refresh_token') {
      throw new Error(`setTokens failed to update: ${JSON.stringify(updated)}`);
    }

    // 5. Final clear
    await secureStore.clearTokens();
    const cleared = await secureStore.getTokens();
    if (cleared !== null) {
      throw new Error('clearTokens failed to remove credentials');
    }

    return { name: 'Secure Storage Token Persistence', passed: true };
  } catch (err) {
    return { name: 'Secure Storage Token Persistence', passed: false, error: (err as Error).message };
  }
}
