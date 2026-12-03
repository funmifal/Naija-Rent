import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { ScreenContainer } from './ScreenContainer';
import { Button } from './Button';
import { Icon } from './Icon';
import { ThemeColors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { spacing } from '../../theme/spacing';
import { radius } from '../../theme/radius';
import { useTheme, useThemedStyles } from '../../context/ThemeContext';

export interface OfflineRecoveryScreenProps {
  onRetry: () => void;
  message?: string;
  isRetrying?: boolean;
}

export const OfflineRecoveryScreen: React.FC<OfflineRecoveryScreenProps> = ({
  onRetry,
  message = 'Unable to verify your session. Please check your internet connection.',
  isRetrying = false,
}) => {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);

  return (
    <ScreenContainer scrollable={false} padded style={styles.container}>
      <View style={styles.content}>
        <View style={styles.iconCircle}>
          <Icon name="refresh" size={44} color={colors.warning} />
        </View>

        <Text style={styles.title}>Connection Unavailable</Text>
        <Text style={styles.description}>{message}</Text>
        <Text style={styles.notice}>
          Your saved login credentials are safe. We will reconnect automatically as soon as your
          connection is restored.
        </Text>
      </View>

      <View style={styles.actions}>
        <Button
          title={isRetrying ? 'Reconnecting...' : 'Retry Connection'}
          onPress={onRetry}
          isLoading={isRetrying}
          variant="primary"
          size="lg"
        />
      </View>
    </ScreenContainer>
  );
};

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      justifyContent: 'space-between',
      paddingVertical: spacing['4xl'],
    },
    content: {
      alignItems: 'center',
      marginTop: spacing['5xl'],
      paddingHorizontal: spacing.md,
    },
    iconCircle: {
      width: 88,
      height: 88,
      borderRadius: radius.pill,
      backgroundColor: colors.warningSurface,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: spacing.xl,
      borderWidth: 1,
      borderColor: colors.warning,
    },
    title: {
      ...typography.h1,
      color: colors.textPrimary,
      marginBottom: spacing.md,
      textAlign: 'center',
    },
    description: {
      ...typography.bodyLarge,
      color: colors.textMuted,
      textAlign: 'center',
      marginBottom: spacing.md,
      lineHeight: 24,
    },
    notice: {
      ...typography.caption,
      color: colors.textMuted,
      textAlign: 'center',
      backgroundColor: colors.surfaceMuted,
      padding: spacing.md,
      borderRadius: radius.md,
      marginTop: spacing.sm,
    },
    actions: {
      width: '100%',
      paddingBottom: spacing.xl,
    },
  });
