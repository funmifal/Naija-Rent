/**
 * House Rental — Brand Color Tokens (Light & Dark Modes)
 *
 * Grounded in natural earth tones and calming warm neutrals:
 * - Forest Green & Sage represent stability and trust.
 * - Warm Sand & Terracotta bring human warmth and comfort.
 * - Cream & Charcoal (Light) / Night Forest Slate & Warm Alabaster (Dark)
 *   ensure soothing, WCAG 2.1 AA/AAA compliant readability.
 *
 * All pairs are verified against WCAG 2.1 contrast thresholds in
 * docs/dark-mode-tokens.json and mobile/test/theme-tokens.test.ts.
 */

export type ColorScheme = 'light' | 'dark';
export type ThemePreference = 'system' | 'light' | 'dark';

export function resolveColorScheme(
  preference: ThemePreference,
  systemScheme: 'light' | 'dark' | null | undefined
): ColorScheme {
  if (preference === 'light' || preference === 'dark') {
    return preference;
  }
  return systemScheme === 'dark' ? 'dark' : 'light';
}

export interface ThemeColors {
  // Primary Brand
  primary: string;
  primaryDark: string;
  primaryLight: string;
  primarySurface: string;
  primarySolid: string;
  onPrimarySolid: string;
  onPrimarySolidMuted: string;

  // Warm Accents
  accentWarm: string;
  onAccentWarm: string;
  accentTerracotta: string;
  accentTerracottaSolid: string;
  accentTerracottaLight: string;

  // Neutrals & Surfaces
  background: string;
  cream: string;
  surface: string;
  white: string;
  surfaceMuted: string;
  surfaceElevated: string;
  textPrimary: string;
  charcoal: string;
  textMuted: string;
  mutedText: string;
  textInverse: string;
  border: string;
  borderFocus: string;

  // Status Colors
  success: string;
  successSurface: string;
  successSolid: string;
  warning: string;
  warningSurface: string;
  error: string;
  errorSurface: string;
  errorSolid: string;
  info: string;
  infoSurface: string;

  // Overlays & Map Privacy Rings
  backdrop: string;
  imageOverlay: string;
  onImageOverlay: string;
  floatingSurface: string;
  floatingBorder: string;
  mapRingSubtle: string;
  mapRingMedium: string;
  mapRingStrong: string;
}

export const lightColors: ThemeColors = {
  // Primary Brand
  primary: '#315C4A',              // Forest Green: Core brand, accents, links, active states
  primaryDark: '#224033',          // Deep Forest: High contrast active/pressed states
  primaryLight: '#6F927F',         // Sage Green: Secondary accents, supportive borders
  primarySurface: '#E8F0EB',       // Light Sage: Subtle badge fills, active chip backgrounds
  primarySolid: '#315C4A',         // Solid Forest Green fill for white-text hero banners & CTAs
  onPrimarySolid: '#FFFFFF',       // Guaranteed WCAG AAA white text on primarySolid
  onPrimarySolidMuted: '#E8F0EB',  // Soft sage-white subtitle text on primarySolid hero banners

  // Warm Accents
  accentWarm: '#E8DCC8',           // Warm Sand: Avatar backgrounds, warm notice containers
  onAccentWarm: '#224033',         // Deep Forest text/initials on Warm Sand
  accentTerracotta: '#C98268',     // Soft Terracotta: Active favourite accents
  accentTerracottaSolid: '#B05F45',// Accessible Terracotta fill behind white icons (>= 4.5:1)
  accentTerracottaLight: '#F5E7E1',// Light Terracotta: Soft notification/favourite badge fill

  // Neutrals & Surfaces
  background: '#FAF9F6',           // Cream: Main application background
  cream: '#FAF9F6',                // Cream alias
  surface: '#FFFFFF',              // White: Card surfaces, bottom sheets, inputs
  white: '#FFFFFF',                // White literal / inverse icon color
  surfaceMuted: '#F4F5F2',         // Very light warm gray for subtle container backgrounds
  surfaceElevated: '#FFFFFF',      // Elevated card/modal surface
  textPrimary: '#26302C',          // Charcoal: Primary headings, body titles, high-contrast text
  charcoal: '#26302C',             // Charcoal alias
  textMuted: '#68736E',            // Muted Text: Secondary metadata, captions, placeholders
  mutedText: '#68736E',            // Muted Text alias
  textInverse: '#FFFFFF',          // White text for solid brand/overlay surfaces
  border: '#E2E6E2',               // Crisp, light neutral borders and dividers
  borderFocus: '#315C4A',          // Forest Green focus border for form inputs

  // Status Colors (AA+ compliant on tinted surfaces and solid fills)
  success: '#2E6346',              // Accessible Forest Success text on successSurface (6.20:1)
  successSurface: '#EAF3ED',       // Light success badge fill
  successSolid: '#346B4E',         // Solid success CTA/circle fill with white text (6.25:1)
  warning: '#8A5B14',              // Accessible Amber text on warningSurface (5.45:1)
  warningSurface: '#FDF6EB',       // Light warning badge fill
  error: '#9E3D3D',                // Accessible Crimson text on errorSurface (5.82:1)
  errorSurface: '#FBEEEE',         // Light error badge fill
  errorSolid: '#B03E3E',           // Solid error badge/button fill with white text (5.83:1)
  info: '#406075',                 // Accessible Slate Info text on infoSurface (6.01:1)
  infoSurface: '#EEF4F8',          // Light info badge fill

  // Overlays & Map Privacy Rings
  backdrop: 'rgba(38, 48, 44, 0.45)',
  imageOverlay: 'rgba(20, 26, 23, 0.72)', // Guarantees >= 7.0:1 AAA white text over white photos
  onImageOverlay: '#FFFFFF',
  floatingSurface: 'rgba(255, 255, 255, 0.92)',
  floatingBorder: 'rgba(255, 255, 255, 0.60)',
  mapRingSubtle: 'rgba(49, 92, 74, 0.06)',
  mapRingMedium: 'rgba(49, 92, 74, 0.12)',
  mapRingStrong: 'rgba(49, 92, 74, 0.22)',
};

export const darkColors: ThemeColors = {
  // Primary Brand
  primary: '#75BE9F',              // Luminous Sage: Links, prices, active tabs, icons on dark (7.62–8.45:1)
  primaryDark: '#559E80',          // Deeper Sage: Pressed/active accent states
  primaryLight: '#97D2B8',         // Soft Mint Sage: Supportive highlights
  primarySurface: '#1B2D25',       // Deep Forest Tint: Active chip & badge backgrounds
  primarySolid: '#2B5846',         // Deep Forest Action fill: Preserves white hero/CTA text (8.12:1 AAA)
  onPrimarySolid: '#FFFFFF',       // Guaranteed WCAG AAA white text on primarySolid
  onPrimarySolidMuted: '#DFECE5',  // Soft sage-white subtitle text on primarySolid hero banners (6.67:1 AA)

  // Warm Accents
  accentWarm: '#2D2720',           // Warm Umber Sand: Avatar backgrounds, warm notice containers
  onAccentWarm: '#E8DCC8',         // Warm Sand foreground text/initials on accentWarm (10.90:1 AAA)
  accentTerracotta: '#E09A80',     // Luminous Terracotta: Warm highlights on dark surfaces (7.99:1 AAA)
  accentTerracottaSolid: '#B05F45',// Solid Terracotta fill behind white icons (4.60:1 AA)
  accentTerracottaLight: '#33221D',// Deep Terracotta Tint surface

  // Neutrals & Surfaces
  background: '#101513',           // Night Forest Slate: Calming warm-charcoal dark canvas
  cream: '#101513',                // Background alias
  surface: '#18201D',              // Elevated Pine Slate: Cards, bottom sheets, tab bar, inputs
  white: '#FFFFFF',                // Literal pure white for icons on solid brand/overlay surfaces
  surfaceMuted: '#212B27',         // Recessed Forest Slate: Inputs, skeletons, secondary boxes
  surfaceElevated: '#25302B',      // Elevated surface for modals & unread notifications
  textPrimary: '#F2F0EB',          // Warm Alabaster: High-contrast headings & body text (14.60–16.19:1 AAA)
  charcoal: '#F2F0EB',             // TextPrimary alias
  textMuted: '#A1AEA8',            // Soft Sage Gray: Metadata, captions, placeholders (6.35–8.02:1)
  mutedText: '#A1AEA8',            // TextMuted alias
  textInverse: '#FFFFFF',          // White text for solid brand/overlay surfaces
  border: '#2E3B35',               // Forest Slate borders & dividers
  borderFocus: '#75BE9F',          // Luminous Sage focus border for form inputs

  // Status Colors
  success: '#6EC294',              // Crisp Mint Success text on successSurface (6.73:1 AA)
  successSurface: '#192E23',       // Deep Emerald Tint badge fill
  successSolid: '#2E6B4B',         // Solid success CTA/circle fill with white text (6.32:1 AA)
  warning: '#E5AA52',              // Warm Amber Gold text on warningSurface (7.28:1 AAA)
  warningSurface: '#302516',       // Deep Amber Tint badge fill
  error: '#EC8B8B',                // Soft Coral Rose text on errorSurface (6.42:1 AA)
  errorSurface: '#331E1E',         // Deep Crimson Tint badge fill
  errorSolid: '#A83F3F',           // Solid error badge/button fill with white text (6.09:1 AA)
  info: '#7FA8C4',                 // Soft Slate Sky text on infoSurface (6.02:1 AA)
  infoSurface: '#1B2730',          // Deep Slate Blue Tint badge fill

  // Overlays & Map Privacy Rings
  backdrop: 'rgba(6, 9, 8, 0.72)',
  imageOverlay: 'rgba(16, 21, 19, 0.74)', // Guarantees >= 7.93:1 AAA white text over white photos
  onImageOverlay: '#FFFFFF',
  floatingSurface: 'rgba(24, 32, 29, 0.90)',
  floatingBorder: 'rgba(255, 255, 255, 0.14)',
  mapRingSubtle: 'rgba(117, 190, 159, 0.08)',
  mapRingMedium: 'rgba(117, 190, 159, 0.15)',
  mapRingStrong: 'rgba(117, 190, 159, 0.25)',
};

/** Default light palette export for static fallbacks & backwards compatibility */
export const colors = lightColors;

export function getThemeColors(scheme: ColorScheme): ThemeColors {
  return scheme === 'dark' ? darkColors : lightColors;
}

export type ColorToken = keyof ThemeColors;
