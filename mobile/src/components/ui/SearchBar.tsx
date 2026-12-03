import React from 'react';
import {
  View,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ViewStyle,
} from 'react-native';
import { ThemeColors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { radius } from '../../theme/radius';
import { spacing } from '../../theme/spacing';
import { useTheme, useThemedStyles } from '../../context/ThemeContext';
import { Icon } from './Icon';

export interface SearchBarProps {
  value: string;
  onChangeText: (text: string) => void;
  onClear?: () => void;
  onFilterPress?: () => void;
  placeholder?: string;
  hasActiveFilters?: boolean;
  style?: ViewStyle;
  autoFocus?: boolean;
}

export const SearchBar: React.FC<SearchBarProps> = ({
  value,
  onChangeText,
  onClear,
  onFilterPress,
  placeholder = 'Search location, area, or property...',
  hasActiveFilters = false,
  style,
  autoFocus = false,
}) => {
  const { colors, isDark } = useTheme();
  const styles = useThemedStyles(createStyles);

  return (
    <View style={[styles.container, style]}>
      <View style={styles.inputWrapper}>
        <Icon name="search" size={20} color={colors.textMuted} />
        <TextInput
          style={styles.input}
          value={value}
          onChangeText={onChangeText}
          onBlur={() => {
            const trimmedEnd = value.trimEnd();
            if (trimmedEnd !== value) {
              onChangeText(trimmedEnd);
            }
          }}
          placeholder={placeholder}
          placeholderTextColor={colors.textMuted}
          selectionColor={colors.primary}
          keyboardAppearance={isDark ? 'dark' : 'light'}
          autoFocus={autoFocus}
          returnKeyType="search"
          accessible={true}
          accessibilityLabel="Search properties"
        />
        {value.length > 0 && (
          <TouchableOpacity
            style={styles.clearButton}
            onPress={() => {
              onChangeText('');
              onClear?.();
            }}
            accessibilityRole="button"
            accessibilityLabel="Clear search text"
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Icon name="x" size={16} color={colors.textMuted} />
          </TouchableOpacity>
        )}
      </View>

      {onFilterPress && (
        <TouchableOpacity
          style={[
            styles.filterButton,
            hasActiveFilters && styles.filterButtonActive,
          ]}
          onPress={onFilterPress}
          accessible={true}
          accessibilityRole="button"
          accessibilityLabel="Filter options"
          activeOpacity={0.8}
        >
          <Icon
            name="sliders"
            size={20}
            color={hasActiveFilters ? colors.onPrimarySolid : colors.primary}
          />
          {hasActiveFilters && <View style={styles.activeDot} />}
        </TouchableOpacity>
      )}
    </View>
  );
};

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      width: '100%',
    },
    inputWrapper: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.input,
      paddingHorizontal: spacing.md,
      minHeight: 50,
    },
    input: {
      flex: 1,
      ...typography.body,
      color: colors.textPrimary,
      marginLeft: spacing.sm,
      paddingVertical: spacing.sm,
    },
    clearButton: {
      padding: spacing.xs,
      backgroundColor: colors.surfaceMuted,
      borderRadius: radius.pill,
    },
    filterButton: {
      width: 50,
      height: 50,
      backgroundColor: colors.primarySurface,
      borderRadius: radius.input,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: colors.border,
    },
    filterButtonActive: {
      backgroundColor: colors.primarySolid,
      borderColor: colors.primarySolid,
    },
    activeDot: {
      position: 'absolute',
      top: 10,
      right: 10,
      width: 7,
      height: 7,
      borderRadius: radius.pill,
      backgroundColor: colors.accentTerracotta,
    },
  });
