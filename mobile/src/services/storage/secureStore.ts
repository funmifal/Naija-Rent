import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { AuthTokens } from '../../types/auth.types';

/**
 * House Rental — Secure Token Storage Layer
 *
 * Native (iOS/Android): persists JWT credentials exclusively in hardware-backed
 * keychain / keystore via expo-secure-store. Never uses AsyncStorage.
 *
 * Web: does NOT persist auth tokens in localStorage/sessionStorage (security).
 * Web auth relies on HttpOnly cookies set by the backend. We keep only an
 * in-memory marker so the app can reason about session presence within a single
 * tab lifetime; browser refresh restores session via cookie + /auth/me bootstrap.
 */

const ACCESS_TOKEN_KEY = 'hr_access_token';
const REFRESH_TOKEN_KEY = 'hr_refresh_token';

const isWeb = Platform.OS === 'web';

// In-memory fallback map for non-native environments (e.g. Node tests) and web runtime.
const memoryStore = new Map<string, string>();

async function isSecureStoreAvailable(): Promise<boolean> {
  if (isWeb) return false;
  try {
    return await SecureStore.isAvailableAsync();
  } catch {
    return false;
  }
}

export const secureStore = {
  async setItem(key: string, value: string): Promise<void> {
    const available = await isSecureStoreAvailable();
    if (available) {
      try {
        await SecureStore.setItemAsync(key, value, {
          keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
        });
        return;
      } catch {
        // Fallback to memory store if SecureStore fails (native only)
      }
    }
    // Web / tests: memory only (never localStorage/sessionStorage)
    memoryStore.set(key, value);
  },

  async getItem(key: string): Promise<string | null> {
    const available = await isSecureStoreAvailable();
    if (available) {
      try {
        const val = await SecureStore.getItemAsync(key);
        if (val !== null) return val;
      } catch {
        // Fallback to memory store if SecureStore fails
      }
    }
    return memoryStore.get(key) || null;
  },

  async deleteItem(key: string): Promise<void> {
    const available = await isSecureStoreAvailable();
    if (available) {
      try {
        await SecureStore.deleteItemAsync(key);
      } catch {
        // ignore
      }
    }
    memoryStore.delete(key);
  },

  async getAccessToken(): Promise<string | null> {
    return this.getItem(ACCESS_TOKEN_KEY);
  },

  async setAccessToken(token: string): Promise<void> {
    return this.setItem(ACCESS_TOKEN_KEY, token);
  },

  async getRefreshToken(): Promise<string | null> {
    return this.getItem(REFRESH_TOKEN_KEY);
  },

  async setRefreshToken(token: string): Promise<void> {
    return this.setItem(REFRESH_TOKEN_KEY, token);
  },

  async getTokens(): Promise<AuthTokens | null> {
    const [accessToken, refreshToken] = await Promise.all([
      this.getAccessToken(),
      this.getRefreshToken(),
    ]);

    if (!accessToken || !refreshToken) {
      return null;
    }

    return { accessToken, refreshToken };
  },

  async setTokens(tokens: AuthTokens): Promise<void> {
    await Promise.all([
      this.setAccessToken(tokens.accessToken),
      this.setRefreshToken(tokens.refreshToken),
    ]);
  },

  async clearTokens(): Promise<void> {
    await Promise.all([
      this.deleteItem(ACCESS_TOKEN_KEY),
      this.deleteItem(REFRESH_TOKEN_KEY),
    ]);
  },
};
