import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Linking from 'expo-linking';
import { ThemeColors } from '../../src/theme/colors';
import { ThemeShadows } from '../../src/theme/shadows';
import { typography } from '../../src/theme/typography';
import { spacing } from '../../src/theme/spacing';
import { radius } from '../../src/theme/radius';
import { useTheme, useThemedStyles } from '../../src/context/ThemeContext';
import { useAuth } from '../../src/context/AuthContext';
import { ENV } from '../../src/config/env';
import { Icon } from '../../src/components/ui/Icon';
import { Button } from '../../src/components/ui/Button';
import { PaymentSuccessAlert } from '../../src/components/billing/PaymentSuccessAlert';
import {
  FREE_TIER_PLAN,
  PRO_UPGRADE_BENEFITS,
  SUBSCRIPTION_CURRENCY,
  SUBSCRIPTION_PLANS,
  SubscriptionBillingCycle,
  formatActivePlanLabel,
  parseSubscriptionBillingCycle,
} from '../../src/constants/subscriptionPlans';
import {
  paymentService,
  VerifySubscriptionResponse,
} from '../../src/services/api/paymentService';
import { formatNaira } from '../../src/utils/currency';
import { safeBack } from '../../src/utils/navigation';

function cleanRefParam(raw?: string): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const cleaned = raw.split('?')[0].split('&')[0].trim();
  return cleaned.length > 0 ? cleaned : null;
}

export default function SubscriptionCheckoutModal() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    billingCycle?: string;
    reference?: string;
    tx_ref?: string;
    transaction_id?: string;
    status?: string;
  }>();
  const { user, refreshProfile, showPaymentSuccessAlert } = useAuth();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);

  const [selectedCycle, setSelectedCycle] = useState<SubscriptionBillingCycle>(() =>
    parseSubscriptionBillingCycle(params.billingCycle)
  );
  const [isInitializing, setIsInitializing] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [isSwitchingPlan, setIsSwitchingPlan] = useState(false);
  const [pendingReference, setPendingReference] = useState<string | null>(
    cleanRefParam(params.reference || params.tx_ref)
  );
  const [checkoutUrl, setCheckoutUrl] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [localSuccessAlert, setLocalSuccessAlert] = useState<string | null>(null);
  const [verifiedReceipt, setVerifiedReceipt] = useState<VerifySubscriptionResponse | null>(null);

  const selectedPlan = SUBSCRIPTION_PLANS[selectedCycle];
  const currentPlanLabel = formatActivePlanLabel(user?.planTier, user?.activeBillingCycle);
  const isAlreadyCurrentCycle =
    user?.planTier === 'PRO' && user?.activeBillingCycle === selectedCycle;
  const isSwitchFromActivePro =
    user?.planTier === 'PRO' && Boolean(user?.activeBillingCycle) && !isAlreadyCurrentCycle;
  const isDowngradeCycle =
    user?.planTier === 'PRO' &&
    user?.activeBillingCycle === 'yearly' &&
    selectedCycle === 'monthly';

  const hasConfiguredPublicKey =
    Boolean(ENV.FLUTTERWAVE_PUBLIC_KEY) &&
    !ENV.FLUTTERWAVE_PUBLIC_KEY.includes('xxxxxxxx');

  const navigateBackToDashboard = useCallback(() => {
    if (router.canGoBack()) {
      safeBack(router, '/');
      return;
    }
    if (user?.role === 'LANDLORD' || user?.role === 'AGENT') {
      router.replace('/(landlord)/(tabs)');
    } else if (user?.role === 'ADMIN') {
      router.replace('/(admin)');
    } else {
      router.replace('/(tenant)/(tabs)');
    }
  }, [router, user?.role]);

  const verifyPaymentReference = useCallback(
    async (rawReference: string, transactionId?: string) => {
      const cleanRef = cleanRefParam(rawReference);
      if (!cleanRef) return;

      setErrorMsg(null);
      setInfoMsg(null);
      setIsVerifying(true);
      try {
        const res = await paymentService.verifySubscriptionPayment(cleanRef, transactionId);
        if (!res.success || !res.data || !res.data.verified) {
          setErrorMsg(
            res.error?.message ||
              'Payment could not be verified yet. If you completed checkout, wait a moment and tap Verify Payment.'
          );
          return;
        }

        setVerifiedReceipt(res.data);
        const successText = `Your ${selectedPlan.name} subscription is now active.`;
        setLocalSuccessAlert(successText);
        showPaymentSuccessAlert(successText);
        await refreshProfile().catch(() => null);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to verify payment right now.');
      } finally {
        setIsVerifying(false);
      }
    },
    [refreshProfile, selectedPlan.name, showPaymentSuccessAlert]
  );

  // Handle redirect URL callbacks returning from Flutterwave hosted checkout
  useEffect(() => {
    const subscription = Linking.addEventListener('url', ({ url }) => {
      const parsed = Linking.parse(url);
      const q = (parsed.queryParams || {}) as Record<string, string | undefined>;
      const callbackRef = cleanRefParam(q.tx_ref || q.reference) || pendingReference;
      const callbackTxId = q.transaction_id;
      const callbackStatus = (q.status || '').toLowerCase();

      if (callbackStatus === 'cancelled') {
        setErrorMsg('Checkout was cancelled before payment completed. No charges were made.');
        return;
      }

      if (callbackRef) {
        setPendingReference(callbackRef);
        void verifyPaymentReference(callbackRef, callbackTxId);
      }
    });

    return () => {
      subscription.remove();
    };
  }, [pendingReference, verifyPaymentReference]);

  // Also handle initial launch params when returning via deep link
  useEffect(() => {
    const incomingRef = cleanRefParam(params.tx_ref || params.reference);
    if (incomingRef && !verifiedReceipt && !isVerifying) {
      if ((params.status || '').toLowerCase() === 'cancelled') {
        setErrorMsg('Checkout was cancelled before completion.');
        return;
      }
      setPendingReference(incomingRef);
      void verifyPaymentReference(incomingRef, params.transaction_id);
    }
  }, [params.reference, params.tx_ref, params.transaction_id, params.status, verifiedReceipt, isVerifying, verifyPaymentReference]);

  const handlePayWithFlutterwave = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setIsInitializing(true);

    try {
      const redirectUrl = Linking.createURL('/modals/subscription-checkout').split('?')[0];
      const res = await paymentService.initializeSubscription({
        billingCycle: selectedCycle,
        redirectUrl,
      });

      if (!res.success || !res.data) {
        setErrorMsg(
          res.error?.message ||
            'Unable to start Flutterwave checkout right now. Please try again.'
        );
        return;
      }

      setPendingReference(res.data.reference);
      setCheckoutUrl(res.data.checkoutUrl);
      setInfoMsg(
        'Flutterwave checkout opened. After completing payment, return here or tap Verify Completed Payment.'
      );

      await Linking.openURL(res.data.checkoutUrl);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Could not open Flutterwave checkout browser.'
      );
    } finally {
      setIsInitializing(false);
    }
  };

  const handleSwitchOrDowngradePlan = async (targetPlan: 'free' | 'monthly' | 'yearly') => {
    setErrorMsg(null);
    setInfoMsg(null);
    setIsSwitchingPlan(true);

    try {
      const res = await paymentService.changeSubscriptionPlan({ targetPlan });
      if (!res.success || !res.data) {
        setErrorMsg(res.error?.message || 'Unable to update subscription plan right now.');
        return;
      }

      await refreshProfile().catch(() => null);
      showPaymentSuccessAlert(res.data.message);
      navigateBackToDashboard();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Plan change failed.');
    } finally {
      setIsSwitchingPlan(false);
    }
  };

  if (verifiedReceipt) {
    const receiptPayment = verifiedReceipt.payment;
    const receiptSub = verifiedReceipt.subscription;
    return (
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <View style={styles.header}>
          <View style={styles.headerTitleGroup}>
            <Text style={styles.headerTitle}>Subscription Receipt</Text>
            <Text style={styles.headerSubtitle}>Verified via PaymentLog Audit</Text>
          </View>
          <View style={styles.currencyBadge}>
            <Text style={styles.currencyBadgeText}>{receiptPayment.currency}</Text>
          </View>
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent}>
          <PaymentSuccessAlert
            visible={Boolean(localSuccessAlert)}
            message={localSuccessAlert || ''}
            onDismiss={() => setLocalSuccessAlert(null)}
          />

          <View style={styles.receiptCard}>
            <View style={styles.successIconCircle}>
              <Icon name="check-circle" size={34} color={colors.success} />
            </View>
            <Text style={styles.receiptTitle}>House Rental Pro Activated</Text>
            <Text style={styles.receiptSubtitle}>
              Your payment was verified directly with Flutterwave and logged in our trusted PaymentLog ledger.
            </Text>

            <View style={styles.receiptDetails}>
              <View style={styles.lineItem}>
                <Text style={styles.lineLabel}>Amount Paid</Text>
                <Text style={styles.lineValue}>{formatNaira(receiptPayment.amount)}</Text>
              </View>
              <View style={styles.lineItem}>
                <Text style={styles.lineLabel}>Reference</Text>
                <Text style={styles.lineValue} numberOfLines={1}>
                  {receiptPayment.reference}
                </Text>
              </View>
              {receiptPayment.flutterwaveTransactionId ? (
                <View style={styles.lineItem}>
                  <Text style={styles.lineLabel}>Flutterwave Tx ID</Text>
                  <Text style={styles.lineValue}>{receiptPayment.flutterwaveTransactionId}</Text>
                </View>
              ) : null}
              {verifiedReceipt.trustedVerificationLogId ? (
                <View style={styles.lineItem}>
                  <Text style={styles.lineLabel}>Verification Log ID</Text>
                  <Text style={styles.lineValue} numberOfLines={1}>
                    {verifiedReceipt.trustedVerificationLogId}
                  </Text>
                </View>
              ) : null}
              {receiptSub ? (
                <View style={styles.lineItem}>
                  <Text style={styles.lineLabel}>Active Until</Text>
                  <Text style={styles.lineValue}>
                    {new Date(receiptSub.currentPeriodEnd).toLocaleDateString()}
                  </Text>
                </View>
              ) : null}
            </View>

            <Button
              title="Back to Dashboard"
              onPress={navigateBackToDashboard}
              variant="primary"
              size="lg"
            />
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      {/* Modal Header */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={navigateBackToDashboard}
          style={styles.backButton}
          accessibilityRole="button"
          accessibilityLabel="Close checkout"
        >
          <Icon name="chevron-left" size={20} color={colors.textPrimary} />
        </TouchableOpacity>
        <View style={styles.headerTitleGroup}>
          <Text style={styles.headerTitle}>Subscription Checkout</Text>
          <Text style={styles.headerSubtitle}>Current Plan: {currentPlanLabel}</Text>
        </View>
        <View style={styles.currencyBadge}>
          <Text style={styles.currencyBadgeText}>{SUBSCRIPTION_CURRENCY}</Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Billing Cycle Selector */}
        <Text style={styles.sectionTitle}>1. Billing Interval</Text>
        <View style={styles.cycleRow}>
          {(['yearly', 'monthly'] as const).map((cycleKey) => {
            const option = SUBSCRIPTION_PLANS[cycleKey];
            const isSelected = selectedCycle === cycleKey;
            const isCurrentOption =
              user?.planTier === 'PRO' && user?.activeBillingCycle === cycleKey;
            return (
              <TouchableOpacity
                key={cycleKey}
                style={[styles.cycleOption, isSelected && styles.cycleOptionSelected]}
                onPress={() => {
                  setSelectedCycle(cycleKey);
                  setErrorMsg(null);
                  setInfoMsg(null);
                }}
                disabled={isInitializing || isVerifying || isSwitchingPlan}
                accessibilityRole="radio"
                accessibilityState={{ selected: isSelected }}
                activeOpacity={0.85}
              >
                <View style={styles.cycleHeaderRow}>
                  <Text
                    style={[styles.cycleTitle, isSelected && styles.cycleTitleSelected]}
                  >
                    {cycleKey === 'yearly' ? 'Yearly' : 'Monthly'}
                  </Text>
                  {isCurrentOption ? (
                    <View style={styles.currentBadge}>
                      <Text style={styles.currentBadgeText}>Current</Text>
                    </View>
                  ) : option.savingsPercent > 0 ? (
                    <View style={styles.saveBadge}>
                      <Text style={styles.saveBadgeText}>Save {option.savingsPercent}%</Text>
                    </View>
                  ) : null}
                </View>
                <Text style={styles.cyclePrice}>{formatNaira(option.priceNgn)}</Text>
                <Text style={styles.cyclePeriod}>{option.periodLabel}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Itemized Invoice Breakdown */}
        <Text style={styles.sectionTitle}>2. Subscription Summary</Text>
        <View style={styles.card}>
          <View style={styles.lineItem}>
            <Text style={styles.lineLabel}>Current Plan</Text>
            <Text style={styles.lineValue}>{currentPlanLabel}</Text>
          </View>
          <View style={styles.lineItem}>
            <Text style={styles.lineLabel}>Selected Plan</Text>
            <Text style={styles.lineValue}>{selectedPlan.name}</Text>
          </View>
          <View style={styles.lineItem}>
            <Text style={styles.lineLabel}>Billed Account</Text>
            <Text style={styles.lineValue} numberOfLines={1}>
              {user?.email || 'Authenticated User'}
            </Text>
          </View>
          {selectedPlan.savingsAmountNgn > 0 ? (
            <>
              <View style={styles.lineItem}>
                <Text style={styles.lineLabel}>12-Month Monthly Rate</Text>
                <Text style={styles.lineValueMuted}>
                  {formatNaira(selectedPlan.annualComparisonPriceNgn)}
                </Text>
              </View>
              <View style={styles.lineItem}>
                <Text style={styles.lineLabel}>Annual Plan Discount</Text>
                <Text style={styles.discountValue}>
                  -{formatNaira(selectedPlan.savingsAmountNgn)}
                </Text>
              </View>
            </>
          ) : null}
          <View style={styles.totalDivider} />
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Plan Price</Text>
            <View style={styles.totalRight}>
              <Text style={styles.totalAmount}>{formatNaira(selectedPlan.priceNgn)}</Text>
              <Text style={styles.totalPeriod}>{selectedPlan.periodLabel}</Text>
            </View>
          </View>
        </View>

        {/* Included Benefits Recap */}
        <View style={styles.card}>
          <Text style={styles.recapHeading}>Included Pro Benefits</Text>
          {PRO_UPGRADE_BENEFITS.map((benefit) => (
            <View key={benefit.id} style={styles.recapRow}>
              <Icon name="check-circle" size={16} color={colors.success} />
              <Text style={styles.recapText}>{benefit.title}</Text>
            </View>
          ))}
        </View>

        {/* Flutterwave Checkout / Plan Change Actions */}
        <Text style={styles.sectionTitle}>3. Flutterwave Checkout Form</Text>
        <View style={styles.checkoutFormCard}>
          <View style={styles.flwHeader}>
            <View style={styles.flwIconBadge}>
              <Icon name="shield" size={20} color={colors.primary} />
            </View>
            <View style={styles.flwHeaderText}>
              <Text style={styles.flwTitle}>Flutterwave Standard Checkout</Text>
              <Text style={styles.flwSubtitle}>
                Debit Card • Bank Transfer • USSD (Verified server-side via PaymentLog)
              </Text>
            </View>
          </View>

          <View style={styles.methodsRow}>
            {['Debit Card', 'Bank Transfer', 'USSD'].map((method) => (
              <View key={method} style={styles.methodChip}>
                <Text style={styles.methodChipText}>{method}</Text>
              </View>
            ))}
          </View>

          {!hasConfiguredPublicKey ? (
            <View style={styles.configStatusBox}>
              <Icon name="info" size={16} color={colors.primary} />
              <Text style={styles.configStatusText}>
                Add your Flutterwave Sandbox/Live keys in backend/.env and EXPO_PUBLIC_FLUTTERWAVE_PUBLIC_KEY in mobile/.env to process live payments.
              </Text>
            </View>
          ) : null}

          {errorMsg ? (
            <View style={styles.errorBanner} accessibilityRole="alert">
              <Icon name="alert-circle" size={18} color={colors.error} />
              <Text style={styles.errorBannerText}>{errorMsg}</Text>
            </View>
          ) : null}

          {infoMsg ? (
            <View style={styles.noticeBanner} accessibilityRole="status">
              <Icon name="info" size={18} color={colors.info} />
              <Text style={styles.noticeBannerText}>{infoMsg}</Text>
            </View>
          ) : null}

          {isSwitchFromActivePro ? (
            <Button
              title={
                isDowngradeCycle
                  ? `Confirm Downgrade to Monthly — ${formatNaira(selectedPlan.priceNgn)}/mo`
                  : `Confirm Switch to Yearly — ${formatNaira(selectedPlan.priceNgn)}/yr`
              }
              onPress={() => void handleSwitchOrDowngradePlan(selectedCycle)}
              isLoading={isSwitchingPlan}
              disabled={isInitializing || isVerifying || isSwitchingPlan}
              variant="primary"
              size="lg"
            />
          ) : null}

          <Button
            title={
              isAlreadyCurrentCycle
                ? `Current Plan (${selectedPlan.name})`
                : isSwitchFromActivePro
                  ? `Or Pay via Flutterwave — ${formatNaira(selectedPlan.priceNgn)}`
                  : `Pay with Flutterwave — ${formatNaira(selectedPlan.priceNgn)}`
            }
            onPress={() => void handlePayWithFlutterwave()}
            isLoading={isInitializing}
            disabled={isAlreadyCurrentCycle || isInitializing || isVerifying || isSwitchingPlan}
            variant={isSwitchFromActivePro ? 'outline' : 'primary'}
            size="lg"
          />

          {user?.planTier === 'PRO' ? (
            <Button
              title={`Downgrade to ${FREE_TIER_PLAN.name}`}
              onPress={() => void handleSwitchOrDowngradePlan('free')}
              isLoading={isSwitchingPlan}
              disabled={isInitializing || isVerifying || isSwitchingPlan}
              variant="outline"
              size="md"
            />
          ) : null}

          {pendingReference ? (
            <>
              <Button
                title="Verify Completed Payment"
                onPress={() => void verifyPaymentReference(pendingReference)}
                isLoading={isVerifying}
                disabled={isInitializing || isVerifying || isSwitchingPlan}
                variant="outline"
                size="md"
              />
              {checkoutUrl ? (
                <TouchableOpacity
                  onPress={() => void Linking.openURL(checkoutUrl)}
                  style={styles.reopenLink}
                  accessibilityRole="button"
                >
                  <Text style={styles.reopenLinkText}>Re-open Flutterwave checkout page</Text>
                </TouchableOpacity>
              ) : null}
            </>
          ) : null}

          <View style={styles.trustRow}>
            <Icon name="lock" size={14} color={colors.textMuted} />
            <Text style={styles.trustText}>
              Secured by Flutterwave • 256-bit bank-grade encryption
            </Text>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeColors, shadows: ThemeShadows) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: colors.background,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.md,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      backgroundColor: colors.surface,
      gap: spacing.md,
    },
    backButton: {
      width: 38,
      height: 38,
      borderRadius: radius.pill,
      backgroundColor: colors.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    headerTitleGroup: {
      flex: 1,
    },
    headerTitle: {
      ...typography.h3,
      color: colors.textPrimary,
    },
    headerSubtitle: {
      ...typography.caption,
      color: colors.textMuted,
    },
    currencyBadge: {
      backgroundColor: colors.primarySurface,
      borderRadius: radius.sm,
      paddingHorizontal: spacing.sm,
      paddingVertical: 4,
    },
    currencyBadgeText: {
      ...typography.caption,
      color: colors.primary,
      fontWeight: '700',
    },
    scrollContent: {
      padding: spacing.lg,
      paddingBottom: spacing['4xl'],
      gap: spacing.md,
    },
    sectionTitle: {
      ...typography.label,
      color: colors.textPrimary,
      textTransform: 'uppercase',
      letterSpacing: 0.5,
      marginTop: spacing.xs,
    },
    cycleRow: {
      flexDirection: 'row',
      gap: spacing.sm,
    },
    cycleOption: {
      flex: 1,
      backgroundColor: colors.surface,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      padding: spacing.md,
      gap: 4,
    },
    cycleOptionSelected: {
      backgroundColor: colors.primarySurface,
      borderColor: colors.primary,
      borderWidth: 1.5,
    },
    cycleHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.xs,
    },
    cycleTitle: {
      ...typography.bodySemiBold,
      color: colors.textPrimary,
    },
    cycleTitleSelected: {
      color: colors.primary,
    },
    currentBadge: {
      backgroundColor: colors.primary,
      borderRadius: radius.pill,
      paddingHorizontal: spacing.xs + 2,
      paddingVertical: 2,
    },
    currentBadgeText: {
      ...typography.caption,
      fontSize: 10,
      color: colors.onPrimarySolid,
      fontWeight: '700',
    },
    saveBadge: {
      backgroundColor: colors.successSurface,
      borderRadius: radius.pill,
      paddingHorizontal: spacing.xs + 2,
      paddingVertical: 2,
    },
    saveBadgeText: {
      ...typography.caption,
      fontSize: 10,
      color: colors.success,
      fontWeight: '700',
    },
    cyclePrice: {
      ...typography.h3,
      color: colors.textPrimary,
      fontWeight: '700',
      marginTop: 2,
    },
    cyclePeriod: {
      ...typography.caption,
      color: colors.textMuted,
    },
    card: {
      backgroundColor: colors.surface,
      borderRadius: radius.card,
      borderWidth: 1,
      borderColor: colors.border,
      padding: spacing.lg,
      gap: spacing.sm,
      ...shadows.subtle,
    },
    lineItem: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: spacing.md,
    },
    lineLabel: {
      ...typography.body,
      color: colors.textMuted,
    },
    lineValue: {
      ...typography.bodySemiBold,
      color: colors.textPrimary,
      flexShrink: 1,
      textAlign: 'right',
    },
    lineValueMuted: {
      ...typography.body,
      color: colors.textMuted,
      textDecorationLine: 'line-through',
    },
    discountValue: {
      ...typography.bodySemiBold,
      color: colors.success,
    },
    totalDivider: {
      height: 1,
      backgroundColor: colors.border,
      marginVertical: spacing.xs,
    },
    totalRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'baseline',
    },
    totalLabel: {
      ...typography.bodyLargeSemiBold,
      color: colors.textPrimary,
    },
    totalRight: {
      flexDirection: 'row',
      alignItems: 'baseline',
      gap: 4,
    },
    totalAmount: {
      ...typography.h2,
      color: colors.primary,
      fontWeight: '700',
    },
    totalPeriod: {
      ...typography.caption,
      color: colors.textMuted,
    },
    recapHeading: {
      ...typography.bodySemiBold,
      color: colors.textPrimary,
      marginBottom: 2,
    },
    recapRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    recapText: {
      ...typography.caption,
      color: colors.textPrimary,
      flex: 1,
    },
    checkoutFormCard: {
      backgroundColor: colors.surface,
      borderRadius: radius.card,
      borderWidth: 1,
      borderColor: colors.border,
      padding: spacing.lg,
      gap: spacing.md,
      ...shadows.card,
    },
    flwHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
    },
    flwIconBadge: {
      width: 44,
      height: 44,
      borderRadius: radius.pill,
      backgroundColor: colors.primarySurface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    flwHeaderText: {
      flex: 1,
    },
    flwTitle: {
      ...typography.bodyLargeSemiBold,
      color: colors.textPrimary,
    },
    flwSubtitle: {
      ...typography.caption,
      color: colors.textMuted,
      lineHeight: 17,
    },
    methodsRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.xs,
    },
    methodChip: {
      backgroundColor: colors.surfaceMuted,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.pill,
      paddingHorizontal: spacing.md,
      paddingVertical: 5,
    },
    methodChipText: {
      ...typography.caption,
      color: colors.textPrimary,
      fontWeight: '600',
    },
    configStatusBox: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: spacing.sm,
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.md,
      padding: spacing.md,
    },
    configStatusText: {
      ...typography.caption,
      color: colors.textMuted,
      flex: 1,
      lineHeight: 18,
    },
    errorBanner: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: spacing.sm,
      backgroundColor: colors.errorSurface,
      borderWidth: 1,
      borderColor: colors.error,
      borderRadius: radius.md,
      padding: spacing.md,
    },
    errorBannerText: {
      ...typography.caption,
      color: colors.error,
      flex: 1,
      lineHeight: 18,
    },
    noticeBanner: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: spacing.sm,
      backgroundColor: colors.infoSurface,
      borderWidth: 1,
      borderColor: colors.info,
      borderRadius: radius.md,
      padding: spacing.md,
    },
    noticeBannerText: {
      ...typography.caption,
      color: colors.info,
      flex: 1,
      lineHeight: 18,
    },
    reopenLink: {
      alignItems: 'center',
      paddingVertical: spacing.xs,
    },
    reopenLinkText: {
      ...typography.caption,
      color: colors.primary,
      textDecorationLine: 'underline',
      fontWeight: '600',
    },
    trustRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xs,
    },
    trustText: {
      ...typography.caption,
      color: colors.textMuted,
    },
    receiptCard: {
      backgroundColor: colors.surface,
      borderRadius: radius.card,
      borderWidth: 1,
      borderColor: colors.border,
      padding: spacing['2xl'],
      gap: spacing.md,
      alignItems: 'center',
      ...shadows.card,
    },
    successIconCircle: {
      width: 68,
      height: 68,
      borderRadius: radius.pill,
      backgroundColor: colors.successSurface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    receiptTitle: {
      ...typography.h2,
      color: colors.textPrimary,
      textAlign: 'center',
    },
    receiptSubtitle: {
      ...typography.body,
      color: colors.textMuted,
      textAlign: 'center',
      lineHeight: 20,
    },
    receiptDetails: {
      width: '100%',
      backgroundColor: colors.background,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      padding: spacing.md,
      gap: spacing.sm,
      marginVertical: spacing.xs,
    },
  });
