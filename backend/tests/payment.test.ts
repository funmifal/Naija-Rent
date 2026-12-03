import './setup';

process.env.FLUTTERWAVE_WEBHOOK_SECRET_HASH = 'test_flw_webhook_secret_hash_123456';

import request from 'supertest';
import { app } from '../src/app';
import { prisma, connectDatabase, disconnectDatabase } from '../src/lib/prisma';
import { hashPassword } from '../src/utils/password';
import { generateAccessToken } from '../src/utils/token';
import { paymentService } from '../src/modules/payment/payment.service';
import {
  FlutterwaveInitializeParams,
  FlutterwaveVerifiedTransaction,
  IFlutterwaveClient,
} from '../src/modules/payment/payment.types';

async function runPaymentTests(): Promise<void> {
  console.log('================================================================');
  console.log('   HOUSE RENTAL — FLUTTERWAVE SUBSCRIPTION & PAYMENTLOG TESTS   ');
  console.log('================================================================\n');

  await connectDatabase();
  let passed = 0;
  let failed = 0;

  const createdUserIds: string[] = [];

  async function assert(desc: string, fn: () => Promise<void>): Promise<void> {
    try {
      await fn();
      console.log(`  ✅ PASS: ${desc}`);
      passed++;
    } catch (error) {
      console.error(`  ❌ FAIL: ${desc}`);
      console.error(error);
      failed++;
    }
  }

  let verifyOverride: (refOrId: string, byId: boolean) => FlutterwaveVerifiedTransaction = (
    refOrId
  ) => ({
    id: '9001001',
    txRef: refOrId,
    amount: 42000,
    currency: 'NGN',
    status: 'successful',
    paymentType: 'card',
    rawResponse: {
      status: 'success',
      data: { id: 9001001, tx_ref: refOrId, amount: 42000, currency: 'NGN', status: 'successful' },
    },
  });

  const mockGateway: IFlutterwaveClient = {
    async initializeStandardPayment(params: FlutterwaveInitializeParams) {
      return {
        checkoutUrl: `https://checkout.flutterwave.com/v3/hosted/pay/${params.txRef}`,
        rawResponse: {
          status: 'success',
          data: { link: `https://checkout.flutterwave.com/v3/hosted/pay/${params.txRef}` },
        },
      };
    },
    async verifyTransactionById(transactionId: string) {
      return verifyOverride(transactionId, true);
    },
    async verifyTransactionByReference(reference: string) {
      return verifyOverride(reference, false);
    },
  };

  paymentService.setGatewayClient(mockGateway);

  try {
    const pwHash = await hashPassword('Password123!');
    const primaryUser = await prisma.user.create({
      data: {
        email: `sub_user_${Date.now()}@test.example.com`,
        passwordHash: pwHash,
        name: 'Subscriber Test User',
        role: 'TENANT',
        isEmailVerified: true,
        emailVerifiedAt: new Date(),
        planTier: 'FREE',
      },
    });
    createdUserIds.push(primaryUser.id);

    const otherUser = await prisma.user.create({
      data: {
        email: `other_user_${Date.now()}@test.example.com`,
        passwordHash: pwHash,
        name: 'Other User',
        role: 'TENANT',
        isEmailVerified: true,
        emailVerifiedAt: new Date(),
        planTier: 'FREE',
      },
    });
    createdUserIds.push(otherUser.id);

    const primaryToken = generateAccessToken({
      sub: primaryUser.id,
      email: primaryUser.email,
      role: primaryUser.role,
    });
    const otherToken = generateAccessToken({
      sub: otherUser.id,
      email: otherUser.email,
      role: otherUser.role,
    });

    await assert('Unauthenticated payment requests return 401 Unauthorized', async () => {
      const initRes = await request(app)
        .post('/api/v1/payments/subscribe/initialize')
        .send({ billingCycle: 'yearly' });
      if (initRes.status !== 401) throw new Error(`Expected 401, got ${initRes.status}`);

      const subRes = await request(app).get('/api/v1/payments/subscription/me');
      if (subRes.status !== 401) throw new Error(`Expected 401, got ${subRes.status}`);
    });

    let yearlyReference = '';

    await assert('Initialize yearly subscription creates PENDING Payment and INITIALIZED + CHECKOUT_LINK_ISSUED PaymentLog entries', async () => {
      const res = await request(app)
        .post('/api/v1/payments/subscribe/initialize')
        .set('Authorization', `Bearer ${primaryToken}`)
        .send({
          billingCycle: 'yearly',
          redirectUrl: 'houserental://modals/subscription-checkout',
        });

      if (res.status !== 201 || !res.body.success) {
        throw new Error(`Expected 201 on initialize, got ${res.status}: ${JSON.stringify(res.body)}`);
      }
      if (res.body.data.amount !== 42000 || res.body.data.currency !== 'NGN') {
        throw new Error(`Unexpected pricing on initialize: ${JSON.stringify(res.body.data)}`);
      }

      yearlyReference = res.body.data.reference;
      const logs = await prisma.paymentLog.findMany({
        where: { reference: yearlyReference },
        orderBy: { createdAt: 'asc' },
      });
      if (
        logs.length !== 2 ||
        logs[0].eventStage !== 'INITIALIZED' ||
        logs[1].eventStage !== 'CHECKOUT_LINK_ISSUED' ||
        logs.some((l) => l.isVerified)
      ) {
        throw new Error(`Unexpected initialization PaymentLogs: ${JSON.stringify(logs)}`);
      }
    });

    await assert('Underpayment attack is rejected, logged in PaymentLog as VERIFICATION_REJECTED, and keeps FREE tier', async () => {
      verifyOverride = () => ({
        id: '9001002',
        txRef: yearlyReference,
        amount: 500, // tampered underpayment for ₦42,000 yearly plan
        currency: 'NGN',
        status: 'successful',
        paymentType: 'card',
        rawResponse: { data: { id: 9001002, tx_ref: yearlyReference, amount: 500, currency: 'NGN', status: 'successful' } },
      });

      const res = await request(app)
        .get(`/api/v1/payments/verify/${encodeURIComponent(yearlyReference)}`)
        .set('Authorization', `Bearer ${primaryToken}`);

      if (res.status !== 400) {
        throw new Error(`Expected 400 on underpayment attack, got ${res.status}`);
      }

      const [updatedUser, rejectedLog] = await Promise.all([
        prisma.user.findUnique({ where: { id: primaryUser.id } }),
        prisma.paymentLog.findFirst({
          where: { reference: yearlyReference, eventStage: 'VERIFICATION_REJECTED' },
        }),
      ]);
      if (updatedUser?.planTier !== 'FREE') {
        throw new Error(`Expected FREE tier preserved after underpayment, got ${updatedUser?.planTier}`);
      }
      if (!rejectedLog || rejectedLog.isVerified || !rejectedLog.failureReason?.includes('Underpayment')) {
        throw new Error(`Expected VERIFICATION_REJECTED PaymentLog entry, got ${JSON.stringify(rejectedLog)}`);
      }
    });

    await assert('Currency tamper attack (USD instead of NGN) is rejected and logged in PaymentLog', async () => {
      const initRes = await request(app)
        .post('/api/v1/payments/subscribe/initialize')
        .set('Authorization', `Bearer ${primaryToken}`)
        .send({ billingCycle: 'monthly' });
      const monthlyRef = initRes.body.data.reference as string;

      verifyOverride = () => ({
        id: '9001003',
        txRef: monthlyRef,
        amount: 4500,
        currency: 'USD',
        status: 'successful',
        paymentType: 'card',
        rawResponse: { data: { id: 9001003, tx_ref: monthlyRef, amount: 4500, currency: 'USD', status: 'successful' } },
      });

      const verifyRes = await request(app)
        .get(`/api/v1/payments/verify/${encodeURIComponent(monthlyRef)}`)
        .set('Authorization', `Bearer ${primaryToken}`);

      if (verifyRes.status !== 400) {
        throw new Error(`Expected 400 on currency tamper, got ${verifyRes.status}`);
      }
      const userAfter = await prisma.user.findUnique({ where: { id: primaryUser.id } });
      if (userAfter?.planTier !== 'FREE') {
        throw new Error('User planTier should remain FREE on currency mismatch');
      }
    });

    await assert('Webhook without valid verif-hash returns 401 and appends WEBHOOK_REJECTED_HASH to PaymentLog', async () => {
      const res = await request(app)
        .post('/api/v1/payments/webhook')
        .set('verif-hash', 'tampered_wrong_hash')
        .send({
          event: 'charge.completed',
          data: { id: 9001004, tx_ref: yearlyReference, amount: 42000, currency: 'NGN', status: 'successful' },
        });

      if (res.status !== 401) {
        throw new Error(`Expected 401 on invalid webhook signature, got ${res.status}`);
      }
      const tamperLog = await prisma.paymentLog.findFirst({
        where: { reference: yearlyReference, eventStage: 'WEBHOOK_REJECTED_HASH' },
      });
      if (!tamperLog || tamperLog.signatureValid !== false || tamperLog.isVerified !== false) {
        throw new Error(`Expected WEBHOOK_REJECTED_HASH PaymentLog, got ${JSON.stringify(tamperLog)}`);
      }
    });

    let activePeriodEndIso = '';

    await assert('Valid webhook triggers zero-trust verification, records GATEWAY_VERIFIED PaymentLog, and upgrades user to PRO', async () => {
      verifyOverride = () => ({
        id: '9001005',
        txRef: yearlyReference,
        amount: 42000,
        currency: 'NGN',
        status: 'successful',
        paymentType: 'card',
        rawResponse: {
          status: 'success',
          data: { id: 9001005, tx_ref: yearlyReference, amount: 42000, currency: 'NGN', status: 'successful' },
        },
      });

      const webhookRes = await request(app)
        .post('/api/v1/payments/webhook')
        .set('verif-hash', 'test_flw_webhook_secret_hash_123456')
        .send({
          event: 'charge.completed',
          data: { id: 9001005, tx_ref: yearlyReference, status: 'successful' },
        });

      if (webhookRes.status !== 200 || !webhookRes.body.data?.processed) {
        throw new Error(`Expected 200 processed webhook, got ${webhookRes.status}: ${JSON.stringify(webhookRes.body)}`);
      }

      const [updatedUser, payment, subscription, verifiedLog, activatedLog] = await Promise.all([
        prisma.user.findUnique({ where: { id: primaryUser.id } }),
        prisma.payment.findUnique({ where: { reference: yearlyReference } }),
        prisma.subscription.findFirst({ where: { userId: primaryUser.id, status: 'ACTIVE' } }),
        prisma.paymentLog.findFirst({
          where: { reference: yearlyReference, eventStage: 'GATEWAY_VERIFIED', isVerified: true },
        }),
        prisma.paymentLog.findFirst({
          where: { reference: yearlyReference, eventStage: 'SUBSCRIPTION_ACTIVATED', isVerified: true },
        }),
      ]);

      if (updatedUser?.planTier !== 'PRO') {
        throw new Error(`Expected User.planTier to be PRO, got ${updatedUser?.planTier}`);
      }
      if (payment?.status !== 'SUCCESSFUL' || payment.flutterwaveTransactionId !== '9001005') {
        throw new Error(`Expected SUCCESSFUL Payment record, got ${JSON.stringify(payment)}`);
      }
      if (!subscription || subscription.billingCycle !== 'YEARLY' || subscription.amount !== 42000) {
        throw new Error(`Expected ACTIVE YEARLY Subscription, got ${JSON.stringify(subscription)}`);
      }
      if (!verifiedLog || !activatedLog) {
        throw new Error('Expected GATEWAY_VERIFIED and SUBSCRIPTION_ACTIVATED PaymentLog records');
      }
      activePeriodEndIso = subscription.currentPeriodEnd.toISOString();
    });

    await assert('Duplicate webhook & verify calls are idempotent and do not double-extend subscription', async () => {
      const replayRes = await request(app)
        .post('/api/v1/payments/webhook')
        .set('verif-hash', 'test_flw_webhook_secret_hash_123456')
        .send({
          event: 'charge.completed',
          data: { id: 9001005, tx_ref: yearlyReference, status: 'successful' },
        });

      if (replayRes.status !== 200) {
        throw new Error(`Expected 200 on duplicate webhook replay, got ${replayRes.status}`);
      }

      const verifyRes = await request(app)
        .get(`/api/v1/payments/verify/${encodeURIComponent(yearlyReference)}`)
        .set('Authorization', `Bearer ${primaryToken}`);

      if (verifyRes.status !== 200 || !verifyRes.body.data?.verified || verifyRes.body.data?.planTier !== 'PRO') {
        throw new Error(`Expected verified PRO response on idempotent verify, got ${JSON.stringify(verifyRes.body)}`);
      }

      const [subs, replayLogs] = await Promise.all([
        prisma.subscription.findMany({ where: { userId: primaryUser.id } }),
        prisma.paymentLog.findMany({ where: { reference: yearlyReference, eventStage: 'REPLAY_IDEMPOTENT' } }),
      ]);
      if (subs.length !== 1 || subs[0].currentPeriodEnd.toISOString() !== activePeriodEndIso) {
        throw new Error('Subscription period should not extend on duplicate replay');
      }
      if (replayLogs.length < 1) {
        throw new Error('Expected REPLAY_IDEMPOTENT PaymentLog entries');
      }
    });

    await assert('IDOR protection: other user cannot verify or view primary user PaymentLogs', async () => {
      const verifyOtherRes = await request(app)
        .get(`/api/v1/payments/verify/${encodeURIComponent(yearlyReference)}`)
        .set('Authorization', `Bearer ${otherToken}`);
      if (verifyOtherRes.status !== 403) {
        throw new Error(`Expected 403 on cross-user verify, got ${verifyOtherRes.status}`);
      }

      const logsRes = await request(app)
        .get('/api/v1/payments/logs')
        .set('Authorization', `Bearer ${otherToken}`);
      if (logsRes.status !== 200 || logsRes.body.data.length !== 0) {
        throw new Error(`Expected empty PaymentLogs for other user, got ${JSON.stringify(logsRes.body)}`);
      }
    });

    await assert('GET /api/v1/payments/callback verifies transaction, strips malformed query string, logs CALLBACK_VERIFIED, and updates /auth/me activeBillingCycle', async () => {
      const initCallbackRes = await request(app)
        .post('/api/v1/payments/subscribe/initialize')
        .set('Authorization', `Bearer ${otherToken}`)
        .send({ billingCycle: 'yearly' });
      const cbRef = initCallbackRes.body.data.reference as string;

      verifyOverride = () => ({
        id: '9001006',
        txRef: cbRef,
        amount: 42000,
        currency: 'NGN',
        status: 'successful',
        paymentType: 'banktransfer',
        rawResponse: {
          status: 'success',
          data: { id: 9001006, tx_ref: cbRef, amount: 42000, currency: 'NGN', status: 'successful' },
        },
      });

      const callbackRes = await request(app)
        .get(
          `/api/v1/payments/callback?tx_ref=${encodeURIComponent(`${cbRef}?status=completed`)}&transaction_id=9001006&status=successful`
        )
        .set('Accept', 'application/json');

      if (callbackRes.status !== 200 || !callbackRes.body.data?.verified) {
        throw new Error(`Expected verified callback response, got ${callbackRes.status}: ${JSON.stringify(callbackRes.body)}`);
      }

      const [cbReceived, cbVerified, meRes] = await Promise.all([
        prisma.paymentLog.findFirst({ where: { reference: cbRef, eventStage: 'CALLBACK_RECEIVED' } }),
        prisma.paymentLog.findFirst({
          where: { reference: cbRef, eventStage: 'CALLBACK_VERIFIED', isVerified: true },
        }),
        request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${otherToken}`),
      ]);

      if (!cbReceived || !cbVerified) {
        throw new Error('Expected CALLBACK_RECEIVED and CALLBACK_VERIFIED entries in payment_logs');
      }
      if (meRes.body.data?.planTier !== 'PRO' || meRes.body.data?.activeBillingCycle !== 'yearly') {
        throw new Error(`Expected /auth/me to reflect PRO yearly plan, got ${JSON.stringify(meRes.body.data)}`);
      }
    });

    await assert('Active subscriber can downgrade from Yearly to Monthly cleanly and cancel with optional feedback reason', async () => {
      const downgradeRes = await request(app)
        .post('/api/v1/payments/subscription/change-plan')
        .set('Authorization', `Bearer ${otherToken}`)
        .send({ targetPlan: 'monthly' });

      if (downgradeRes.status !== 200 || downgradeRes.body.data?.activeBillingCycle !== 'monthly') {
        throw new Error(`Expected downgrade to monthly, got ${downgradeRes.status}: ${JSON.stringify(downgradeRes.body)}`);
      }

      const meAfterDowngrade = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${otherToken}`);
      if (meAfterDowngrade.body.data?.activeBillingCycle !== 'monthly') {
        throw new Error('Expected /auth/me to reflect downgraded monthly billing cycle');
      }

      const cancelRes = await request(app)
        .post('/api/v1/payments/subscription/cancel')
        .set('Authorization', `Bearer ${otherToken}`)
        .send({ reason: 'Moving to another city soon' });

      if (
        cancelRes.status !== 200 ||
        cancelRes.body.data?.planTier !== 'FREE' ||
        cancelRes.body.data?.subscription?.cancellationReason !== 'Moving to another city soon'
      ) {
        throw new Error(`Expected clean cancellation with feedback stored, got ${JSON.stringify(cancelRes.body)}`);
      }

      const [subMeRes, cancelLog] = await Promise.all([
        request(app).get('/api/v1/payments/subscription/me').set('Authorization', `Bearer ${otherToken}`),
        prisma.paymentLog.findFirst({
          where: { userId: otherUser.id, eventStage: 'SUBSCRIPTION_CANCELLED' },
        }),
      ]);

      if (subMeRes.body.data?.subscription?.cancellationReason !== 'Moving to another city soon') {
        throw new Error('Expected /payments/subscription/me to expose cancellationReason for Billing modal');
      }
      if (!cancelLog) {
        throw new Error('Expected SUBSCRIPTION_CANCELLED entry in payment_logs');
      }
    });

    await assert('Payment rate limiter enforces limit (429 TOO_MANY_REQUESTS) beyond 10 requests', async () => {
      let limitedHit = false;
      for (let i = 0; i < 12; i++) {
        const res = await request(app)
          .get(`/api/v1/payments/verify/${encodeURIComponent(yearlyReference)}`)
          .set('Authorization', `Bearer ${primaryToken}`)
          .set('x-enforce-rate-limit', 'true');
        if (res.status === 429) {
          limitedHit = true;
          break;
        }
      }
      if (!limitedHit) {
        throw new Error('Expected 429 TOO_MANY_REQUESTS after exceeding paymentRateLimiter');
      }
    });
  } finally {
    paymentService.setGatewayClient(undefined);
    if (createdUserIds.length > 0) {
      await prisma.paymentLog.deleteMany({ where: { userId: { in: createdUserIds } } });
      await prisma.subscription.deleteMany({ where: { userId: { in: createdUserIds } } });
      await prisma.payment.deleteMany({ where: { userId: { in: createdUserIds } } });
      await prisma.notification.deleteMany({ where: { userId: { in: createdUserIds } } });
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }
    await disconnectDatabase();
  }

  console.log('\n================================================================');
  console.log(`PAYMENT & PAYMENTLOG TEST RESULTS: ${passed} passed, ${failed} failed`);
  console.log('================================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runPaymentTests().catch((err) => {
  console.error('Payment test runner error:', err);
  process.exit(1);
});
