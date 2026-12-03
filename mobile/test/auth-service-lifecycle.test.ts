import { authService } from '../src/services/api/authService';

export async function runAuthServiceLifecycleTests(): Promise<{ name: string; passed: boolean; error?: string }> {
  const originalFetch = global.fetch;

  try {
    // 1. Registration Success & 409 Conflict
    global.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();

      if (url.includes('/auth/register')) {
        const body = JSON.parse((init?.body as string) || '{}');

        if (body.email === 'duplicate@example.com') {
          return {
            ok: false,
            status: 409,
            json: async () => ({
              success: false,
              error: {
                code: 'CONFLICT',
                message: 'An account with this email already exists',
              },
            }),
          } as unknown as Response;
        }

        return {
          ok: true,
          status: 201,
          json: async () => ({
            success: true,
            data: {
              user: {
                id: 'u_new_1',
                email: body.email,
                name: body.name,
                role: body.role,
                phone: body.phone,
                avatarUrl: null,
                isSuspended: false,
                isEmailVerified: false,
              },
              accessToken: 'jwt_access_new',
              refreshToken: 'jwt_refresh_new',
            },
          }),
        } as unknown as Response;
      }

      if (url.includes('/auth/verify-email')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            message: 'Email verified successfully.',
            data: {
              user: {
                id: 'u_new_1',
                email: 'adewale@example.com',
                name: 'Adewale Adeleke',
                role: 'LANDLORD',
                phone: '+2348022223333',
                avatarUrl: null,
                isSuspended: false,
                isEmailVerified: true,
              },
            },
          }),
        } as unknown as Response;
      }

      if (url.includes('/auth/resend-verification')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            message: 'A fresh verification link has been sent.',
          }),
        } as unknown as Response;
      }

      throw new Error(`Unexpected fetch: ${url}`);
    };

    // Test 201 Created returning initial session + verifyEmail + resendVerification
    const regSuccess = await authService.register({
      name: 'Adewale Adeleke',
      email: 'adewale@example.com',
      role: 'LANDLORD',
      password: 'SecurePassword123!',
      phone: '+2348022223333',
    });

    if (
      !regSuccess.success ||
      !regSuccess.data?.accessToken ||
      regSuccess.data?.user.role !== 'LANDLORD' ||
      regSuccess.data?.user.isEmailVerified !== false
    ) {
      throw new Error(`Register failed: ${JSON.stringify(regSuccess)}`);
    }

    const verifySuccess = await authService.verifyEmail('482910');
    if (!verifySuccess.success || verifySuccess.data?.user.isEmailVerified !== true) {
      throw new Error(`Verify email failed: ${JSON.stringify(verifySuccess)}`);
    }

    const resendSuccess = await authService.resendVerification('adewale@example.com');
    if (!resendSuccess.success) {
      throw new Error(`Resend verification failed: ${JSON.stringify(resendSuccess)}`);
    }

    // Test 409 Conflict
    const regConflict = await authService.register({
      name: 'Duplicate User',
      email: 'duplicate@example.com',
      role: 'TENANT',
      password: 'SecurePassword123!',
    });

    if (regConflict.success || regConflict.error?.code !== 'CONFLICT') {
      throw new Error(`Expected conflict error, got: ${JSON.stringify(regConflict)}`);
    }

    // 2. Login Success & 401 Invalid Credentials
    global.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();

      if (url.includes('/auth/login')) {
        const body = JSON.parse((init?.body as string) || '{}');

        if (body.password === 'WrongPassword') {
          return {
            ok: false,
            status: 401,
            json: async () => ({
              success: false,
              error: {
                code: 'UNAUTHORIZED',
                message: 'Invalid email or password',
              },
            }),
          } as unknown as Response;
        }

        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            data: {
              user: {
                id: 'u_logged_in',
                email: body.email,
                name: 'Logged In User',
                role: 'TENANT',
                phone: null,
                avatarUrl: null,
                isSuspended: false,
              },
              accessToken: 'jwt_access_login',
              refreshToken: 'jwt_refresh_login',
            },
          }),
        } as unknown as Response;
      }

      throw new Error(`Unexpected fetch: ${url}`);
    };

    const loginSuccess = await authService.login({
      email: 'user@example.com',
      password: 'CorrectPassword1!',
    });

    if (!loginSuccess.success || !loginSuccess.data?.accessToken) {
      throw new Error(`Login success failed: ${JSON.stringify(loginSuccess)}`);
    }

    const loginFailure = await authService.login({
      email: 'user@example.com',
      password: 'WrongPassword',
    });

    if (loginFailure.success || loginFailure.error?.code !== 'UNAUTHORIZED') {
      throw new Error(`Expected unauthorized error on invalid password, got: ${JSON.stringify(loginFailure)}`);
    }

    // 3. Forgot Password generic response & 429 rate limit
    global.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();

      if (url.includes('/auth/forgot-password')) {
        const body = JSON.parse((init?.body as string) || '{}');

        if (body.email === 'ratelimit@example.com') {
          return {
            ok: false,
            status: 429,
            json: async () => ({
              success: false,
              error: {
                code: 'RATE_LIMIT_EXCEEDED',
                message: 'Too many password reset requests',
              },
            }),
          } as unknown as Response;
        }

        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            message: 'If that email address is associated with an account, password reset instructions have been sent.',
          }),
        } as unknown as Response;
      }

      throw new Error(`Unexpected fetch: ${url}`);
    };

    const forgotRes = await authService.forgotPassword({ email: 'anyuser@example.com' });
    if (!forgotRes.success || !forgotRes.data?.message.includes('associated with an account')) {
      throw new Error(`Forgot password generic response failed: ${JSON.stringify(forgotRes)}`);
    }

    const rateLimitRes = await authService.forgotPassword({ email: 'ratelimit@example.com' });
    if (rateLimitRes.success || rateLimitRes.error?.status !== 429) {
      throw new Error('Expected 429 rate limit');
    }

    // 4. Password Reset Success & 400 Bad Request
    global.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();

      if (url.includes('/auth/reset-password')) {
        const body = JSON.parse((init?.body as string) || '{}');

        if (body.token === 'expired_token') {
          return {
            ok: false,
            status: 400,
            json: async () => ({
              success: false,
              error: {
                code: 'BAD_REQUEST',
                message: 'Invalid or expired password reset token',
              },
            }),
          } as unknown as Response;
        }

        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            message: 'Password has been successfully reset. Please log in with your new password.',
          }),
        } as unknown as Response;
      }

      throw new Error(`Unexpected fetch: ${url}`);
    };

    const resetSuccess = await authService.resetPassword({
      token: 'valid_single_use_token',
      newPassword: 'BrandNewPassword123#',
    });

    if (!resetSuccess.success || !resetSuccess.data?.message.includes('successfully reset')) {
      throw new Error(`Reset password failed: ${JSON.stringify(resetSuccess)}`);
    }

    const resetFail = await authService.resetPassword({
      token: 'expired_token',
      newPassword: 'BrandNewPassword123#',
    });

    if (resetFail.success || resetFail.error?.code !== 'BAD_REQUEST') {
      throw new Error('Expected 400 Bad Request on expired reset token');
    }

    // 5. Logout
    global.fetch = async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();

      if (url.includes('/auth/logout')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            message: 'Logged out successfully',
          }),
        } as unknown as Response;
      }

      throw new Error(`Unexpected fetch: ${url}`);
    };

    const logoutRes = await authService.logout('test_refresh_to_revoke');
    if (!logoutRes.success || !logoutRes.data?.message.includes('Logged out successfully')) {
      throw new Error(`Logout failed: ${JSON.stringify(logoutRes)}`);
    }

    return { name: 'Authentication API Service & Lifecycle Contracts', passed: true };
  } catch (err) {
    return { name: 'Authentication API Service & Lifecycle Contracts', passed: false, error: (err as Error).message };
  } finally {
    global.fetch = originalFetch;
  }
}
