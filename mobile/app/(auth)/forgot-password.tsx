import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useRouter } from 'expo-router';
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
  forgotPasswordSchema,
  ForgotPasswordFormValues,
  validateEmailField,
} from '../../src/utils/validation/auth.schemas';
import { useZodForm } from '../../src/hooks/useZodForm';
import { useTheme, useThemedStyles } from '../../src/context/ThemeContext';
import { safeBack } from '../../src/utils/navigation';

const FORGOT_PASSWORD_REQUIRED_FIELDS: Partial<Record<keyof ForgotPasswordFormValues, string>> = {
  email: 'Email Address',
};

const FORGOT_PASSWORD_BLUR_VALIDATORS: Partial<{
  [K in keyof ForgotPasswordFormValues]: (value: ForgotPasswordFormValues[K]) => string | undefined;
}> = {
  email: (value) => validateEmailField(String(value ?? '')),
};

const FORGOT_PASSWORD_SUCCESS_FIELDS: ReadonlyArray<keyof ForgotPasswordFormValues> = ['email'];

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const [submitted, setSubmitted] = useState(false);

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
  } = useZodForm<ForgotPasswordFormValues>({
    schema: forgotPasswordSchema,
    requiredFields: FORGOT_PASSWORD_REQUIRED_FIELDS,
    blurValidators: FORGOT_PASSWORD_BLUR_VALIDATORS,
    successFieldsOnBlur: FORGOT_PASSWORD_SUCCESS_FIELDS,
    initialValues: {
      email: '',
    },
    onSubmit: async (formData) => {
      const response = await authService.forgotPassword(formData);

      if (!response.success) {
        if (response.error?.status === 429) {
          setSubmitError('Too many password reset attempts. Please wait a few minutes and try again.');
        } else {
          setSubmitError(
            response.error?.message ||
            'Unable to process password reset request. Please try again later.'
          );
        }
        return;
      }

      // Backend returns safe generic confirmation regardless of account existence
      setSubmitted(true);
    },
  });

  return (
    <ScreenContainer scrollable padded>
      <TouchableOpacity
        style={styles.backButton}
        onPress={() => safeBack(router, '/(auth)/login')}
        accessibilityRole="button"
        accessibilityLabel="Go back"
      >
        <Icon name="chevron-left" size={24} color={colors.textPrimary} />
      </TouchableOpacity>

      <View style={styles.header}>
        <Text style={styles.title}>Password Recovery</Text>
        <Text style={styles.subtitle}>
          {submitted
            ? 'Check your email inbox for password reset instructions.'
            : 'Enter your registered email address and we will dispatch a secure reset link.'}
        </Text>
      </View>

      {submitError && (
        <View style={styles.errorBanner} accessibilityRole="alert">
          <Icon name="alert-circle" size={20} color={colors.error} />
          <Text style={styles.errorBannerText}>{submitError}</Text>
        </View>
      )}

      {!submitted ? (
        <View style={styles.form}>
          <Input
            label="Email Address"
            placeholder="name@example.com"
            value={values.email}
            onChangeText={(val) => setValue('email', val)}
            onBlur={() => handleBlur('email')}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            error={errors.email}
            isSuccess={successFields.email}
            editable={!isSubmitting}
          />

          <Button
            title="Send Reset Link"
            onPress={handleSubmit}
            isLoading={isSubmitting}
            disabled={isSubmitting}
            variant="primary"
            size="lg"
            style={styles.submitButton}
          />
        </View>
      ) : (
        <View style={styles.confirmationCard}>
          <View style={styles.iconCircle}>
            <Icon name="check" size={36} color={colors.success} />
          </View>
          <Text style={styles.confirmationTitle}>Instructions Sent</Text>
          <Text style={styles.confirmationText}>
            If that email address is associated with a House Rental account, a password reset link
            has been sent. Please check your inbox and spam folder.
          </Text>
          <Text style={styles.expiryNote}>
            The reset link expires in 15 minutes for your security.
          </Text>

          <Button
            title="Return to Sign In"
            onPress={() => router.replace('/(auth)/login')}
            variant="primary"
            size="lg"
            style={styles.returnButton}
          />
        </View>
      )}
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
    confirmationCard: {
      backgroundColor: colors.surface,
      borderRadius: radius.card,
      padding: spacing.xl,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      marginTop: spacing.md,
    },
    iconCircle: {
      width: 72,
      height: 72,
      borderRadius: radius.pill,
      backgroundColor: colors.successSurface,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: spacing.lg,
      borderWidth: 1,
      borderColor: colors.success,
    },
    confirmationTitle: {
      ...typography.h2,
      color: colors.textPrimary,
      marginBottom: spacing.sm,
    },
    confirmationText: {
      ...typography.body,
      color: colors.textMuted,
      textAlign: 'center',
      lineHeight: 22,
      marginBottom: spacing.md,
    },
    expiryNote: {
      ...typography.caption,
      color: colors.warning,
      textAlign: 'center',
      marginBottom: spacing.xl,
    },
    returnButton: {
      width: '100%',
    },
  });
