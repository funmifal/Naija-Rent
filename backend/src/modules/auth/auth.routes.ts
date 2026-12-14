import { Router } from 'express';
import { authController } from './auth.controller';
import { validateRequest } from '../../middleware/validate';
import { requireAuth, optionalAuth } from '../../middleware/auth';
import { authRateLimiter, passwordResetRateLimiter } from '../../middleware/rate-limiter';
import {
  registerSchema,
  loginSchema,
  refreshTokenSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  verifyEmailSchema,
  verifyEmailLinkSchema,
  resendVerificationSchema,
  updateProfileSchema,
  changePasswordSchema,
  demoLoginSchema,
} from './auth.schemas';

export const authRouter = Router();

authRouter.post(
  '/register',
  authRateLimiter,
  validateRequest({ body: registerSchema }),
  (req, res, next) => void authController.register(req, res, next)
);

authRouter.post(
  '/verify-email',
  requireAuth,
  authRateLimiter,
  validateRequest({ body: verifyEmailSchema }),
  (req, res, next) => void authController.verifyEmail(req, res, next)
);

authRouter.post(
  '/resend-verification',
  optionalAuth,
  passwordResetRateLimiter,
  validateRequest({ body: resendVerificationSchema }),
  (req, res, next) => void authController.resendVerification(req, res, next)
);

authRouter.post(
  '/login',
  authRateLimiter,
  validateRequest({ body: loginSchema }),
  (req, res, next) => void authController.login(req, res, next)
);

authRouter.post(
  '/demo-login',
  authRateLimiter,
  validateRequest({ body: demoLoginSchema }),
  (req, res, next) => void authController.demoLogin(req, res, next)
);

authRouter.get(
  '/verify-email-link',
  authRateLimiter,
  validateRequest({ query: verifyEmailLinkSchema }),
  (req, res, next) => void authController.verifyEmailLink(req, res, next)
);

authRouter.post(
  '/verify-email-link',
  authRateLimiter,
  validateRequest({ body: verifyEmailLinkSchema }),
  (req, res, next) => void authController.verifyEmailLink(req, res, next)
);

authRouter.post(
  '/refresh',
  authRateLimiter,
  validateRequest({ body: refreshTokenSchema }),
  (req, res, next) => void authController.refreshToken(req, res, next)
);

authRouter.post(
  '/logout',
  (req, res, next) => void authController.logout(req, res, next)
);

authRouter.get(
  '/csrf',
  (req, res) => void authController.csrfToken(req, res)
);

authRouter.post(
  '/forgot-password',
  passwordResetRateLimiter,
  validateRequest({ body: forgotPasswordSchema }),
  (req, res, next) => void authController.forgotPassword(req, res, next)
);

authRouter.post(
  '/reset-password',
  passwordResetRateLimiter,
  validateRequest({ body: resetPasswordSchema }),
  (req, res, next) => void authController.resetPassword(req, res, next)
);

authRouter.get(
  '/me',
  requireAuth,
  (req, res, next) => void authController.getMe(req, res, next)
);

authRouter.patch(
  '/me',
  requireAuth,
  validateRequest({ body: updateProfileSchema }),
  (req, res, next) => void authController.updateProfile(req, res, next)
);

authRouter.post(
  '/change-password',
  requireAuth,
  passwordResetRateLimiter,
  validateRequest({ body: changePasswordSchema }),
  (req, res, next) => void authController.changePassword(req, res, next)
);
