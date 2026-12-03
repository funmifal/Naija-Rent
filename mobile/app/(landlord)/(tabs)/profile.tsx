import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { ScreenContainer } from '../../../src/components/ui/ScreenContainer';
import { Button } from '../../../src/components/ui/Button';
import { Icon } from '../../../src/components/ui/Icon';
import { ThemeColors } from '../../../src/theme/colors';
import { typography } from '../../../src/theme/typography';
import { spacing } from '../../../src/theme/spacing';
import { radius } from '../../../src/theme/radius';
import { useAuth } from '../../../src/context/AuthContext';
import { useTheme, useThemedStyles, ThemePreference } from '../../../src/context/ThemeContext';

export default function LandlordProfileScreen() {
  const { user, logout } = useAuth();
  const { colors, preference, setPreference, colorScheme } = useTheme();
  const styles = useThemedStyles(createStyles);

  const cycleAppearance = () => {
    const order: ThemePreference[] = ['system', 'light', 'dark'];
    const next = order[(order.indexOf(preference) + 1) % order.length];
    setPreference(next);
  };

  const appearanceLabel =
    preference === 'system'
      ? `System (${colorScheme === 'dark' ? 'Dark' : 'Light'})`
      : preference === 'dark'
        ? 'Dark'
        : 'Light';

  return (
    <ScreenContainer scrollable padded>
      <View style={styles.header}>
        <Text style={styles.title}>Host Profile</Text>
        <Text style={styles.subtitle}>{user?.email}</Text>
      </View>

      <TouchableOpacity
        style={styles.preferenceRow}
        onPress={cycleAppearance}
        activeOpacity={0.75}
        accessibilityRole="button"
        accessibilityLabel={`Appearance theme: ${appearanceLabel}. Tap to switch.`}
      >
        <View style={styles.preferenceLeft}>
          <Icon name="settings" size={18} color={colors.primary} />
          <View>
            <Text style={styles.preferenceTitle}>Appearance</Text>
            <Text style={styles.preferenceSubtitle}>Tap to cycle System, Light, or Dark</Text>
          </View>
        </View>
        <View style={styles.preferenceBadge}>
          <Text style={styles.preferenceBadgeText}>{appearanceLabel}</Text>
        </View>
      </TouchableOpacity>

      <Button title="Sign Out" onPress={logout} variant="outline" />
    </ScreenContainer>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    header: {
      marginTop: spacing.lg,
      marginBottom: spacing.xl,
    },
    title: {
      ...typography.h1,
      color: colors.textPrimary,
      marginBottom: spacing.xs,
    },
    subtitle: {
      ...typography.bodyLarge,
      color: colors.textMuted,
    },
    preferenceRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: colors.surface,
      padding: spacing.md,
      borderRadius: radius.card,
      borderWidth: 1,
      borderColor: colors.border,
      marginBottom: spacing.xl,
    },
    preferenceLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      flex: 1,
    },
    preferenceTitle: {
      ...typography.bodySemiBold,
      color: colors.textPrimary,
    },
    preferenceSubtitle: {
      ...typography.caption,
      color: colors.textMuted,
      marginTop: 2,
    },
    preferenceBadge: {
      backgroundColor: colors.primarySurface,
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs,
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: colors.primaryLight,
    },
    preferenceBadgeText: {
      ...typography.caption,
      color: colors.primary,
      fontWeight: '700',
    },
  });
