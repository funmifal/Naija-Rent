import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { ScreenContainer } from '../../src/components/ui/ScreenContainer';
import { Button } from '../../src/components/ui/Button';
import { Icon } from '../../src/components/ui/Icon';
import { ThemeColors } from '../../src/theme/colors';
import { typography } from '../../src/theme/typography';
import { spacing } from '../../src/theme/spacing';
import { radius } from '../../src/theme/radius';
import { useTheme, useThemedStyles } from '../../src/context/ThemeContext';

export default function WelcomeScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);

  return (
    <ScreenContainer scrollable={false} padded style={styles.container}>
      <View style={styles.heroSection}>
        <View style={styles.badge}>
          <Icon name="home" size={44} color={colors.primary} />
        </View>
        <Text style={styles.title}>House Rental</Text>
        <Text style={styles.tagline}>
          Discover verified rental properties across Nigeria with transparent terms and direct host contact.
        </Text>
      </View>

      <View style={styles.actionSection}>
        <Button
          title="Sign In"
          onPress={() => router.push('/(auth)/login')}
          variant="primary"
          size="lg"
          style={styles.primaryButton}
        />
        <Button
          title="Create an Account"
          onPress={() => router.push('/(auth)/register')}
          variant="outline"
          size="lg"
          style={styles.secondaryButton}
        />
        <Button
          title="Browse as Guest"
          onPress={() => router.push('/(public)')}
          variant="ghost"
          size="md"
          style={styles.guestButton}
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
    heroSection: {
      alignItems: 'center',
      marginTop: spacing['5xl'],
    },
    badge: {
      width: 96,
      height: 96,
      borderRadius: radius.pill,
      backgroundColor: colors.primarySurface,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: spacing.xl,
      borderWidth: 1,
      borderColor: colors.border,
    },
    title: {
      ...typography.display,
      color: colors.textPrimary,
      marginBottom: spacing.md,
      textAlign: 'center',
    },
    tagline: {
      ...typography.bodyLarge,
      color: colors.textMuted,
      textAlign: 'center',
      paddingHorizontal: spacing.md,
      lineHeight: 24,
    },
    actionSection: {
      width: '100%',
      paddingBottom: spacing['2xl'],
    },
    primaryButton: {
      marginBottom: spacing.md,
    },
    secondaryButton: {
      marginBottom: spacing.sm,
    },
    guestButton: {
      marginTop: spacing.xs,
    },
  });
