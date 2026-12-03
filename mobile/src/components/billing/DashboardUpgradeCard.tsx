import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ViewStyle } from 'react-native';
import { useRouter } from 'expo-router';
import { Icon } from '../ui/Icon';
import { Button } from '../ui/Button';
import { UpgradePlanModal } from './UpgradePlanModal';
import { BillingModal } from './BillingModal';
import { PaymentSuccessAlert } from './PaymentSuccessAlert';
import { ThemeColors } from '../../theme/colors';
import { ThemeShadows } from '../../theme/shadows';
import { typography } from '../../theme/typography';
import { spacing } from '../../theme/spacing';
import { radius } from '../../theme/radius';
import { useTheme, useThemedStyles } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { paymentService } from '../../services/api/paymentService';
import {
  PRO_PLAN_NAME,
  SUBSCRIPTION_PLANS,
  SubscriptionBillingCycle,
  formatActivePlanLabel,
} from '../../constants/subscriptionPlans';

export interface DashboardUpgradeCardProps {
  style?: ViewStyle;
}

/**
 * Shared dashboard card reflecting the user's real active plan tier & cycle,
 * displaying Upgrade Plan + Billing modal triggers, plus the neutral 5-second payment alert.
 */
export const DashboardUpgradeCard: React.FC<DashboardUpgradeCardProps> = ({ style }) => {
  const router = useRouter();
  const {
    user,
    refreshProfile,
    paymentSuccessAlert,
    showPaymentSuccessAlert,
    dismissPaymentSuccessAlert,
  } = useAuth();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);

  const [upgradeModalVisible, setUpgradeModalVisible] = useState(false);
  const [billingModalVisible, setBillingModalVisible] = useState(false);
  const [isMutatingPlan, setIsMutatingPlan] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    if (user?.id) {
      void refreshProfile().catch(() => null);
    }
  }, [user?.id, refreshProfile]);

  const currentPlanTier = user?.planTier ?? 'FREE';
  const activeBillingCycle = user?.activeBillingCycle ?? null;
  const isPro = currentPlanTier === 'PRO';
  const currentPlanLabel = formatActivePlanLabel(currentPlanTier, activeBillingCycle);
  const yearlyPlan = SUBSCRIPTION_PLANS.yearly;

  const navigateToCheckout = (cycle: SubscriptionBillingCycle) => {
    setUpgradeModalVisible(false);
    setBillingModalVisible(false);
    router.push({
      pathname: '/modals/subscription-checkout',
      params: { billingCycle: cycle },
    });
  };

  const handleDowngradeToFree = async () => {
    setActionError(null);
    setIsMutatingPlan(true);
    try {
      const res = await paymentService.changeSubscriptionPlan({ targetPlan: 'free' });
      if (!res.success) {
        setActionError(res.error?.message || 'Unable to downgrade plan right now.');
        return;
      }
      await refreshProfile();
      setUpgradeModalVisible(false);
      showPaymentSuccessAlert('Your subscription was downgraded to the Free Tier.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to downgrade plan.');
    } finally {
      setIsMutatingPlan(false);
    }
  };

  return (
    <View style={[styles.wrapper, style]}>
      <PaymentSuccessAlert
        visible={Boolean(paymentSuccessAlert)}
        message={paymentSuccessAlert || ''}
        onDismiss={dismissPaymentSuccessAlert}
      />

      <View style={[styles.card, isPro && styles.proCard]}>
        <View style={styles.topRow}>
          <View style={[styles.tierPill, isPro && styles.proPill]}>
            <Icon
              name={isPro ? 'check-circle' : 'sparkles'}
              size={13}
              color={colors.primary}
            />
            <Text style={styles.tierPillText}>Current Plan: {currentPlanLabel}</Text>
          </View>
          {!isPro ? (
            <Text style={styles.savingsTag}>Save {yearlyPlan.savingsPercent}% yearly</Text>
          ) : null}
        </View>

        <Text style={styles.title}>
          {isPro ? `${PRO_PLAN_NAME} Active` : `Upgrade to ${PRO_PLAN_NAME}`}
        </Text>
        <Text style={styles.subtitle}>
          {isPro
            ? 'Your Pro benefits are active. Open Upgrade Plan to switch plans or Billing to manage renewals & cancellations.'
            : 'Priority property viewings, instant listing alerts, unlimited saves, and featured boost.'}
        </Text>

        {actionError ? (
          <Text style={styles.errorText}>{actionError}</Text>
        ) : null}

        <View style={styles.actionsRow}>
          <View style={styles.primaryAction}>
            <Button
              title="Upgrade Plan"
              onPress={() => {
                setActionError(null);
                setUpgradeModalVisible(true);
              }}
              variant="primary"
              size="md"
              rightIcon={<Icon name="chevron-right" size={16} color={colors.onPrimarySolid} />}
              accessibilityLabel="Upgrade plan"
            />
          </View>
          <View style={styles.secondaryAction}>
            <Button
              title="Billing"
              onPress={() => {
                setActionError(null);
                setBillingModalVisible(true);
              }}
              variant="outline"
              size="md"
              accessibilityLabel="Open billing modal"
            />
          </View>
        </View>
      </View>

      <UpgradePlanModal
        visible={upgradeModalVisible}
        currentPlanTier={currentPlanTier}
        activeBillingCycle={activeBillingCycle}
        isSubmitting={isMutatingPlan}
        onClose={() => setUpgradeModalVisible(false)}
        onSelectPlan={navigateToCheckout}
        onDowngradeToFree={() => void handleDowngradeToFree()}
      />

      <BillingModal
        visible={billingModalVisible}
        onClose={() => setBillingModalVisible(false)}
        onOpenPlanModal={() => setUpgradeModalVisible(true)}
        onOpenCheckout={navigateToCheckout}
      />
    </View>
  );
};

const createStyles = (colors: ThemeColors, shadows: ThemeShadows) =>
  StyleSheet.create({
    wrapper: {
      gap: spacing.sm,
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
    proCard: {
      borderColor: colors.primary,
    },
    topRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      flexWrap: 'wrap',
      gap: spacing.xs,
    },
    tierPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      backgroundColor: colors.primarySurface,
      borderRadius: radius.pill,
      paddingHorizontal: spacing.sm,
      paddingVertical: 4,
    },
    proPill: {
      borderWidth: 1,
      borderColor: colors.primary,
    },
    tierPillText: {
      ...typography.caption,
      color: colors.primary,
      fontWeight: '700',
    },
    savingsTag: {
      ...typography.caption,
      color: colors.success,
      fontWeight: '700',
    },
    title: {
      ...typography.h3,
      color: colors.textPrimary,
    },
    subtitle: {
      ...typography.caption,
      color: colors.textMuted,
      lineHeight: 18,
      marginBottom: spacing.xs,
    },
    errorText: {
      ...typography.caption,
      color: colors.error,
    },
    actionsRow: {
      flexDirection: 'row',
      gap: spacing.sm,
    },
    primaryAction: {
      flex: 1.4,
    },
    secondaryAction: {
      flex: 1,
    },
  });
