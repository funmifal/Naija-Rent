import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { ThemeColors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { spacing } from '../../theme/spacing';
import { radius } from '../../theme/radius';
import { useTheme, useThemedStyles } from '../../context/ThemeContext';
import { LoadingIndicator } from './LoadingIndicator';
import { Icon } from './Icon';

export interface AppSplashScreenProps {
  message?: string;
}

export const AppSplashScreen: React.FC<AppSplashScreenProps> = ({
  message = 'Setting up your rental space...',
}) => {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);

  return (
    <View style={styles.container}>
      <View style={styles.brandContainer}>
        <View style={styles.logoBadge}>
          <Icon name="home" size={40} color={colors.primary} />
        </View>
        <Text style={styles.brandTitle}>House Rental</Text>
        <Text style={styles.brandTagline}>Find homes with peace of mind</Text>
      </View>

      <View style={styles.loaderContainer}>
        <LoadingIndicator size="large" color={colors.primary} message={message} />
      </View>
    </View>
  );
};

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingVertical: spacing['6xl'],
      paddingHorizontal: spacing.xl,
    },
    brandContainer: {
      alignItems: 'center',
      marginTop: spacing['5xl'],
    },
    logoBadge: {
      width: 88,
      height: 88,
      borderRadius: radius.pill,
      backgroundColor: colors.primarySurface,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: spacing.lg,
      borderWidth: 1,
      borderColor: colors.border,
    },
    brandTitle: {
      ...typography.display,
      color: colors.textPrimary,
      marginBottom: spacing.xs,
    },
    brandTagline: {
      ...typography.bodyLarge,
      color: colors.textMuted,
    },
    loaderContainer: {
      marginBottom: spacing['3xl'],
    },
  });
