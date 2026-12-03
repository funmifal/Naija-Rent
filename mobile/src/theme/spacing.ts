/**
 * House Rental — Spacing System
 *
 * 8px grid scale ensuring generous, uncluttered breathing room across all viewports.
 * Default mobile horizontal screen padding is 16px.
 */

export const spacing = {
  xs: 4,      // 4px: Micro offsets, icon margins
  sm: 8,      // 8px: Compact gap, badge padding
  md: 12,     // 12px: Medium button padding, input margins
  lg: 16,     // 16px: Standard screen horizontal padding, card content padding
  xl: 20,     // 20px: Section item spacing
  '2xl': 24,  // 24px: Generous section gutters
  '3xl': 32,  // 32px: Major section dividers
  '4xl': 40,  // 40px: Hero section margins
  '5xl': 48,  // 48px: Large screen margins
  '6xl': 64,  // 64px: Layout breathing room
} as const;

export const layout = {
  screenHorizontalPadding: spacing.lg, // 16px
  cardPadding: spacing.lg,             // 16px
  sectionSpacing: spacing['2xl'],       // 24px
  touchTargetMin: 44,                  // 44px min accessibility target
  touchTargetRecommended: 48,          // 48px preferred target
} as const;

export type SpacingToken = keyof typeof spacing;
