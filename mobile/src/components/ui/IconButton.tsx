import React from 'react';
import { TouchableOpacity, StyleSheet, ViewStyle } from 'react-native';
import { ThemeColors } from '../../theme/colors';
import { radius } from '../../theme/radius';
import { useTheme, useThemedStyles } from '../../context/ThemeContext';
import { Icon, IconName } from './Icon';

export interface IconButtonProps {
  icon: IconName;
  onPress: () => void;
  size?: number;
  iconSize?: number;
  color?: string;
  variant?: 'default' | 'filled' | 'outline' | 'frosted';
  style?: ViewStyle;
  accessibilityLabel: string;
}

export const IconButton: React.FC<IconButtonProps> = ({
  icon,
  onPress,
  size = 48, // Accessible touch target >= 44
  iconSize = 22,
  color,
  variant = 'default',
  style,
  accessibilityLabel,
}) => {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const resolvedColor = color ?? colors.textPrimary;

  const getContainerStyle = (): ViewStyle[] => {
    const list: ViewStyle[] = [
      styles.base,
      { width: size, height: size, borderRadius: radius.pill },
    ];

    switch (variant) {
      case 'filled':
        list.push(styles.filled);
        break;
      case 'outline':
        list.push(styles.outline);
        break;
      case 'frosted':
        list.push(styles.frosted);
        break;
      case 'default':
      default:
        list.push(styles.defaultVariant);
        break;
    }

    if (style) {
      list.push(style);
    }

    return list;
  };

  return (
    <TouchableOpacity
      style={getContainerStyle()}
      onPress={onPress}
      activeOpacity={0.75}
      accessible={true}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
    >
      <Icon name={icon} size={iconSize} color={resolvedColor} />
    </TouchableOpacity>
  );
};

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    base: {
      alignItems: 'center',
      justifyContent: 'center',
    },
    defaultVariant: {
      backgroundColor: 'transparent',
    },
    filled: {
      backgroundColor: colors.surface,
    },
    outline: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    frosted: {
      backgroundColor: colors.floatingSurface,
      borderWidth: 1,
      borderColor: colors.floatingBorder,
    },
  });
