import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useRouter } from 'expo-router';
import { ScreenContainer } from '../../src/components/ui/ScreenContainer';
import { Button } from '../../src/components/ui/Button';
import { Icon, IconName } from '../../src/components/ui/Icon';
import { useAuth } from '../../src/context/AuthContext';
import { useTheme, useThemedStyles } from '../../src/context/ThemeContext';
import { ThemeColors } from '../../src/theme/colors';
import { typography } from '../../src/theme/typography';
import { spacing } from '../../src/theme/spacing';
import { radius } from '../../src/theme/radius';

interface OnboardingStep {
  icon: IconName;
  eyebrow: string;
  title: string;
  description: string;
}

const TENANT_STEPS: OnboardingStep[] = [
  {
    icon: 'search',
    eyebrow: 'DISCOVER WITH CONFIDENCE',
    title: 'Find Verified Rental Homes',
    description:
      'Browse curated apartments, duplexes, and self-contained units across neighbourhoods with transparent annual pricing.',
  },
  {
    icon: 'calendar',
    eyebrow: 'SEAMLESS INSPECTIONS',
    title: 'Request Property Viewings',
    description:
      'Pick a preferred date and time to schedule property inspections directly with verified landlords and agents.',
  },
  {
    icon: 'shield',
    eyebrow: 'ACCOUNT PROTECTION',
    title: 'Quick Email Confirmation Ahead',
    description:
      'We sent a 6-digit verification code to your email. Enter it on your dashboard next to unlock saved homes and requests.',
  },
];

const LANDLORD_STEPS: OnboardingStep[] = [
  {
    icon: 'building',
    eyebrow: 'REACH SERIOUS TENANTS',
    title: 'Showcase Your Listings Clearly',
    description:
      'Publish high-quality property photos, exact amenities, and rental terms tailored to prospective tenants.',
  },
  {
    icon: 'sliders',
    eyebrow: 'ORGANIZED WORKFLOW',
    title: 'Manage Viewing Requests',
    description:
      'Review, accept, or decline tenant inspection requests and keep your property availability up to date.',
  },
  {
    icon: 'shield',
    eyebrow: 'ACCOUNT PROTECTION',
    title: 'Quick Email Confirmation Ahead',
    description:
      'We sent a 6-digit verification code to your email. Enter it on your dashboard next to unlock listing management.',
  },
];

export default function OnboardingScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const [stepIndex, setStepIndex] = useState(0);

  const isHostRole = user?.role === 'LANDLORD' || user?.role === 'AGENT';
  const steps = isHostRole ? LANDLORD_STEPS : TENANT_STEPS;
  const currentStep = steps[stepIndex] ?? steps[0];
  const isLastStep = stepIndex === steps.length - 1;

  const goToDashboard = () => {
    if (user?.isSuspended) {
      router.replace('/(auth)/suspended');
    } else if (user?.role === 'LANDLORD' || user?.role === 'AGENT') {
      router.replace('/(landlord)/(tabs)');
    } else if (user?.role === 'ADMIN') {
      router.replace('/(admin)');
    } else {
      router.replace('/(tenant)/(tabs)');
    }
  };

  const handleNext = () => {
    if (isLastStep) {
      goToDashboard();
      return;
    }
    setStepIndex((prev) => Math.min(prev + 1, steps.length - 1));
  };

  return (
    <ScreenContainer scrollable={false} padded style={styles.container}>
      <View style={styles.topRow}>
        <Text style={styles.brandTag}>House Rental</Text>
        <TouchableOpacity
          onPress={goToDashboard}
          accessibilityRole="button"
          accessibilityLabel="Skip onboarding and continue to dashboard"
        >
          <Text style={styles.skipText}>Skip</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.content}>
        <View style={styles.iconCircle}>
          <Icon name={currentStep.icon} size={36} color={colors.primary} />
        </View>

        <Text style={styles.eyebrow}>{currentStep.eyebrow}</Text>
        <Text style={styles.title}>{currentStep.title}</Text>
        <Text style={styles.description}>{currentStep.description}</Text>

        {user?.name ? (
          <View style={styles.welcomeChip}>
            <Text style={styles.welcomeChipText}>Welcome aboard, {user.name.split(' ')[0]}</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.footer}>
        <View style={styles.dotsRow} accessibilityLabel={`Step ${stepIndex + 1} of ${steps.length}`}>
          {steps.map((step, index) => (
            <View
              key={step.title}
              style={[styles.dot, index === stepIndex && styles.dotActive]}
            />
          ))}
        </View>

        <Button
          title={isLastStep ? 'Continue to Dashboard' : 'Next'}
          onPress={handleNext}
          variant="primary"
          size="lg"
          accessibilityLabel={isLastStep ? 'Continue to Dashboard' : 'Next onboarding step'}
        />
      </View>
    </ScreenContainer>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      justifyContent: 'space-between',
    },
    topRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingTop: spacing.sm,
    },
    brandTag: {
      ...typography.label,
      color: colors.primary,
      fontWeight: '700',
    },
    skipText: {
      ...typography.body,
      color: colors.textMuted,
      fontWeight: '600',
    },
    content: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      paddingHorizontal: spacing.md,
    },
    iconCircle: {
      width: 88,
      height: 88,
      borderRadius: radius.pill,
      backgroundColor: colors.primarySurface,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: spacing['2xl'],
    },
    eyebrow: {
      ...typography.caption,
      color: colors.primary,
      fontWeight: '700',
      letterSpacing: 1,
      marginBottom: spacing.sm,
      textAlign: 'center',
    },
    title: {
      ...typography.h1,
      color: colors.textPrimary,
      textAlign: 'center',
      marginBottom: spacing.md,
    },
    description: {
      ...typography.bodyLarge,
      color: colors.textMuted,
      textAlign: 'center',
      lineHeight: 24,
      maxWidth: 340,
    },
    welcomeChip: {
      marginTop: spacing.xl,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.xs,
      borderRadius: radius.pill,
      backgroundColor: colors.surfaceMuted,
      borderWidth: 1,
      borderColor: colors.border,
    },
    welcomeChipText: {
      ...typography.caption,
      color: colors.textPrimary,
      fontWeight: '600',
    },
    footer: {
      gap: spacing.xl,
      paddingBottom: spacing.md,
    },
    dotsRow: {
      flexDirection: 'row',
      justifyContent: 'center',
      alignItems: 'center',
      gap: spacing.sm,
    },
    dot: {
      width: 8,
      height: 8,
      borderRadius: radius.pill,
      backgroundColor: colors.border,
    },
    dotActive: {
      width: 24,
      backgroundColor: colors.primary,
    },
  });
