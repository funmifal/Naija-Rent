export * from './colors';
export * from './typography';
export * from './spacing';
export * from './radius';
export * from './shadows';

import { colors, ColorScheme, getThemeColors } from './colors';
import { typography } from './typography';
import { spacing, layout } from './spacing';
import { radius } from './radius';
import { shadows, motion, getThemeShadows } from './shadows';

export const theme = {
  colors,
  typography,
  spacing,
  layout,
  radius,
  shadows,
  motion,
} as const;

export function getTheme(scheme: ColorScheme) {
  return {
    scheme,
    isDark: scheme === 'dark',
    colors: getThemeColors(scheme),
    shadows: getThemeShadows(scheme),
    typography,
    spacing,
    layout,
    radius,
    motion,
  };
}

export type Theme = typeof theme;
export type DynamicTheme = ReturnType<typeof getTheme>;
