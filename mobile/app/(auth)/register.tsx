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
import {
  registerSchema,
  RegisterFormValues,
  validateNameLettersOnly,
  validateFullName,
  validateEmailLive,
  validateEmailField,
  validatePasswordField,
  validateConfirmPasswordField,
  getActivePasswordRequirement,
  NAME_LETTERS_ONLY_REGEX,
  NAME_LETTERS_ONLY_ERROR,
} from '../../src/utils/validation/auth.schemas';
import { useZodForm } from '../../src/hooks/useZodForm';
import { safeBack } from '../../src/utils/navigation';

const REGISTER_REQUIRED_FIELDS: Partial<Record<keyof RegisterFormValues, string>> = {
  name: 'Full Name',
  email: 'Email Address',
  password: 'Password',
  confirmPassword: 'Confirm Password',
};

const REGISTER_FIELD_VALIDATORS: Partial<{
  [K in keyof RegisterFormValues]: (value: RegisterFormValues[K], values: RegisterFormValues) => string | undefined;
}> = {
  name: (value) => validateNameLettersOnly(String(value ?? '')),
  email: (value) => validateEmailLive(String(value ?? '')),
};

const REGISTER_BLUR_VALIDATORS: Partial<{
  [K in keyof RegisterFormValues]: (value: RegisterFormValues[K], values: RegisterFormValues) => string | undefined;
}> = {
  name: (value) => validateFullName(String(value ?? '')),
  email: (value) => validateEmailField(String(value ?? '')),
  password: (value) => validatePasswordField(String(value ?? '')),
  confirmPassword: (value, allValues) =>
    validateConfirmPasswordField(String(value ?? ''), String(allValues.password ?? '')),
};

const REGISTER_SUCCESS_FIELDS: ReadonlyArray<keyof RegisterFormValues> = [
  'name',
  'email',
  'password',
  'confirmPassword',
];

export default function RegisterScreen() {
  const router = useRouter();
  const { setSession } = useAuth();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);

  const {
    values,
    errors,
    successFields,
    isFormFilled,
    isSubmitting,
    submitError,
    setSubmitError,
    setErrors,
    setValue,
    handleBlur,
    handleSubmit,
  } = useZodForm<RegisterFormValues>({
    schema: registerSchema,
    requiredFields: REGISTER_REQUIRED_FIELDS,
    fieldValidators: REGISTER_FIELD_VALIDATORS,
    blurValidators: REGISTER_BLUR_VALIDATORS,
    successFieldsOnBlur: REGISTER_SUCCESS_FIELDS,
    initialValues: {
      name: '',
      email: '',
      phone: '',
      role: 'TENANT',
      password: '',
      confirmPassword: '',
    },
    onSubmit: async (formData) => {
      const response = await authService.register({
        name: formData.name,
        email: formData.email.trim().toLowerCase(),
        phone: formData.phone || null,
        role: formData.role,
        password: formData.password,
      });

      if (!response.success || !response.data) {
        const errorMsg =
          response.error?.message ||
          (response.error?.code === 'CONFLICT'
            ? 'An account with this email address already exists.'
            : 'Registration failed. Please check your information and try again.');
        setSubmitError(errorMsg);
        return;
      }

      const { user, accessToken, refreshToken } = response.data;
      await setSession(user, { accessToken, refreshToken });

      // Navigate through onboarding screens, then to the dashboard verification gate
      router.replace('/(auth)/onboarding');
    },
  });

  const activePasswordRequirement = getActivePasswordRequirement(values.password);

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
        <Text style={styles.title}>Create Account</Text>
        <Text style={styles.subtitle}>Join House Rental to search, inspect, or list verified homes</Text>
      </View>

      {submitError && (
        <View style={styles.errorBanner} accessibilityRole="alert">
          <Icon name="alert-circle" size={20} color={colors.error} />
          <Text style={styles.errorBannerText}>{submitError}</Text>
        </View>
      )}

      {/* Role Selector */}
      <Text style={styles.roleLabel}>I am joining as a:</Text>
      <View style={styles.rolePicker} accessibilityRole="radiogroup">
        {(['TENANT', 'LANDLORD', 'AGENT'] as const).map((r) => {
          const isSelected = values.role === r;
          const displayLabel = r === 'TENANT' ? 'Tenant' : r === 'LANDLORD' ? 'Landlord' : 'Agent';
          return (
            <TouchableOpacity
              key={r}
              style={[styles.roleOption, isSelected && styles.roleOptionSelected]}
              onPress={() => setValue('role', r)}
              accessibilityRole="radio"
              accessibilityState={{ selected: isSelected }}
              accessibilityLabel={`Select ${displayLabel} role`}
              disabled={isSubmitting}
            >
              <Text style={[styles.roleOptionText, isSelected && styles.roleOptionTextSelected]}>
                {displayLabel}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
      {errors.role && <Text style={styles.fieldErrorText}>{errors.role}</Text>}

      <View style={styles.form}>
        <Input
          label="Full Name"
          placeholder="e.g. Chukwuma Adebayo"
          value={values.name}
          onChangeText={(val) => setValue('name', val)}
          onKeyPress={(e) => {
            const key = e.nativeEvent.key;
            if (key.length === 1 && !NAME_LETTERS_ONLY_REGEX.test(key)) {
              setErrors((prev) => ({ ...prev, name: NAME_LETTERS_ONLY_ERROR }));
            }
          }}
          onBlur={() => handleBlur('name')}
          autoCapitalize="words"
          error={errors.name}
          isSuccess={successFields.name}
          editable={!isSubmitting}
        />

        <Input
          label="Email Address"
          placeholder="name@example.com"
          value={values.email}
          onChangeText={(val) => setValue('email', val.toLowerCase())}
          onBlur={() => handleBlur('email')}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          error={errors.email}
          isSuccess={successFields.email}
          editable={!isSubmitting}
        />

        <Input
          label="Phone Number (Optional)"
          placeholder="e.g. 08012345678 or +234..."
          value={values.phone || ''}
          onChangeText={(val) => setValue('phone', val)}
          keyboardType="phone-pad"
          error={errors.phone}
          editable={!isSubmitting}
        />

        <Input
          label="Password"
          placeholder="Min 8 chars, uppercase, lowercase, number, symbol"
          value={values.password}
          onChangeText={(val) => setValue('password', val)}
          onBlur={() => handleBlur('password')}
          isPassword
          error={errors.password}
          isSuccess={successFields.password}
          editable={!isSubmitting}
        />

        {activePasswordRequirement && (
          <View style={styles.passwordRequirementsCard}>
            <View
              style={styles.requirementRow}
              accessibilityLabel={activePasswordRequirement.label}
            >
              <View style={styles.requirementDot} />
              <Text style={styles.requirementText}>{activePasswordRequirement.label}</Text>
            </View>
          </View>
        )}

        <Input
          label="Confirm Password"
          placeholder="Re-enter your password"
          value={values.confirmPassword}
          onChangeText={(val) => setValue('confirmPassword', val)}
          onBlur={() => handleBlur('confirmPassword')}
          isPassword
          error={errors.confirmPassword}
          isSuccess={successFields.confirmPassword}
          editable={!isSubmitting}
        />

        <Button
          title="Create Account"
          onPress={handleSubmit}
          isLoading={isSubmitting}
          disabled={isSubmitting || !isFormFilled}
          variant="primary"
          size="lg"
          style={styles.submitButton}
        />
      </View>

      <View style={styles.footer}>
        <Text style={styles.footerText}>Already have an account?</Text>
        <TouchableOpacity
          onPress={() => router.push('/(auth)/login')}
          accessibilityRole="button"
          accessibilityLabel="Sign into existing account"
        >
          <Text style={styles.footerLink}>Sign In</Text>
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
  roleLabel: {
    ...typography.caption,
    color: colors.textMuted,
    marginBottom: spacing.sm,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  rolePicker: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceMuted,
    padding: spacing.xs,
    borderRadius: radius.md,
    marginBottom: spacing.md,
    gap: spacing.xs,
  },
  roleOption: {
    flex: 1,
    paddingVertical: spacing.sm,
    alignItems: 'center',
    borderRadius: radius.sm,
  },
  roleOptionSelected: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  roleOptionText: {
    ...typography.body,
    color: colors.textMuted,
    fontWeight: '500',
  },
  roleOptionTextSelected: {
    color: colors.primary,
    fontWeight: '700',
  },
  fieldErrorText: {
    ...typography.caption,
    color: colors.error,
    marginBottom: spacing.md,
    marginTop: -spacing.xs,
  },
  form: {
    flex: 1,
  },
  passwordRequirementsCard: {
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginTop: -spacing.xs,
    marginBottom: spacing.md,
    gap: spacing.xs,
  },
  requirementRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  requirementDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 1.5,
    borderColor: colors.textMuted,
    marginHorizontal: 1,
  },
  requirementText: {
    ...typography.caption,
    color: colors.textMuted,
    flex: 1,
  },
  submitButton: {
    marginTop: spacing.md,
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
});
