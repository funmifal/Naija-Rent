import React from 'react';
import { View, ActivityIndicator, Text, StyleSheet, ViewStyle } from 'react-native';
import { ThemeColors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { spacing } from '../../theme/spacing';
import { useTheme, useThemedStyles } from '../../context/ThemeContext';

export interface LoadingIndicatorProps {
  size?: 'small' | 'large';
  color?: string;
  message?: string;
  fullScreen?: boolean;
  style?: ViewStyle;
}

export const LoadingIndicator: React.FC<LoadingIndicatorProps> = ({
  size = 'large',
  color,
  message,
  fullScreen = false,
  style,
}) => {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const resolvedColor = color ?? colors.primary;

  return (
    <View
      style={[
        styles.container,
        fullScreen && styles.fullScreen,
        style,
      ]}
      accessibilityRole="progressbar"
      accessibilityLabel={message || 'Loading'}
    >
      <ActivityIndicator size={size} color={resolvedColor} />
      {message ? <Text style={styles.message}>{message}</Text> : null}
    </View>
  );
};

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      alignItems: 'center',
      justifyContent: 'center',
      padding: spacing.lg,
    },
    fullScreen: {
      flex: 1,
      backgroundColor: colors.background,
    },
    message: {
      ...typography.body,
      color: colors.textMuted,
      marginTop: spacing.md,
      textAlign: 'center',
    },
  });
