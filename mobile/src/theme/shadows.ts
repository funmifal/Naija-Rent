import { ViewStyle } from 'react-native';
import { ColorScheme } from './colors';

/**
 * House Rental — Shadows & Elevation (Light & Dark Modes)
 *
 * Light mode uses subtle, soft ambient diffusion with Charcoal (`#26302C`).
 * Dark mode reinforces card boundaries with crisp borders and deeper ambient shadows.
 */

export interface ThemeShadows {
  none: ViewStyle;
  card: ViewStyle;
  subtle: ViewStyle;
  modal: ViewStyle;
  floatingAction: ViewStyle;
}

export const lightShadows: ThemeShadows = {
  none: {
    shadowColor: 'transparent',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0,
    shadowRadius: 0,
    elevation: 0,
  },

  card: {
    shadowColor: '#26302C',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 20,
    elevation: 2,
  },

  subtle: {
    shadowColor: '#26302C',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 10,
    elevation: 1,
  },

  modal: {
    shadowColor: '#26302C',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.08,
    shadowRadius: 24,
    elevation: 8,
  },

  floatingAction: {
    shadowColor: '#315C4A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.15,
    shadowRadius: 16,
    elevation: 6,
  },
};

export const darkShadows: ThemeShadows = {
  none: lightShadows.none,

  card: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.28,
    shadowRadius: 16,
    elevation: 3,
  },

  subtle: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.22,
    shadowRadius: 10,
    elevation: 2,
  },

  modal: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: -6 },
    shadowOpacity: 0.45,
    shadowRadius: 24,
    elevation: 10,
  },

  floatingAction: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.36,
    shadowRadius: 16,
    elevation: 6,
  },
};

/** Default light shadows export for static fallbacks & backwards compatibility */
export const shadows: Record<string, ViewStyle> = lightShadows as unknown as Record<string, ViewStyle>;

export function getThemeShadows(scheme: ColorScheme): ThemeShadows {
  return scheme === 'dark' ? darkShadows : lightShadows;
}

export const motion = {
  fast: 120,   // Quick hover, micro-toggles
  normal: 200, // Standard button press, modal fade
  slow: 300,   // Bottom sheet slide, screen transition
} as const;
