import React, { useState, useEffect, useCallback } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Pressable,
  ActivityIndicator,
} from 'react-native';
import { Icon } from '../ui/Icon';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { ThemeColors } from '../../theme/colors';
import { ThemeShadows } from '../../theme/shadows';
import { typography } from '../../theme/typography';
import { spacing } from '../../theme/spacing';
import { radius } from '../../theme/radius';
import { useTheme, useThemedStyles } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import {
  paymentService,
  MySubscriptionResponse,
  PaymentLogEntry,
} from '../../services/api/paymentService';
import {
  FREE_TIER_PLAN,
  formatActivePlanLabel,
} from '../../constants/subscriptionPlans';
import { formatNaira } from '../../utils/currency';

export interface BillingModalProps {
  visible: boolean;
  onClose: () => void;
  onOpenPlanModal: () => void;
  onOpenCheckout: (cycle: 'monthly' | 'yearly') => void;
}

/**
 * Pure dashboard pop-up modal for managing subscriptions, downgrades/upgrades,
 * immediate subscription cancellation with optional instant feedback input,
 * and viewing verified PaymentLog audit records.
 */
export const BillingModal: React.FC<BillingModalProps> = ({
  visible,
  onClose,
  onOpenPlanModal,
  onOpenCheckout,
}) => {
  const { user, refreshProfile, showPaymentSuccessAlert } = useAuth();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);

  const [isLoading, setIsLoading] = useState(false);
  const [isMutating, setIsMutating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [subscriptionData, setSubscriptionData] = useState<MySubscriptionResponse | null>(null);
  const [paymentLogs, setPaymentLogs] = useState<PaymentLogEntry[]>([]);
  const [cancellationReason, setCancellationReason] = useState('');

  const loadBillingDetails = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const [subRes, logsRes] = await Promise.all([
        paymentService.getMySubscription(),
        paymentService.getMyPaymentLogs(),
      ]);
      if (subRes.success && subRes.data) {
        setSubscriptionData(subRes.data);
      } else if (subRes.error?.message) {
        setErrorMsg(subRes.error.message);
      }
      if (logsRes.success && logsRes.data) {
        setPaymentLogs(logsRes.data);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load billing information.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (visible) {
      setActionMsg(null);
      void loadBillingDetails();
    }
  }, [visible, loadBillingDetails]);

  const effectivePlanTier = subscriptionData?.planTier ?? user?.planTier ?? 'FREE';
  const effectiveCycle =
    subscriptionData?.activeBillingCycle ?? user?.activeBillingCycle ?? null;
  const subscription = subscriptionData?.subscription ?? null;
  const activeLabel = formatActivePlanLabel(effectivePlanTier, effectiveCycle);
  const hasActivePaidPlan = effectivePlanTier === 'PRO' && subscription?.status === 'ACTIVE';

  const handleCancelSubscription = async () => {
    setErrorMsg(null);
    setActionMsg(null);
    setIsMutating(true);
    try {
      const trimmedReason = cancellationReason.trim();
      const res = await paymentService.cancelSubscription({
        ...(trimmedReason ? { reason: trimmedReason } : {}),
      });
      if (!res.success || !res.data) {
        setErrorMsg(res.error?.message || 'Unable to cancel your subscription right now.');
        return;
      }

      setCancellationReason('');
      setActionMsg(
        trimmedReason
          ? `Subscription cancelled. Recorded feedback: "${trimmedReason}"`
          : 'Your subscription has been cancelled cleanly.'
      );
      await Promise.all([refreshProfile(), loadBillingDetails()]);
      showPaymentSuccessAlert('Your subscription has been cancelled and moved to Free Tier.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Cancellation failed.');
    } finally {
      setIsMutating(false);
    }
  };

  const handleDowngradeToMonthly = async () => {
    setErrorMsg(null);
    setActionMsg(null);
    setIsMutating(true);
    try {
      const res = await paymentService.changeSubscriptionPlan({ targetPlan: 'monthly' });
      if (!res.success || !res.data) {
        setErrorMsg(res.error?.message || 'Unable to downgrade plan right now.');
        return;
      }
      setActionMsg(res.data.message);
      await Promise.all([refreshProfile(), loadBillingDetails()]);
      showPaymentSuccessAlert('Payment successful! Your plan has been updated to Pro Monthly.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Plan downgrade failed.');
    } finally {
      setIsMutating(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />

        <View style={styles.sheet} accessibilityViewIsModal>
          <View style={styles.topRow}>
            <View style={styles.titleGroup}>
              <Text style={styles.title}>Billing & Subscription</Text>
              <Text style={styles.subtitle}>Manage your plan, renewals, and payment logs</Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={styles.closeButton}
              accessibilityRole="button"
              accessibilityLabel="Close billing modal"
            >
              <Icon name="x" size={18} color={colors.textPrimary} />
            </TouchableOpacity>
          </View>

          {errorMsg ? (
            <View style={styles.errorBanner} accessibilityRole="alert">
              <Icon name="alert-circle" size={18} color={colors.error} />
              <Text style={styles.errorBannerText}>{errorMsg}</Text>
            </View>
          ) : null}

          {actionMsg ? (
            <View style={styles.neutralFeedbackBanner} accessibilityRole="status">
              <Icon name="check-circle" size={18} color={colors.textPrimary} />
              <Text style={styles.neutralFeedbackText}>{actionMsg}</Text>
            </View>
          ) : null}

          {isLoading && !subscriptionData ? (
            <View style={styles.loadingBox}>
              <ActivityIndicator size="small" color={colors.primary} />
              <Text style={styles.loadingText}>Loading billing details...</Text>
            </View>
          ) : (
            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.scrollContent}
            >
              {/* Current Plan Summary */}
              <View style={styles.sectionCard}>
                <View style={styles.cardHeaderRow}>
                  <Text style={styles.cardHeading}>Current Subscription</Text>
                  <View
                    style={[
                      styles.statusBadge,
                      hasActivePaidPlan ? styles.statusActive : styles.statusNeutral,
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusBadgeText,
                        hasActivePaidPlan ? styles.statusActiveText : styles.statusNeutralText,
                      ]}
                    >
                      {subscription?.status || (effectivePlanTier === 'PRO' ? 'ACTIVE' : 'FREE')}
                    </Text>
                  </View>
                </View>

                <Text style={styles.activePlanName}>{activeLabel}</Text>

                <View style={styles.metaGrid}>
                  <View style={styles.metaRow}>
                    <Text style={styles.metaLabel}>Amount</Text>
                    <Text style={styles.metaValue}>
                      {hasActivePaidPlan && subscription
                        ? `${formatNaira(subscription.amount)} (${subscription.billingCycle})`
                        : FREE_TIER_PLAN.formattedPrice}
                    </Text>
                  </View>
                  {subscription ? (
                    <View style={styles.metaRow}>
                      <Text style={styles.metaLabel}>
                        {subscription.status === 'CANCELLED' ? 'Cancelled On' : 'Current Period Ends'}
                      </Text>
                      <Text style={styles.metaValue}>
                        {subscription.status === 'CANCELLED' && subscription.cancelledAt
                          ? new Date(subscription.cancelledAt).toLocaleDateString()
                          : new Date(subscription.currentPeriodEnd).toLocaleDateString()}
                      </Text>
                    </View>
                  ) : null}
                  {subscription?.cancellationReason ? (
                    <View style={styles.cancellationNoteBox}>
                      <Text style={styles.cancellationNoteLabel}>Cancellation Feedback:</Text>
                      <Text style={styles.cancellationNoteValue}>
                        {subscription.cancellationReason}
                      </Text>
                    </View>
                  ) : null}
                </View>

                <View style={styles.manageActions}>
                  <Button
                    title={hasActivePaidPlan ? 'Upgrade / Change Plan' : 'Upgrade Plan'}
                    onPress={() => {
                      onClose();
                      onOpenPlanModal();
                    }}
                    variant="primary"
                    size="md"
                    disabled={isMutating}
                  />

                  {hasActivePaidPlan && effectiveCycle === 'yearly' ? (
                    <Button
                      title="Downgrade to Monthly (₦4,500/mo)"
                      onPress={() => void handleDowngradeToMonthly()}
                      isLoading={isMutating}
                      disabled={isMutating}
                      variant="outline"
                      size="sm"
                    />
                  ) : null}

                  {effectivePlanTier === 'FREE' ? (
                    <Button
                      title="Go to Flutterwave Checkout"
                      onPress={() => {
                        onClose();
                        onOpenCheckout('yearly');
                      }}
                      variant="outline"
                      size="sm"
                      disabled={isMutating}
                    />
                  ) : null}
                </View>
              </View>

              {/* Subscription Cancellation Panel (Instant Optional Input Field Right on Modal) */}
              {hasActivePaidPlan ? (
                <View style={styles.sectionCard}>
                  <Text style={styles.cardHeading}>Cancel Subscription</Text>
                  <Text style={styles.helperText}>
                    Cancelling immediately moves your account back to the Free Tier and stops automatic renewals.
                  </Text>

                  <Input
                    label="Reason for cancelling (Optional)"
                    placeholder="Optional feedback on why you are cancelling..."
                    value={cancellationReason}
                    onChangeText={setCancellationReason}
                    multiline
                    editable={!isMutating}
                  />

                  <Button
                    title="Cancel Subscription"
                    onPress={() => void handleCancelSubscription()}
                    isLoading={isMutating}
                    disabled={isMutating}
                    variant="outline"
                    size="md"
                    accessibilityLabel="Cancel subscription"
                  />
                </View>
              ) : null}

              {/* Payment Logs Audit Trail */}
              <View style={styles.sectionCard}>
                <Text style={styles.cardHeading}>Payment Logs</Text>
                {paymentLogs.length === 0 ? (
                  <Text style={styles.helperText}>
                    No payment log transactions recorded yet for your account.
                  </Text>
                ) : (
                  <View style={styles.logsList}>
                    {paymentLogs.slice(0, 8).map((log) => (
                      <View key={log.id} style={styles.logItem}>
                        <View style={styles.logTopRow}>
                          <Text style={styles.logStage}>{log.eventStage}</Text>
                          <View
                            style={[
                              styles.verifiedPill,
                              log.isVerified ? styles.verifiedTrue : styles.verifiedFalse,
                            ]}
                          >
                            <Text
                              style={[
                                styles.verifiedText,
                                log.isVerified
                                  ? styles.verifiedTrueText
                                  : styles.verifiedFalseText,
                              ]}
                            >
                              {log.isVerified ? 'Verified' : log.source}
                            </Text>
                          </View>
                        </View>
                        {log.reference ? (
                          <Text style={styles.logMeta} numberOfLines={1}>
                            Ref: {log.reference}
                          </Text>
                        ) : null}
                        <Text style={styles.logMeta}>
                          {log.verifiedAmount !== null
                            ? `${formatNaira(log.verifiedAmount)} • `
                            : ''}
                          {new Date(log.createdAt).toLocaleString()}
                        </Text>
                        {log.failureReason ? (
                          <Text style={styles.logFailure}>{log.failureReason}</Text>
                        ) : null}
                      </View>
                    ))}
                  </View>
                )}
              </View>
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
  );
};

const createStyles = (colors: ThemeColors, shadows: ThemeShadows) =>
  StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: colors.backdrop,
      justifyContent: 'center',
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing['2xl'],
    },
    sheet: {
      maxHeight: '90%',
      backgroundColor: colors.surface,
      borderRadius: radius.xl,
      borderWidth: 1,
      borderColor: colors.border,
      padding: spacing.xl,
      gap: spacing.md,
      ...shadows.modal,
    },
    topRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    titleGroup: {
      flex: 1,
    },
    title: {
      ...typography.h2,
      color: colors.textPrimary,
    },
    subtitle: {
      ...typography.caption,
      color: colors.textMuted,
      marginTop: 2,
    },
    closeButton: {
      width: 34,
      height: 34,
      borderRadius: radius.pill,
      backgroundColor: colors.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    loadingBox: {
      paddingVertical: spacing['2xl'],
      alignItems: 'center',
      gap: spacing.sm,
    },
    loadingText: {
      ...typography.caption,
      color: colors.textMuted,
    },
    scrollContent: {
      gap: spacing.md,
      paddingBottom: spacing.sm,
    },
    sectionCard: {
      backgroundColor: colors.background,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      padding: spacing.md,
      gap: spacing.sm,
    },
    cardHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    cardHeading: {
      ...typography.label,
      color: colors.textPrimary,
      textTransform: 'uppercase',
      letterSpacing: 0.4,
    },
    statusBadge: {
      borderRadius: radius.pill,
      paddingHorizontal: spacing.sm,
      paddingVertical: 3,
      borderWidth: 1,
    },
    statusActive: {
      backgroundColor: colors.primarySurface,
      borderColor: colors.primary,
    },
    statusNeutral: {
      backgroundColor: colors.surfaceMuted,
      borderColor: colors.border,
    },
    statusBadgeText: {
      ...typography.caption,
      fontSize: 11,
      fontWeight: '700',
    },
    statusActiveText: {
      color: colors.primary,
    },
    statusNeutralText: {
      color: colors.textMuted,
    },
    activePlanName: {
      ...typography.h3,
      color: colors.textPrimary,
    },
    metaGrid: {
      gap: spacing.xs,
    },
    metaRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: spacing.sm,
    },
    metaLabel: {
      ...typography.caption,
      color: colors.textMuted,
    },
    metaValue: {
      ...typography.caption,
      color: colors.textPrimary,
      fontWeight: '600',
    },
    cancellationNoteBox: {
      marginTop: spacing.xs,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.sm,
      padding: spacing.sm,
    },
    cancellationNoteLabel: {
      ...typography.caption,
      color: colors.textMuted,
      fontWeight: '600',
    },
    cancellationNoteValue: {
      ...typography.caption,
      color: colors.textPrimary,
      marginTop: 2,
    },
    manageActions: {
      gap: spacing.sm,
      marginTop: spacing.xs,
    },
    helperText: {
      ...typography.caption,
      color: colors.textMuted,
      lineHeight: 18,
    },
    errorBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.errorSurface,
      borderWidth: 1,
      borderColor: colors.error,
      borderRadius: radius.sm,
      padding: spacing.sm,
      gap: spacing.xs,
    },
    errorBannerText: {
      ...typography.caption,
      color: colors.error,
      flex: 1,
    },
    neutralFeedbackBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.sm,
      padding: spacing.sm,
      gap: spacing.xs,
    },
    neutralFeedbackText: {
      ...typography.caption,
      color: colors.textPrimary,
      flex: 1,
    },
    logsList: {
      gap: spacing.sm,
    },
    logItem: {
      backgroundColor: colors.surface,
      borderRadius: radius.sm,
      borderWidth: 1,
      borderColor: colors.border,
      padding: spacing.sm,
      gap: 3,
    },
    logTopRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: spacing.xs,
    },
    logStage: {
      ...typography.caption,
      color: colors.textPrimary,
      fontWeight: '700',
    },
    verifiedPill: {
      paddingHorizontal: spacing.xs + 2,
      paddingVertical: 2,
      borderRadius: radius.pill,
    },
    verifiedTrue: {
      backgroundColor: colors.primarySurface,
    },
    verifiedFalse: {
      backgroundColor: colors.surfaceMuted,
    },
    verifiedText: {
      ...typography.caption,
      fontSize: 10,
      fontWeight: '600',
    },
    verifiedTrueText: {
      color: colors.primary,
    },
    verifiedFalseText: {
      color: colors.textMuted,
    },
    logMeta: {
      ...typography.caption,
      color: colors.textMuted,
    },
    logFailure: {
      ...typography.caption,
      color: colors.error,
    },
  });
