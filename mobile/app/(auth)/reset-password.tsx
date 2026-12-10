import React, { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { ScreenContainer } from '../../src/components/ui/ScreenContainer';
import { Input } from '../../src/components/ui/Input';
import { Button } from '../../src/components/ui/Button';
import { Icon } from '../../src/components/ui/Icon';
import { ThemeColors } from '../../src/theme/colors';
import { typography } from '../../src/theme/typography';
import { spacing } from '../../src/theme/spacing';
import { radius } from '../../src/theme/radius';
import { authService } from '../../src/services/api/authService';
import {
  resetPasswordSchema,
  ResetPasswordFormValues,
  validatePasswordField,
  validateConfirmPasswordField,
} from '../../src/utils/validation/auth.schemas';
import { useZodForm } from '../../src/hooks/useZodForm';
import { useTheme, useThemedStyles } from '../../src/context/ThemeContext';

/**
 * House Rental — Secure Password Reset Screen
 *
 * Strictly adheres to the 5 Mandatory Security Rules:
 * 1. Token extracted strictly from query parameter.
 * 2. Token masked/hidden from UI view at all times.
 * 3. Client validates password requirements (min 8 chars, upper, lower, number, symbol).
 * 4. Submits payload { token, newPassword } to POST /api/v1/auth/reset-password.
 * 5. Immediate in-memory token purge and history replacement to login.
 */
const RESET_PASSWORD_REQUIRED_FIELDS: Partial<Record<keyof ResetPasswordFormValues, string>> = {
  newPassword: 'New Password',
  confirmPassword: 'Confirm New Password',
};

const RESET_PASSWORD_BLUR_VALIDATORS: Partial<{
  [K in keyof ResetPasswordFormValues]: (
    value: ResetPasswordFormValues[K],
    values: ResetPasswordFormValues
  ) => string | undefined;
}> = {
  newPassword: (value) => validatePasswordField(String(value ?? '')),
  confirmPassword: (value, allValues) =>
    validateConfirmPasswordField(String(value ?? ''), String(allValues.newPassword ?? '')),
};

const RESET_PASSWORD_SUCCESS_FIELDS: ReadonlyArray<keyof ResetPasswordFormValues> = [
  'newPassword',
  'confirmPassword',
];

export default function ResetPasswordScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const params = useLocalSearchParams<{ token?: string }>();

  // Token kept strictly in ephemeral state, never persisted to disk or logs
  const [resetToken, setResetToken] = useState<string | null>(params.token || null);
  const [isSuccess, setIsSuccess] = useState(false);

  // Security (web): remove reset token from browser URL/history after capture.
  useEffect(() => {
    if (!params.token) return;
    // Capture token in memory, then scrub URL/route params so it doesn't linger.
    setResetToken(params.token);
    if (Platform.OS === 'web') {
      try {
        window.history.replaceState({}, document.title, window.location.pathname);
      } catch {
        // ignore
      }
    } else {
      try {
        router.replace('/(auth)/reset-password');
      } catch {
        // ignore
      }
    }
  }, [params.token]);

  const {
    values,
    errors,
    successFields,
    isSubmitting,
    submitError,
    setSubmitError,
    setValue,
    handleBlur,
    handleSubmit,
  } = useZodForm<ResetPasswordFormValues>({
    schema: resetPasswordSchema,
    requiredFields: RESET_PASSWORD_REQUIRED_FIELDS,
    blurValidators: RESET_PASSWORD_BLUR_VALIDATORS,
    successFieldsOnBlur: RESET_PASSWORD_SUCCESS_FIELDS,
    initialValues: {
      token: resetToken || '',
      newPassword: '',
      confirmPassword: '',
    },
    onSubmit: async (formData) => {
      if (!formData.token) {
        setSubmitError('Missing password reset token. Please request a new reset link.');
        return;
      }

      const response = await authService.resetPassword({
        token: formData.token,
        newPassword: formData.newPassword,
      });

      // Purge token from memory immediately after network execution
      setResetToken(null);
      setValue('token', '');

      if (!response.success) {
        const errorMsg =
          response.error?.message ||
          (response.error?.code === 'BAD_REQUEST'
            ? 'This password reset link is invalid or has expired. Please request a new one.'
            : 'Failed to reset password. Please try again.');
        setSubmitError(errorMsg);
        return;
      }

      setIsSuccess(true);
    },
  });

  // If navigated without token query parameter
  if (!resetToken && !isSuccess) {
    return (
      <ScreenContainer scrollable={false} padded style={styles.container}>
        <View style={styles.missingTokenContent}>
          <View style={styles.warningCircle}>
            <Icon name="alert-circle" size={44} color={colors.warning} />
          </View>
          <Text style={styles.title}>Invalid Reset Link</Text>
          <Text style={styles.subtitle}>
            This password reset link is missing its verification token. For security reasons, please
            request a fresh reset link.
          </Text>
        </View>

        <View style={styles.actions}>
          <Button
            title="Request New Link"
            onPress={() => router.replace('/(auth)/forgot-password')}
            variant="primary"
            size="lg"
            style={styles.actionBtn}
          />
          <Button
            title="Back to Sign In"
            onPress={() => router.replace('/(auth)/login')}
            variant="outline"
            size="lg"
          />
        </View>
      </ScreenContainer>
    );
  }

  // Success view
  if (isSuccess) {
    return (
      <ScreenContainer scrollable={false} padded style={styles.container}>
        <View style={styles.missingTokenContent}>
          <View style={styles.successCircle}>
            <Icon name="check" size={44} color={colors.success} />
          </View>
          <Text style={styles.title}>Password Reset Complete</Text>
          <Text style={styles.subtitle}>
            Your password has been securely updated. You can now sign in with your new credentials.
          </Text>
        </View>

        <View style={styles.actions}>
          <Button
            title="Sign In Now"
            onPress={() => router.replace('/(auth)/login')}
            variant="primary"
            size="lg"
          />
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
        accessibilityLabel="Go back to login"
      >
        <Icon name="chevron-left" size={24} color={colors.textPrimary} />
      </TouchableOpacity>

      <View style={styles.header}>
        <Text style={styles.title}>Create New Password</Text>
        <Text style={styles.subtitle}>
          Your new password must be at least 8 characters long and include an uppercase letter,
          lowercase letter, number, and special character.
        </Text>
      </View>

      {submitError && (
        <View style={styles.errorBanner} accessibilityRole="alert">
          <Icon name="alert-circle" size={20} color={colors.error} />
          <Text style={styles.errorBannerText}>{submitError}</Text>
        </View>
      )}

      <View style={styles.form}>
        <Input
          label="New Password"
          placeholder="Min 8 characters, upper, lower, number, symbol"
          value={values.newPassword}
          onChangeText={(val) => setValue('newPassword', val)}
          onBlur={() => handleBlur('newPassword')}
          isPassword
          error={errors.newPassword}
          isSuccess={successFields.newPassword}
          editable={!isSubmitting}
        />

        <Input
          label="Confirm New Password"
          placeholder="Re-enter your new password"
          value={values.confirmPassword}
          onChangeText={(val) => setValue('confirmPassword', val)}
          onBlur={() => handleBlur('confirmPassword')}
          isPassword
          error={errors.confirmPassword}
          isSuccess={successFields.confirmPassword}
          editable={!isSubmitting}
        />

        <Button
          title="Reset Password"
          onPress={handleSubmit}
          isLoading={isSubmitting}
          disabled={isSubmitting}
          variant="primary"
          size="lg"
          style={styles.submitButton}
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
    backButton: {
      width: 40,
      height: 40,
      borderRadius: radius.pill,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: spacing.md,
      marginBottom: spacing.lg,
      borderWidth: 1,
      borderColor: colors.border,
    },
    header: {
      marginBottom: spacing['2xl'],
    },
    title: {
      ...typography.h1,
      color: colors.textPrimary,
      marginBottom: spacing.xs,
    },
    subtitle: {
      ...typography.bodyLarge,
      color: colors.textMuted,
      lineHeight: 22,
    },
    missingTokenContent: {
      alignItems: 'center',
      marginTop: spacing['5xl'],
      paddingHorizontal: spacing.md,
    },
    warningCircle: {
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
    successCircle: {
      width: 88,
      height: 88,
      borderRadius: radius.pill,
      backgroundColor: colors.successSurface,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: spacing.xl,
      borderWidth: 1,
      borderColor: colors.success,
    },
    actions: {
      width: '100%',
      paddingBottom: spacing.xl,
    },
    actionBtn: {
      marginBottom: spacing.md,
    },
    errorBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.errorSurface,
      padding: spacing.md,
      borderRadius: radius.sm,
      borderWidth: 1,
      borderColor: colors.error,
      marginBottom: spacing.xl,
      gap: spacing.sm,
    },
    errorBannerText: {
      ...typography.body,
      color: colors.error,
      flex: 1,
    },
    form: {
      flex: 1,
    },
    submitButton: {
      marginTop: spacing.xl,
      marginBottom: spacing['2xl'],
    },
  });
