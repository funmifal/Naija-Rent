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
}

const apiBaseUrl = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:5001/api/v1';
const appEnv = (process.env.EXPO_PUBLIC_APP_ENV || process.env.NODE_ENV || 'development') as AppEnvironment['APP_ENV'];
const flutterwavePublicKey = process.env.EXPO_PUBLIC_FLUTTERWAVE_PUBLIC_KEY || '';

export const ENV: AppEnvironment = {
  API_BASE_URL: apiBaseUrl.replace(/\/+$/, ''), // strip trailing slash
  APP_ENV: appEnv,
  IS_DEV: appEnv === 'development',
  FLUTTERWAVE_PUBLIC_KEY: flutterwavePublicKey,
};
