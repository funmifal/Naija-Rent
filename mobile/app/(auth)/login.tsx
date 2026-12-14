import React from 'react';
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
import { useAuth } from '../../src/context/AuthContext';
import { useTheme, useThemedStyles } from '../../src/context/ThemeContext';
import { authService } from '../../src/services/api/authService';
import { ENV } from '../../src/config/env';
import {
  loginSchema,
  LoginFormValues,
  validateEmailField,
} from '../../src/utils/validation/auth.schemas';
import { useZodForm } from '../../src/hooks/useZodForm';
import { safeBack } from '../../src/utils/navigation';

const LOGIN_REQUIRED_FIELDS: Partial<Record<keyof LoginFormValues, string>> = {
  email: 'Email Address',
  password: 'Password',
};

const LOGIN_BLUR_VALIDATORS: Partial<{
  [K in keyof LoginFormValues]: (value: LoginFormValues[K]) => string | undefined;
}> = {
  email: (value) => validateEmailField(String(value ?? '')),
};

const LOGIN_SUCCESS_FIELDS: ReadonlyArray<keyof LoginFormValues> = ['email', 'password'];

export default function LoginScreen() {
  const router = useRouter();
  const { setSession } = useAuth();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);

  const [demoLoadingRole, setDemoLoadingRole] = React.useState<'TENANT' | 'LANDLORD' | null>(null);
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
  } = useZodForm<LoginFormValues>({
    schema: loginSchema,
    requiredFields: LOGIN_REQUIRED_FIELDS,
    blurValidators: LOGIN_BLUR_VALIDATORS,
    successFieldsOnBlur: LOGIN_SUCCESS_FIELDS,
    initialValues: {
      email: '',
      password: '',
    },
    onSubmit: async (formData) => {
      const response = await authService.login(formData);

      if (!response.success || !response.data) {
        const errorMsg =
          response.error?.message ||
          (response.error?.code === 'UNAUTHORIZED'
            ? 'Invalid email or password'
            : 'Login failed. Please check your credentials and try again.');
        setSubmitError(errorMsg);
        return;
      }

      const { user, accessToken, refreshToken } = response.data;

      // Update hardware secure storage and AuthContext state
      await setSession(user, { accessToken, refreshToken });

      // Navigate based on real authenticated user's role from backend
      if (user.isSuspended) {
        router.replace('/(auth)/suspended');
      } else if (user.role === 'TENANT') {
        router.replace('/(tenant)/(tabs)');
      } else if (user.role === 'LANDLORD' || user.role === 'AGENT') {
        router.replace('/(landlord)/(tabs)');
      } else if (user.role === 'ADMIN') {
        router.replace('/(admin)');
      } else {
        router.replace('/(tenant)/(tabs)');
      }
    },
  });

  const handleDemoLogin = async (role: 'TENANT' | 'LANDLORD') => {
    setSubmitError(null);
    setDemoLoadingRole(role);
    try {
      const response = await authService.demoLogin(role);
      if (!response.success || !response.data) {
        setSubmitError(response.error?.message || 'Demo sign-in is unavailable right now.');
        return;
      }
      const { user, accessToken, refreshToken } = response.data;
      await setSession(user, { accessToken, refreshToken });
      if (user.role === 'LANDLORD' || user.role === 'AGENT') {
        router.replace('/(landlord)/(tabs)');
      } else {
        router.replace('/(tenant)/(tabs)');
      }
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Demo sign-in failed.');
    } finally {
      setDemoLoadingRole(null);
    }
  };

  return (
    <ScreenContainer scrollable padded>
      <TouchableOpacity
        style={styles.backButton}
        onPress={() => safeBack(router, '/(public)')}
        accessibilityRole="button"
        accessibilityLabel="Go back"
      >
        <Icon name="chevron-left" size={24} color={colors.textPrimary} />
      </TouchableOpacity>

      <View style={styles.header}>
        <Text style={styles.title}>Welcome Back</Text>
        <Text style={styles.subtitle}>Sign in to access your saved homes and viewing requests</Text>
      </View>

      {submitError && (
        <View style={styles.errorBanner} accessibilityRole="alert">
          <Icon name="alert-circle" size={20} color={colors.error} />
          <Text style={styles.errorBannerText}>{submitError}</Text>
        </View>
      )}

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

        <Input
          label="Password"
          placeholder="Enter your password"
          value={values.password}
          onChangeText={(val) => setValue('password', val)}
          onBlur={() => handleBlur('password')}
          isPassword
          error={errors.password}
          isSuccess={successFields.password}
          editable={!isSubmitting}
        />

        <View style={styles.forgotPasswordContainer}>
          <TouchableOpacity
            onPress={() => router.push('/(auth)/forgot-password')}
            accessibilityRole="button"
            accessibilityLabel="Forgot your password?"
          >
            <Text style={styles.forgotPasswordText}>Forgot password?</Text>
          </TouchableOpacity>
        </View>

        <Button
          title="Sign In"
          onPress={handleSubmit}
          isLoading={isSubmitting}
          disabled={isSubmitting || demoLoadingRole !== null}
          variant="primary"
          size="lg"
          style={styles.submitButton}
        />

        {ENV.ENABLE_DEMO_ACCESS ? (
          <View style={styles.demoSection}>
            <Text style={styles.demoTitle}>Try the demo</Text>
            <Text style={styles.demoText}>Explore with a preconfigured demo account. Demo data is isolated and cannot affect real users.</Text>
            <View style={styles.demoButtons}>
              <Button
                title="Demo Tenant"
                onPress={() => void handleDemoLogin('TENANT')}
                isLoading={demoLoadingRole === 'TENANT'}
                disabled={isSubmitting || demoLoadingRole !== null}
                variant="outline"
                size="md"
                style={styles.demoButton}
              />
              <Button
                title="Demo Landlord"
                onPress={() => void handleDemoLogin('LANDLORD')}
                isLoading={demoLoadingRole === 'LANDLORD'}
                disabled={isSubmitting || demoLoadingRole !== null}
                variant="outline"
                size="md"
                style={styles.demoButton}
              />
            </View>
          </View>
        ) : null}
      </View>

      <View style={styles.footer}>
        <Text style={styles.footerText}>Don't have an account?</Text>
        <TouchableOpacity
          onPress={() => router.push('/(auth)/register')}
          accessibilityRole="button"
          accessibilityLabel="Create an account"
        >
          <Text style={styles.footerLink}>Sign Up</Text>
        </TouchableOpacity>
      </View>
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
    forgotPasswordContainer: {
      alignItems: 'flex-end',
      marginBottom: spacing.xl,
      marginTop: -spacing.xs,
    },
    forgotPasswordText: {
      ...typography.body,
      color: colors.primary,
      fontWeight: '600',
    },
    submitButton: {
      marginBottom: spacing['2xl'],
    },
    footer: {
      flexDirection: 'row',
      justifyContent: 'center',
      alignItems: 'center',
      paddingVertical: spacing.xl,
      gap: spacing.xs,
    },
    footerText: {
      ...typography.body,
      color: colors.textMuted,
    },
    footerLink: {
      ...typography.body,
      color: colors.primary,
      fontWeight: '700',
    },
    demoSection: {
      marginTop: spacing.sm,
      marginBottom: spacing.xl,
      padding: spacing.lg,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.md,
      backgroundColor: colors.surfaceMuted,
      gap: spacing.sm,
    },
    demoTitle: {
      ...typography.body,
      color: colors.textPrimary,
      fontWeight: '700',
    },
    demoText: {
      ...typography.caption,
      color: colors.textMuted,
      lineHeight: 18,
    },
    demoButtons: {
      flexDirection: 'row',
      gap: spacing.sm,
    },
    demoButton: {
      flex: 1,
    },
  });
