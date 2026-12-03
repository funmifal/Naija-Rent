import React from 'react';
import { StyleSheet, TouchableOpacity } from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { ScreenContainer } from '../../src/components/ui/ScreenContainer';
import { Icon } from '../../src/components/ui/Icon';
import { EmailVerificationPrompt } from '../../src/components/auth/EmailVerificationPrompt';
import { ThemeColors } from '../../src/theme/colors';
import { spacing } from '../../src/theme/spacing';
import { radius } from '../../src/theme/radius';
import { useAuth } from '../../src/context/AuthContext';
import { useTheme, useThemedStyles } from '../../src/context/ThemeContext';
import { AuthUser } from '../../src/types/auth.types';

export default function VerifyEmailScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ email?: string }>();
  const { user, logout } = useAuth();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);

  const navigateByRole = (verifiedUser: AuthUser) => {
    if (verifiedUser.isSuspended) {
      router.replace('/(auth)/suspended');
    } else if (verifiedUser.role === 'LANDLORD' || verifiedUser.role === 'AGENT') {
      router.replace('/(landlord)/(tabs)');
    } else if (verifiedUser.role === 'ADMIN') {
      router.replace('/(admin)');
    } else {
      router.replace('/(tenant)/(tabs)');
    }
  };

  return (
    <ScreenContainer scrollable padded>
      <TouchableOpacity
        style={styles.backButton}
        onPress={() => router.replace('/(auth)/login')}
        accessibilityRole="button"
        accessibilityLabel="Go back to sign in"
      >
        <Icon name="chevron-left" size={24} color={colors.textPrimary} />
      </TouchableOpacity>

      <EmailVerificationPrompt
        email={params.email || user?.email}
        userName={user?.name}
        onVerified={navigateByRole}
        onSignOut={() => {
          void logout().then(() => router.replace('/(auth)/login'));
        }}
      />
    </ScreenContainer>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    backButton: {
      width: 40,
      height: 40,
      borderRadius: radius.pill,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: spacing.lg,
      borderWidth: 1,
      borderColor: colors.border,
    },
  });
