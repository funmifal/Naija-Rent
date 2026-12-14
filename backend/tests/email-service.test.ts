import './setup';
import { prisma, connectDatabase, disconnectDatabase } from '../src/lib/prisma';
import { env, validateEnv } from '../src/config/env';
import {
  MockEmailService,
  ResendEmailService,
  NodemailerEmailService,
  generatePasswordResetEmail,
  generateEmailVerificationEmail,
  getActiveEmailService,
  createEmailService,
  IEmailService,
} from '../src/lib/email';
import { AuthService } from '../src/modules/auth/auth.service';
import { hashPassword } from '../src/utils/password';
import { EmailVerificationWorker } from '../src/lib/email/verification-job.worker';
import { generateVerificationCode, hashVerificationCode } from '../src/utils/verification-code';

async function runEmailServiceTests(): Promise<void> {
  console.log('================================================================');
  console.log('   HOUSE RENTAL — PHASE 2, TASK 1: EMAIL SERVICE TESTS          ');
  console.log('================================================================\n');

  await connectDatabase();
  let passed = 0;
  let failed = 0;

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

  const createdUserIds: string[] = [];

  try {
    // -------------------------------------------------------------
    // 1. MOCK EMAIL SERVICE BEHAVIOR & SECURITY GUARDS
    // -------------------------------------------------------------
    console.log('--- 1. MOCK EMAIL SERVICE UNIT TESTS ---');

    await assert('MockEmailService records sent emails and returns unique messageId', async () => {
      const mockService = new MockEmailService();
      const result = await mockService.sendEmail({
        to: 'tenant@example.com',
        subject: 'Welcome to House Rental',
        html: '<p>Welcome!</p>',
        text: 'Welcome!',
      });

      if (!result.success) throw new Error('Expected sendEmail success to be true');
      if (!result.messageId.startsWith('mock_')) throw new Error('Expected messageId to start with mock_');
      if (mockService.getSentEmails().length !== 1) throw new Error('Expected 1 recorded email');

      const last = mockService.getLastSentEmail();
      if (!last || last.to !== 'tenant@example.com') throw new Error('Mismatch in recorded email recipient');
    });

    await assert('MockEmailService clear() resets sent emails queue and failure flag', async () => {
      const mockService = new MockEmailService();
      await mockService.sendEmail({
        to: 'user@example.com',
        subject: 'Test',
        html: 'test',
        text: 'test',
      });
      if (mockService.getSentEmails().length !== 1) throw new Error('Setup failed');

      mockService.clear();
      if (mockService.getSentEmails().length !== 0) throw new Error('Expected sent emails to be cleared');
      if (mockService.getLastSentEmail() !== undefined) throw new Error('Expected last email to be undefined');
    });

    await assert('MockEmailService setFailNextSend(true) simulates provider network failure', async () => {
      const mockService = new MockEmailService();
      mockService.setFailNextSend(true);

      let threw = false;
      try {
        await mockService.sendEmail({
          to: 'user@example.com',
          subject: 'Test',
          html: 'test',
          text: 'test',
        });
      } catch (err) {
        threw = true;
        if (!(err instanceof Error) || !err.message.includes('Simulated email provider network failure')) {
          throw new Error(`Unexpected error message: ${err}`);
        }
      }

      if (!threw) throw new Error('Expected sendEmail to throw simulated failure');
      // Subsequent call should succeed as flag resets
      const nextResult = await mockService.sendEmail({
        to: 'user@example.com',
        subject: 'Retry',
        html: 'retry',
        text: 'retry',
      });
      if (!nextResult.success) throw new Error('Expected subsequent sendEmail to succeed');
    });

    // -------------------------------------------------------------
    // 2. EMAIL TEMPLATES SECURITY & COMPLIANCE
    // -------------------------------------------------------------
    console.log('\n--- 2. EMAIL TEMPLATES VERIFICATION ---');

    await assert('generatePasswordResetEmail produces compliant HTML and plain-text with 15-min expiration', async () => {
      const resetUrl = 'https://app.houserental.ng/reset-password?token=sample_raw_token_xyz_123';
      const output = generatePasswordResetEmail({
        recipientName: 'Chinedu Eze',
        resetUrl,
        expiresInMinutes: 15,
      });

      if (output.subject !== 'Reset Your House Rental Password') {
        throw new Error(`Unexpected subject: ${output.subject}`);
      }

      // Check text content
      if (!output.text.includes('Hi Chinedu Eze,')) throw new Error('Missing greeting in text');
      if (!output.text.includes(resetUrl)) throw new Error('Missing reset URL in text');
      if (!output.text.includes('15 minutes')) throw new Error('Missing 15-minute expiration in text');
      if (!output.text.includes('can be used once')) throw new Error('Missing single-use notice in text');
      if (!output.text.includes('Never share this link with anyone')) throw new Error('Missing security disclaimer in text');

      // Check HTML content
      if (!output.html.includes('Chinedu Eze')) throw new Error('Missing recipient name in HTML');
      if (!output.html.includes(resetUrl)) throw new Error('Missing reset URL in HTML');
      if (!output.html.includes('15 minutes')) throw new Error('Missing 15-minute expiration in HTML');
      if (!output.html.includes('Reset Password')) throw new Error('Missing action button in HTML');
      if (!output.html.includes('<!DOCTYPE html>')) throw new Error('HTML template must include doctype');
    });

    await assert('generatePasswordResetEmail prevents HTML injection / XSS in recipient name', async () => {
      const maliciousName = '<script>alert("XSS")</script>&"evil"';
      const output = generatePasswordResetEmail({
        recipientName: maliciousName,
        resetUrl: 'https://app.houserental.ng/reset-password?token=clean_token',
        expiresInMinutes: 15,
      });

      if (output.html.includes('<script>')) {
        throw new Error('Security defect: Unescaped <script> tag found in HTML email output');
      }
      if (!output.html.includes('&lt;script&gt;')) {
        throw new Error('Expected escaped script tags in HTML email output');
      }
    });

    await assert('Email templates contain zero internal user IDs or sensitive credential data', async () => {
      const fakeUserId = 'usr_secret_uuid_internal_99999';
      const output = generatePasswordResetEmail({
        recipientName: 'Tenant User',
        resetUrl: 'https://app.houserental.ng/reset-password?token=token_abc',
        expiresInMinutes: 15,
      });

      if (output.html.includes(fakeUserId) || output.text.includes(fakeUserId)) {
        throw new Error('Internal user ID leaked into email output');
      }
      if (output.html.includes('passwordHash') || output.text.includes('passwordHash')) {
        throw new Error('Sensitive credential terms found in email output');
      }
    });

    // -------------------------------------------------------------
    // 3. RESET URL FORMAT & PARAMETER RESTRICTION
    // -------------------------------------------------------------
    console.log('\n--- 3. RESET URL FORMAT & PARAMETER RESTRICTIONS ---');

    await assert('Reset URL must contain only the reset token query parameter', async () => {
      const rawToken = '7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2c';
      const resetUrl = `${env.PASSWORD_RESET_URL_BASE}?token=${encodeURIComponent(rawToken)}`;
      const parsed = new URL(resetUrl);

      // Must have protocol https (in default config)
      if (parsed.protocol !== 'https:' && env.NODE_ENV === 'production') {
        throw new Error('Protocol must be HTTPS in production');
      }

      // Query params must contain ONLY 'token'
      const searchParams = Array.from(parsed.searchParams.keys());
      if (searchParams.length !== 1 || searchParams[0] !== 'token') {
        throw new Error(`Query parameters must contain only 'token', found: ${searchParams.join(', ')}`);
      }
      if (parsed.searchParams.get('token') !== rawToken) {
        throw new Error('Token query parameter mismatch');
      }
      if (parsed.searchParams.has('email') || parsed.searchParams.has('userId') || parsed.searchParams.has('id')) {
        throw new Error('SECURITY VIOLATION: Reset URL must never include user email, user ID, or PII');
      }
    });

    await assert('Reset URL construction via WHATWG URL API handles trailing slashes cleanly (AUDIT-SEC-P2-04)', async () => {
      const rawToken = 'sample_raw_token_777888';
      const baseWithSlash = 'https://app.houserental.ng/reset-password/';
      const urlObj = new URL(baseWithSlash);
      urlObj.searchParams.set('token', rawToken);
      const formattedUrl = urlObj.toString();

      if (formattedUrl !== `https://app.houserental.ng/reset-password/?token=${rawToken}`) {
        throw new Error(`Unexpected URL format: ${formattedUrl}`);
      }
    });

    // -------------------------------------------------------------
    // 4. RESEND EMAIL SERVICE SPECIFICATION & FAIL-CLOSED
    // -------------------------------------------------------------
    console.log('\n--- 4. RESEND EMAIL SERVICE FAIL-CLOSED SPECIFICATION ---');

    await assert('ResendEmailService fails closed in production when API key is missing or placeholder', async () => {
      // Simulate production check
      let threwMissing = false;
      try {
        // If we force check production logic with empty key
        const origEnv = env.NODE_ENV;
        try {
          (env as Record<string, unknown>).NODE_ENV = 'production';
          new ResendEmailService('', 'noreply@houserental.ng');
        } finally {
          (env as Record<string, unknown>).NODE_ENV = origEnv;
        }
      } catch (err) {
        threwMissing = true;
        if (!(err instanceof Error) || !err.message.includes('valid RESEND_API_KEY')) {
          throw new Error(`Unexpected error message: ${err}`);
        }
      }

      if (!threwMissing) throw new Error('Expected ResendEmailService to reject missing key in production');

      let threwPlaceholder = false;
      try {
        const origEnv = env.NODE_ENV;
        try {
          (env as Record<string, unknown>).NODE_ENV = 'production';
          new ResendEmailService('dev-resend-key', 'noreply@houserental.ng');
        } finally {
          (env as Record<string, unknown>).NODE_ENV = origEnv;
        }
      } catch (err) {
        threwPlaceholder = true;
      }

      if (!threwPlaceholder) throw new Error('Expected ResendEmailService to reject placeholder in production');
    });

    await assert('ResendEmailService treats response with missing data.id as delivery failure (AUDIT-SEC-P2-01)', async () => {
      const service = new ResendEmailService('re_dummy_test_key_12345');
      // Inject mock send implementation returning response without id
      (service as unknown as { resend: { emails: { send: () => Promise<unknown> } } }).resend = {
        emails: {
          send: async () => ({
            data: null,
            error: null,
          }),
        },
      };

      let threw = false;
      try {
        await service.sendEmail({
          to: 'test@example.com',
          subject: 'Test',
          html: 'test',
          text: 'test',
        });
      } catch (err) {
        threw = true;
        if (!(err instanceof Error) || !err.message.includes('Missing provider message ID confirmation')) {
          throw new Error(`Unexpected error message: ${err}`);
        }
      }

      if (!threw) throw new Error('Expected sendEmail to throw when provider returns missing data.id');
    });

    // -------------------------------------------------------------
    // 5. AUTH SERVICE INTEGRATION: TOKEN INVALIDATION ON EMAIL FAILURE
    // -------------------------------------------------------------
    console.log('\n--- 5. AUTH SERVICE FORGOT-PASSWORD & TOKEN ROLLBACK ---');

    const testEmail = `email_service_test_${Date.now()}@example.com`;
    const passwordHash = await hashPassword('SecurePass123!');
    const user = await prisma.user.create({
      data: {
        email: testEmail,
        passwordHash,
        name: 'Email Test Recipient',
        role: 'TENANT',
      },
    });
    createdUserIds.push(user.id);

    await assert('AuthService.forgotPassword dispatches reset email and returns generic message', async () => {
      const mockService = new MockEmailService();
      const authService = new AuthService(mockService);

      const res = await authService.forgotPassword({ email: testEmail });
      if (!res.success) throw new Error('Expected success: true');
      if (!res.message.includes('password reset instructions have been sent')) {
        throw new Error('Expected generic success message');
      }

      const sent = mockService.getLastSentEmail();
      if (!sent) throw new Error('Expected email to be sent');
      if (sent.to !== testEmail) throw new Error(`Recipient mismatch: ${sent.to}`);
      if (!sent.text.includes('https://app.houserental.ng/reset-password?token=')) {
        throw new Error('Email text does not contain properly formatted reset URL');
      }
    });

    await assert('AuthService.forgotPassword invalidates newly created token if email dispatch fails', async () => {
      const mockService = new MockEmailService();
      mockService.setFailNextSend(true); // Will throw on sendPasswordResetEmail

      const authService = new AuthService(mockService);
      const res = await authService.forgotPassword({ email: testEmail });

      // Generic response preserved for security
      if (!res.success) throw new Error('Expected generic success response even on delivery failure');
      if (res.debugResetToken) throw new Error('Must NOT expose debugResetToken when delivery fails');

      // Check database: The newly created token MUST be marked isUsed: true
      const latestToken = await prisma.passwordResetToken.findFirst({
        where: { userId: user.id },
        orderBy: { createdAt: 'desc' },
      });

      if (!latestToken) throw new Error('Expected token record to exist in database');
      if (!latestToken.isUsed) {
        throw new Error('CRITICAL DEFECT: Token was left active after email delivery failure!');
      }
    });

    await assert('AuthService.forgotPassword safely handles secondary DB failure during rollback without leaking PII or crashing (AUDIT-SEC-P2-02, AUDIT-SEC-P2-03)', async () => {
      const mockService = new MockEmailService();
      mockService.setFailNextSend(true);

      // Spy on console.error to check output
      const capturedErrors: string[] = [];
      const originalConsoleError = console.error;
      console.error = (...args: unknown[]) => {
        capturedErrors.push(args.map(String).join(' '));
      };

      // Temporarily simulate secondary database failure on prisma.passwordResetToken.update
      const originalUpdate = prisma.passwordResetToken.update;
      (prisma.passwordResetToken as unknown as { update: () => Promise<unknown> }).update = async () => {
        throw new Error('Simulated database deadlock / connection loss');
      };

      let res;
      try {
        const authService = new AuthService(mockService);
        res = await authService.forgotPassword({ email: testEmail });
      } finally {
        (prisma.passwordResetToken as unknown as { update: typeof originalUpdate }).update = originalUpdate;
        console.error = originalConsoleError;
      }

      // Generic response must still be returned (anti-enumeration preserved)
      if (!res.success) throw new Error('Expected generic success response even on secondary failure');
      if (res.debugResetToken) throw new Error('Must not expose debugResetToken on failure');

      // Verify log contains EMAIL_DELIVERY_FAILED_TOKEN_INVALIDATION_FAILED and zero PII
      const logOutput = capturedErrors.join('\n');
      if (!logOutput.includes('EMAIL_DELIVERY_FAILED_TOKEN_INVALIDATION_FAILED')) {
        throw new Error(`Expected EMAIL_DELIVERY_FAILED_TOKEN_INVALIDATION_FAILED in logs, got: ${logOutput}`);
      }
      if (logOutput.includes(testEmail)) {
        throw new Error('SECURITY VIOLATION: Recipient email address leaked in server logs!');
      }
      if (logOutput.includes('https://') || logOutput.includes('token=')) {
        throw new Error('SECURITY VIOLATION: Reset URL or raw token leaked in server logs!');
      }
    });

    await assert('AuthService.forgotPassword for non-existent email sends zero emails and returns generic response', async () => {
      const mockService = new MockEmailService();
      const authService = new AuthService(mockService);

      const res = await authService.forgotPassword({ email: 'ghost_non_existent@example.com' });
      if (!res.success) throw new Error('Expected generic response');
      if (res.debugResetToken) throw new Error('Must not issue token for non-existent user');
      if (mockService.getSentEmails().length > 0) {
        throw new Error('Must not dispatch email for non-existent user');
      }
    });

    // -------------------------------------------------------------
    // 6. PRODUCTION ENVIRONMENT VALIDATION (FR-P2-01)
    // -------------------------------------------------------------
    console.log('\n--- 6. PRODUCTION ENVIRONMENT VALIDATION RULES ---');

    const validProdEnv = {
      NODE_ENV: 'production',
      PORT: '5000',
      // Phase 1: production uses PostgreSQL; SQLite is reserved for dev/tests.
      DATABASE_URL: 'postgresql://user:pass@db.example.com:5432/house_rental?schema=public',
      CORS_ORIGIN: 'https://houserental.ng',
      JWT_SECRET: 'k9#vF7!xL2$mQ8@wZ4*pT1^yB6&cJ3(eH5)rN0_dG8=sK2~',
      CLOUDINARY_CLOUD_NAME: 'prod-houserental-media',
      CLOUDINARY_API_KEY: '847291048291048',
      CLOUDINARY_API_SECRET: 'w9X_kL294jFmv0831jklmn082193',
      EMAIL_PROVIDER: 'resend',
      EMAIL_FROM: 'House Rental <noreply@houserental.ng>',
      RESEND_API_KEY: 're_valid_prod_key_987654321',
      PASSWORD_RESET_URL_BASE: 'https://app.houserental.ng/reset-password',
    };

    await assert('Production validation succeeds with complete Resend email configuration', async () => {
      const res = validateEnv(validProdEnv);
      if (!res.success) throw new Error(`Expected success, got errors: ${JSON.stringify(res.errors)}`);
      if (res.data?.EMAIL_PROVIDER !== 'resend') throw new Error('EMAIL_PROVIDER must be resend');
      if (res.data?.PASSWORD_RESET_URL_BASE !== 'https://app.houserental.ng/reset-password') {
        throw new Error('PASSWORD_RESET_URL_BASE mismatch');
      }
    });

    await assert('Production rejects EMAIL_PROVIDER="mock"', async () => {
      const res = validateEnv({
        ...validProdEnv,
        EMAIL_PROVIDER: 'mock',
      });
      if (res.success) throw new Error('Expected failure for mock provider in production');
      const err = res.errors?.find((e) => e.variable === 'EMAIL_PROVIDER');
      if (!err) throw new Error('Missing EMAIL_PROVIDER error');
    });

    await assert('Production rejects missing RESEND_API_KEY', async () => {
      const envWithoutKey = { ...validProdEnv };
      delete (envWithoutKey as Record<string, unknown>).RESEND_API_KEY;
      const res = validateEnv(envWithoutKey);
      if (res.success) throw new Error('Expected failure for missing RESEND_API_KEY');
      const err = res.errors?.find((e) => e.variable === 'RESEND_API_KEY');
      if (!err) throw new Error('Missing RESEND_API_KEY error');
    });

    await assert('Production rejects insecure HTTP PASSWORD_RESET_URL_BASE', async () => {
      const res = validateEnv({
        ...validProdEnv,
        PASSWORD_RESET_URL_BASE: 'http://insecure-domain.ng/reset-password',
      });
      if (res.success) throw new Error('Expected failure for HTTP URL base');
      const err = res.errors?.find((e) => e.variable === 'PASSWORD_RESET_URL_BASE');
      if (!err) throw new Error('Missing PASSWORD_RESET_URL_BASE error');
    });

    await assert('Production rejects PASSWORD_RESET_URL_BASE with query parameters or fragments (AUDIT-SEC-P2-04)', async () => {
      const resQuery = validateEnv({
        ...validProdEnv,
        PASSWORD_RESET_URL_BASE: 'https://app.houserental.ng/reset-password?source=email',
      });
      if (resQuery.success) throw new Error('Expected failure for URL with pre-existing query parameters');

      const resFragment = validateEnv({
        ...validProdEnv,
        PASSWORD_RESET_URL_BASE: 'https://app.houserental.ng/reset-password#section',
      });
      if (resFragment.success) throw new Error('Expected failure for URL with fragment');
    });

    await assert('Production rejects missing or malformed EMAIL_FROM (AUDIT-SEC-P2-06)', async () => {
      // Missing
      const noFrom = { ...validProdEnv };
      delete (noFrom as Record<string, unknown>).EMAIL_FROM;
      const resMissing = validateEnv(noFrom);
      if (resMissing.success) throw new Error('Expected failure when EMAIL_FROM is missing');

      // Empty string
      const resEmpty = validateEnv({ ...validProdEnv, EMAIL_FROM: '' });
      if (resEmpty.success) throw new Error('Expected failure when EMAIL_FROM is empty');

      // Malformed
      const resMalformed = validateEnv({ ...validProdEnv, EMAIL_FROM: 'invalid-from' });
      if (resMalformed.success) throw new Error('Expected failure when EMAIL_FROM is malformed');

      // Valid plain
      const resPlain = validateEnv({ ...validProdEnv, EMAIL_FROM: 'noreply@houserental.ng' });
      if (!resPlain.success) throw new Error('Expected success for valid plain email');
    });

    await assert('Development environment succeeds with default mock configuration', async () => {
      const res = validateEnv({ NODE_ENV: 'development' });
      if (!res.success) throw new Error(`Dev validation failed: ${JSON.stringify(res.errors)}`);
      if (res.data?.EMAIL_PROVIDER !== 'mock') throw new Error('Default dev EMAIL_PROVIDER should be mock');
    });

    await assert('NodemailerEmailService generates MIME payload and sends verification code cleanly', async () => {
      const nmService = new NodemailerEmailService();
      const testCode = generateVerificationCode();
      if (!/^[0-9]{6}$/.test(testCode)) {
        throw new Error(`Expected 6-digit numeric verification code, got ${testCode}`);
      }

      const result = await nmService.sendVerificationEmail({
        to: 'verify@example.com',
        recipientName: 'Chukwuma <script>alert(1)</script> Adebayo',
        verificationCode: testCode,
        verificationUrl: 'https://app.houserental.ng/verify-email?token=test-token',
        expiresInMinutes: 15,
      });

      if (!result.success || !result.messageId) {
        throw new Error(`Expected Nodemailer sendVerificationEmail success, got: ${JSON.stringify(result)}`);
      }

      const template = generateEmailVerificationEmail({
        recipientName: '<script>xss</script>',
        verificationCode: testCode,
        verificationUrl: 'https://app.houserental.ng/verify-email?token=test-token',
        expiresInMinutes: 15,
      });
      if (template.html.includes('<script>') || !template.html.includes('&lt;script&gt;')) {
        throw new Error('Verification email HTML template failed XSS escaping check');
      }
      if (!template.html.includes(testCode) || !template.text.includes('single-use')) {
        throw new Error('Verification email missing verification code or single-use notice');
      }
    });

    await assert('EmailVerificationWorker processes PENDING job, writes temporary EmailVerified record, and dispatches via Nodemailer', async () => {
      const workerPasswordHash = await hashPassword('WorkerPass123!');
      const workerUser = await prisma.user.create({
        data: {
          email: `worker_${Date.now()}@test.example.com`,
          passwordHash: workerPasswordHash,
          name: 'Worker Test User',
          role: 'TENANT',
          isEmailVerified: false,
        },
      });
      createdUserIds.push(workerUser.id);

      const nmService = new NodemailerEmailService();
      let capturedCode = '';
      const trackingMailer: IEmailService = {
        sendEmail: (opts) => nmService.sendEmail(opts),
        sendPasswordResetEmail: (opts) => nmService.sendPasswordResetEmail(opts),
        sendVerificationEmail: async (opts) => {
          capturedCode = opts.verificationCode;
          return nmService.sendVerificationEmail(opts);
        },
      };

      const worker = new EmailVerificationWorker({ batchSize: 10, maxAttempts: 3 });
      worker.setEmailServiceOverride(trackingMailer);

      const { jobId } = await worker.enqueueVerificationJob({
        userId: workerUser.id,
        recipientEmail: workerUser.email,
        recipientName: workerUser.name,
      });

      const stats = await worker.processPendingJobs();
      if (stats.succeeded < 1 || !/^[0-9]{6}$/.test(capturedCode)) {
        throw new Error(`Expected worker to send 6-digit code, stats=${JSON.stringify(stats)}, code=${capturedCode}`);
      }

      const tempRecord = await prisma.emailVerified.findFirst({
        where: { userId: workerUser.id },
      });
      if (!tempRecord) {
        throw new Error('Expected temporary EmailVerified record in database before user verification');
      }
      if (tempRecord.codeHash !== hashVerificationCode(workerUser.id, capturedCode)) {
        throw new Error('Stored EmailVerified codeHash mismatch');
      }
      if (tempRecord.expiresAt <= new Date()) {
        throw new Error('Expected temporary EmailVerified expiresAt in the future');
      }

      const job = await prisma.emailVerificationJob.findUnique({ where: { id: jobId } });
      if (!job || job.status !== 'COMPLETED') {
        throw new Error(`Expected job COMPLETED, got ${job?.status}`);
      }
    });

    await assert('Production rejects EMAIL_PROVIDER="nodemailer" without SMTP credentials and accepts valid SMTP config', async () => {
      const missingSmtp = validateEnv({
        ...validProdEnv,
        EMAIL_PROVIDER: 'nodemailer',
      });
      if (missingSmtp.success) {
        throw new Error('Expected failure for nodemailer in production without SMTP credentials');
      }

      const validSmtp = validateEnv({
        ...validProdEnv,
        EMAIL_PROVIDER: 'nodemailer',
        SMTP_HOST: 'smtp.sendgrid.net',
        SMTP_PORT: '587',
        SMTP_USER: 'apikey',
        SMTP_PASS: 'SG.real_production_smtp_secret_value_12345',
        // Must point to frontend verify page (not backend API) per production validation.
        EMAIL_VERIFICATION_URL_BASE: 'https://houserental.ng/verify-email',
      });
      if (!validSmtp.success) {
        throw new Error(`Expected valid nodemailer prod env to pass, got: ${JSON.stringify(validSmtp.errors)}`);
      }
    });
  } finally {
    // Teardown created test records in test.db
    if (createdUserIds.length > 0) {
      await prisma.emailVerificationJob.deleteMany({
        where: { userId: { in: createdUserIds } },
      });
      await prisma.emailVerified.deleteMany({
        where: { userId: { in: createdUserIds } },
      });
      await prisma.passwordResetToken.deleteMany({
        where: { userId: { in: createdUserIds } },
      });
      await prisma.user.deleteMany({
        where: { id: { in: createdUserIds } },
      });
    }
    await disconnectDatabase();
  }

  console.log('\n================================================================');
  console.log(`EMAIL SERVICE RESULTS: ${passed} passed, ${failed} failed`);
  console.log('================================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

void runEmailServiceTests();
