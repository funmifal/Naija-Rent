import {
  colors,
  lightColors,
  darkColors,
  getThemeColors,
  resolveColorScheme,
  ThemeColors,
} from '../src/theme/colors';
import { getThemeShadows } from '../src/theme/shadows';
import { radius } from '../src/theme/radius';
import { spacing } from '../src/theme/spacing';
import { typography } from '../src/theme/typography';

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  return [
    parseInt(full.slice(0, 2), 16),
    parseInt(full.slice(2, 4), 16),
    parseInt(full.slice(4, 6), 16),
  ];
}

function blendRgbaOver(rgbaStr: string, bgHex: string): [number, number, number] {
  const m = rgbaStr.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
  if (!m) throw new Error(`Invalid rgba string: ${rgbaStr}`);
  const fg: [number, number, number] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const alpha = m[4] !== undefined ? Number(m[4]) : 1;
  const bg = hexToRgb(bgHex);
  return [
    Math.round(fg[0] * alpha + bg[0] * (1 - alpha)),
    Math.round(fg[1] * alpha + bg[1] * (1 - alpha)),
    Math.round(fg[2] * alpha + bg[2] * (1 - alpha)),
  ];
}

function relLuminance([r, g, b]: [number, number, number]): number {
  const [rs, gs, bs] = [r, g, b].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * rs + 0.7152 * gs + 0.0722 * bs;
}

function contrastRatio(fg: string, bg: string): number {
  const resolvedBg = bg.startsWith('#') ? hexToRgb(bg) : blendRgbaOver(bg, '#FFFFFF');
  const resolvedFg = fg.startsWith('#')
    ? hexToRgb(fg)
    : blendRgbaOver(fg, bg.startsWith('#') ? bg : '#FFFFFF');
  const l1 = relLuminance(resolvedFg);
  const l2 = relLuminance(resolvedBg);
  return Number(((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)).toFixed(2));
}

function assertContrastAA(mode: string, label: string, fg: string, bg: string, minRatio = 4.5) {
  const ratio = contrastRatio(fg, bg);
  if (ratio < minRatio) {
    throw new Error(`[${mode}] ${label} contrast ${ratio}:1 is below WCAG threshold ${minRatio}:1 (${fg} on ${bg})`);
  }
}

function verifyPaletteWCAG(mode: string, palette: ThemeColors) {
  const pairs: Array<[string, string, string, number]> = [
    ['textPrimary on background (hero/page title)', palette.textPrimary, palette.background, 7.0],
    ['textPrimary on surface (card/modal title)', palette.textPrimary, palette.surface, 7.0],
    ['textPrimary on surfaceMuted (input/recessed)', palette.textPrimary, palette.surfaceMuted, 7.0],
    ['textMuted on background', palette.textMuted, palette.background, 4.5],
    ['textMuted on surface', palette.textMuted, palette.surface, 4.5],
    ['textMuted on surfaceMuted', palette.textMuted, palette.surfaceMuted, 4.5],
    ['primary on background (links/headers)', palette.primary, palette.background, 7.0],
    ['primary on surface (prices/actions)', palette.primary, palette.surface, 7.0],
    ['primary on primarySurface (chips/badges)', palette.primary, palette.primarySurface, 4.5],
    ['onPrimarySolid (#FFFFFF) on primarySolid (hero CTA/buttons)', palette.onPrimarySolid, palette.primarySolid, 7.0],
    ['onPrimarySolidMuted on primarySolid (hero subtitle)', palette.onPrimarySolidMuted, palette.primarySolid, 4.5],
    ['onAccentWarm on accentWarm (avatar initials)', palette.onAccentWarm, palette.accentWarm, 7.0],
    ['textPrimary on accentWarm (notice banner)', palette.textPrimary, palette.accentWarm, 7.0],
    ['white on accentTerracottaSolid (saved heart)', palette.white, palette.accentTerracottaSolid, 4.5],
    ['success on successSurface (badge)', palette.success, palette.successSurface, 4.5],
    ['white on successSolid (resolve CTA/circle)', palette.white, palette.successSolid, 4.5],
    ['warning on warningSurface (badge)', palette.warning, palette.warningSurface, 4.5],
    ['error on errorSurface (badge/banner)', palette.error, palette.errorSurface, 4.5],
    ['white on errorSolid (notification/suspend badge)', palette.white, palette.errorSolid, 4.5],
    ['info on infoSurface (badge)', palette.info, palette.infoSurface, 4.5],
    ['onImageOverlay (#FFFFFF) on imageOverlay over white photo', palette.onImageOverlay, palette.imageOverlay, 7.0],
    ['textPrimary on floatingSurface over white photo', palette.textPrimary, palette.floatingSurface, 7.0],
  ];

  for (const [label, fg, bg, minRatio] of pairs) {
    assertContrastAA(mode, label, fg, bg, minRatio);
  }
}

export async function runThemeTokensTests(): Promise<{ name: string; passed: boolean; error?: string }> {
  try {
    // 1. Light Color Tokens & Backwards Compatibility
    if (colors.primary !== '#315C4A') {
      throw new Error(`Expected primary color to be #315C4A, got ${colors.primary}`);
    }
    if (colors.background !== '#FAF9F6') {
      throw new Error(`Expected background color to be #FAF9F6, got ${colors.background}`);
    }
    if (colors.textPrimary !== '#26302C') {
      throw new Error(`Expected textPrimary to be #26302C, got ${colors.textPrimary}`);
    }
    if (colors.accentWarm !== '#E8DCC8') {
      throw new Error(`Expected accentWarm to be #E8DCC8, got ${colors.accentWarm}`);
    }
    if (colors.accentTerracotta !== '#C98268') {
      throw new Error(`Expected accentTerracotta to be #C98268, got ${colors.accentTerracotta}`);
    }

    // 2. Dark & Light Token Key Parity
    const lightKeys = Object.keys(lightColors).sort();
    const darkKeys = Object.keys(darkColors).sort();
    if (JSON.stringify(lightKeys) !== JSON.stringify(darkKeys)) {
      throw new Error('Light and dark token keys do not match 1:1');
    }

    if (getThemeColors('light').background !== '#FAF9F6' || getThemeColors('dark').background !== '#101513') {
      throw new Error('getThemeColors scheme resolution mismatch');
    }

    if (getThemeShadows('light').card.shadowColor === getThemeShadows('dark').card.shadowColor) {
      throw new Error('Expected dark shadows to differ from light shadows');
    }

    // 3. System / Manual Color Scheme Resolution
    if (resolveColorScheme('system', 'dark') !== 'dark') {
      throw new Error('Expected system + dark -> dark');
    }
    if (resolveColorScheme('system', 'light') !== 'light') {
      throw new Error('Expected system + light -> light');
    }
    if (resolveColorScheme('system', null) !== 'light') {
      throw new Error('Expected system + null -> light fallback');
    }
    if (resolveColorScheme('dark', 'light') !== 'dark') {
      throw new Error('Expected manual dark override to ignore system light');
    }
    if (resolveColorScheme('light', 'dark') !== 'light') {
      throw new Error('Expected manual light override to ignore system dark');
    }

    // 4. Full WCAG 2.1 AA & AAA Contrast Verification across Light and Dark Modes
    verifyPaletteWCAG('light', lightColors);
    verifyPaletteWCAG('dark', darkColors);

    // 5. Radius Tokens
    if (radius.card !== 20) {
      throw new Error(`Expected card border radius to be 20px, got ${radius.card}`);
    }
    if (radius.button !== 14) {
      throw new Error(`Expected button border radius to be 14px, got ${radius.button}`);
    }
    if (radius.input !== 12) {
      throw new Error(`Expected input border radius to be 12px, got ${radius.input}`);
    }
    if (radius.sm !== 8) {
      throw new Error(`Expected sm border radius to be 8px, got ${radius.sm}`);
    }
    if (radius.pill !== 999) {
      throw new Error(`Expected pill border radius to be 999px, got ${radius.pill}`);
    }

    // 6. Spacing Grid (8px scale)
    if (spacing.xs !== 4 || spacing.sm !== 8 || spacing.md !== 12 || spacing.lg !== 16 || spacing['2xl'] !== 24) {
      throw new Error(`Spacing scale mismatch: ${JSON.stringify(spacing)}`);
    }

    // 7. Typography Scale
    if (typography.display.fontSize !== 32 || typography.h1.fontSize !== 28 || typography.body.fontSize !== 14) {
      throw new Error('Typography font size scale mismatch');
    }

    return { name: 'Theme & Design System Tokens', passed: true };
  } catch (err) {
    return { name: 'Theme & Design System Tokens', passed: false, error: (err as Error).message };
  }
}
