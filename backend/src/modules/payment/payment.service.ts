import crypto, { timingSafeEqual } from 'crypto';
import { Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { env } from '../../config/env';
import { logger } from '../../lib/logger';
import { sanitizeContext } from '../../lib/logger/sanitizer';
import {
  BadRequestError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from '../../utils/app-error';
import {
  CancelSubscriptionInput,
  ChangeSubscriptionPlanInput,
  InitializeSubscriptionInput,
} from './payment.schemas';
import {
  ChangeSubscriptionPlanResponse,
  FlutterwaveVerifiedTransaction,
  IFlutterwaveClient,
  InitializeSubscriptionResponse,
  MySubscriptionResponse,
  PaymentCallbackResult,
  SUBSCRIPTION_PLAN_CATALOG,
  SubscriptionBillingCycle,
  VerifySubscriptionPaymentResponse,
} from './payment.types';
import { HttpFlutterwaveClient } from './flutterwave.client';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function isConfiguredValue(val?: string): boolean {
  if (!val) return false;
  const trimmed = val.trim();
  if (!trimmed) return false;
  return !trimmed.startsWith('replace_with_') && !trimmed.includes('xxxxxxxx');
}

function constantTimeMatch(expected: string, actual: string): boolean {
  const expectedBuf = Buffer.from(expected, 'utf8');
  const actualBuf = Buffer.from(actual, 'utf8');
  return expectedBuf.length === actualBuf.length && timingSafeEqual(expectedBuf, actualBuf);
}

/**
 * Strips any accidentally concatenated query fragment from a Flutterwave reference string.
 */
function normalizeReference(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const cleaned = raw.split('?')[0].split('&')[0].trim();
  return cleaned.length > 0 ? cleaned : null;
}

function toFrontendBillingCycle(backendCycle?: string | null): 'monthly' | 'yearly' | null {
  if (backendCycle === 'MONTHLY') return 'monthly';
  if (backendCycle === 'YEARLY') return 'yearly';
  return null;
}

interface AppendLogInput {
  paymentId?: string | null;
  userId?: string | null;
  reference?: string | null;
  flutterwaveTransactionId?: string | null;
  eventStage: string;
  source: string;
  isVerified?: boolean;
  signatureValid?: boolean | null;
  gatewayStatus?: string | null;
  verifiedAmount?: number | null;
  verifiedCurrency?: string | null;
  failureReason?: string | null;
  ipAddress?: string | null;
  payload: unknown;
}

export class PaymentService {
  private gateway: IFlutterwaveClient;

  constructor(customGateway?: IFlutterwaveClient) {
    this.gateway = customGateway || new HttpFlutterwaveClient();
  }

  public setGatewayClient(customGateway?: IFlutterwaveClient): void {
    this.gateway = customGateway || new HttpFlutterwaveClient();
  }

  private async appendPaymentLog(
    db: Prisma.TransactionClient | typeof prisma,
    input: AppendLogInput
  ) {
    const sanitized = sanitizeContext(input.payload);
    return db.paymentLog.create({
      data: {
        paymentId: input.paymentId ?? null,
        userId: input.userId ?? null,
        reference: input.reference ?? null,
        flutterwaveTransactionId: input.flutterwaveTransactionId ?? null,
        eventStage: input.eventStage,
        source: input.source,
        isVerified: input.isVerified ?? false,
        signatureValid: input.signatureValid ?? null,
        gatewayStatus: input.gatewayStatus ?? null,
        verifiedAmount: input.verifiedAmount ?? null,
        verifiedCurrency: input.verifiedCurrency ?? null,
        failureReason: input.failureReason ?? null,
        ipAddress: input.ipAddress ?? null,
        sanitizedPayload: JSON.stringify(sanitized ?? {}),
      },
    });
  }

  /**
   * Initializes a Pro subscription payment (new subscription, upgrade, or billing-cycle downgrade)
   * with Flutterwave Standard Checkout using server-authoritative pricing and PaymentLog tracking.
   */
  async initializeSubscription(
    userId: string,
    input: InitializeSubscriptionInput,
    ipAddress?: string
  ): Promise<InitializeSubscriptionResponse> {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new UnauthorizedError('User account no longer exists');
    }
    if (user.isSuspended) {
      throw new ForbiddenError('Suspended accounts cannot initialize subscription payments.');
    }

    const plan = SUBSCRIPTION_PLAN_CATALOG[input.billingCycle];
    const configuredPlanId =
      input.billingCycle === 'yearly'
        ? env.FLUTTERWAVE_YEARLY_PLAN_ID
        : env.FLUTTERWAVE_MONTHLY_PLAN_ID;
    const paymentPlanId = isConfiguredValue(configuredPlanId)
      ? configuredPlanId!.trim()
      : undefined;

    const reference = `HR-SUB-${crypto.randomBytes(6).toString('hex').toUpperCase()}-${Date.now()}`;
    // Keep redirect_url clean without pre-existing query params so Flutterwave cleanly appends ?status=...&tx_ref=...&transaction_id=...
    const redirectUrl = (
      input.redirectUrl ||
      env.FLUTTERWAVE_REDIRECT_URL ||
      'houserental://modals/subscription-checkout'
    ).split('?')[0];

    const payment = await prisma.$transaction(async (tx) => {
      const created = await tx.payment.create({
        data: {
          userId: user.id,
          amount: plan.amountNgn,
          currency: plan.currency,
          paymentType: 'SUBSCRIPTION',
          billingCycle: plan.backendCycle,
          status: 'PENDING',
          reference,
          flutterwavePlanId: paymentPlanId ?? null,
          metadata: JSON.stringify({
            planTier: plan.planTier,
            billingCycle: input.billingCycle,
            planName: plan.name,
            previousPlanTier: user.planTier,
          }),
        },
      });

      await this.appendPaymentLog(tx, {
        paymentId: created.id,
        userId: user.id,
        reference,
        eventStage: 'INITIALIZED',
        source: 'SERVER_INIT',
        isVerified: false,
        ipAddress,
        payload: {
          amount: plan.amountNgn,
          currency: plan.currency,
          billingCycle: input.billingCycle,
          paymentPlanId: paymentPlanId ?? null,
          redirectUrl,
        },
      });

      return created;
    });

    try {
      const initResult = await this.gateway.initializeStandardPayment({
        txRef: reference,
        amount: plan.amountNgn,
        currency: plan.currency,
        redirectUrl,
        paymentPlanId,
        customer: {
          email: user.email,
          name: user.name,
          ...(user.phone ? { phonenumber: user.phone } : {}),
        },
        title: 'House Rental Pro Subscription',
        description: `${plan.name} (${plan.currency} ${plan.amountNgn.toLocaleString()})`,
        meta: {
          userId: user.id,
          paymentId: payment.id,
          billingCycle: input.billingCycle,
          planTier: plan.planTier,
        },
      });

      await prisma.$transaction(async (tx) => {
        await tx.payment.update({
          where: { id: payment.id },
          data: { checkoutUrl: initResult.checkoutUrl },
        });
        await this.appendPaymentLog(tx, {
          paymentId: payment.id,
          userId: user.id,
          reference,
          eventStage: 'CHECKOUT_LINK_ISSUED',
          source: 'SERVER_INIT',
          isVerified: false,
          ipAddress,
          payload: initResult.rawResponse,
        });
      });

      return {
        reference,
        checkoutUrl: initResult.checkoutUrl,
        amount: plan.amountNgn,
        currency: plan.currency,
        billingCycle: input.billingCycle,
        planName: plan.name,
        status: 'PENDING',
      };
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Flutterwave checkout initialization failed';

      await prisma.$transaction(async (tx) => {
        await tx.payment.update({
          where: { id: payment.id },
          data: { status: 'FAILED' },
        });
        await this.appendPaymentLog(tx, {
          paymentId: payment.id,
          userId: user.id,
          reference,
          eventStage: 'INIT_GATEWAY_ERROR',
          source: 'SERVER_INIT',
          isVerified: false,
          failureReason: message,
          ipAddress,
          payload: { error: message },
        });
      });

      throw error;
    }
  }

  /**
   * Zero-trust verification and idempotent database update gated on a verified PaymentLog entry.
   */
  private async verifyAndActivatePayment(params: {
    reference: string;
    transactionId?: string;
    expectedUserId?: string;
    source: 'FLUTTERWAVE_WEBHOOK' | 'FLUTTERWAVE_CALLBACK' | 'CLIENT_VERIFY_REQUEST';
    signatureValid?: boolean | null;
    ipAddress?: string;
  }): Promise<VerifySubscriptionPaymentResponse> {
    const cleanRef = normalizeReference(params.reference);
    if (!cleanRef) {
      throw new BadRequestError('Payment reference is required');
    }

    const payment = await prisma.payment.findUnique({
      where: { reference: cleanRef },
    });

    if (!payment) {
      throw new NotFoundError('Payment', cleanRef);
    }

    if (params.expectedUserId && payment.userId !== params.expectedUserId) {
      throw new ForbiddenError('You are not authorized to verify this payment.');
    }

    if (params.source === 'FLUTTERWAVE_CALLBACK' || params.source === 'CLIENT_VERIFY_REQUEST') {
      await this.appendPaymentLog(prisma, {
        paymentId: payment.id,
        userId: payment.userId,
        reference: payment.reference,
        flutterwaveTransactionId: params.transactionId ?? payment.flutterwaveTransactionId,
        eventStage: 'CALLBACK_RECEIVED',
        source: params.source,
        isVerified: false,
        ipAddress: params.ipAddress,
        payload: {
          reference: payment.reference,
          transactionId: params.transactionId ?? null,
        },
      });
    }

    // Idempotency guard: only replay SUCCESSFUL when backed by a trusted verified PaymentLog entry
    if (payment.status === 'SUCCESSFUL') {
      const trustedLog = await prisma.paymentLog.findFirst({
        where: {
          paymentId: payment.id,
          eventStage: 'GATEWAY_VERIFIED',
          isVerified: true,
        },
        orderBy: { createdAt: 'desc' },
      });

      if (trustedLog) {
        if (params.source === 'FLUTTERWAVE_CALLBACK' || params.source === 'CLIENT_VERIFY_REQUEST') {
          await this.appendPaymentLog(prisma, {
            paymentId: payment.id,
            userId: payment.userId,
            reference: payment.reference,
            flutterwaveTransactionId: payment.flutterwaveTransactionId,
            eventStage: 'CALLBACK_VERIFIED',
            source: params.source,
            isVerified: true,
            gatewayStatus: 'successful',
            verifiedAmount: payment.amount,
            verifiedCurrency: payment.currency,
            ipAddress: params.ipAddress,
            payload: { verifiedLogId: trustedLog.id, alreadyProcessed: true },
          });
        }

        await this.appendPaymentLog(prisma, {
          paymentId: payment.id,
          userId: payment.userId,
          reference: payment.reference,
          flutterwaveTransactionId: payment.flutterwaveTransactionId,
          eventStage: 'REPLAY_IDEMPOTENT',
          source: params.source,
          isVerified: true,
          signatureValid: params.signatureValid ?? null,
          gatewayStatus: 'successful',
          verifiedAmount: payment.amount,
          verifiedCurrency: payment.currency,
          ipAddress: params.ipAddress,
          payload: { replayed: true },
        });

        const [subscription, currentUser] = await Promise.all([
          prisma.subscription.findFirst({
            where: { userId: payment.userId, status: 'ACTIVE' },
            orderBy: { currentPeriodEnd: 'desc' },
          }),
          prisma.user.findUnique({
            where: { id: payment.userId },
            select: { planTier: true },
          }),
        ]);

        return {
          verified: true,
          payment: {
            id: payment.id,
            reference: payment.reference,
            flutterwaveTransactionId: payment.flutterwaveTransactionId,
            amount: payment.amount,
            currency: payment.currency,
            status: payment.status,
            paymentMethod: payment.paymentMethod,
            paidAt: payment.paidAt,
          },
          subscription: subscription
            ? {
                id: subscription.id,
                planTier: subscription.planTier,
                billingCycle: subscription.billingCycle,
                status: subscription.status,
                currentPeriodStart: subscription.currentPeriodStart,
                currentPeriodEnd: subscription.currentPeriodEnd,
              }
            : null,
          trustedVerificationLogId: trustedLog.id,
          planTier: currentUser?.planTier ?? 'PRO',
        };
      }
    }

    await this.appendPaymentLog(prisma, {
      paymentId: payment.id,
      userId: payment.userId,
      reference: payment.reference,
      flutterwaveTransactionId: params.transactionId ?? payment.flutterwaveTransactionId,
      eventStage: 'VERIFY_API_CALLED',
      source: params.source,
      isVerified: false,
      signatureValid: params.signatureValid ?? null,
      ipAddress: params.ipAddress,
      payload: {
        reference: payment.reference,
        transactionId: params.transactionId ?? null,
      },
    });

    let verifiedTx: FlutterwaveVerifiedTransaction;
    try {
      verifiedTx = params.transactionId
        ? await this.gateway.verifyTransactionById(params.transactionId)
        : await this.gateway.verifyTransactionByReference(payment.reference);
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'Flutterwave verify API call failed';
      await this.appendPaymentLog(prisma, {
        paymentId: payment.id,
        userId: payment.userId,
        reference: payment.reference,
        flutterwaveTransactionId: params.transactionId ?? null,
        eventStage: 'VERIFICATION_REJECTED',
        source: 'FLUTTERWAVE_VERIFY_API',
        isVerified: false,
        signatureValid: params.signatureValid ?? null,
        failureReason: reason,
        ipAddress: params.ipAddress,
        payload: { error: reason },
      });
      throw err;
    }

    let rejectionReason: string | null = null;
    if (verifiedTx.txRef !== payment.reference) {
      rejectionReason = `Transaction reference mismatch: expected ${payment.reference}, received ${verifiedTx.txRef}`;
    } else if (verifiedTx.status !== 'successful') {
      rejectionReason = `Payment was not successful at gateway (status: ${verifiedTx.status})`;
    } else if (verifiedTx.currency.toUpperCase() !== payment.currency.toUpperCase()) {
      rejectionReason = `Currency mismatch: expected ${payment.currency}, received ${verifiedTx.currency}`;
    } else if (!Number.isFinite(verifiedTx.amount) || verifiedTx.amount < payment.amount) {
      rejectionReason = `Underpayment detected: expected at least ${payment.amount} ${payment.currency}, received ${verifiedTx.amount} ${verifiedTx.currency}`;
    }

    if (rejectionReason) {
      await prisma.$transaction(async (tx) => {
        await this.appendPaymentLog(tx, {
          paymentId: payment.id,
          userId: payment.userId,
          reference: payment.reference,
          flutterwaveTransactionId: verifiedTx.id || null,
          eventStage: 'VERIFICATION_REJECTED',
          source: 'FLUTTERWAVE_VERIFY_API',
          isVerified: false,
          signatureValid: params.signatureValid ?? null,
          gatewayStatus: verifiedTx.status,
          verifiedAmount: Number.isFinite(verifiedTx.amount) ? Math.trunc(verifiedTx.amount) : null,
          verifiedCurrency: verifiedTx.currency,
          failureReason: rejectionReason,
          ipAddress: params.ipAddress,
          payload: verifiedTx.rawResponse,
        });

        await tx.payment.updateMany({
          where: { id: payment.id, status: { not: 'SUCCESSFUL' } },
          data: { status: 'FAILED' },
        });
      });

      logger.warn('Payment verification rejected due to security invariant mismatch', {
        category: 'PAYMENT_VERIFICATION_REJECTED',
        reference: payment.reference,
        reason: rejectionReason,
      });

      throw new BadRequestError(rejectionReason);
    }

    const cycleKey: SubscriptionBillingCycle =
      payment.billingCycle === 'MONTHLY' ? 'monthly' : 'yearly';
    const planConfig = SUBSCRIPTION_PLAN_CATALOG[cycleKey];
    const now = new Date();

    const activation = await prisma.$transaction(async (tx) => {
      // 1. Write the most-trusted verified PaymentLog gate entry first inside the transaction
      const gatewayLog = await this.appendPaymentLog(tx, {
        paymentId: payment.id,
        userId: payment.userId,
        reference: payment.reference,
        flutterwaveTransactionId: verifiedTx.id || null,
        eventStage: 'GATEWAY_VERIFIED',
        source: 'FLUTTERWAVE_VERIFY_API',
        isVerified: true,
        signatureValid: params.signatureValid ?? null,
        gatewayStatus: verifiedTx.status,
        verifiedAmount: Math.trunc(verifiedTx.amount),
        verifiedCurrency: verifiedTx.currency.toUpperCase(),
        ipAddress: params.ipAddress,
        payload: verifiedTx.rawResponse,
      });

      if (params.source === 'FLUTTERWAVE_CALLBACK' || params.source === 'CLIENT_VERIFY_REQUEST') {
        await this.appendPaymentLog(tx, {
          paymentId: payment.id,
          userId: payment.userId,
          reference: payment.reference,
          flutterwaveTransactionId: verifiedTx.id || null,
          eventStage: 'CALLBACK_VERIFIED',
          source: params.source,
          isVerified: true,
          gatewayStatus: verifiedTx.status,
          verifiedAmount: Math.trunc(verifiedTx.amount),
          verifiedCurrency: verifiedTx.currency.toUpperCase(),
          ipAddress: params.ipAddress,
          payload: { verifiedLogId: gatewayLog.id, txRef: payment.reference },
        });
      }

      const verifiedGateLog = await tx.paymentLog.findFirst({
        where: {
          id: gatewayLog.id,
          paymentId: payment.id,
          eventStage: 'GATEWAY_VERIFIED',
          isVerified: true,
        },
      });
      if (!verifiedGateLog) {
        throw new BadRequestError('Trusted payment verification log could not be confirmed.');
      }

      const claimed = await tx.payment.updateMany({
        where: { id: payment.id, status: { not: 'SUCCESSFUL' } },
        data: {
          status: 'SUCCESSFUL',
          flutterwaveTransactionId: verifiedTx.id || null,
          paymentMethod: verifiedTx.paymentType ?? null,
          paidAt: now,
        },
      });

      const updatedPayment = await tx.payment.findUnique({ where: { id: payment.id } });
      if (!updatedPayment) {
        throw new NotFoundError('Payment', payment.id);
      }

      if (claimed.count !== 1) {
        const existingSub = await tx.subscription.findFirst({
          where: { userId: payment.userId, status: 'ACTIVE' },
          orderBy: { currentPeriodEnd: 'desc' },
        });
        return {
          payment: updatedPayment,
          subscription: existingSub,
          trustedVerificationLogId: verifiedGateLog.id,
        };
      }

      // Activate or switch active Pro subscription cleanly (supports upgrades AND downgrades)
      const latestSub = await tx.subscription.findFirst({
        where: { userId: payment.userId, status: 'ACTIVE' },
        orderBy: { currentPeriodEnd: 'desc' },
      });

      const isSameCycleRenewal =
        latestSub && latestSub.billingCycle === planConfig.backendCycle && latestSub.currentPeriodEnd > now;
      const extensionAnchor = isSameCycleRenewal ? latestSub.currentPeriodEnd : now;
      const newPeriodEnd = new Date(extensionAnchor.getTime() + planConfig.durationDays * MS_PER_DAY);

      const subscription = latestSub
        ? await tx.subscription.update({
            where: { id: latestSub.id },
            data: {
              originPaymentId: updatedPayment.id,
              planTier: 'PRO',
              billingCycle: planConfig.backendCycle,
              status: 'ACTIVE',
              amount: planConfig.amountNgn,
              currentPeriodStart: now,
              currentPeriodEnd: newPeriodEnd,
              autoRenew: true,
              cancelAtPeriodEnd: false,
              cancelledAt: null,
              cancellationReason: null,
            },
          })
        : await tx.subscription.create({
            data: {
              userId: payment.userId,
              originPaymentId: updatedPayment.id,
              planTier: 'PRO',
              billingCycle: planConfig.backendCycle,
              status: 'ACTIVE',
              amount: planConfig.amountNgn,
              currency: 'NGN',
              flutterwaveSubscriptionId: verifiedTx.subscriptionId ?? null,
              flutterwavePlanId: payment.flutterwavePlanId,
              currentPeriodStart: now,
              currentPeriodEnd: newPeriodEnd,
              autoRenew: true,
            },
          });

      await tx.user.update({
        where: { id: payment.userId },
        data: { planTier: 'PRO' },
      });

      const transitionStage =
        latestSub && latestSub.billingCycle === 'YEARLY' && planConfig.backendCycle === 'MONTHLY'
          ? 'SUBSCRIPTION_DOWNGRADED'
          : 'SUBSCRIPTION_ACTIVATED';

      await this.appendPaymentLog(tx, {
        paymentId: updatedPayment.id,
        userId: payment.userId,
        reference: updatedPayment.reference,
        flutterwaveTransactionId: updatedPayment.flutterwaveTransactionId,
        eventStage: transitionStage,
        source: params.source,
        isVerified: true,
        signatureValid: params.signatureValid ?? null,
        gatewayStatus: 'successful',
        verifiedAmount: updatedPayment.amount,
        verifiedCurrency: updatedPayment.currency,
        ipAddress: params.ipAddress,
        payload: {
          subscriptionId: subscription.id,
          planTier: 'PRO',
          billingCycle: subscription.billingCycle,
          currentPeriodEnd: subscription.currentPeriodEnd.toISOString(),
        },
      });

      await tx.notification.create({
        data: {
          userId: payment.userId,
          type: 'SUBSCRIPTION_ACTIVATED',
          title:
            transitionStage === 'SUBSCRIPTION_DOWNGRADED'
              ? 'Plan Changed to Monthly'
              : 'House Rental Pro Activated',
          message: `Your ${planConfig.name} subscription is now active through ${newPeriodEnd.toDateString()}.`,
        },
      });

      return {
        payment: updatedPayment,
        subscription,
        trustedVerificationLogId: verifiedGateLog.id,
      };
    });

    logger.info('Subscription payment verified and activated cleanly', {
      category: 'PAYMENT_SUBSCRIPTION_ACTIVATED',
      userId: payment.userId,
      reference: payment.reference,
      paymentLogId: activation.trustedVerificationLogId,
    });

    return {
      verified: true,
      payment: {
        id: activation.payment.id,
        reference: activation.payment.reference,
        flutterwaveTransactionId: activation.payment.flutterwaveTransactionId,
        amount: activation.payment.amount,
        currency: activation.payment.currency,
        status: activation.payment.status,
        paymentMethod: activation.payment.paymentMethod,
        paidAt: activation.payment.paidAt,
      },
      subscription: activation.subscription
        ? {
            id: activation.subscription.id,
            planTier: activation.subscription.planTier,
            billingCycle: activation.subscription.billingCycle,
            status: activation.subscription.status,
            currentPeriodStart: activation.subscription.currentPeriodStart,
            currentPeriodEnd: activation.subscription.currentPeriodEnd,
          }
        : null,
      trustedVerificationLogId: activation.trustedVerificationLogId,
      planTier: 'PRO',
    };
  }

  /**
   * Authenticated user verification endpoint triggered after returning from Flutterwave checkout.
   */
  async verifySubscriptionForUser(
    userId: string,
    reference: string,
    transactionId?: string,
    ipAddress?: string
  ): Promise<VerifySubscriptionPaymentResponse> {
    return this.verifyAndActivatePayment({
      reference,
      transactionId,
      expectedUserId: userId,
      source: 'CLIENT_VERIFY_REQUEST',
      ipAddress,
    });
  }

  /**
   * Handles browser/hosted callback redirects from Flutterwave (`GET /api/v1/payments/callback`)
   * without returning a 404, verifies with Flutterwave, writes CALLBACK_RECEIVED + CALLBACK_VERIFIED logs,
   * and computes the app return URL.
   */
  async handleCallback(
    query: Record<string, unknown>,
    ipAddress?: string
  ): Promise<PaymentCallbackResult> {
    const rawRef =
      typeof query.tx_ref === 'string'
        ? query.tx_ref
        : typeof query.reference === 'string'
          ? query.reference
          : null;
    const reference = normalizeReference(rawRef);
    const transactionId =
      typeof query.transaction_id === 'string' && /^[0-9]+$/.test(query.transaction_id.trim())
        ? query.transaction_id.trim()
        : undefined;
    const rawStatus = typeof query.status === 'string' ? query.status.trim().toLowerCase() : '';
    const baseAppRedirect = (
      env.FLUTTERWAVE_REDIRECT_URL || 'houserental://modals/subscription-checkout'
    ).split('?')[0];

    if (!reference) {
      await this.appendPaymentLog(prisma, {
        eventStage: 'CALLBACK_RECEIVED',
        source: 'FLUTTERWAVE_CALLBACK',
        isVerified: false,
        gatewayStatus: rawStatus || 'missing_reference',
        failureReason: 'Missing payment reference on callback',
        ipAddress,
        payload: query,
      });

      return {
        verified: false,
        cancelled: false,
        reference: null,
        message: 'Payment callback missing transaction reference.',
        redirectTarget: `${baseAppRedirect}?status=failed`,
      };
    }

    if (rawStatus === 'cancelled') {
      const payment = await prisma.payment.findUnique({ where: { reference } });
      await prisma.$transaction(async (tx) => {
        if (payment && payment.status === 'PENDING') {
          await tx.payment.update({
            where: { id: payment.id },
            data: { status: 'CANCELLED' },
          });
        }
        await this.appendPaymentLog(tx, {
          paymentId: payment?.id ?? null,
          userId: payment?.userId ?? null,
          reference,
          flutterwaveTransactionId: transactionId ?? null,
          eventStage: 'CALLBACK_CANCELLED',
          source: 'FLUTTERWAVE_CALLBACK',
          isVerified: false,
          gatewayStatus: 'cancelled',
          ipAddress,
          payload: query,
        });
      });

      return {
        verified: false,
        cancelled: true,
        reference,
        message: 'Payment checkout was cancelled.',
        redirectTarget: `${baseAppRedirect}?reference=${encodeURIComponent(reference)}&status=cancelled`,
      };
    }

    try {
      await this.verifyAndActivatePayment({
        reference,
        transactionId,
        source: 'FLUTTERWAVE_CALLBACK',
        ipAddress,
      });

      return {
        verified: true,
        cancelled: false,
        reference,
        message: 'Payment verified and subscription activated.',
        redirectTarget: `${baseAppRedirect}?reference=${encodeURIComponent(reference)}&status=successful${transactionId ? `&transaction_id=${encodeURIComponent(transactionId)}` : ''}`,
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Callback verification failed';
      return {
        verified: false,
        cancelled: false,
        reference,
        message,
        redirectTarget: `${baseAppRedirect}?reference=${encodeURIComponent(reference)}&status=failed`,
      };
    }
  }

  /**
   * Handles incoming Flutterwave webhooks with strict constant-time verif-hash validation
   * and zero-trust server-to-server transaction verification.
   */
  async handleWebhook(
    verifHashHeader: string | undefined,
    payload: Record<string, unknown>,
    ipAddress?: string
  ): Promise<{ received: boolean; processed: boolean }> {
    const expectedHash = env.FLUTTERWAVE_WEBHOOK_SECRET_HASH;
    const rawData =
      payload.data && typeof payload.data === 'object'
        ? (payload.data as Record<string, unknown>)
        : {};
    const reference = normalizeReference(
      typeof rawData.tx_ref === 'string' ? rawData.tx_ref : null
    );
    const transactionId = rawData.id !== undefined ? String(rawData.id) : undefined;

    if (!expectedHash || !verifHashHeader || !constantTimeMatch(expectedHash, verifHashHeader)) {
      const matchedPayment = reference
        ? await prisma.payment.findUnique({ where: { reference } })
        : null;

      await this.appendPaymentLog(prisma, {
        paymentId: matchedPayment?.id ?? null,
        userId: matchedPayment?.userId ?? null,
        reference,
        flutterwaveTransactionId: transactionId ?? null,
        eventStage: 'WEBHOOK_REJECTED_HASH',
        source: 'FLUTTERWAVE_WEBHOOK',
        isVerified: false,
        signatureValid: false,
        failureReason: 'Missing or invalid verif-hash header',
        ipAddress,
        payload,
      });

      logger.warn('[Security Alert] Rejected Flutterwave webhook with invalid verif-hash', {
        category: 'PAYMENT_WEBHOOK_INVALID_SIGNATURE',
        reference,
      });

      throw new UnauthorizedError('Invalid webhook signature');
    }

    const eventType = typeof payload.event === 'string' ? payload.event : 'unknown';
    const matchedPayment = reference
      ? await prisma.payment.findUnique({ where: { reference } })
      : null;

    await this.appendPaymentLog(prisma, {
      paymentId: matchedPayment?.id ?? null,
      userId: matchedPayment?.userId ?? null,
      reference,
      flutterwaveTransactionId: transactionId ?? null,
      eventStage: 'WEBHOOK_RECEIVED',
      source: 'FLUTTERWAVE_WEBHOOK',
      isVerified: false,
      signatureValid: true,
      gatewayStatus: typeof rawData.status === 'string' ? rawData.status : null,
      ipAddress,
      payload,
    });

    if (eventType === 'charge.completed' && reference && matchedPayment) {
      await this.verifyAndActivatePayment({
        reference,
        transactionId,
        source: 'FLUTTERWAVE_WEBHOOK',
        signatureValid: true,
        ipAddress,
      });
      return { received: true, processed: true };
    }

    return { received: true, processed: false };
  }

  /**
   * Allows active Pro subscribers to downgrade cleanly to Free Tier or switch/downgrade billing cycles,
   * recording an audit trail entry in PaymentLog.
   */
  async changeSubscriptionPlan(
    userId: string,
    input: ChangeSubscriptionPlanInput,
    ipAddress?: string
  ): Promise<ChangeSubscriptionPlanResponse> {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new NotFoundError('User', userId);
    }

    const activeSub = await prisma.subscription.findFirst({
      where: { userId, status: 'ACTIVE' },
      orderBy: { createdAt: 'desc' },
    });

    if (input.targetPlan === 'free') {
      if (!activeSub && user.planTier === 'FREE') {
        throw new BadRequestError('Your account is already on the Free Tier plan.');
      }

      const now = new Date();
      const reasonText = input.reason?.trim() || null;

      const result = await prisma.$transaction(async (tx) => {
        let updatedSub = activeSub;
        if (activeSub) {
          updatedSub = await tx.subscription.update({
            where: { id: activeSub.id },
            data: {
              status: 'CANCELLED',
              autoRenew: false,
              cancelAtPeriodEnd: false,
              cancelledAt: now,
              cancellationReason: reasonText,
            },
          });
        }

        await tx.user.update({
          where: { id: userId },
          data: { planTier: 'FREE' },
        });

        const log = await this.appendPaymentLog(tx, {
          paymentId: activeSub?.originPaymentId ?? null,
          userId,
          eventStage: 'SUBSCRIPTION_DOWNGRADED',
          source: 'USER_BILLING_MODAL',
          isVerified: true,
          verifiedAmount: 0,
          verifiedCurrency: 'NGN',
          ipAddress,
          payload: {
            previousPlanTier: user.planTier,
            previousBillingCycle: activeSub?.billingCycle ?? null,
            targetPlan: 'free',
            cancellationReason: reasonText,
          },
        });

        await tx.notification.create({
          data: {
            userId,
            type: 'SUBSCRIPTION_DOWNGRADED',
            title: 'Plan Changed to Free Tier',
            message: 'Your subscription has been downgraded to the Free Tier.',
          },
        });

        return { updatedSub, log };
      });

      return {
        planTier: 'FREE',
        activeBillingCycle: null,
        subscription: result.updatedSub
          ? {
              id: result.updatedSub.id,
              planTier: result.updatedSub.planTier,
              billingCycle: result.updatedSub.billingCycle,
              status: result.updatedSub.status,
              amount: result.updatedSub.amount,
              currency: result.updatedSub.currency,
              currentPeriodStart: result.updatedSub.currentPeriodStart,
              currentPeriodEnd: result.updatedSub.currentPeriodEnd,
              autoRenew: result.updatedSub.autoRenew,
              cancelAtPeriodEnd: result.updatedSub.cancelAtPeriodEnd,
              cancelledAt: result.updatedSub.cancelledAt,
              cancellationReason: result.updatedSub.cancellationReason,
            }
          : null,
        message: 'Subscription downgraded to Free Tier.',
        paymentLogId: result.log.id,
      };
    }

    // Paid plan switch requires an existing ACTIVE Pro subscription unless going through checkout
    if (!activeSub || user.planTier !== 'PRO') {
      throw new BadRequestError(
        'Please complete Flutterwave checkout to upgrade from Free Tier to Pro.'
      );
    }

    const planConfig = SUBSCRIPTION_PLAN_CATALOG[input.targetPlan];
    if (activeSub.billingCycle === planConfig.backendCycle) {
      throw new BadRequestError(`You are already subscribed to the ${planConfig.name}.`);
    }

    const now = new Date();
    const isDowngrade = activeSub.billingCycle === 'YEARLY' && planConfig.backendCycle === 'MONTHLY';
    const nextPeriodEnd = new Date(now.getTime() + planConfig.durationDays * MS_PER_DAY);

    const updated = await prisma.$transaction(async (tx) => {
      const sub = await tx.subscription.update({
        where: { id: activeSub.id },
        data: {
          billingCycle: planConfig.backendCycle,
          amount: planConfig.amountNgn,
          currentPeriodStart: now,
          currentPeriodEnd: nextPeriodEnd,
          autoRenew: true,
          cancelAtPeriodEnd: false,
          cancelledAt: null,
          cancellationReason: null,
        },
      });

      const log = await this.appendPaymentLog(tx, {
        paymentId: activeSub.originPaymentId ?? null,
        userId,
        eventStage: isDowngrade ? 'SUBSCRIPTION_DOWNGRADED' : 'SUBSCRIPTION_UPGRADED',
        source: 'USER_BILLING_MODAL',
        isVerified: true,
        verifiedAmount: planConfig.amountNgn,
        verifiedCurrency: 'NGN',
        ipAddress,
        payload: {
          previousBillingCycle: activeSub.billingCycle,
          newBillingCycle: planConfig.backendCycle,
          amount: planConfig.amountNgn,
        },
      });

      await tx.notification.create({
        data: {
          userId,
          type: isDowngrade ? 'SUBSCRIPTION_DOWNGRADED' : 'SUBSCRIPTION_UPGRADED',
          title: isDowngrade ? 'Plan Downgraded to Monthly' : 'Plan Upgraded to Yearly',
          message: `Your subscription plan has been updated to ${planConfig.name}.`,
        },
      });

      return { sub, log };
    });

    return {
      planTier: 'PRO',
      activeBillingCycle: input.targetPlan,
      subscription: {
        id: updated.sub.id,
        planTier: updated.sub.planTier,
        billingCycle: updated.sub.billingCycle,
        status: updated.sub.status,
        amount: updated.sub.amount,
        currency: updated.sub.currency,
        currentPeriodStart: updated.sub.currentPeriodStart,
        currentPeriodEnd: updated.sub.currentPeriodEnd,
        autoRenew: updated.sub.autoRenew,
        cancelAtPeriodEnd: updated.sub.cancelAtPeriodEnd,
        cancelledAt: updated.sub.cancelledAt,
        cancellationReason: updated.sub.cancellationReason,
      },
      message: `Subscription updated to ${planConfig.name}.`,
      paymentLogId: updated.log.id,
    };
  }

  /**
   * Cancels the authenticated user's active Pro subscription and persists any optional feedback reason.
   */
  async cancelSubscription(
    userId: string,
    input: CancelSubscriptionInput,
    ipAddress?: string
  ): Promise<ChangeSubscriptionPlanResponse> {
    const activeSub = await prisma.subscription.findFirst({
      where: { userId, status: 'ACTIVE' },
      orderBy: { createdAt: 'desc' },
    });

    if (!activeSub) {
      throw new BadRequestError('No active paid subscription found to cancel.');
    }

    const now = new Date();
    const reasonText = input.reason?.trim() || null;

    const cancelled = await prisma.$transaction(async (tx) => {
      const sub = await tx.subscription.update({
        where: { id: activeSub.id },
        data: {
          status: 'CANCELLED',
          autoRenew: false,
          cancelAtPeriodEnd: false,
          cancelledAt: now,
          cancellationReason: reasonText,
        },
      });

      await tx.user.update({
        where: { id: userId },
        data: { planTier: 'FREE' },
      });

      const log = await this.appendPaymentLog(tx, {
        paymentId: activeSub.originPaymentId ?? null,
        userId,
        eventStage: 'SUBSCRIPTION_CANCELLED',
        source: 'USER_BILLING_MODAL',
        isVerified: true,
        verifiedAmount: 0,
        verifiedCurrency: 'NGN',
        ipAddress,
        payload: {
          subscriptionId: sub.id,
          cancelledBillingCycle: sub.billingCycle,
          cancellationReason: reasonText,
        },
      });

      await tx.notification.create({
        data: {
          userId,
          type: 'SUBSCRIPTION_CANCELLED',
          title: 'Subscription Cancelled',
          message:
            'Your Pro subscription has been cancelled and your account has returned to Free Tier.',
        },
      });

      return { sub, log };
    });

    return {
      planTier: 'FREE',
      activeBillingCycle: null,
      subscription: {
        id: cancelled.sub.id,
        planTier: cancelled.sub.planTier,
        billingCycle: cancelled.sub.billingCycle,
        status: cancelled.sub.status,
        amount: cancelled.sub.amount,
        currency: cancelled.sub.currency,
        currentPeriodStart: cancelled.sub.currentPeriodStart,
        currentPeriodEnd: cancelled.sub.currentPeriodEnd,
        autoRenew: cancelled.sub.autoRenew,
        cancelAtPeriodEnd: cancelled.sub.cancelAtPeriodEnd,
        cancelledAt: cancelled.sub.cancelledAt,
        cancellationReason: cancelled.sub.cancellationReason,
      },
      message: 'Your subscription has been cancelled cleanly.',
      paymentLogId: cancelled.log.id,
    };
  }

  /**
   * Returns the authenticated user's current plan tier and latest subscription (including cancelled metadata).
   */
  async getMySubscription(userId: string): Promise<MySubscriptionResponse> {
    const [user, activeSub, latestSub] = await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        select: { planTier: true },
      }),
      prisma.subscription.findFirst({
        where: { userId, status: 'ACTIVE' },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.subscription.findFirst({
        where: { userId },
        orderBy: { updatedAt: 'desc' },
      }),
    ]);

    if (!user) {
      throw new NotFoundError('User', userId);
    }

    const sub = activeSub ?? latestSub;
    const activeBillingCycle =
      user.planTier === 'PRO' && activeSub
        ? toFrontendBillingCycle(activeSub.billingCycle)
        : null;

    return {
      planTier: user.planTier,
      activeBillingCycle,
      subscription: sub
        ? {
            id: sub.id,
            planTier: sub.planTier,
            billingCycle: sub.billingCycle,
            status: sub.status,
            amount: sub.amount,
            currency: sub.currency,
            currentPeriodStart: sub.currentPeriodStart,
            currentPeriodEnd: sub.currentPeriodEnd,
            autoRenew: sub.autoRenew,
            cancelAtPeriodEnd: sub.cancelAtPeriodEnd,
            cancelledAt: sub.cancelledAt,
            cancellationReason: sub.cancellationReason,
          }
        : null,
    };
  }

  /**
   * Returns PaymentLog audit trail entries scoped strictly to the authenticated user.
   */
  async getPaymentLogsForUser(userId: string, reference?: string) {
    return prisma.paymentLog.findMany({
      where: {
        userId,
        ...(reference ? { reference } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
      select: {
        id: true,
        paymentId: true,
        reference: true,
        flutterwaveTransactionId: true,
        eventStage: true,
        source: true,
        isVerified: true,
        signatureValid: true,
        gatewayStatus: true,
        verifiedAmount: true,
        verifiedCurrency: true,
        failureReason: true,
        createdAt: true,
      },
    });
  }
}

export const paymentService = new PaymentService();
