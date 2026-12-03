export type SubscriptionBillingCycle = 'monthly' | 'yearly';

export interface SubscriptionPlanConfig {
  cycle: SubscriptionBillingCycle;
  backendCycle: 'MONTHLY' | 'YEARLY';
  planTier: 'PRO';
  name: string;
  amountNgn: number;
  currency: 'NGN';
  durationDays: number;
}

export const SUBSCRIPTION_PLAN_CATALOG: Record<SubscriptionBillingCycle, SubscriptionPlanConfig> = {
  monthly: {
    cycle: 'monthly',
    backendCycle: 'MONTHLY',
    planTier: 'PRO',
    name: 'House Rental Pro Monthly',
    amountNgn: 4500,
    currency: 'NGN',
    durationDays: 30,
  },
  yearly: {
    cycle: 'yearly',
    backendCycle: 'YEARLY',
    planTier: 'PRO',
    name: 'House Rental Pro Yearly',
    amountNgn: 42000,
    currency: 'NGN',
    durationDays: 365,
  },
};

export interface FlutterwaveInitializeParams {
  txRef: string;
  amount: number;
  currency: 'NGN';
  redirectUrl: string;
  paymentPlanId?: string;
  customer: {
    email: string;
    name: string;
    phonenumber?: string;
  };
  title: string;
  description: string;
  meta: Record<string, string>;
}

export interface FlutterwaveInitializeResult {
  checkoutUrl: string;
  rawResponse: Record<string, unknown>;
}

export interface FlutterwaveVerifiedTransaction {
  id: string;
  txRef: string;
  amount: number;
  currency: string;
  status: string;
  paymentType?: string;
  planId?: string;
  subscriptionId?: string;
  rawResponse: Record<string, unknown>;
}

export interface IFlutterwaveClient {
  initializeStandardPayment(
    params: FlutterwaveInitializeParams
  ): Promise<FlutterwaveInitializeResult>;
  verifyTransactionById(transactionId: string): Promise<FlutterwaveVerifiedTransaction>;
  verifyTransactionByReference(reference: string): Promise<FlutterwaveVerifiedTransaction>;
}

export interface InitializeSubscriptionResponse {
  reference: string;
  checkoutUrl: string;
  amount: number;
  currency: 'NGN';
  billingCycle: SubscriptionBillingCycle;
  planName: string;
  status: 'PENDING';
}

export interface VerifySubscriptionPaymentResponse {
  verified: boolean;
  payment: {
    id: string;
    reference: string;
    flutterwaveTransactionId: string | null;
    amount: number;
    currency: string;
    status: string;
    paymentMethod: string | null;
    paidAt: Date | null;
  };
  subscription: {
    id: string;
    planTier: string;
    billingCycle: string;
    status: string;
    currentPeriodStart: Date;
    currentPeriodEnd: Date;
  } | null;
  trustedVerificationLogId: string | null;
  planTier: string;
}

export interface MySubscriptionResponse {
  planTier: string;
  activeBillingCycle: 'monthly' | 'yearly' | null;
  subscription: {
    id: string;
    planTier: string;
    billingCycle: string;
    status: string;
    amount: number;
    currency: string;
    currentPeriodStart: Date;
    currentPeriodEnd: Date;
    autoRenew: boolean;
    cancelAtPeriodEnd: boolean;
    cancelledAt: Date | null;
    cancellationReason: string | null;
  } | null;
}

export interface ChangeSubscriptionPlanResponse extends MySubscriptionResponse {
  message: string;
  paymentLogId: string;
}

export interface PaymentCallbackResult {
  verified: boolean;
  cancelled: boolean;
  reference: string | null;
  message: string;
  redirectTarget: string;
}
