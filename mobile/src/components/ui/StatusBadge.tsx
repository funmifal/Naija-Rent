import React from 'react';
import { View, Text, StyleSheet, ViewStyle } from 'react-native';
import { typography } from '../../theme/typography';
import { radius } from '../../theme/radius';
import { spacing } from '../../theme/spacing';
import { useTheme } from '../../context/ThemeContext';

export type StatusVariant =
  | 'available'
  | 'published'
  | 'pending'
  | 'in_review'
  | 'draft'
  | 'rented'
  | 'unavailable'
  | 'rejected'
  | 'verified'
  | 'archived';

export interface StatusBadgeProps {
  status: StatusVariant;
  label?: string;
  style?: ViewStyle;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  status,
  label,
  style,
}) => {
  const { colors } = useTheme();

  const getBadgeConfig = () => {
    switch (status) {
      case 'available':
      case 'published':
        return {
          bg: colors.successSurface,
          text: colors.success,
          defaultLabel: 'Published',
          dot: colors.success,
        };
      case 'pending':
      case 'in_review':
        return {
          bg: colors.warningSurface,
          text: colors.warning,
          defaultLabel: 'In Review',
          dot: colors.warning,
        };
      case 'draft':
        return {
          bg: colors.surfaceMuted,
          text: colors.textMuted,
          defaultLabel: 'Draft',
          dot: colors.textMuted,
        };
      case 'rented':
        return {
          bg: colors.surfaceMuted,
          text: colors.textMuted,
          defaultLabel: 'Rented',
          dot: colors.textMuted,
        };
      case 'unavailable':
        return {
          bg: colors.warningSurface,
          text: colors.warning,
          defaultLabel: 'Unavailable',
          dot: colors.warning,
        };
      case 'rejected':
        return {
          bg: colors.errorSurface,
          text: colors.error,
          defaultLabel: 'Rejected',
          dot: colors.error,
        };
      case 'verified':
        return {
          bg: colors.primarySurface,
          text: colors.primary,
          defaultLabel: 'Verified',
          dot: colors.primary,
        };
      case 'archived':
        return {
          bg: colors.surfaceMuted,
          text: colors.textMuted,
          defaultLabel: 'Archived',
          dot: colors.textMuted,
        };
    }
  };

  const config = getBadgeConfig();
  const displayLabel = label || config.defaultLabel;

  return (
    <View style={[styles.badge, { backgroundColor: config.bg }, style]}>
      <View style={[styles.dot, { backgroundColor: config.dot }]} />
      <Text style={[styles.label, { color: config.text }]}>{displayLabel}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.xs,
    borderRadius: radius.sm, // 8px
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: radius.pill,
    marginRight: spacing.xs + 1,
  },
  label: {
    ...typography.label,
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
});
