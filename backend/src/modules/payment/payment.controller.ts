import { Request, Response, NextFunction } from 'express';
import { paymentService } from './payment.service';
import {
  CancelSubscriptionInput,
  ChangeSubscriptionPlanInput,
  InitializeSubscriptionInput,
  VerifyPaymentQuery,
} from './payment.schemas';

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function renderCallbackPage(params: {
  title: string;
  heading: string;
  message: string;
  redirectTarget: string;
  verified: boolean;
}): string {
  const safeRedirect = escapeHtml(params.redirectTarget);
  const badge = params.verified ? 'Payment Verified' : 'Checkout Status';
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="referrer" content="no-referrer" />
  <title>${escapeHtml(params.title)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background: #FAF9F6; color: #26302C; margin: 0; padding: 24px; display: flex; align-items: center; justify-content: center; min-height: 100vh; }
    .card { max-width: 440px; width: 100%; background: #FFFFFF; border: 1px solid #E2E6E2; border-radius: 16px; padding: 28px; text-align: center; }
    .badge { display: inline-block; padding: 6px 14px; border-radius: 999px; background: #F1F3F1; color: #26302C; font-weight: 600; font-size: 12px; border: 1px solid #E2E6E2; margin-bottom: 14px; }
    h1 { font-size: 22px; margin: 0 0 10px; }
    p { font-size: 14px; color: #68736E; line-height: 1.5; margin: 0 0 20px; }
    a.btn { display: inline-block; background: #315C4A; color: #FFFFFF; text-decoration: none; font-weight: 600; padding: 12px 20px; border-radius: 12px; }
  </style>
</head>
<body>
  <div class="card">
    <div class="badge">${badge}</div>
    <h1>${escapeHtml(params.heading)}</h1>
    <p>${escapeHtml(params.message)}</p>
    <a class="btn" href="${safeRedirect}">Return to House Rental App</a>
  </div>
</body>
</html>`;
}

export class PaymentController {
  async initializeSubscription(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = req.user!.id;
      const input = req.body as InitializeSubscriptionInput;
      const ipAddress = req.ip || req.socket.remoteAddress;

      const result = await paymentService.initializeSubscription(userId, input, ipAddress);

      res.status(201).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  async verifyPayment(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = req.user!.id;
      const reference = String(req.params.reference);
      const query = req.query as VerifyPaymentQuery;
      const transactionId = query.transaction_id || query.transactionId;
      const ipAddress = req.ip || req.socket.remoteAddress;

      const result = await paymentService.verifySubscriptionForUser(
        userId,
        reference,
        transactionId,
        ipAddress
      );

      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  async handleCallback(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.setHeader('Referrer-Policy', 'no-referrer');
      res.setHeader('Cache-Control', 'no-store');

      const ipAddress = req.ip || req.socket.remoteAddress;
      const result = await paymentService.handleCallback(
        req.query as Record<string, unknown>,
        ipAddress
      );

      if (req.headers.accept?.includes('application/json')) {
        res.status(result.verified ? 200 : 400).json({
          success: result.verified,
          data: result,
        });
        return;
      }

      res.status(200).send(
        renderCallbackPage({
          title: result.verified ? 'Payment Verified — House Rental' : 'Checkout Update — House Rental',
          heading: result.verified
            ? 'Payment Successful'
            : result.cancelled
              ? 'Checkout Cancelled'
              : 'Payment Verification Issue',
          message: result.message,
          redirectTarget: result.redirectTarget,
          verified: result.verified,
        })
      );
    } catch (error) {
      next(error);
    }
  }

  async handleWebhook(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const rawHash = req.headers['verif-hash'];
      const verifHash = Array.isArray(rawHash) ? rawHash[0] : rawHash;
      const payload = (req.body || {}) as Record<string, unknown>;
      const ipAddress = req.ip || req.socket.remoteAddress;

      const result = await paymentService.handleWebhook(verifHash, payload, ipAddress);

      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  async changeSubscriptionPlan(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = req.user!.id;
      const input = req.body as ChangeSubscriptionPlanInput;
      const ipAddress = req.ip || req.socket.remoteAddress;

      const result = await paymentService.changeSubscriptionPlan(userId, input, ipAddress);

      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  async cancelSubscription(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = req.user!.id;
      const input = req.body as CancelSubscriptionInput;
      const ipAddress = req.ip || req.socket.remoteAddress;

      const result = await paymentService.cancelSubscription(userId, input, ipAddress);

      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  async getMySubscription(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = req.user!.id;
      const result = await paymentService.getMySubscription(userId);

      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  async getMyPaymentLogs(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = req.user!.id;
      const reference = typeof req.query.reference === 'string' ? req.query.reference : undefined;
      const logs = await paymentService.getPaymentLogsForUser(userId, reference);

      res.status(200).json({
        success: true,
        data: logs,
      });
    } catch (error) {
      next(error);
    }
  }
}

export const paymentController = new PaymentController();
