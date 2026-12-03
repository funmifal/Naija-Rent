/**
 * House Rental — Border Radius Scale
 *
 * Consistent rounding creates a modern, friendly, and organic visual feel.
 * Property cards strictly use 20px radius.
 */

export const radius = {
  sm: 8,       // 8px: Small controls, status badges
  input: 12,   // 12px: Text inputs, search fields
  button: 14,  // 14px: Action buttons
  md: 16,      // 16px: Medium surfaces, amenity cards, dialogs
  card: 20,    // 20px: Property cards (mandatory)
  xl: 24,      // 24px: Large surfaces, bottom sheet top corners
  pill: 999,   // 999px: Filter chips, category pills, avatar circles
} as const;

export type RadiusToken = keyof typeof radius;
