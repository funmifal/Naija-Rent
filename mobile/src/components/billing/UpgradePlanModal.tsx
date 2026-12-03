import React from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Pressable,
} from 'react-native';
import { Icon } from '../ui/Icon';
import { Button } from '../ui/Button';
import { ThemeColors } from '../../theme/colors';
import { ThemeShadows } from '../../theme/shadows';
import { typography } from '../../theme/typography';
import { spacing } from '../../theme/spacing';
import { radius } from '../../theme/radius';
import { useTheme, useThemedStyles } from '../../context/ThemeContext';
import {
  FREE_TIER_PLAN,
  PRO_PLAN_NAME,
  PRO_UPGRADE_BENEFITS,
  SUBSCRIPTION_PLANS,
  SubscriptionBillingCycle,
  formatActivePlanLabel,
  getSubscriptionPlanModalCards,
} from '../../constants/subscriptionPlans';
import { formatNaira } from '../../utils/currency';

export interface UpgradePlanModalProps {
  visible: boolean;
  currentPlanTier?: string | null;
  activeBillingCycle?: 'monthly' | 'yearly' | null;
  isSubmitting?: boolean;
  onClose: () => void;
  onSelectPlan: (cycle: SubscriptionBillingCycle) => void;
  onDowngradeToFree?: () => void;
}

export const UpgradePlanModal: React.FC<UpgradePlanModalProps> = ({
  visible,
  currentPlanTier = 'FREE',
  activeBillingCycle = null,
  isSubmitting = false,
  onClose,
  onSelectPlan,
  onDowngradeToFree,
}) => {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);

  const monthlyPlan = SUBSCRIPTION_PLANS.monthly;
  const yearlyPlan = SUBSCRIPTION_PLANS.yearly;
  const cardStates = getSubscriptionPlanModalCards(currentPlanTier, activeBillingCycle);
  const currentLabel = formatActivePlanLabel(currentPlanTier, activeBillingCycle);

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
            <View style={styles.currentTierPill}>
              <Text style={styles.currentTierText}>Current Plan: {currentLabel}</Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={styles.closeButton}
              accessibilityRole="button"
              accessibilityLabel="Close upgrade modal"
            >
              <Icon name="x" size={18} color={colors.textPrimary} />
            </TouchableOpacity>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
          >
            <View style={styles.heroHeader}>
              <View style={styles.heroIconBadge}>
                <Icon name="sparkles" size={24} color={colors.primary} />
              </View>
              <Text style={styles.title}>{PRO_PLAN_NAME} Plans</Text>
              <Text style={styles.subtitle}>
                Compare benefits beyond the {FREE_TIER_PLAN.name} and upgrade or downgrade your plan anytime.
              </Text>
            </View>

            {/* Upgrade Benefits */}
            <View style={styles.section}>
              <Text style={styles.sectionHeading}>Included Pro Benefits</Text>
              <View style={styles.benefitsCard}>
                {PRO_UPGRADE_BENEFITS.map((benefit, idx) => (
                  <View
                    key={benefit.id}
                    style={[
                      styles.benefitRow,
                      idx < PRO_UPGRADE_BENEFITS.length - 1 && styles.benefitRowDivider,
                    ]}
                  >
                    <View style={styles.benefitIconBox}>
                      <Icon name="check-circle" size={18} color={colors.success} />
                    </View>
                    <View style={styles.benefitCopy}>
                      <Text style={styles.benefitTitle}>{benefit.title}</Text>
                      <Text style={styles.benefitDescription}>{benefit.description}</Text>
                    </View>
                  </View>
                ))}
              </View>
            </View>

            {/* Plan Cards */}
            <View style={styles.section}>
              <Text style={styles.sectionHeading}>Subscription Plans</Text>

              {/* Yearly Plan Card */}
              <View
                style={[
                  styles.planCard,
                  cardStates.yearly.isCurrent && styles.currentPlanHighlightedCard,
                ]}
              >
                {yearlyPlan.badge ? (
                  <View style={styles.savingsBadge}>
                    <Text style={styles.savingsBadgeText}>{yearlyPlan.badge}</Text>
                  </View>
                ) : null}

                <View style={styles.planPriceRow}>
                  <View style={styles.planMeta}>
                    <Text style={styles.planName}>Yearly Plan (Cheaper)</Text>
                    <Text style={styles.planMonthlyRate}>
                      Only {yearlyPlan.formattedMonthlyEquivalent} billed annually
                    </Text>
                  </View>
                  <View style={styles.priceColumn}>
                    <Text style={styles.strikePrice}>
                      {formatNaira(yearlyPlan.annualComparisonPriceNgn)}
                    </Text>
                    <Text style={styles.planPrice}>{formatNaira(yearlyPlan.priceNgn)}</Text>
                    <Text style={styles.planPeriod}>{yearlyPlan.periodLabel}</Text>
                  </View>
                </View>

                <Text style={styles.planNote}>{yearlyPlan.billingDescription}</Text>

                {cardStates.yearly.isCurrent ? (
                  <View style={styles.currentPlanStatusBanner}>
                    <Text style={styles.currentPlanStatusText}>
                      {cardStates.yearly.currentText}
                    </Text>
                  </View>
                ) : cardStates.yearly.actionText ? (
                  <View style={styles.cardActionWrapper}>
                    <Button
                      title={cardStates.yearly.actionText}
                      onPress={() => onSelectPlan('yearly')}
                      disabled={isSubmitting}
                      variant="primary"
                      size="md"
                      accessibilityLabel={`${cardStates.yearly.actionText} yearly`}
                    />
                  </View>
                ) : null}
              </View>

              {/* Monthly Plan Card */}
              <View
                style={[
                  styles.planCard,
                  cardStates.monthly.isCurrent && styles.currentPlanHighlightedCard,
                ]}
              >
                <View style={styles.planPriceRow}>
                  <View style={styles.planMeta}>
                    <Text style={styles.planName}>Monthly Plan</Text>
                    <Text style={styles.planNote}>{monthlyPlan.billingDescription}</Text>
                  </View>
                  <View style={styles.priceColumn}>
                    <Text style={styles.planPrice}>{formatNaira(monthlyPlan.priceNgn)}</Text>
                    <Text style={styles.planPeriod}>{monthlyPlan.periodLabel}</Text>
                  </View>
                </View>

                {cardStates.monthly.isCurrent ? (
                  <View style={styles.currentPlanStatusBanner}>
                    <Text style={styles.currentPlanStatusText}>
                      {cardStates.monthly.currentText}
                    </Text>
                  </View>
                ) : cardStates.monthly.actionText ? (
                  <View style={styles.cardActionWrapper}>
                    <Button
                      title={cardStates.monthly.actionText}
                      onPress={() => onSelectPlan('monthly')}
                      disabled={isSubmitting}
                      variant={
                        cardStates.monthly.actionKind === 'downgrade' ? 'outline' : 'primary'
                      }
                      size="md"
                      accessibilityLabel={`${cardStates.monthly.actionText} monthly`}
                    />
                  </View>
                ) : null}
              </View>

              {/* Free Tier Card */}
              <View
                style={[
                  styles.planCard,
                  cardStates.free.isCurrent && styles.currentPlanHighlightedCard,
                ]}
              >
                <View style={styles.planPriceRow}>
                  <View style={styles.planMeta}>
                    <Text style={styles.planName}>{FREE_TIER_PLAN.name}</Text>
                    <Text style={styles.planNote}>
                      Core property discovery, viewing requests, and standard listing browsing.
                    </Text>
                  </View>
                  <View style={styles.priceColumn}>
                    <Text style={styles.planPrice}>{FREE_TIER_PLAN.formattedPrice}</Text>
                    <Text style={styles.planPeriod}>forever</Text>
                  </View>
                </View>

                {cardStates.free.isCurrent ? (
                  <View style={styles.currentPlanStatusBanner}>
                    <Text style={styles.currentPlanStatusText}>
                      {cardStates.free.currentText}
                    </Text>
                  </View>
                ) : cardStates.free.actionText && onDowngradeToFree ? (
                  <View style={styles.cardActionWrapper}>
                    <Button
                      title={cardStates.free.actionText}
                      onPress={onDowngradeToFree}
                      isLoading={isSubmitting}
                      disabled={isSubmitting}
                      variant="outline"
                      size="sm"
                      accessibilityLabel="Downgrade to Free Tier"
                    />
                  </View>
                ) : null}
              </View>
            </View>
          </ScrollView>

          <View style={styles.trustRow}>
            <Icon name="lock" size={13} color={colors.textMuted} />
            <Text style={styles.trustText}>Secured by Flutterwave • Upgrade or downgrade anytime</Text>
          </View>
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
      ...shadows.modal,
    },
    topRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: spacing.md,
    },
    currentTierPill: {
      backgroundColor: colors.primarySurface,
      borderWidth: 1,
      borderColor: colors.primary,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.xs,
      borderRadius: radius.pill,
    },
    currentTierText: {
      ...typography.caption,
      color: colors.primary,
      fontWeight: '700',
    },
    closeButton: {
      width: 34,
      height: 34,
      borderRadius: radius.pill,
      backgroundColor: colors.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    scrollContent: {
      paddingBottom: spacing.md,
    },
    heroHeader: {
      alignItems: 'center',
      marginBottom: spacing.xl,
    },
    heroIconBadge: {
      width: 52,
      height: 52,
      borderRadius: radius.pill,
      backgroundColor: colors.primarySurface,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: spacing.sm,
    },
    title: {
      ...typography.h2,
      color: colors.textPrimary,
      textAlign: 'center',
      marginBottom: spacing.xs,
    },
    subtitle: {
      ...typography.body,
      color: colors.textMuted,
      textAlign: 'center',
      lineHeight: 20,
    },
    section: {
      marginBottom: spacing.lg,
    },
    sectionHeading: {
      ...typography.label,
      color: colors.textPrimary,
      textTransform: 'uppercase',
      letterSpacing: 0.5,
      marginBottom: spacing.sm,
    },
    benefitsCard: {
      backgroundColor: colors.background,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      paddingHorizontal: spacing.md,
    },
    benefitRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      paddingVertical: spacing.md,
      gap: spacing.sm,
    },
    benefitRowDivider: {
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    benefitIconBox: {
      paddingTop: 2,
    },
    benefitCopy: {
      flex: 1,
    },
    benefitTitle: {
      ...typography.bodySemiBold,
      color: colors.textPrimary,
      marginBottom: 2,
    },
    benefitDescription: {
      ...typography.caption,
      color: colors.textMuted,
      lineHeight: 17,
    },
    planCard: {
      backgroundColor: colors.background,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      padding: spacing.md,
      marginBottom: spacing.sm,
    },
    currentPlanHighlightedCard: {
      backgroundColor: colors.primarySurface,
      borderWidth: 2,
      borderColor: colors.primary,
    },
    savingsBadge: {
      alignSelf: 'flex-start',
      backgroundColor: colors.successSurface,
      borderRadius: radius.pill,
      paddingHorizontal: spacing.sm,
      paddingVertical: 3,
      marginBottom: spacing.xs,
    },
    savingsBadgeText: {
      ...typography.caption,
      fontSize: 11,
      fontWeight: '700',
      color: colors.success,
    },
    planPriceRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: spacing.sm,
    },
    planMeta: {
      flex: 1,
    },
    planName: {
      ...typography.bodyLargeSemiBold,
      color: colors.textPrimary,
    },
    planMonthlyRate: {
      ...typography.caption,
      color: colors.primary,
      fontWeight: '600',
      marginTop: 2,
    },
    priceColumn: {
      alignItems: 'flex-end',
    },
    strikePrice: {
      ...typography.caption,
      color: colors.textMuted,
      textDecorationLine: 'line-through',
    },
    planPrice: {
      ...typography.h3,
      color: colors.textPrimary,
      fontWeight: '700',
    },
    planPeriod: {
      ...typography.caption,
      color: colors.textMuted,
    },
    planNote: {
      ...typography.caption,
      color: colors.textMuted,
      marginTop: spacing.xs,
      lineHeight: 17,
    },
    currentPlanStatusBanner: {
      marginTop: spacing.md,
      paddingVertical: spacing.sm,
      paddingHorizontal: spacing.md,
      borderRadius: radius.sm,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.primary,
      alignItems: 'center',
    },
    currentPlanStatusText: {
      ...typography.button,
      color: colors.primary,
      fontWeight: '700',
    },
    cardActionWrapper: {
      marginTop: spacing.md,
    },
    trustRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xs,
      paddingTop: spacing.sm,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    trustText: {
      ...typography.caption,
      color: colors.textMuted,
    },
  });
