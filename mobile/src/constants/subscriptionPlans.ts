import { IconName } from '../components/ui/Icon';
import { formatNaira, formatRentalPrice } from '../utils/currency';

export type SubscriptionBillingCycle = 'monthly' | 'yearly';
export type SubscriptionPlanTier = 'FREE' | 'PRO';

export interface UpgradeBenefitItem {
  id: string;
  icon: IconName;
  title: string;
  description: string;
}

export interface SubscriptionPlanOption {
  id: SubscriptionBillingCycle;
  name: string;
  cycle: SubscriptionBillingCycle;
  priceNgn: number;
  effectiveMonthlyNgn: number;
  periodLabel: '/ month' | '/ year';
  formattedPrice: string;
  formattedMonthlyEquivalent: string;
  annualComparisonPriceNgn: number;
  savingsAmountNgn: number;
  savingsPercent: number;
  badge?: string;
  billingDescription: string;
}

export interface PlanModalCardState {
  isCurrent: boolean;
  currentText: 'Current Plan' | null;
  actionText: 'Upgrade Plan' | 'Downgrade Plan' | 'Downgrade to Free Tier' | null;
  actionKind: 'upgrade' | 'downgrade' | null;
}

export const SUBSCRIPTION_CURRENCY = 'NGN' as const;
export const PAYMENT_SUCCESS_ALERT_DURATION_MS = 5000;

export const FREE_TIER_PLAN = {
  id: 'free' as const,
  name: 'Free Tier',
  priceNgn: 0,
  formattedPrice: formatNaira(0),
} as const;

export const PRO_PLAN_NAME = 'House Rental Pro';

export const MONTHLY_PRICE_NGN = 4500;
export const YEARLY_PRICE_NGN = 42000;
const ANNUAL_AT_MONTHLY_RATE_NGN = MONTHLY_PRICE_NGN * 12;
const YEARLY_SAVINGS_NGN = ANNUAL_AT_MONTHLY_RATE_NGN - YEARLY_PRICE_NGN;
const YEARLY_SAVINGS_PERCENT = Math.round((YEARLY_SAVINGS_NGN / ANNUAL_AT_MONTHLY_RATE_NGN) * 100);

export const PRO_UPGRADE_BENEFITS: readonly UpgradeBenefitItem[] = [
  {
    id: 'unlimited-saves',
    icon: 'heart',
    title: 'Unlimited Saved Homes & Watchlists',
    description: 'Bookmark as many properties as you want and organize shortlists without Free Tier caps.',
  },
  {
    id: 'instant-alerts',
    icon: 'bell',
    title: 'Instant New-Listing & Price-Drop Alerts',
    description: 'Get notified the moment matching verified homes go live or change price.',
  },
  {
    id: 'priority-viewings',
    icon: 'calendar',
    title: 'Priority Viewing Scheduling',
    description: 'Jump ahead in inspection queues with highlighted priority booking requests.',
  },
  {
    id: 'featured-boost',
    icon: 'zap',
    title: 'Featured Visibility Boost for Listings',
    description: 'Landlords and agents gain priority placement in search results and Featured Homes.',
  },
  {
    id: 'verified-badge',
    icon: 'shield',
    title: 'Verified Pro Badge & Priority Support',
    description: 'Stand out with a Pro trust badge and faster assistance on rental inquiries.',
  },
];

export const SUBSCRIPTION_PLANS: Record<SubscriptionBillingCycle, SubscriptionPlanOption> = {
  monthly: {
    id: 'monthly',
    name: `${PRO_PLAN_NAME} Monthly`,
    cycle: 'monthly',
    priceNgn: MONTHLY_PRICE_NGN,
    effectiveMonthlyNgn: MONTHLY_PRICE_NGN,
    periodLabel: '/ month',
    formattedPrice: formatRentalPrice(MONTHLY_PRICE_NGN, 'MONTHLY'),
    formattedMonthlyEquivalent: formatRentalPrice(MONTHLY_PRICE_NGN, 'MONTHLY'),
    annualComparisonPriceNgn: ANNUAL_AT_MONTHLY_RATE_NGN,
    savingsAmountNgn: 0,
    savingsPercent: 0,
    billingDescription: 'Billed every month. Cancel anytime.',
  },
  yearly: {
    id: 'yearly',
    name: `${PRO_PLAN_NAME} Yearly`,
    cycle: 'yearly',
    priceNgn: YEARLY_PRICE_NGN,
    effectiveMonthlyNgn: Math.round(YEARLY_PRICE_NGN / 12),
    periodLabel: '/ year',
    formattedPrice: formatRentalPrice(YEARLY_PRICE_NGN, 'YEARLY'),
    formattedMonthlyEquivalent: `${formatNaira(Math.round(YEARLY_PRICE_NGN / 12))} / month`,
    annualComparisonPriceNgn: ANNUAL_AT_MONTHLY_RATE_NGN,
    savingsAmountNgn: YEARLY_SAVINGS_NGN,
    savingsPercent: YEARLY_SAVINGS_PERCENT,
    badge: `BEST VALUE • SAVE ${YEARLY_SAVINGS_PERCENT}%`,
    billingDescription: `Save ${formatNaira(YEARLY_SAVINGS_NGN)} compared to paying monthly (${formatNaira(ANNUAL_AT_MONTHLY_RATE_NGN)}/yr).`,
  },
};

export function parseSubscriptionBillingCycle(raw?: string | string[]): SubscriptionBillingCycle {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return value === 'monthly' ? 'monthly' : 'yearly';
}

export function formatActivePlanLabel(
  planTier?: string | null,
  activeBillingCycle?: 'monthly' | 'yearly' | null
): string {
  if (planTier === 'PRO') {
    if (activeBillingCycle === 'monthly') return 'Pro Monthly Plan';
    if (activeBillingCycle === 'yearly') return 'Pro Yearly Plan';
    return PRO_PLAN_NAME;
  }
  return FREE_TIER_PLAN.name;
}

/**
 * Computes exact highlight & CTA state for each card in UpgradePlanModal:
 * - Current subscribed card displays ONLY `"Current Plan"` text and is highlighted.
 * - On Monthly plan: Monthly card shows `"Current Plan"` only; Yearly card shows `"Upgrade Plan"`.
 * - On Yearly plan: Yearly card shows `"Current Plan"` only; Monthly card shows `"Downgrade Plan"`
 *   (or switching CTA), and Free Tier shows `"Downgrade to Free Tier"`.
 */
export function getSubscriptionPlanModalCards(
  planTier?: string | null,
  activeBillingCycle?: 'monthly' | 'yearly' | null
): Record<'free' | SubscriptionBillingCycle, PlanModalCardState> {
  if (planTier === 'PRO' && activeBillingCycle === 'monthly') {
    return {
      free: {
        isCurrent: false,
        currentText: null,
        actionText: 'Downgrade to Free Tier',
        actionKind: 'downgrade',
      },
      monthly: {
        isCurrent: true,
        currentText: 'Current Plan',
        actionText: null,
        actionKind: null,
      },
      yearly: {
        isCurrent: false,
        currentText: null,
        actionText: 'Upgrade Plan',
        actionKind: 'upgrade',
      },
    };
  }

  if (planTier === 'PRO' && activeBillingCycle === 'yearly') {
    return {
      free: {
        isCurrent: false,
        currentText: null,
        actionText: 'Downgrade to Free Tier',
        actionKind: 'downgrade',
      },
      monthly: {
        isCurrent: false,
        currentText: null,
        actionText: 'Downgrade Plan',
        actionKind: 'downgrade',
      },
      yearly: {
        isCurrent: true,
        currentText: 'Current Plan',
        actionText: null,
        actionKind: null,
      },
    };
  }

  return {
    free: {
      isCurrent: true,
      currentText: 'Current Plan',
      actionText: null,
      actionKind: null,
    },
    monthly: {
      isCurrent: false,
      currentText: null,
      actionText: 'Upgrade Plan',
      actionKind: 'upgrade',
    },
    yearly: {
      isCurrent: false,
      currentText: null,
      actionText: 'Upgrade Plan',
      actionKind: 'upgrade',
    },
  };
}
