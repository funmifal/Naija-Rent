import './setup';

import request from 'supertest';
import { app } from '../src/app';
import { prisma, connectDatabase, disconnectDatabase } from '../src/lib/prisma';
import { requireAuth, requireRole } from '../src/middleware/auth';
import { generateAccessToken, hashToken } from '../src/utils/token';
import { getActiveEmailService, MockEmailService } from '../src/lib/email';
import { emailVerificationWorker } from '../src/lib/email/verification-job.worker';

let testUserCounter = 0;
function getUniqueEmail(prefix: string = 'user'): string {
  testUserCounter++;
  return `${prefix}_${Date.now()}_${testUserCounter}@test.example.com`;
}

const strongPassword = 'Password123!';
const newStrongPassword = 'NewPassword456#';

let createdUserIds: string[] = [];

async function runTests() {
  console.log('================================================================');
  console.log('   HOUSE RENTAL — AUTHENTICATION & USER MANAGEMENT TEST SUITE   ');
  console.log('================================================================\n');

  await connectDatabase();
  let passed = 0;
  let failed = 0;

  async function assert(desc: string, fn: () => Promise<void>) {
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

  console.log('--- 1. REGISTRATION TESTS ---');

  const mockEmailService = getActiveEmailService() as MockEmailService;
  const extractCodeFromLastEmail = (): string => {
    const sent = mockEmailService.getLastSentEmail();
    if (!sent) {
      throw new Error('Expected verification email to be dispatched');
    }
    const match = sent.text.match(/Verification Code:\s*([0-9]{6})/);
    if (!match?.[1]) {
      throw new Error(`Expected 6-digit verification code in email text, got: ${sent.text}`);
    }
    return match[1];
  };

  let registeredTenantEmail = getUniqueEmail('tenant');
  let registeredTenantTokens: { accessToken: string; refreshToken: string } = { accessToken: '', refreshToken: '' };
  let registeredTenantId = '';
  let initialVerificationCode = '';

  await assert('Valid registration succeeds with 201, returns session with isEmailVerified: false, and queues background verification job', async () => {
    mockEmailService.clear();
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({
        email: registeredTenantEmail,
        password: strongPassword,
        name: 'Chidi Tenant',
        role: 'TENANT',
      });

    if (res.status !== 201) throw new Error(`Expected 201, got ${res.status}: ${JSON.stringify(res.body)}`);
    if (!res.body.success) throw new Error('Expected success: true');
    if (!res.body.data.accessToken || !res.body.data.refreshToken) {
      throw new Error('Expected active session tokens so onboarding flows cleanly into dashboard verification gate');
    }
    if (res.body.data.user.email !== registeredTenantEmail) throw new Error('User email mismatch');
    if (res.body.data.user.role !== 'TENANT') throw new Error('User role mismatch');
    if (res.body.data.user.isEmailVerified !== false) throw new Error('Expected new account isEmailVerified: false');
    if ('passwordHash' in res.body.data.user || 'password' in res.body.data.user) {
      throw new Error('SECURITY VIOLATION: passwordHash exposed in response');
    }

    registeredTenantId = res.body.data.user.id;
    registeredTenantTokens = {
      accessToken: res.body.data.accessToken,
      refreshToken: res.body.data.refreshToken,
    };
    createdUserIds.push(registeredTenantId);

    const queuedJob = await prisma.emailVerificationJob.findFirst({
      where: { userId: registeredTenantId },
      orderBy: { createdAt: 'desc' },
    });
    if (!queuedJob || queuedJob.status !== 'PENDING') {
      throw new Error(`Expected PENDING verification job, got ${queuedJob?.status}`);
    }

    const stats = await emailVerificationWorker.processPendingJobs();
    if (stats.succeeded < 1) {
      throw new Error(`Expected background worker to dispatch email, stats=${JSON.stringify(stats)}`);
    }

    initialVerificationCode = extractCodeFromLastEmail();
    const tempRecords = await prisma.emailVerified.findMany({ where: { userId: registeredTenantId } });
    if (tempRecords.length !== 1 || tempRecords[0].expiresAt <= new Date()) {
      throw new Error(`Expected 1 active temporary EmailVerified record with expiry, got ${tempRecords.length}`);
    }
  });

  await assert('Unverified user can log in to reach dashboard verification gate with isEmailVerified: false', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({
        email: registeredTenantEmail,
        password: strongPassword,
      });

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}: ${JSON.stringify(res.body)}`);
    if (res.body.data?.user?.isEmailVerified !== false) {
      throw new Error('Expected unverified login session user.isEmailVerified to remain false until code confirmed');
    }
  });

  await assert('Resend code, expiry cleanup, attempt lockout cleanup, and temporary EmailVerified deletion on verify', async () => {
    mockEmailService.clear();
    const resendRes = await request(app)
      .post('/api/v1/auth/resend-verification')
      .set('Authorization', `Bearer ${registeredTenantTokens.accessToken}`)
      .send({});

    if (resendRes.status !== 200 || !resendRes.body.success) {
      throw new Error(`Expected 200 on resend-verification, got ${resendRes.status}`);
    }

    await emailVerificationWorker.processPendingJobs();
    const firstFreshCode = extractCodeFromLastEmail();

    // 1. Old replaced code fails
    const wrongOldCode = firstFreshCode === initialVerificationCode ? '000000' : initialVerificationCode;
    const oldCodeRes = await request(app)
      .post('/api/v1/auth/verify-email')
      .set('Authorization', `Bearer ${registeredTenantTokens.accessToken}`)
      .send({ code: wrongOldCode });
    if (oldCodeRes.status !== 400) {
      throw new Error(`Expected 400 for invalidated verification code, got ${oldCodeRes.status}`);
    }

    // 2. Expired code fails and deletes temporary EmailVerified record
    await prisma.emailVerified.updateMany({
      where: { userId: registeredTenantId },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });
    const expiredRes = await request(app)
      .post('/api/v1/auth/verify-email')
      .set('Authorization', `Bearer ${registeredTenantTokens.accessToken}`)
      .send({ code: firstFreshCode });
    if (expiredRes.status !== 400) {
      throw new Error(`Expected 400 for expired code, got ${expiredRes.status}`);
    }
    const remainingAfterExpiry = await prisma.emailVerified.count({ where: { userId: registeredTenantId } });
    if (remainingAfterExpiry !== 0) {
      throw new Error(`Expected expired EmailVerified record to be deleted, found ${remainingAfterExpiry}`);
    }

    // 3. Re-issue fresh code and verify valid code sets isEmailVerified: true AND deletes EmailVerified record
    mockEmailService.clear();
    await request(app)
      .post('/api/v1/auth/resend-verification')
      .set('Authorization', `Bearer ${registeredTenantTokens.accessToken}`)
      .send({});
    await emailVerificationWorker.processPendingJobs();
    const validCode = extractCodeFromLastEmail();

    const verifyRes = await request(app)
      .post('/api/v1/auth/verify-email')
      .set('Authorization', `Bearer ${registeredTenantTokens.accessToken}`)
      .send({ code: validCode });
    if (verifyRes.status !== 200 || verifyRes.body.data?.user?.isEmailVerified !== true) {
      throw new Error(`Expected 200 verified user on POST /auth/verify-email, got ${verifyRes.status}: ${JSON.stringify(verifyRes.body)}`);
    }

    const remainingAfterVerify = await prisma.emailVerified.count({
      where: { userId: registeredTenantId },
    });
    if (remainingAfterVerify !== 0) {
      throw new Error(`SECURITY/CLEANUP VIOLATION: Expected temporary EmailVerified row deleted after verification, found ${remainingAfterVerify}`);
    }

    // Reusing already-verified code must fail (400)
    const reuseRes = await request(app)
      .post('/api/v1/auth/verify-email')
      .set('Authorization', `Bearer ${registeredTenantTokens.accessToken}`)
      .send({ code: validCode });
    if (reuseRes.status !== 400) {
      throw new Error(`Expected 400 on reusing verification code, got ${reuseRes.status}`);
    }
  });

  await assert('Duplicate email registration is rejected with 409 Conflict (case-insensitive)', async () => {
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({
        email: registeredTenantEmail.toUpperCase(),
        password: strongPassword,
        name: 'Chidi Duplicate',
      });

    if (res.status !== 409) throw new Error(`Expected 409, got ${res.status}`);
    if (res.body.error?.code !== 'CONFLICT') throw new Error(`Expected CONFLICT code, got ${res.body.error?.code}`);
  });

  await assert('Mixed-case registration email is normalized and persisted as lowercase', async () => {
    const mixedEmail = `  MixedCase_${Date.now()}@Example.COM  `;
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({
        email: mixedEmail,
        password: strongPassword,
        name: 'Mixed Case User',
      });

    if (res.status !== 201) throw new Error(`Expected 201, got ${res.status}: ${JSON.stringify(res.body)}`);
    if (res.body.data.user.email !== mixedEmail.trim().toLowerCase()) {
      throw new Error(`Expected lowercase normalized email, got ${res.body.data.user.email}`);
    }
    createdUserIds.push(res.body.data.user.id);
  });

  await assert('Invalid email format is rejected with 422 Validation Error', async () => {
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({
        email: 'invalid-email-not-an-email',
        password: strongPassword,
        name: 'Invalid Email User',
      });

    if (res.status !== 422) throw new Error(`Expected 422, got ${res.status}`);
    if (res.body.error?.code !== 'VALIDATION_ERROR') throw new Error('Expected VALIDATION_ERROR code');
  });

  await assert('Weak password is rejected with 422 Validation Error', async () => {
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({
        email: getUniqueEmail('weakpw'),
        password: 'weak', // Missing uppercase, number, symbol, length < 8
        name: 'Weak PW User',
      });

    if (res.status !== 422) throw new Error(`Expected 422, got ${res.status}`);
    if (res.body.error?.code !== 'VALIDATION_ERROR') throw new Error('Expected VALIDATION_ERROR code');
  });

  await assert('Public registration cannot create an ADMIN account', async () => {
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({
        email: getUniqueEmail('fakeadmin'),
        password: strongPassword,
        name: 'Hacker Admin',
        role: 'ADMIN',
      });

    if (res.status !== 422 && res.status !== 400) throw new Error(`Expected 422 or 400, got ${res.status}`);
    if (res.body.success) throw new Error('SECURITY VIOLATION: public registration permitted ADMIN role');
  });

  await assert('Registration rejects single-word or non-alphabetic names with 422 Validation Error', async () => {
    for (const badName of ['Singleword', 'Singleword ', 'Chidi123', 'Ada-Obi']) {
      const res = await request(app)
        .post('/api/v1/auth/register')
        .send({
          email: getUniqueEmail('badname'),
          password: strongPassword,
          name: badName,
        });
      if (res.status !== 422) {
        throw new Error(`Expected 422 for invalid name "${badName}", got ${res.status}`);
      }
    }
  });

  await assert('Registration collects and normalizes 4+ word names (first, multiple middle names, last)', async () => {
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({
        email: getUniqueEmail('multiword'),
        password: strongPassword,
        name: '  Chukwuma   Emeka  Oluwaseun   Adebayo  ',
      });
    if (res.status !== 201) {
      throw new Error(`Expected 201 for 4-word name, got ${res.status}: ${JSON.stringify(res.body)}`);
    }
    if (res.body.data.user.name !== 'Chukwuma Emeka Oluwaseun Adebayo') {
      throw new Error(`Expected normalized 4-word name, got "${res.body.data.user.name}"`);
    }
    createdUserIds.push(res.body.data.user.id);
  });

  console.log('\n--- 2. LOGIN TESTS ---');

  await assert('Valid login succeeds with 200 and returns safe user + tokens', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({
        email: registeredTenantEmail,
        password: strongPassword,
      });

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    if (!res.body.success) throw new Error('Expected success: true');
    if (!res.body.data.accessToken || !res.body.data.refreshToken) throw new Error('Missing session tokens');
    if ('passwordHash' in res.body.data.user) throw new Error('SECURITY VIOLATION: passwordHash exposed');
  });

  await assert('Invalid password fails with 401 Unauthorized', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({
        email: registeredTenantEmail,
        password: 'WrongPassword123!',
      });

    if (res.status !== 401) throw new Error(`Expected 401, got ${res.status}`);
    if (res.body.error?.code !== 'UNAUTHORIZED') throw new Error('Expected UNAUTHORIZED code');
    if (res.body.error?.message !== 'Invalid email or password') {
      throw new Error(`Expected generic error message, got: ${res.body.error?.message}`);
    }
  });

  await assert('Unknown email fails with safe generic 401 (prevents account enumeration)', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({
        email: 'does_not_exist_at_all@test.example.com',
        password: strongPassword,
      });

    if (res.status !== 401) throw new Error(`Expected 401, got ${res.status}`);
    if (res.body.error?.message !== 'Invalid email or password') {
      throw new Error(`Expected generic error message, got: ${res.body.error?.message}`);
    }
  });

  console.log('\n--- 3. REFRESH TOKEN & ROTATION TESTS ---');

  let activeRefreshToken = registeredTenantTokens.refreshToken;
  let rotatedRefreshToken = '';

  await assert('Valid refresh token succeeds and issues new access & refresh token', async () => {
    const res = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: activeRefreshToken });

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}: ${JSON.stringify(res.body)}`);
    if (!res.body.data.accessToken || !res.body.data.refreshToken) throw new Error('Missing rotated tokens');
    if (res.body.data.refreshToken === activeRefreshToken) throw new Error('Refresh token was not rotated');

    rotatedRefreshToken = res.body.data.refreshToken;
  });

  await assert('Previous refresh token is now revoked and cannot be used again', async () => {
    const res = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: activeRefreshToken }); // Old token

    if (res.status !== 401) throw new Error(`Expected 401, got ${res.status}`);
  });

  await assert('Token reuse detection: reusing an old rotated token outside grace window revokes the entire token family', async () => {
    // Simulate an old replay (outside the multi-tab grace window) by aging the revoked token's updatedAt.
    await prisma.refreshToken.updateMany({
      where: { tokenHash: hashToken(activeRefreshToken) },
      data: { updatedAt: new Date(Date.now() - 60_000) },
    });

    // Reuse the old (already-rotated) token again - now treated as real replay.
    const reuseOld = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: activeRefreshToken });
    if (reuseOld.status !== 401) throw new Error(`Expected 401 for replayed old token, got ${reuseOld.status}`);

    // Family must now be revoked; the current rotated token should no longer work.
    const res = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: rotatedRefreshToken });

    if (res.status !== 401) throw new Error(`Expected 401 due to family compromise revocation, got ${res.status}`);
  });

  await assert('Expired refresh token is rejected with 401', async () => {
    // Create an explicitly expired token in database
    const expiredRawToken = 'expired_raw_refresh_token_test_12345';
    const expiredHash = hashToken(expiredRawToken);
    await prisma.refreshToken.create({
      data: {
        userId: registeredTenantId,
        tokenHash: expiredHash,
        family: 'expired-family-uuid',
        expiresAt: new Date(Date.now() - 1000 * 60 * 60), // 1 hour in the past
      },
    });

    const res = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: expiredRawToken });

    if (res.status !== 401) throw new Error(`Expected 401, got ${res.status}`);
  });

  console.log('\n--- 4. LOGOUT TESTS ---');

  let logoutUserEmail = getUniqueEmail('logout');
  let logoutTokens = { accessToken: '', refreshToken: '' };

  await assert('Login for logout test and successful logout', async () => {
    const regRes = await request(app).post('/api/v1/auth/register').send({
      email: logoutUserEmail,
      password: strongPassword,
      name: 'Logout User',
    });
    createdUserIds.push(regRes.body.data.user.id);

    logoutTokens = {
      accessToken: regRes.body.data.accessToken,
      refreshToken: regRes.body.data.refreshToken,
    };

    const logoutRes = await request(app)
      .post('/api/v1/auth/logout')
      .send({ refreshToken: logoutTokens.refreshToken });

    if (logoutRes.status !== 200) throw new Error(`Expected 200, got ${logoutRes.status}`);
    if (!logoutRes.body.success) throw new Error('Expected success: true');
  });

  await assert('Revoked session token cannot be refreshed after logout', async () => {
    const res = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: logoutTokens.refreshToken });

    if (res.status !== 401) throw new Error(`Expected 401, got ${res.status}`);
  });

  console.log('\n--- 5. PASSWORD RESET TESTS ---');

  let resetUserEmail = getUniqueEmail('resetpw');
  let resetUserId = '';
  let issuedResetToken = '';

  await assert('Forgot password request succeeds with generic response for registered user and dispatches email', async () => {
    mockEmailService.clear();
    const regRes = await request(app).post('/api/v1/auth/register').send({
      email: resetUserEmail,
      password: strongPassword,
      name: 'Reset Test User',
    });
    resetUserId = regRes.body.data.user.id;
    createdUserIds.push(resetUserId);

    mockEmailService.clear();

    const forgotRes = await request(app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: resetUserEmail });

    if (forgotRes.status !== 200) throw new Error(`Expected 200, got ${forgotRes.status}`);
    if (!forgotRes.body.success) throw new Error('Expected success: true');
    if (!forgotRes.body.debugResetToken) throw new Error('Expected debugResetToken in dev/test environment');

    issuedResetToken = forgotRes.body.debugResetToken;

    // Verify mock email was sent
    const sentEmail = mockEmailService.getLastSentEmail();
    if (!sentEmail) throw new Error('Expected email to be sent');
    if (sentEmail.to !== resetUserEmail) throw new Error(`Expected recipient ${resetUserEmail}, got ${sentEmail.to}`);
    if (!sentEmail.subject.includes('Reset')) throw new Error('Expected reset subject');
    if (!sentEmail.text.includes(issuedResetToken)) throw new Error('Expected reset token in email text');
    if (sentEmail.text.includes(resetUserId)) throw new Error('Security violation: Internal user ID leaked in email');
  });

  await assert('Forgot password returns same generic response for non-existent email (prevents enumeration, sends no email)', async () => {
    mockEmailService.clear();
    const forgotRes = await request(app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'nonexistent_account_12345@test.example.com' });

    if (forgotRes.status !== 200) throw new Error(`Expected 200, got ${forgotRes.status}`);
    if (!forgotRes.body.success) throw new Error('Expected success: true');
    if (forgotRes.body.debugResetToken) throw new Error('Should not issue token for non-existent user');
    if (mockEmailService.getSentEmails().length > 0) throw new Error('Should not send email for non-existent user');
  });

  await assert('Email dispatch failure invalidates token in database', async () => {
    const failureEmail = getUniqueEmail('resetfail');
    const regFail = await request(app).post('/api/v1/auth/register').send({
      email: failureEmail,
      password: strongPassword,
      name: 'Fail Test User',
    });
    const failUserId = regFail.body.data.user.id;
    createdUserIds.push(failUserId);

    mockEmailService.setFailNextSend(true);
    const failRes = await request(app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: failureEmail });

    if (failRes.status !== 200) throw new Error('Expected 200 generic response even on email failure');
    if (failRes.body.debugResetToken) throw new Error('Should not expose debugResetToken on delivery failure');

    // Verify token was invalidated in DB
    const latestToken = await prisma.passwordResetToken.findFirst({
      where: { userId: failUserId },
      orderBy: { createdAt: 'desc' },
    });
    if (!latestToken || !latestToken.isUsed) {
      throw new Error('Expected newly created token to be invalidated (isUsed: true) after email failure');
    }
  });

  await assert('Successful password reset updates password and invalidates token', async () => {
    const resetRes = await request(app)
      .post('/api/v1/auth/reset-password')
      .send({
        token: issuedResetToken,
        newPassword: newStrongPassword,
      });

    if (resetRes.status !== 200) throw new Error(`Expected 200, got ${resetRes.status}`);
    if (!resetRes.body.success) throw new Error('Expected success: true');
  });

  await assert('Single-use enforcement: used password reset token cannot be reused', async () => {
    const reuseRes = await request(app)
      .post('/api/v1/auth/reset-password')
      .send({
        token: issuedResetToken,
        newPassword: 'AnotherPassword789$',
      });

    if (reuseRes.status !== 400) throw new Error(`Expected 400, got ${reuseRes.status}`);
  });

  await assert('New password works after reset, old password fails', async () => {
    // Old password should fail
    const oldLogin = await request(app).post('/api/v1/auth/login').send({
      email: resetUserEmail,
      password: strongPassword,
    });
    if (oldLogin.status !== 401) throw new Error(`Expected 401 for old password, got ${oldLogin.status}`);

    // New password should succeed
    const newLogin = await request(app).post('/api/v1/auth/login').send({
      email: resetUserEmail,
      password: newStrongPassword,
    });
    if (newLogin.status !== 200) throw new Error(`Expected 200 for new password, got ${newLogin.status}`);
  });

  await assert('Expired password reset token is rejected', async () => {
    const expiredRawToken = 'expired_raw_reset_token_test_12345';
    const expiredHash = hashToken(expiredRawToken);
    await prisma.passwordResetToken.create({
      data: {
        userId: resetUserId,
        tokenHash: expiredHash,
        expiresAt: new Date(Date.now() - 1000 * 60 * 60), // 1 hour ago
      },
    });

    const res = await request(app).post('/api/v1/auth/reset-password').send({
      token: expiredRawToken,
      newPassword: 'ValidNewPassword123!',
    });

    if (res.status !== 400) throw new Error(`Expected 400, got ${res.status}`);
  });

  console.log('\n--- 6. AUTHENTICATION & AUTHORIZATION MIDDLEWARE TESTS ---');

  await assert('Missing authorization token returns 401 Unauthorized', async () => {
    const res = await request(app).get('/api/v1/auth/me');
    if (res.status !== 401) throw new Error(`Expected 401, got ${res.status}`);
    if (res.body.error?.code !== 'UNAUTHORIZED') throw new Error('Expected UNAUTHORIZED code');
  });

  await assert('Malformed or invalid token returns 401 Unauthorized', async () => {
    const res = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', 'Bearer invalid.token.payload');

    if (res.status !== 401) throw new Error(`Expected 401, got ${res.status}`);
  });

  let landlordEmail = getUniqueEmail('landlord');
  let landlordToken = '';

  await assert('Protected GET /api/v1/auth/me receives trusted context', async () => {
    const regRes = await request(app).post('/api/v1/auth/register').send({
      email: landlordEmail,
      password: strongPassword,
      name: 'Chief Landlord',
      role: 'LANDLORD',
    });
    createdUserIds.push(regRes.body.data.user.id);
    landlordToken = regRes.body.data.accessToken;

    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${landlordToken}`);

    if (meRes.status !== 200) throw new Error(`Expected 200, got ${meRes.status}`);
    if (meRes.body.data.email !== landlordEmail) throw new Error('Email mismatch');
    if (meRes.body.data.role !== 'LANDLORD') throw new Error('Role mismatch');
    if ('passwordHash' in meRes.body.data) throw new Error('SECURITY VIOLATION: passwordHash in /me');
  });

  await assert('Role-based access: LANDLORD permitted on landlord-agent endpoint, forbidden on admin-only', async () => {
    // 1. Allowed on LANDLORD/AGENT check
    const mockReqLandlord = { user: { id: 'u1', email: 'landlord@test.com', role: 'LANDLORD' } } as any;
    let landlordAllowed = false;
    requireRole('LANDLORD', 'AGENT')(mockReqLandlord, {} as any, () => {
      landlordAllowed = true;
    });
    if (!landlordAllowed) throw new Error('Expected LANDLORD to be allowed on LANDLORD/AGENT route');

    // 2. Forbidden on ADMIN check
    let forbiddenCaught = false;
    try {
      requireRole('ADMIN')(mockReqLandlord, {} as any, () => {});
    } catch (err: any) {
      if (err.statusCode === 403 && err.code === 'FORBIDDEN') {
        forbiddenCaught = true;
      }
    }
    if (!forbiddenCaught) throw new Error('Expected 403 Forbidden for non-admin on admin route');
  });

  await assert('Role-based access: ADMIN token permitted on admin-only endpoint', async () => {
    const mockReqAdmin = { user: { id: 'admin1', email: 'admin@platform.com', role: 'ADMIN' } } as any;
    let adminAllowed = false;
    requireRole('ADMIN')(mockReqAdmin, {} as any, () => {
      adminAllowed = true;
    });
    if (!adminAllowed) throw new Error('Expected ADMIN to be allowed on admin route');
  });

  console.log('\n--- CLEANUP & TEARDOWN ---');
  // Clean up created test records from database
  if (createdUserIds.length > 0) {
    await prisma.refreshToken.deleteMany({ where: { userId: { in: createdUserIds } } });
    await prisma.passwordResetToken.deleteMany({ where: { userId: { in: createdUserIds } } });
    await prisma.emailVerificationJob.deleteMany({ where: { userId: { in: createdUserIds } } });
    await prisma.emailVerified.deleteMany({ where: { userId: { in: createdUserIds } } });
    await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    console.log(`Cleaned up ${createdUserIds.length} test user records from database.`);
  }

  await disconnectDatabase();

  console.log('\n================================================================');
  console.log(`   TEST RESULTS: ${passed} PASSED, ${failed} FAILED (TOTAL: ${passed + failed})`);
  console.log('================================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch((error) => {
  console.error('Fatal test execution error:', error);
  process.exit(1);
});
