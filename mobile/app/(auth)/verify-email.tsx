import React from 'react';
import { StyleSheet, TouchableOpacity, View, Text, ActivityIndicator } from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { ScreenContainer } from '../../src/components/ui/ScreenContainer';
import { Icon } from '../../src/components/ui/Icon';
import { EmailVerificationPrompt } from '../../src/components/auth/EmailVerificationPrompt';
import { ThemeColors } from '../../src/theme/colors';
import { spacing } from '../../src/theme/spacing';
import { radius } from '../../src/theme/radius';
import { typography } from '../../src/theme/typography';
import { useAuth } from '../../src/context/AuthContext';
import { useTheme, useThemedStyles } from '../../src/context/ThemeContext';
import { AuthUser } from '../../src/types/auth.types';
import { authService } from '../../src/services/api/authService';
import { Button } from '../../src/components/ui/Button';

export default function VerifyEmailScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ email?: string; token?: string }>();
  const { user, logout, refreshProfile } = useAuth();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const [linkStatus, setLinkStatus] = React.useState<'idle' | 'loading' | 'success' | 'error'>(params.token ? 'loading' : 'idle');
  const [linkMessage, setLinkMessage] = React.useState<string>('');

  const navigateByRole = React.useCallback((verifiedUser: AuthUser) => {
    if (verifiedUser.isSuspended) {
      router.replace('/(auth)/suspended');
    } else if (verifiedUser.role === 'LANDLORD' || verifiedUser.role === 'AGENT') {
      router.replace('/(landlord)/(tabs)');
    } else if (verifiedUser.role === 'ADMIN') {
      router.replace('/(admin)');
    } else {
      router.replace('/(tenant)/(tabs)');
    }
  }, [router]);

  const token = typeof params.token === 'string' ? params.token.trim() : '';

  React.useEffect(() => {
    if (!token) return;
    let cancelled = false;
    (async () => {
      setLinkStatus('loading');
      const res = await authService.validateEmailLink(token);
      if (cancelled) return;
      if (res.success) {
        setLinkStatus('idle');
        setLinkMessage('Click confirm to verify your email address. This protects your account from automatic email-link scanning.');
      } else {
        setLinkStatus('error');
        setLinkMessage(res.error?.message || 'This verification link is invalid, expired, or has already been used.');
      }
    })();
    return () => { cancelled = true; };
  }, [token]);

  const confirmLinkVerification = async () => {
    if (!token) return;
    setLinkStatus('loading');
    const res = await authService.verifyEmailLink(token);
    if (res.success && res.data?.user) {
      setLinkStatus('success');
      setLinkMessage('Your email has been verified successfully.');
      if (user) {
        await refreshProfile().catch(() => null);
        navigateByRole(res.data.user);
      }
      return;
    }
    setLinkStatus('error');
    setLinkMessage(res.error?.message || 'This verification link is invalid, expired, or has already been used.');
  };

  if (params.token) {
    return (
      <ScreenContainer scrollable padded>
        <View style={styles.linkCard}>
          {linkStatus === 'loading' ? <ActivityIndicator color={colors.primary} /> : null}
          <Icon name={linkStatus === 'error' ? 'alert-circle' : 'check-circle'} size={36} color={linkStatus === 'error' ? colors.error : colors.primary} />
          <Text style={styles.linkTitle}>{linkStatus === 'loading' ? 'Verifying your email...' : linkStatus === 'success' ? 'Email verified' : 'Verification link issue'}</Text>
          <Text style={styles.linkText}>{linkMessage || 'Please wait while we confirm your secure verification link.'}</Text>
          {linkStatus !== 'loading' ? (
            <Button
              title={user ? 'Continue' : 'Go to Sign In'}
              onPress={() => {
                if (user) {
                  void refreshProfile().then((u) => { if (u) navigateByRole(u); else router.replace('/(auth)/login'); });
                } else {
                  router.replace('/(auth)/login');
                }
              }}
              variant="primary"
              size="lg"
            />
          ) : null}
        </View>
      </ScreenContainer>
    );
  }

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
    linkCard: {
      marginTop: spacing['4xl'],
      backgroundColor: colors.surface,
      borderRadius: radius.card,
      borderWidth: 1,
      borderColor: colors.border,
      padding: spacing['2xl'],
      alignItems: 'center',
      gap: spacing.md,
    },
    linkTitle: { ...typography.h2, color: colors.textPrimary, textAlign: 'center' },
    linkText: { ...typography.body, color: colors.textMuted, textAlign: 'center', lineHeight: 22 },
  });
