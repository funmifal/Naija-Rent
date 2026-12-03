import { apiClient } from './apiClient';
import { ApiResponse } from '../../types/api.types';
import { SubscriptionBillingCycle } from '../../constants/subscriptionPlans';

export interface InitializeSubscriptionPayload {
  billingCycle: SubscriptionBillingCycle;
  redirectUrl?: string;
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

export interface VerifySubscriptionResponse {
  verified: boolean;
  payment: {
    id: string;
    reference: string;
    flutterwaveTransactionId: string | null;
    amount: number;
    currency: string;
    status: string;
    paymentMethod: string | null;
    paidAt: string | null;
  };
  subscription: {
    id: string;
    planTier: string;
    billingCycle: string;
    status: string;
    currentPeriodStart: string;
    currentPeriodEnd: string;
  } | null;
  trustedVerificationLogId: string | null;
  planTier: 'FREE' | 'PRO';
}

export interface SubscriptionDetailsDto {
  id: string;
  planTier: string;
  billingCycle: string;
  status: string;
  amount: number;
  currency: string;
  currentPeriodStart: string;
  currentPeriodEnd: string;
  autoRenew: boolean;
  cancelAtPeriodEnd: boolean;
  cancelledAt: string | null;
  cancellationReason: string | null;
}

export interface MySubscriptionResponse {
  planTier: 'FREE' | 'PRO';
  activeBillingCycle: 'monthly' | 'yearly' | null;
  subscription: SubscriptionDetailsDto | null;
}

export interface ChangeSubscriptionPlanResponse extends MySubscriptionResponse {
  message: string;
  paymentLogId: string;
}

export interface PaymentLogEntry {
  id: string;
  paymentId: string | null;
  reference: string | null;
  flutterwaveTransactionId: string | null;
  eventStage: string;
  source: string;
  isVerified: boolean;
  signatureValid: boolean | null;
  gatewayStatus: string | null;
  verifiedAmount: number | null;
  verifiedCurrency: string | null;
  failureReason: string | null;
  createdAt: string;
}

/**
 * Mobile service for Flutterwave subscription checkout, server-to-server verification,
 * plan upgrades/downgrades, cancellation feedback, and trusted PaymentLog retrieval.
 */
export const paymentService = {
  async initializeSubscription(
    payload: InitializeSubscriptionPayload
  ): Promise<ApiResponse<InitializeSubscriptionResponse>> {
    return apiClient.post<InitializeSubscriptionResponse>('/payments/subscribe/initialize', payload, {
      requiresAuth: true,
    });
  },

  async verifySubscriptionPayment(
    reference: string,
    transactionId?: string
  ): Promise<ApiResponse<VerifySubscriptionResponse>> {
    const cleanRef = reference.split('?')[0].split('&')[0].trim();
    const query = transactionId
      ? `?transaction_id=${encodeURIComponent(transactionId)}`
      : '';
    return apiClient.get<VerifySubscriptionResponse>(
      `/payments/verify/${encodeURIComponent(cleanRef)}${query}`,
      { requiresAuth: true }
    );
  },

  async getMySubscription(): Promise<ApiResponse<MySubscriptionResponse>> {
    return apiClient.get<MySubscriptionResponse>('/payments/subscription/me', {
      requiresAuth: true,
    });
  },

  async changeSubscriptionPlan(payload: {
    targetPlan: 'free' | 'monthly' | 'yearly';
    reason?: string;
  }): Promise<ApiResponse<ChangeSubscriptionPlanResponse>> {
    return apiClient.post<ChangeSubscriptionPlanResponse>(
      '/payments/subscription/change-plan',
      payload,
      { requiresAuth: true }
    );
  },

  async cancelSubscription(payload: {
    reason?: string;
  }): Promise<ApiResponse<ChangeSubscriptionPlanResponse>> {
    return apiClient.post<ChangeSubscriptionPlanResponse>(
      '/payments/subscription/cancel',
      payload,
      { requiresAuth: true }
    );
  },

  async getMyPaymentLogs(reference?: string): Promise<ApiResponse<PaymentLogEntry[]>> {
    const query = reference ? `?reference=${encodeURIComponent(reference)}` : '';
    return apiClient.get<PaymentLogEntry[]>(`/payments/logs${query}`, {
      requiresAuth: true,
    });
  },
};
