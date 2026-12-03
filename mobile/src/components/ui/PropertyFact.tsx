import React from 'react';
import { View, Text, StyleSheet, ViewStyle } from 'react-native';
import { ThemeColors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { spacing } from '../../theme/spacing';
import { useTheme, useThemedStyles } from '../../context/ThemeContext';
import { Icon, IconName } from './Icon';

export interface PropertyFactProps {
  icon: IconName;
  value: string | number;
  label: string;
  style?: ViewStyle;
}

export const PropertyFact: React.FC<PropertyFactProps> = ({
  icon,
  value,
  label,
  style,
}) => {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);

  return (
    <View style={[styles.container, style]}>
      <Icon name={icon} size={16} color={colors.primary} />
      <Text style={styles.text}>
        <Text style={styles.value}>{value} </Text>
        <Text style={styles.label}>{label}</Text>
      </Text>
    </View>
  );
};

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
    },
    text: {
      ...typography.caption,
    },
    value: {
      color: colors.textPrimary,
      fontWeight: '700',
    },
    label: {
      color: colors.textMuted,
    },
  });
