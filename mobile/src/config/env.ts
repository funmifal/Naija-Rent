/**
 * House Rental Mobile — Environment Configuration
 *
 * Exposes type-safe environment variables configured via Expo Public Env.
 */

export interface AppEnvironment {
  API_BASE_URL: string;
  APP_ENV: 'development' | 'staging' | 'production' | 'test';
  IS_DEV: boolean;
  FLUTTERWAVE_PUBLIC_KEY: string;
  ENABLE_DEMO_ACCESS: boolean;
}

const rawApiBaseUrl = (process.env.EXPO_PUBLIC_API_URL || '').trim();
const apiBaseUrl = rawApiBaseUrl || 'http://localhost:5001/api/v1';
const appEnv = (process.env.EXPO_PUBLIC_APP_ENV || process.env.NODE_ENV || 'development') as AppEnvironment['APP_ENV'];
const flutterwavePublicKey = process.env.EXPO_PUBLIC_FLUTTERWAVE_PUBLIC_KEY || '';
const normalizedApiBaseUrl = apiBaseUrl.replace(/\/+$/, ''); // strip trailing slash

function isPrivateOrLocalHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (h === 'localhost' || h === '127.0.0.1' || h === '0.0.0.0' || h === '::1' || h === '10.0.2.2') return true;
  if (h.endsWith('.local')) return true;
  // Private IPv4 ranges (LAN)
  if (/^10\./.test(h)) return true;
  if (/^192\.168\./.test(h)) return true;
  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(h)) return true;
  return false;
}

function validateProductionApiBaseUrl(url: string, envName: AppEnvironment['APP_ENV']): void {
  if (envName !== 'production') return;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error('[ENV] EXPO_PUBLIC_API_URL must be a valid absolute URL in production (expected https://<host>/api/v1).');
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('[ENV] EXPO_PUBLIC_API_URL must use https:// in production.');
  }
  if (isPrivateOrLocalHost(parsed.hostname)) {
    throw new Error('[ENV] EXPO_PUBLIC_API_URL cannot point to localhost/private LAN in production.');
  }
}

validateProductionApiBaseUrl(normalizedApiBaseUrl, appEnv);

export const ENV: AppEnvironment = {
  API_BASE_URL: normalizedApiBaseUrl,
  APP_ENV: appEnv,
  IS_DEV: appEnv === 'development',
  FLUTTERWAVE_PUBLIC_KEY: flutterwavePublicKey,
  ENABLE_DEMO_ACCESS: (process.env.EXPO_PUBLIC_ENABLE_DEMO_ACCESS || '').trim().toLowerCase() === 'true',
};
