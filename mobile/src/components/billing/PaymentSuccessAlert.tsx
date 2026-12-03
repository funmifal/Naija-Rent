import React, { useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Icon } from '../ui/Icon';
import { ThemeColors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { spacing } from '../../theme/spacing';
import { radius } from '../../theme/radius';
import { useTheme, useThemedStyles } from '../../context/ThemeContext';
import { PAYMENT_SUCCESS_ALERT_DURATION_MS } from '../../constants/subscriptionPlans';

export interface PaymentSuccessAlertProps {
  visible: boolean;
  title?: string;
  message: string;
  durationMs?: number;
  onDismiss: () => void;
}

/**
 * Neutral payment-confirmation alert banner using surface background and a very subtle stroke.
 * Automatically dismisses after 5 seconds (5000ms).
 */
export const PaymentSuccessAlert: React.FC<PaymentSuccessAlertProps> = ({
  visible,
  title = 'Payment Successful',
  message,
  durationMs = PAYMENT_SUCCESS_ALERT_DURATION_MS,
  onDismiss,
}) => {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);

  useEffect(() => {
    if (!visible) return;
    const timer = setTimeout(() => {
      onDismiss();
    }, durationMs);
    return () => clearTimeout(timer);
  }, [visible, durationMs, onDismiss]);

  if (!visible) return null;

  return (
    <View style={styles.container} accessibilityRole="alert">
      <View style={styles.iconWrapper}>
        <Icon name="check-circle" size={18} color={colors.textPrimary} />
      </View>
      <View style={styles.textGroup}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.message}>{message}</Text>
      </View>
      <TouchableOpacity
        onPress={onDismiss}
        style={styles.closeButton}
        accessibilityRole="button"
        accessibilityLabel="Dismiss payment alert"
      >
        <Icon name="x" size={15} color={colors.textMuted} />
      </TouchableOpacity>
    </View>
  );
};

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.md,
      padding: spacing.md,
      gap: spacing.sm,
    },
    iconWrapper: {
      width: 28,
      height: 28,
      borderRadius: radius.pill,
      backgroundColor: colors.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    textGroup: {
      flex: 1,
      gap: 2,
    },
    title: {
      ...typography.bodySemiBold,
      color: colors.textPrimary,
    },
    message: {
      ...typography.caption,
      color: colors.textMuted,
      lineHeight: 18,
    },
    closeButton: {
      padding: 4,
    },
  });
