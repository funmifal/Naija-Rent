import React from 'react';
import {
  TouchableOpacity,
  Text,
  StyleSheet,
  ViewStyle,
  View,
} from 'react-native';
import { ThemeColors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { radius } from '../../theme/radius';
import { spacing } from '../../theme/spacing';
import { useThemedStyles } from '../../context/ThemeContext';

export interface FilterChipProps {
  label: string;
  selected?: boolean;
  onPress: () => void;
  icon?: React.ReactNode;
  count?: number;
  style?: ViewStyle;
}

export const FilterChip: React.FC<FilterChipProps> = ({
  label,
  selected = false,
  onPress,
  icon,
  count,
  style,
}) => {
  const styles = useThemedStyles(createStyles);

  return (
    <TouchableOpacity
      style={[
        styles.chip,
        selected ? styles.chipSelected : styles.chipUnselected,
        style,
      ]}
      onPress={onPress}
      activeOpacity={0.8}
      accessible={true}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={`${label}${selected ? ', selected' : ''}`}
    >
      {icon && <View style={styles.iconContainer}>{icon}</View>}
      <Text
        style={[
          styles.label,
          selected ? styles.labelSelected : styles.labelUnselected,
        ]}
      >
        {label}
      </Text>
      {count !== undefined && (
        <View
          style={[
            styles.countBadge,
            selected ? styles.countBadgeSelected : styles.countBadgeUnselected,
          ]}
        >
          <Text
            style={[
              styles.countText,
              selected ? styles.countTextSelected : styles.countTextUnselected,
            ]}
          >
            {count}
          </Text>
        </View>
      )}
    </TouchableOpacity>
  );
};

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    chip: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm,
      borderRadius: radius.pill, // 999px
      minHeight: 44, // 44px min touch target
      borderWidth: 1.5,
      marginRight: spacing.sm,
    },
    chipUnselected: {
      backgroundColor: colors.surface,
      borderColor: colors.border,
    },
    chipSelected: {
      backgroundColor: colors.primarySurface,
      borderColor: colors.primary,
    },
    label: {
      ...typography.button,
    },
    labelUnselected: {
      color: colors.textPrimary,
    },
    labelSelected: {
      color: colors.primary,
      fontWeight: '700',
    },
    iconContainer: {
      marginRight: spacing.xs,
    },
    countBadge: {
      marginLeft: spacing.xs,
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: radius.pill,
    },
    countBadgeUnselected: {
      backgroundColor: colors.surfaceMuted,
    },
    countBadgeSelected: {
      backgroundColor: colors.primarySolid,
    },
    countText: {
      ...typography.caption,
      fontSize: 10,
      fontWeight: '700',
    },
    countTextUnselected: {
      color: colors.textMuted,
    },
    countTextSelected: {
      color: colors.onPrimarySolid,
    },
  });
