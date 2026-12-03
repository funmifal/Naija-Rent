import {
  FREE_TIER_PLAN,
  PAYMENT_SUCCESS_ALERT_DURATION_MS,
  PRO_UPGRADE_BENEFITS,
  SUBSCRIPTION_CURRENCY,
  SUBSCRIPTION_PLANS,
  formatActivePlanLabel,
  getSubscriptionPlanModalCards,
  parseSubscriptionBillingCycle,
} from '../src/constants/subscriptionPlans';
import { paymentService } from '../src/services/api/paymentService';
import { apiClient } from '../src/services/api/apiClient';

export async function runSubscriptionPlansTests(): Promise<{
  name: string;
  passed: boolean;
  error?: string;
}> {
  const originalFetch = global.fetch;
  try {
    if (FREE_TIER_PLAN.priceNgn !== 0 || FREE_TIER_PLAN.name !== 'Free Tier') {
      throw new Error(`Expected Free Tier base plan at ₦0, got ${JSON.stringify(FREE_TIER_PLAN)}`);
    }

    if (SUBSCRIPTION_CURRENCY !== 'NGN') {
      throw new Error(`Expected NGN currency per billing rules, got ${SUBSCRIPTION_CURRENCY}`);
    }

    if (PAYMENT_SUCCESS_ALERT_DURATION_MS !== 5000) {
      throw new Error(
        `Expected 5-second alert visibility (5000ms), got ${PAYMENT_SUCCESS_ALERT_DURATION_MS}`
      );
    }

    if (PRO_UPGRADE_BENEFITS.length < 4) {
      throw new Error(`Expected comprehensive benefits list, got ${PRO_UPGRADE_BENEFITS.length}`);
    }
    if (PRO_UPGRADE_BENEFITS.some((b) => !b.title.trim() || !b.description.trim())) {
      throw new Error('All upgrade benefits must have a title and description');
    }

    const monthly = SUBSCRIPTION_PLANS.monthly;
    const yearly = SUBSCRIPTION_PLANS.yearly;
    const twelveMonthsAtMonthly = monthly.priceNgn * 12;
    if (yearly.priceNgn >= twelveMonthsAtMonthly || yearly.effectiveMonthlyNgn >= monthly.priceNgn) {
      throw new Error('Yearly plan must be strictly cheaper than monthly annualized');
    }
    if (yearly.savingsAmountNgn !== twelveMonthsAtMonthly - yearly.priceNgn) {
      throw new Error('Yearly savingsAmountNgn calculation mismatch');
    }

    if (
      parseSubscriptionBillingCycle('monthly') !== 'monthly' ||
      parseSubscriptionBillingCycle('yearly') !== 'yearly' ||
      parseSubscriptionBillingCycle(undefined) !== 'yearly' ||
      parseSubscriptionBillingCycle(['monthly']) !== 'monthly'
    ) {
      throw new Error('parseSubscriptionBillingCycle failed param normalization');
    }

    // Current plan modal highlight & card label symmetry assertions
    const freeCards = getSubscriptionPlanModalCards('FREE', null);
    if (
      !freeCards.free.isCurrent ||
      freeCards.free.currentText !== 'Current Plan' ||
      freeCards.monthly.actionText !== 'Upgrade Plan' ||
      freeCards.yearly.actionText !== 'Upgrade Plan'
    ) {
      throw new Error(`Unexpected FREE card states: ${JSON.stringify(freeCards)}`);
    }

    const monthlyCards = getSubscriptionPlanModalCards('PRO', 'monthly');
    if (
      !monthlyCards.monthly.isCurrent ||
      monthlyCards.monthly.currentText !== 'Current Plan' ||
      monthlyCards.monthly.actionText !== null ||
      monthlyCards.yearly.isCurrent ||
      monthlyCards.yearly.actionText !== 'Upgrade Plan'
    ) {
      throw new Error(`Unexpected monthly subscribed card states: ${JSON.stringify(monthlyCards)}`);
    }

    const yearlyCards = getSubscriptionPlanModalCards('PRO', 'yearly');
    if (
      !yearlyCards.yearly.isCurrent ||
      yearlyCards.yearly.currentText !== 'Current Plan' ||
      yearlyCards.yearly.actionText !== null ||
      yearlyCards.monthly.isCurrent ||
      yearlyCards.monthly.actionText !== 'Downgrade Plan'
    ) {
      throw new Error(`Unexpected yearly subscribed card states: ${JSON.stringify(yearlyCards)}`);
    }

    if (
      formatActivePlanLabel('FREE', null) !== 'Free Tier' ||
      formatActivePlanLabel('PRO', 'monthly') !== 'Pro Monthly Plan' ||
      formatActivePlanLabel('PRO', 'yearly') !== 'Pro Yearly Plan'
    ) {
      throw new Error('Unexpected active plan labels');
    }

    // API Service Contract Tests
    apiClient.setAuthToken('test_access_token');
    global.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith('/payments/subscribe/initialize') && init?.method === 'POST') {
        return {
          ok: true,
          status: 201,
          json: async () => ({
            success: true,
            data: {
              reference: 'HR-SUB-TEST01',
              checkoutUrl: 'https://checkout.flutterwave.com/v3/hosted/pay/HR-SUB-TEST01',
              amount: 42000,
              currency: 'NGN',
              billingCycle: 'yearly',
              planName: 'House Rental Pro Yearly',
              status: 'PENDING',
            },
          }),
        } as unknown as Response;
      }

      if (url.includes('/payments/verify/HR-SUB-TEST01') && init?.method === 'GET') {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            data: {
              verified: true,
              payment: {
                id: 'pay_1',
                reference: 'HR-SUB-TEST01',
                flutterwaveTransactionId: '991234',
                amount: 42000,
                currency: 'NGN',
                status: 'SUCCESSFUL',
                paymentMethod: 'card',
                paidAt: '2026-12-03T08:00:00Z',
              },
              subscription: {
                id: 'sub_1',
                planTier: 'PRO',
                billingCycle: 'YEARLY',
                status: 'ACTIVE',
                currentPeriodStart: '2026-12-03T08:00:00Z',
                currentPeriodEnd: '2027-12-03T08:00:00Z',
              },
              trustedVerificationLogId: 'log_1',
              planTier: 'PRO',
            },
          }),
        } as unknown as Response;
      }

      if (url.endsWith('/payments/subscription/change-plan') && init?.method === 'POST') {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            data: {
              planTier: 'PRO',
              activeBillingCycle: 'monthly',
              subscription: null,
              message: 'Subscription updated to House Rental Pro Monthly.',
              paymentLogId: 'log_2',
            },
          }),
        } as unknown as Response;
      }

      if (url.endsWith('/payments/subscription/cancel') && init?.method === 'POST') {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            data: {
              planTier: 'FREE',
              activeBillingCycle: null,
              subscription: {
                id: 'sub_1',
                planTier: 'PRO',
                billingCycle: 'MONTHLY',
                status: 'CANCELLED',
                amount: 4500,
                currency: 'NGN',
                currentPeriodStart: '2026-12-03T08:00:00Z',
                currentPeriodEnd: '2027-01-02T08:00:00Z',
                autoRenew: false,
                cancelAtPeriodEnd: false,
                cancelledAt: '2026-12-03T08:05:00Z',
                cancellationReason: 'Switching homes',
              },
              message: 'Your subscription has been cancelled cleanly.',
              paymentLogId: 'log_3',
            },
          }),
        } as unknown as Response;
      }

      if (url.endsWith('/payments/subscription/me')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            data: { planTier: 'PRO', activeBillingCycle: 'yearly', subscription: null },
          }),
        } as unknown as Response;
      }

      if (url.includes('/payments/logs')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            data: [{ id: 'log_1', eventStage: 'CALLBACK_VERIFIED', isVerified: true }],
          }),
        } as unknown as Response;
      }

      throw new Error(`Unexpected paymentService fetch: ${url}`);
    }) as typeof fetch;

    const initRes = await paymentService.initializeSubscription({ billingCycle: 'yearly' });
    if (!initRes.success || initRes.data?.reference !== 'HR-SUB-TEST01') {
      throw new Error(`initializeSubscription failed: ${JSON.stringify(initRes)}`);
    }

    const verifyRes = await paymentService.verifySubscriptionPayment('HR-SUB-TEST01', '991234');
    if (!verifyRes.success || !verifyRes.data?.verified || verifyRes.data?.planTier !== 'PRO') {
      throw new Error(`verifySubscriptionPayment failed: ${JSON.stringify(verifyRes)}`);
    }

    const changeRes = await paymentService.changeSubscriptionPlan({ targetPlan: 'monthly' });
    if (!changeRes.success || changeRes.data?.activeBillingCycle !== 'monthly') {
      throw new Error(`changeSubscriptionPlan failed: ${JSON.stringify(changeRes)}`);
    }

    const cancelRes = await paymentService.cancelSubscription({ reason: 'Switching homes' });
    if (
      !cancelRes.success ||
      cancelRes.data?.planTier !== 'FREE' ||
      cancelRes.data?.subscription?.cancellationReason !== 'Switching homes'
    ) {
      throw new Error(`cancelSubscription failed: ${JSON.stringify(cancelRes)}`);
    }

    const subRes = await paymentService.getMySubscription();
    if (!subRes.success || subRes.data?.activeBillingCycle !== 'yearly') {
      throw new Error(`getMySubscription failed: ${JSON.stringify(subRes)}`);
    }

    const logsRes = await paymentService.getMyPaymentLogs('HR-SUB-TEST01');
    if (!logsRes.success || logsRes.data?.length !== 1) {
      throw new Error(`getMyPaymentLogs failed: ${JSON.stringify(logsRes)}`);
    }

    return { name: 'Subscription Upgrade Plans & Pricing Invariants', passed: true };
  } catch (err) {
    return {
      name: 'Subscription Upgrade Plans & Pricing Invariants',
      passed: false,
      error: (err as Error).message,
    };
  } finally {
    global.fetch = originalFetch;
    apiClient.setAuthToken(null);
  }
}
