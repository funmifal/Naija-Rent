import { Request, Response, NextFunction } from 'express';
import { authService } from './auth.service';
import { env } from '../../config/env';
import { appendSetCookie, clearCookie, getCookie } from '../../middleware/cookies';
import { getOrCreateCsrfToken } from '../../middleware/csrf';
import {
  RegisterInput,
  LoginInput,
  RefreshTokenInput,
  ForgotPasswordInput,
  ResetPasswordInput,
  VerifyEmailInput,
  VerifyEmailLinkInput,
  ResendVerificationInput,
  UpdateProfileInput,
  ChangePasswordInput,
  DemoLoginInput,
} from './auth.schemas';

const ACCESS_COOKIE = 'hr_access';
const REFRESH_COOKIE = 'hr_refresh';

function isProd(): boolean {
  return env.NODE_ENV === 'production';
}

function useSecureCookies(): boolean {
  if (env.COOKIE_SECURE === 'true') return true;
  if (env.COOKIE_SECURE === 'false') return false;
  return isProd();
}

function cookieBaseOptions() {
  return {
    secure: useSecureCookies(),
    sameSite: env.COOKIE_SAMESITE,
    domain: env.COOKIE_DOMAIN?.trim() || undefined,
    path: '/' as const,
  };
}

function setAuthCookies(res: Response, accessToken: string, refreshToken: string): void {
  const base = cookieBaseOptions();
  // Access token cookie: short-lived, HttpOnly
  appendSetCookie(res, ACCESS_COOKIE, accessToken, {
    ...base,
    httpOnly: true,
    maxAgeMs: 15 * 60 * 1000, // matches access token TTL (15m)
  });
  // Refresh token cookie: HttpOnly, scoped to auth refresh/logout path + root for logout convenience
  appendSetCookie(res, REFRESH_COOKIE, refreshToken, {
    ...base,
    httpOnly: true,
    path: '/api/v1/auth',
    maxAgeMs: env.JWT_REFRESH_EXPIRATION_DAYS * 24 * 60 * 60 * 1000,
  });
}

function clearAuthCookies(res: Response): void {
  const base = cookieBaseOptions();
  clearCookie(res, ACCESS_COOKIE, { ...base, httpOnly: true, path: '/' });
  clearCookie(res, REFRESH_COOKIE, { ...base, httpOnly: true, path: '/api/v1/auth' });
  // also clear legacy/root-scoped refresh cookie if any
  clearCookie(res, REFRESH_COOKIE, { ...base, httpOnly: true, path: '/' });
}

export class AuthController {
  async register(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const input = req.body as RegisterInput;
      const ipAddress = req.ip || req.socket.remoteAddress;
      const deviceInfo = req.headers['user-agent'];
      const result = await authService.register(input, ipAddress, deviceInfo);

      // Web cookie auth (HttpOnly) + CSRF bootstrap; mobile continues using JSON tokens.
      setAuthCookies(res, result.accessToken, result.refreshToken);
      const csrfToken = getOrCreateCsrfToken(req, res);

      res.status(201).json({
        success: true,
        data: { ...result, csrfToken },
      });
    } catch (error) {
      next(error);
    }
  }

  async verifyEmail(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const input = req.body as VerifyEmailInput;
      const userId = req.user!.id;
      const user = await authService.verifyEmail(userId, input);

      res.status(200).json({
        success: true,
        message: 'Email verified successfully.',
        data: { user },
      });
    } catch (error) {
      next(error);
    }
  }

  async verifyEmailLink(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const input = (req.method === 'GET' ? req.query : req.body) as unknown as VerifyEmailLinkInput;
      const token = typeof (input as { token?: unknown }).token === 'string' ? (input as { token: string }).token : '';

      // GET is safe/idempotent: validate only (NO token consumption, NO verification).
      // This prevents email scanners/link previews from verifying accounts.
      if (req.method === 'GET') {
        const result = await authService.validateEmailLinkToken(token);
        if (!result.valid) {
          res.status(400).json({
            success: false,
            error: { code: 'INVALID_VERIFICATION_LINK', message: 'This verification link is invalid, expired, or has already been used.' },
          });
          return;
        }
        res.status(200).json({
          success: true,
          message: 'Verification link is valid. Confirm verification to continue.',
          data: { requiresConfirmation: true },
        });
        return;
      }

      // POST requires explicit user confirmation and consumes the single-use token.
      const user = await authService.verifyEmailLinkToken(token);
      res.status(200).json({
        success: true,
        message: 'Email verified successfully.',
        data: { user },
      });
    } catch (error) {
      next(error);
    }
  }

  async demoLogin(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const input = req.body as DemoLoginInput;
      const ipAddress = req.ip || req.socket.remoteAddress;
      const deviceInfo = req.headers['user-agent'];
      const result = await authService.loginDemoUser(input, ipAddress, deviceInfo);

      setAuthCookies(res, result.accessToken, result.refreshToken);
      const csrfToken = getOrCreateCsrfToken(req, res);

      res.status(200).json({
        success: true,
        data: { ...result, csrfToken },
      });
    } catch (error) {
      next(error);
    }
  }

  async resendVerification(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const input = req.body as ResendVerificationInput;
      const result = await authService.resendVerificationEmail(input, req.user?.email);

      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }

  async login(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const input = req.body as LoginInput;
      const ipAddress = req.ip || req.socket.remoteAddress;
      const deviceInfo = req.headers['user-agent'];

      const result = await authService.login(input, ipAddress, deviceInfo);

      setAuthCookies(res, result.accessToken, result.refreshToken);
      const csrfToken = getOrCreateCsrfToken(req, res);

      res.status(200).json({
        success: true,
        data: { ...result, csrfToken },
      });
    } catch (error) {
      next(error);
    }
  }

  async refreshToken(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      // Mobile: refreshToken in body. Web: HttpOnly refresh cookie.
      const bodyToken = (req.body as Partial<RefreshTokenInput> | undefined)?.refreshToken;
      const cookieToken = getCookie(req, REFRESH_COOKIE);
      const refreshToken = bodyToken || cookieToken;
      if (!refreshToken) {
        res.status(400).json({ success: false, error: { code: 'BAD_REQUEST', message: 'Refresh token is required' } });
        return;
      }

      const ipAddress = req.ip || req.socket.remoteAddress;
      const deviceInfo = req.headers['user-agent'];

      const result = await authService.refreshTokens(refreshToken, ipAddress, deviceInfo);

      setAuthCookies(res, result.accessToken, result.refreshToken);
      const csrfToken = getOrCreateCsrfToken(req, res);

      res.status(200).json({
        success: true,
        data: { ...result, csrfToken },
      });
    } catch (error) {
      next(error);
    }
  }

  async logout(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const bodyToken = (req.body?.refreshToken as string | undefined);
      const cookieToken = getCookie(req, REFRESH_COOKIE);
      const refreshToken = bodyToken || cookieToken;
      const result = await authService.logout(refreshToken);

      clearAuthCookies(res);
      // rotate/ensure CSRF cookie exists for subsequent anon/web flows
      getOrCreateCsrfToken(req, res);

      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }

  async csrfToken(req: Request, res: Response): Promise<void> {
    const csrfToken = getOrCreateCsrfToken(req, res);
    res.status(200).json({ success: true, data: { csrfToken } });
  }

  async forgotPassword(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const input = req.body as ForgotPasswordInput;
      const result = await authService.forgotPassword(input);

      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }

  async resetPassword(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const input = req.body as ResetPasswordInput;
      const result = await authService.resetPassword(input);

      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }

  async getMe(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      // Identity derived strictly from trusted JWT context (req.user)
      const user = await authService.getProfile(req.user!.id);

      res.status(200).json({
        success: true,
        data: user,
      });
    } catch (error) {
      next(error);
    }
  }

  async updateProfile(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const input = req.body as UpdateProfileInput;
      const user = await authService.updateProfile(req.user!.id, input);

      res.status(200).json({
        success: true,
        data: user,
      });
    } catch (error) {
      next(error);
    }
  }

  async changePassword(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const input = req.body as ChangePasswordInput;
      const result = await authService.changePassword(req.user!.id, input);

      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
}

export const authController = new AuthController();
