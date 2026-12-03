import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Icon } from '../ui/Icon';
import { Input } from '../ui/Input';
import { Button } from '../ui/Button';
import { ThemeColors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { spacing } from '../../theme/spacing';
import { radius } from '../../theme/radius';
import { useTheme, useThemedStyles } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { authService } from '../../services/api/authService';
import { AuthUser } from '../../types/auth.types';
import { verifyEmailSchema } from '../../utils/validation/auth.schemas';

export interface EmailVerificationPromptProps {
  email?: string;
  userName?: string;
  title?: string;
  subtitle?: string;
  onVerified?: (user: AuthUser) => void;
  onSignOut?: () => void;
}

/**
 * Verification gate prompt and 6-digit verification code form shown on the dashboard
 * for accounts whose email has not yet been verified.
 */
export const EmailVerificationPrompt: React.FC<EmailVerificationPromptProps> = ({
  email,
  userName,
  title = 'Verify Your Email Address',
  subtitle,
  onVerified,
  onSignOut,
}) => {
  const { user, updateUser, logout } = useAuth();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);

  const targetEmail = email || user?.email || '';
  const firstName = userName?.trim().split(' ')[0] || user?.name?.trim().split(' ')[0];

  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);
  const [isResending, setIsResending] = useState(false);

  const handleCodeChange = (rawValue: string) => {
    const digitsOnly = rawValue.replace(/[^0-9]/g, '').slice(0, 6);
    setCode(digitsOnly);
    if (codeError) setCodeError(null);
    if (submitError) setSubmitError(null);
  };

  const handleVerify = async () => {
    setSubmitError(null);
    setInfoMsg(null);

    const parsed = verifyEmailSchema.safeParse({ code });
    if (!parsed.success) {
      setCodeError(
        parsed.error.issues[0]?.message || 'Please enter the 6-digit verification code.'
      );
      return;
    }

    setIsVerifying(true);
    try {
      const response = await authService.verifyEmail(parsed.data.code);
      if (!response.success || !response.data?.user) {
        setSubmitError(
          response.error?.message ||
            'Invalid or expired verification code. Please check the code and try again.'
        );
        return;
      }

      updateUser(response.data.user);
      onVerified?.(response.data.user);
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Unable to verify your email right now.'
      );
    } finally {
      setIsVerifying(false);
    }
  };

  const handleResend = async () => {
    setCodeError(null);
    setSubmitError(null);
    setInfoMsg(null);

    setIsResending(true);
    try {
      const response = await authService.resendVerification(targetEmail || undefined);
      if (!response.success) {
        setSubmitError(
          response.error?.message || 'Unable to resend verification code right now. Please try again.'
        );
        return;
      }
      setInfoMsg(
        response.data?.message ||
          'A fresh verification code has been queued for delivery to your inbox.'
      );
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Failed to resend verification code.'
      );
    } finally {
      setIsResending(false);
    }
  };

  const handleSignOut = () => {
    if (onSignOut) {
      onSignOut();
    } else {
      void logout();
    }
  };

  return (
    <View style={styles.wrapper} accessibilityRole="summary">
      <View style={styles.card}>
        <View style={styles.iconCircle}>
          <Icon name="mail" size={32} color={colors.primary} />
        </View>

        <Text style={styles.title}>{title}</Text>

        <Text style={styles.subtitle}>
          {subtitle ||
            `${firstName ? `Hi ${firstName}, please` : 'Please'} verify your email address before accessing your dashboard features.`}
        </Text>

        {targetEmail ? (
          <View style={styles.emailBadge}>
            <Text style={styles.emailBadgeText}>{targetEmail}</Text>
          </View>
        ) : null}

        <Text style={styles.helperCopy}>
          Enter the 6-digit verification code sent to your inbox. For your security, each code
          expires after 15 minutes and is valid for one-time use.
        </Text>

        {submitError ? (
          <View style={styles.errorBanner} accessibilityRole="alert">
            <Icon name="alert-circle" size={18} color={colors.error} />
            <Text style={styles.errorBannerText}>{submitError}</Text>
          </View>
        ) : null}

        {infoMsg ? (
          <View style={styles.infoBanner} accessibilityRole="status">
            <Icon name="check-circle" size={18} color={colors.success} />
            <Text style={styles.infoBannerText}>{infoMsg}</Text>
          </View>
        ) : null}

        <View style={styles.formContainer}>
          <Input
            label="Verification Code"
            placeholder="Enter 6-digit code"
            value={code}
            onChangeText={handleCodeChange}
            keyboardType="number-pad"
            maxLength={6}
            autoCapitalize="none"
            autoCorrect={false}
            error={codeError ?? undefined}
            editable={!isVerifying && !isResending}
            inputStyle={styles.codeInputText}
          />

          <Button
            title="Verify Email"
            onPress={() => void handleVerify()}
            isLoading={isVerifying}
            disabled={isVerifying || isResending}
            variant="primary"
            size="lg"
          />

          <Button
            title="Resend Verification Code"
            onPress={() => void handleResend()}
            isLoading={isResending}
            disabled={isVerifying || isResending}
            variant="outline"
            size="md"
          />
        </View>

        <TouchableOpacity
          style={styles.signOutButton}
          onPress={handleSignOut}
          disabled={isVerifying || isResending}
          accessibilityRole="button"
          accessibilityLabel="Sign out"
        >
          <Text style={styles.signOutText}>Sign out or switch account</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    wrapper: {
      flex: 1,
      justifyContent: 'center',
      paddingVertical: spacing.xl,
    },
    card: {
      backgroundColor: colors.surface,
      borderRadius: radius.card,
      padding: spacing['2xl'],
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      gap: spacing.md,
      shadowColor: colors.charcoal,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.05,
      shadowRadius: 12,
      elevation: 2,
    },
    iconCircle: {
      width: 68,
      height: 68,
      borderRadius: radius.pill,
      backgroundColor: colors.primarySurface,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: spacing.xs,
    },
    title: {
      ...typography.h2,
      color: colors.textPrimary,
      textAlign: 'center',
    },
    subtitle: {
      ...typography.body,
      color: colors.textMuted,
      textAlign: 'center',
      lineHeight: 22,
    },
    emailBadge: {
      backgroundColor: colors.surfaceMuted,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.xs,
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: colors.border,
    },
    emailBadgeText: {
      ...typography.body,
      color: colors.textPrimary,
      fontWeight: '600',
    },
    helperCopy: {
      ...typography.caption,
      color: colors.textMuted,
      textAlign: 'center',
      lineHeight: 19,
    },
    errorBanner: {
      width: '100%',
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.errorSurface,
      borderWidth: 1,
      borderColor: colors.error,
      borderRadius: radius.sm,
      padding: spacing.md,
      gap: spacing.sm,
    },
    errorBannerText: {
      ...typography.caption,
      color: colors.error,
      flex: 1,
    },
    infoBanner: {
      width: '100%',
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.successSurface,
      borderWidth: 1,
      borderColor: colors.success,
      borderRadius: radius.sm,
      padding: spacing.md,
      gap: spacing.sm,
    },
    infoBannerText: {
      ...typography.caption,
      color: colors.success,
      flex: 1,
    },
    formContainer: {
      width: '100%',
      gap: spacing.sm,
      marginTop: spacing.xs,
    },
    codeInputText: {
      letterSpacing: 6,
      textAlign: 'center',
      fontSize: 20,
      fontWeight: '700',
    },
    signOutButton: {
      marginTop: spacing.sm,
      paddingVertical: spacing.xs,
    },
    signOutText: {
      ...typography.caption,
      color: colors.textMuted,
      textDecorationLine: 'underline',
      fontWeight: '600',
    },
  });
