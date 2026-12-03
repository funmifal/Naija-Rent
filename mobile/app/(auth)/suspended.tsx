import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { ScreenContainer } from '../../src/components/ui/ScreenContainer';
import { Button } from '../../src/components/ui/Button';
import { Icon } from '../../src/components/ui/Icon';
import { ThemeColors } from '../../src/theme/colors';
import { typography } from '../../src/theme/typography';
import { spacing } from '../../src/theme/spacing';
import { radius } from '../../src/theme/radius';
import { useAuth } from '../../src/context/AuthContext';
import { useTheme, useThemedStyles } from '../../src/context/ThemeContext';

export default function SuspendedScreen() {
  const { logout, user } = useAuth();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);

  return (
    <ScreenContainer scrollable={false} padded style={styles.container}>
      <View style={styles.content}>
        <View style={styles.iconCircle}>
          <Icon name="alert-circle" size={48} color={colors.error} />
        </View>

        <Text style={styles.title}>Account Suspended</Text>
        <Text style={styles.description}>
          Your House Rental account ({user?.email || 'this account'}) has been temporarily suspended
          by a platform administrator.
        </Text>
        <Text style={styles.instruction}>
          If you believe this is an error, please contact our support team at support@houserental.ng
          with your registered email address.
        </Text>
      </View>

      <View style={styles.actions}>
        <Button
          title="Sign Out"
          onPress={logout}
          variant="outline"
          size="lg"
        />
      </View>
    </ScreenContainer>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      justifyContent: 'space-between',
      paddingVertical: spacing['4xl'],
    },
    content: {
      alignItems: 'center',
      marginTop: spacing['4xl'],
      paddingHorizontal: spacing.md,
    },
    iconCircle: {
      width: 96,
      height: 96,
      borderRadius: radius.pill,
      backgroundColor: colors.errorSurface,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: spacing.xl,
      borderWidth: 1,
      borderColor: colors.error,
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
    instruction: {
      ...typography.body,
      color: colors.textMuted,
      textAlign: 'center',
      lineHeight: 20,
      backgroundColor: colors.surfaceMuted,
      padding: spacing.md,
      borderRadius: radius.md,
    },
    actions: {
      width: '100%',
      paddingBottom: spacing.xl,
    },
  });
