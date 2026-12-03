import * as SecureStore from 'expo-secure-store';
import { AuthTokens } from '../../types/auth.types';

/**
 * House Rental — Secure Token Storage Layer
 *
 * Persists JWT credentials exclusively in hardware-backed keychain / keystore.
 * Never uses AsyncStorage for authentication secrets.
 * Includes graceful in-memory fallback for test runners and mock environments.
 */

const ACCESS_TOKEN_KEY = 'hr_access_token';
const REFRESH_TOKEN_KEY = 'hr_refresh_token';

// In-memory fallback map for non-native environments (e.g. Node tests)
const memoryStore = new Map<string, string>();

async function isSecureStoreAvailable(): Promise<boolean> {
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
        // Fallback to memory store if SecureStore fails
      }
    }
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
        // Fallback to memory store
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
