import React, { useState, useEffect } from 'react';
import {
  View,
  TextInput,
  Text,
  StyleSheet,
  ViewStyle,
  TextStyle,
  TextInputProps,
  TouchableOpacity,
} from 'react-native';
import { ThemeColors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { radius } from '../../theme/radius';
import { spacing } from '../../theme/spacing';
import { useTheme, useThemedStyles } from '../../context/ThemeContext';
import { Icon } from './Icon';

export interface InputProps extends TextInputProps {
  label?: string;
  helperText?: string;
  error?: string;
  isSuccess?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  isPassword?: boolean;
  containerStyle?: ViewStyle;
  inputStyle?: TextStyle;
}

export const Input: React.FC<InputProps> = ({
  label,
  helperText,
  error,
  isSuccess = false,
  leftIcon,
  rightIcon,
  isPassword = false,
  containerStyle,
  inputStyle,
  value,
  defaultValue,
  onChangeText,
  onFocus,
  onBlur,
  ...rest
}) => {
  const { colors, isDark } = useTheme();
  const styles = useThemedStyles(createStyles);
  const [isFocused, setIsFocused] = useState(false);
  const [showPassword, setShowPassword] = useState(!isPassword);
  const [hasInternalText, setHasInternalText] = useState(
    typeof defaultValue === 'string' && defaultValue.length > 0
  );

  const hasPasswordText = typeof value === 'string' ? value.length > 0 : hasInternalText;
  const showPasswordToggle = isPassword && hasPasswordText;

  useEffect(() => {
    if (isPassword && !hasPasswordText) {
      setShowPassword(false);
    }
  }, [isPassword, hasPasswordText]);

  const hasError = Boolean(error);
  const hasSuccess = !hasError && isSuccess;

  const getBorderColor = (): string => {
    if (hasError) return colors.error;
    if (isFocused) return colors.borderFocus;
    if (hasSuccess) return colors.success;
    return colors.border;
  };

  const getBackgroundColor = (): string => {
    if (hasSuccess) return colors.successSurface;
    return colors.surface;
  };

  return (
    <View style={[styles.wrapper, containerStyle]}>
      {label && <Text style={styles.label}>{label}</Text>}

      <View
        style={[
          styles.inputContainer,
          {
            backgroundColor: getBackgroundColor(),
            borderColor: getBorderColor(),
            borderWidth: isFocused || hasError ? 1.5 : 1,
          },
        ]}
      >
        {leftIcon && <View style={styles.leftIcon}>{leftIcon}</View>}

        <TextInput
          style={[styles.input, inputStyle]}
          value={value}
          defaultValue={defaultValue}
          placeholderTextColor={colors.textMuted}
          selectionColor={colors.primary}
          keyboardAppearance={isDark ? 'dark' : 'light'}
          secureTextEntry={isPassword && !showPassword}
          onChangeText={(text) => {
            if (isPassword) {
              setHasInternalText(text.length > 0);
            }
            onChangeText?.(text);
          }}
          onFocus={(e) => {
            setIsFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setIsFocused(false);
            if (typeof value === 'string' && onChangeText) {
              const trimmedEnd = value.trimEnd();
              if (trimmedEnd !== value) {
                onChangeText(trimmedEnd);
              }
            }
            onBlur?.(e);
          }}
          {...rest}
        />

        {showPasswordToggle ? (
          <TouchableOpacity
            style={styles.rightAction}
            onPress={() => setShowPassword((prev) => !prev)}
            accessibilityRole="button"
            accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
            activeOpacity={0.7}
          >
            <Icon
              name={showPassword ? 'eye-off' : 'eye'}
              size={20}
              color={colors.textMuted}
            />
          </TouchableOpacity>
        ) : !isPassword && rightIcon ? (
          <View style={styles.rightAction}>{rightIcon}</View>
        ) : null}
      </View>

      {hasError ? (
        <Text style={styles.errorText}>{error}</Text>
      ) : helperText ? (
        <Text style={styles.helperText}>{helperText}</Text>
      ) : null}
    </View>
  );
};

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    wrapper: {
      width: '100%',
      marginBottom: spacing.md,
    },
    label: {
      ...typography.label,
      color: colors.textPrimary,
      marginBottom: spacing.xs,
    },
    inputContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surface,
      borderRadius: radius.input,
      minHeight: 50, // 48px+ touch target
      paddingHorizontal: spacing.md,
    },
    input: {
      flex: 1,
      ...typography.body,
      color: colors.textPrimary,
      paddingVertical: spacing.md,
    },
    leftIcon: {
      marginRight: spacing.sm,
    },
    rightAction: {
      marginLeft: spacing.sm,
      padding: spacing.xs,
    },
    helperText: {
      ...typography.caption,
      color: colors.textMuted,
      marginTop: spacing.xs,
    },
    errorText: {
      ...typography.caption,
      color: colors.error,
      marginTop: spacing.xs,
    },
  });
