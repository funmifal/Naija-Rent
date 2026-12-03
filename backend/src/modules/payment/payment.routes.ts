import { Router } from 'express';
import { paymentController } from './payment.controller';
import { requireAuth } from '../../middleware/auth';
import { validateRequest } from '../../middleware/validate';
import { paymentRateLimiter, paymentWebhookRateLimiter } from '../../middleware/rate-limiter';
import {
  cancelSubscriptionSchema,
  changeSubscriptionPlanSchema,
  initializeSubscriptionSchema,
  verifyPaymentParamsSchema,
  verifyPaymentQuerySchema,
} from './payment.schemas';

export const paymentRouter = Router();

paymentRouter.post(
  '/subscribe/initialize',
  requireAuth,
  paymentRateLimiter,
  validateRequest({ body: initializeSubscriptionSchema }),
  (req, res, next) => void paymentController.initializeSubscription(req, res, next)
);

paymentRouter.get(
  '/callback',
  paymentWebhookRateLimiter,
  (req, res, next) => void paymentController.handleCallback(req, res, next)
);

paymentRouter.get(
  '/verify/:reference',
  requireAuth,
  paymentRateLimiter,
  validateRequest({
    params: verifyPaymentParamsSchema,
    query: verifyPaymentQuerySchema,
  }),
  (req, res, next) => void paymentController.verifyPayment(req, res, next)
);

paymentRouter.get(
  '/subscription/me',
  requireAuth,
  (req, res, next) => void paymentController.getMySubscription(req, res, next)
);

paymentRouter.post(
  '/subscription/change-plan',
  requireAuth,
  paymentRateLimiter,
  validateRequest({ body: changeSubscriptionPlanSchema }),
  (req, res, next) => void paymentController.changeSubscriptionPlan(req, res, next)
);

paymentRouter.post(
  '/subscription/cancel',
  requireAuth,
  paymentRateLimiter,
  validateRequest({ body: cancelSubscriptionSchema }),
  (req, res, next) => void paymentController.cancelSubscription(req, res, next)
);

paymentRouter.get(
  '/logs',
  requireAuth,
  (req, res, next) => void paymentController.getMyPaymentLogs(req, res, next)
);

paymentRouter.post(
  '/webhook',
  paymentWebhookRateLimiter,
  (req, res, next) => void paymentController.handleWebhook(req, res, next)
);
