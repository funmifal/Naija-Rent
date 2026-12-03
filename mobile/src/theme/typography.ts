import { TextStyle, Platform } from 'react-native';

/**
 * House Rental — Typography Scale
 *
 * Uses Plus Jakarta Sans with clean native system fallbacks.
 * Emphasizes sentence case, balanced proportions, and avoids excessive bold text.
 */

const fontFamily = Platform.select({
  ios: 'Plus Jakarta Sans, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
  android: 'Plus Jakarta Sans, Roboto, "Segoe UI", sans-serif',
  default: 'Plus Jakarta Sans, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
});

export const typography = {
  // Display: 32px / 40px / Bold (700)
  display: {
    fontFamily,
    fontSize: 32,
    lineHeight: 40,
    fontWeight: '700' as TextStyle['fontWeight'],
    letterSpacing: -0.5,
  },

  // H1: 28px / 36px / Bold (700)
  h1: {
    fontFamily,
    fontSize: 28,
    lineHeight: 36,
    fontWeight: '700' as TextStyle['fontWeight'],
    letterSpacing: -0.3,
  },

  // H2: 24px / 32px / Bold (700)
  h2: {
    fontFamily,
    fontSize: 24,
    lineHeight: 32,
    fontWeight: '700' as TextStyle['fontWeight'],
    letterSpacing: -0.2,
  },

  // H3: 20px / 28px / SemiBold (600)
  h3: {
    fontFamily,
    fontSize: 20,
    lineHeight: 28,
    fontWeight: '600' as TextStyle['fontWeight'],
    letterSpacing: -0.1,
  },

  // Body Large: 16px / 24px / Regular (400)
  bodyLarge: {
    fontFamily,
    fontSize: 16,
    lineHeight: 24,
    fontWeight: '400' as TextStyle['fontWeight'],
  },

  // Body Large SemiBold: 16px / 24px / SemiBold (600)
  bodyLargeSemiBold: {
    fontFamily,
    fontSize: 16,
    lineHeight: 24,
    fontWeight: '600' as TextStyle['fontWeight'],
  },

  // Body: 14px / 21px / Regular (400)
  body: {
    fontFamily,
    fontSize: 14,
    lineHeight: 21,
    fontWeight: '400' as TextStyle['fontWeight'],
  },

  // Body SemiBold: 14px / 21px / SemiBold (600)
  bodySemiBold: {
    fontFamily,
    fontSize: 14,
    lineHeight: 21,
    fontWeight: '600' as TextStyle['fontWeight'],
  },

  // Caption: 12px / 18px / Medium (500)
  caption: {
    fontFamily,
    fontSize: 12,
    lineHeight: 18,
    fontWeight: '500' as TextStyle['fontWeight'],
  },

  // Button: 14px / 20px / SemiBold (600)
  button: {
    fontFamily,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '600' as TextStyle['fontWeight'],
  },

  // Button Large: 16px / 22px / SemiBold (600)
  buttonLarge: {
    fontFamily,
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '600' as TextStyle['fontWeight'],
  },

  // Label: 12px / 18px / SemiBold (600)
  label: {
    fontFamily,
    fontSize: 12,
    lineHeight: 18,
    fontWeight: '600' as TextStyle['fontWeight'],
  },
} as const;

export type TypographyToken = keyof typeof typography;
