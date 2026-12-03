import React from 'react';
import {
  TouchableOpacity,
  Text,
  ActivityIndicator,
  StyleSheet,
  ViewStyle,
  TextStyle,
  View,
} from 'react-native';
import { ThemeColors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { radius } from '../../theme/radius';
import { spacing } from '../../theme/spacing';
import { useTheme, useThemedStyles } from '../../context/ThemeContext';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps {
  title: string;
  onPress: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  isLoading?: boolean;
  disabled?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  fullWidth?: boolean;
  style?: ViewStyle;
  textStyle?: TextStyle;
  accessibilityLabel?: string;
  testID?: string;
}

export const Button: React.FC<ButtonProps> = ({
  title,
  onPress,
  variant = 'primary',
  size = 'md',
  isLoading = false,
  disabled = false,
  leftIcon,
  rightIcon,
  fullWidth = true,
  style,
  textStyle,
  accessibilityLabel,
  testID,
}) => {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const isInteractive = !disabled && !isLoading;

  const getContainerStyle = (): ViewStyle[] => {
    const list: ViewStyle[] = [styles.base];

    switch (size) {
      case 'sm':
        list.push(styles.sizeSm);
        break;
      case 'lg':
        list.push(styles.sizeLg);
        break;
      case 'md':
      default:
        list.push(styles.sizeMd);
        break;
    }

    switch (variant) {
      case 'secondary':
        list.push(styles.secondary);
        break;
      case 'outline':
        list.push(styles.outline);
        break;
      case 'ghost':
        list.push(styles.ghost);
        break;
      case 'primary':
      default:
        list.push(styles.primary);
        break;
    }

    if (fullWidth) {
      list.push(styles.fullWidth);
    }

    if (disabled) {
      list.push(variant === 'primary' ? styles.primaryDisabled : styles.disabled);
    }

    if (style) {
      list.push(style);
    }

    return list;
  };

  const getLabelStyle = (): TextStyle[] => {
    const list: TextStyle[] = [styles.label];

    if (size === 'lg') {
      list.push(typography.buttonLarge);
    } else {
      list.push(typography.button);
    }

    switch (variant) {
      case 'secondary':
        list.push(styles.secondaryLabel);
        break;
      case 'outline':
        list.push(styles.outlineLabel);
        break;
      case 'ghost':
        list.push(styles.ghostLabel);
        break;
      case 'primary':
      default:
        list.push(styles.primaryLabel);
        break;
    }

    if (disabled) {
      list.push(styles.disabledLabel);
    }

    if (textStyle) {
      list.push(textStyle);
    }

    return list;
  };

  const spinnerColor = variant === 'primary' ? colors.onPrimarySolid : colors.primary;

  return (
    <TouchableOpacity
      testID={testID}
      onPress={onPress}
      disabled={!isInteractive}
      activeOpacity={0.82}
      accessible={true}
      accessibilityRole="button"
      accessibilityState={{ disabled: !isInteractive, busy: isLoading }}
      accessibilityLabel={accessibilityLabel || title}
      style={getContainerStyle()}
    >
      {isLoading ? (
        <ActivityIndicator size="small" color={spinnerColor} />
      ) : (
        <View style={styles.contentRow}>
          {leftIcon && <View style={styles.leftIconContainer}>{leftIcon}</View>}
          <Text style={getLabelStyle()}>{title}</Text>
          {rightIcon && <View style={styles.rightIconContainer}>{rightIcon}</View>}
        </View>
      )}
    </TouchableOpacity>
  );
};

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    base: {
      borderRadius: radius.button,
      alignItems: 'center',
      justifyContent: 'center',
      flexDirection: 'row',
    },
    contentRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
    },
    fullWidth: {
      width: '100%',
    },
    sizeSm: {
      minHeight: 38,
      paddingHorizontal: spacing.md,
    },
    sizeMd: {
      minHeight: 48, // Accessible touch target
      paddingHorizontal: spacing.lg,
    },
    sizeLg: {
      minHeight: 56,
      paddingHorizontal: spacing.xl,
    },
    primary: {
      backgroundColor: colors.primarySolid,
    },
    secondary: {
      backgroundColor: colors.primarySurface,
    },
    outline: {
      backgroundColor: 'transparent',
      borderWidth: 1.5,
      borderColor: colors.border,
    },
    ghost: {
      backgroundColor: 'transparent',
    },
    disabled: {
      opacity: 0.5,
    },
    primaryDisabled: {
      backgroundColor: colors.surfaceMuted,
      borderWidth: 1,
      borderColor: colors.border,
    },
    label: {
      textAlign: 'center',
    },
    primaryLabel: {
      color: colors.onPrimarySolid,
    },
    secondaryLabel: {
      color: colors.primary,
    },
    outlineLabel: {
      color: colors.textPrimary,
    },
    ghostLabel: {
      color: colors.primary,
    },
    disabledLabel: {
      color: colors.textMuted,
    },
    leftIconContainer: {
      marginRight: spacing.sm,
    },
    rightIconContainer: {
      marginLeft: spacing.sm,
    },
  });
