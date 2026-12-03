import React from 'react';
import { View, Text, StyleSheet, ViewStyle } from 'react-native';
import { ThemeColors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { radius } from '../../theme/radius';
import { spacing } from '../../theme/spacing';
import { useTheme, useThemedStyles } from '../../context/ThemeContext';
import { Icon } from './Icon';
import { Button } from './Button';

export interface ErrorStateProps {
  title?: string;
  message?: string;
  onRetry?: () => void;
  style?: ViewStyle;
}

export const ErrorState: React.FC<ErrorStateProps> = ({
  title = 'Something went wrong',
  message = "We couldn't load these homes. Please check your connection and try again.",
  onRetry,
  style,
}) => {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);

  return (
    <View style={[styles.container, style]}>
      <View style={styles.iconCircle}>
        <Icon name="alert-circle" size={36} color={colors.error} />
      </View>

      <Text style={styles.title}>{title}</Text>
      <Text style={styles.message}>{message}</Text>

      {onRetry && (
        <View style={styles.buttonContainer}>
          <Button
            title="Try again"
            onPress={onRetry}
            variant="outline"
            size="md"
            leftIcon={<Icon name="refresh" size={18} color={colors.primary} />}
            fullWidth={false}
          />
        </View>
      )}
    </View>
  );
};

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: spacing['4xl'],
      paddingHorizontal: spacing.xl,
      backgroundColor: colors.surface,
      borderRadius: radius.card,
      borderWidth: 1,
      borderColor: colors.border,
      marginVertical: spacing.lg,
    },
    iconCircle: {
      width: 80,
      height: 80,
      borderRadius: radius.pill,
      backgroundColor: colors.errorSurface,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: spacing.lg,
    },
    title: {
      ...typography.h3,
      color: colors.textPrimary,
      textAlign: 'center',
      marginBottom: spacing.xs,
    },
    message: {
      ...typography.body,
      color: colors.textMuted,
      textAlign: 'center',
      lineHeight: 22,
      maxWidth: 290,
    },
    buttonContainer: {
      marginTop: spacing.xl,
    },
  });
