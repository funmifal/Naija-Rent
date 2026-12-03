import { env } from '../../config/env';
import { AppError, BadRequestError } from '../../utils/app-error';
import {
  FlutterwaveInitializeParams,
  FlutterwaveInitializeResult,
  FlutterwaveVerifiedTransaction,
  IFlutterwaveClient,
} from './payment.types';

function isConfiguredFlutterwaveSecret(secret?: string): boolean {
  if (!secret) return false;
  const normalized = secret.trim();
  if (!normalized) return false;
  return !normalized.includes('xxxxxxxx') && !normalized.startsWith('replace_with_');
}

export class HttpFlutterwaveClient implements IFlutterwaveClient {
  private readonly baseUrl: string;

  constructor(baseUrl?: string) {
    this.baseUrl = (baseUrl || env.FLUTTERWAVE_BASE_URL || 'https://api.flutterwave.com/v3').replace(
      /\/+$/,
      ''
    );
  }

  private getSecretKey(): string {
    const secret = env.FLUTTERWAVE_SECRET_KEY;
    if (!isConfiguredFlutterwaveSecret(secret)) {
      throw new AppError(
        503,
        'PAYMENT_GATEWAY_NOT_CONFIGURED',
        'Flutterwave secret key is not configured on the server yet. Add your FLUTTERWAVE_SECRET_KEY to backend/.env.'
      );
    }
    return secret!.trim();
  }

  async initializeStandardPayment(
    params: FlutterwaveInitializeParams
  ): Promise<FlutterwaveInitializeResult> {
    const secretKey = this.getSecretKey();

    const payload: Record<string, unknown> = {
      tx_ref: params.txRef,
      amount: params.amount,
      currency: params.currency,
      redirect_url: params.redirectUrl,
      customer: params.customer,
      customizations: {
        title: params.title,
        description: params.description,
      },
      meta: params.meta,
    };

    if (params.paymentPlanId) {
      payload.payment_plan = params.paymentPlanId;
    }

    const response = await fetch(`${this.baseUrl}/payments`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${secretKey}`,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(15_000),
    });

    const json = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    const data = (json.data || {}) as Record<string, unknown>;
    const checkoutUrl = typeof data.link === 'string' ? data.link : '';

    if (!response.ok || json.status !== 'success' || !checkoutUrl) {
      const msg =
        typeof json.message === 'string'
          ? json.message
          : 'Failed to initialize Flutterwave checkout session.';
      throw new AppError(502, 'PAYMENT_GATEWAY_ERROR', msg);
    }

    return {
      checkoutUrl,
      rawResponse: json,
    };
  }

  private async fetchAndNormalizeVerification(url: string): Promise<FlutterwaveVerifiedTransaction> {
    const secretKey = this.getSecretKey();

    const response = await fetch(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${secretKey}`,
      },
      signal: AbortSignal.timeout(15_000),
    });

    const json = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    if (!response.ok || json.status !== 'success' || !json.data || typeof json.data !== 'object') {
      const msg =
        typeof json.message === 'string'
          ? json.message
          : 'Unable to verify payment with Flutterwave.';
      throw new BadRequestError(msg);
    }

    const data = json.data as Record<string, unknown>;
    const meta = (data.meta || {}) as Record<string, unknown>;

    return {
      id: String(data.id ?? ''),
      txRef: String(data.tx_ref ?? ''),
      amount: Number(data.amount ?? 0),
      currency: String(data.currency ?? ''),
      status: String(data.status ?? '').toLowerCase(),
      paymentType: typeof data.payment_type === 'string' ? data.payment_type : undefined,
      planId: data.plan ? String(data.plan) : undefined,
      subscriptionId:
        typeof meta.subscription_id === 'string' ? meta.subscription_id : undefined,
      rawResponse: json,
    };
  }

  async verifyTransactionById(transactionId: string): Promise<FlutterwaveVerifiedTransaction> {
    return this.fetchAndNormalizeVerification(
      `${this.baseUrl}/transactions/${encodeURIComponent(transactionId)}/verify`
    );
  }

  async verifyTransactionByReference(reference: string): Promise<FlutterwaveVerifiedTransaction> {
    return this.fetchAndNormalizeVerification(
      `${this.baseUrl}/transactions/verify_by_reference?tx_ref=${encodeURIComponent(reference)}`
    );
  }
}
