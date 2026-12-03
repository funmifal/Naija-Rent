import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { useColorScheme } from 'react-native';
import {
  ColorScheme,
  ThemePreference,
  ThemeColors,
  getThemeColors,
  resolveColorScheme,
} from '../theme/colors';
import { ThemeShadows, getThemeShadows } from '../theme/shadows';
import { secureStore } from '../services/storage/secureStore';

export type { ThemePreference };
export { resolveColorScheme };

const THEME_PREFERENCE_KEY = 'hr_theme_preference';

export interface ThemeContextValue {
  colorScheme: ColorScheme;
  isDark: boolean;
  preference: ThemePreference;
  setPreference: (pref: ThemePreference) => Promise<void>;
  colors: ThemeColors;
  shadows: ThemeShadows;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const systemScheme = useColorScheme();
  const [preference, setPreferenceState] = useState<ThemePreference>('system');

  useEffect(() => {
    let mounted = true;
    secureStore
      .getItem(THEME_PREFERENCE_KEY)
      .then((saved) => {
        if (!mounted) return;
        if (saved === 'light' || saved === 'dark' || saved === 'system') {
          setPreferenceState(saved);
        }
      })
      .catch(() => {
        // Default safely to 'system' if storage read fails
      });
    return () => {
      mounted = false;
    };
  }, []);

  const setPreference = useCallback(async (pref: ThemePreference) => {
    setPreferenceState(pref);
    try {
      await secureStore.setItem(THEME_PREFERENCE_KEY, pref);
    } catch {
      // Non-fatal; in-memory state remains active for session
    }
  }, []);

  const colorScheme = useMemo(
    () => resolveColorScheme(preference, systemScheme),
    [preference, systemScheme]
  );

  const isDark = colorScheme === 'dark';

  const value = useMemo<ThemeContextValue>(
    () => ({
      colorScheme,
      isDark,
      preference,
      setPreference,
      colors: getThemeColors(colorScheme),
      shadows: getThemeShadows(colorScheme),
    }),
    [colorScheme, isDark, preference, setPreference]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    // Graceful fallback if rendered in isolation without ThemeProvider (e.g., unit tests)
    return {
      colorScheme: 'light',
      isDark: false,
      preference: 'system',
      setPreference: async () => {},
      colors: getThemeColors('light'),
      shadows: getThemeShadows('light'),
    };
  }
  return ctx;
}

/**
 * Memoizes dynamic StyleSheet factories against the active theme palette & shadows.
 */
export function useThemedStyles<T>(
  factory: (colors: ThemeColors, shadows: ThemeShadows, isDark: boolean) => T
): T {
  const { colors, shadows, isDark } = useTheme();
  return useMemo(() => factory(colors, shadows, isDark), [factory, colors, shadows, isDark]);
}
