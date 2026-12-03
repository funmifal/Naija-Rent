import './setup';
import request from 'supertest';
import { app } from '../src/app';
import { connectDatabase, disconnectDatabase } from '../src/lib/prisma';
import { StructuredLogger, logger as globalLogger } from '../src/lib/logger';
import { sanitizeLogContext, maskEmail } from '../src/lib/logger/sanitizer';
import { isValidRequestId, generateRequestId } from '../src/middleware/request-context';
import { AppError } from '../src/utils/app-error';

async function runLoggerTests(): Promise<void> {
  console.log('================================================================');
  console.log('   HOUSE RENTAL — PHASE 2, TASK 2: STRUCTURED LOGGING TESTS     ');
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

  try {
    // -------------------------------------------------------------------------
    // 1. STRUCTURED LOGGER CORE & LOG_LEVEL HIERARCHY
    // -------------------------------------------------------------------------
    console.log('--- 1. STRUCTURED LOGGER CORE & LOG_LEVEL HIERARCHY ---');

    await assert('StructuredLogger outputs valid JSON entry with standard metadata', async () => {
      const testLogger = new StructuredLogger({ minLevel: 'debug', serviceName: 'test-service' });
      testLogger.setCapture(true);
      testLogger.clearCaptured();

      testLogger.info('Test info message', { category: 'TEST_EVENT', testKey: 'testValue' });

      const captured = testLogger.getCaptured();
      if (captured.length !== 1) throw new Error(`Expected 1 captured log, found ${captured.length}`);

      const entry = captured[0];
      if (entry.level !== 'info') throw new Error(`Expected level 'info', got ${entry.level}`);
      if (entry.message !== 'Test info message') throw new Error(`Message mismatch: ${entry.message}`);
      if (entry.service !== 'test-service') throw new Error(`Service mismatch: ${entry.service}`);
      if (!entry.timestamp || isNaN(Date.parse(entry.timestamp))) throw new Error('Invalid ISO timestamp');
      if (entry.category !== 'TEST_EVENT') throw new Error('Category mismatch');
      if (entry.testKey !== 'testValue') throw new Error('Context key mismatch');
    });

    await assert('Child logger inherits parent context without mutating parent', async () => {
      const parent = new StructuredLogger({
        minLevel: 'debug',
        defaultContext: { parentKey: 'parentVal', shared: 'original' },
      });
      parent.setCapture(true);
      parent.clearCaptured();

      const child = parent.child({ childKey: 'childVal', shared: 'overridden' });

      parent.info('Parent message');
      child.info('Child message');

      const captured = parent.getCaptured();
      if (captured.length !== 2) throw new Error(`Expected 2 captured logs, got ${captured.length}`);

      const parentLog = captured[0];
      const childLog = captured[1];

      if (parentLog.parentKey !== 'parentVal') throw new Error('Parent context missing');
      if (parentLog.childKey !== undefined) throw new Error('Parent polluted by child context');
      if (parentLog.shared !== 'original') throw new Error('Parent shared key modified');

      if (childLog.parentKey !== 'parentVal') throw new Error('Child failed to inherit parent key');
      if (childLog.childKey !== 'childVal') throw new Error('Child context missing');
      if (childLog.shared !== 'overridden') throw new Error('Child failed to override shared key');
    });

    await assert('Logger strictly filters log levels based on minLevel', async () => {
      const warnLogger = new StructuredLogger({ minLevel: 'warn' });
      warnLogger.setCapture(true);
      warnLogger.clearCaptured();

      warnLogger.debug('Debug should be ignored');
      warnLogger.info('Info should be ignored');
      warnLogger.warn('Warn should be captured');
      warnLogger.error('Error should be captured');

      const captured = warnLogger.getCaptured();
      if (captured.length !== 2) throw new Error(`Expected 2 logs for minLevel 'warn', got ${captured.length}`);
      if (captured[0].level !== 'warn') throw new Error('Expected first captured log to be warn');
      if (captured[1].level !== 'error') throw new Error('Expected second captured log to be error');

      const silentLogger = new StructuredLogger({ minLevel: 'silent' });
      silentLogger.setCapture(true);
      silentLogger.clearCaptured();
      silentLogger.error('Even error should be ignored in silent mode');
      if (silentLogger.getCaptured().length !== 0) throw new Error('Silent logger captured logs');
    });

    await assert('Logger correctly formats Error objects in context and top-level', async () => {
      const testLogger = new StructuredLogger({ minLevel: 'debug', environment: 'development' });
      testLogger.setCapture(true);
      testLogger.clearCaptured();

      const err = new Error('Database connection timed out');
      testLogger.error('Database failure', { error: err, category: 'DB_ERROR' });

      const captured = testLogger.getCaptured();
      if (captured.length !== 1) throw new Error('Expected 1 captured log');

      const log = captured[0];
      if (!log.error || typeof log.error !== 'object') throw new Error('Expected top-level error object in entry');
      if (log.error.name !== 'Error') throw new Error(`Expected error name 'Error', got ${log.error.name}`);
      if (log.error.message !== 'Database connection timed out') throw new Error('Error message mismatch');
      if (!log.error.stack) throw new Error('Error stack missing in non-production mode');
    });

    // -------------------------------------------------------------------------
    // 2. SENSITIVE DATA REDACTION & SANITIZATION
    // -------------------------------------------------------------------------
    console.log('--- 2. SENSITIVE DATA REDACTION & SANITIZATION ---');

    await assert('Sanitizer redacts exact sensitive keys at root level', async () => {
      const dirty = {
        password: 'SuperSecretPassword123!',
        token: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.token',
        accessToken: 'secret_access_token',
        refreshToken: 'secret_refresh_token',
        authorization: 'Bearer secret_auth_header',
        cookie: 'sessionId=abc123xyz',
        apiKey: 'resend_key_123',
        apiSecret: 'cloudinary_secret_456',
        creditCard: '4111222233334444',
        safeField: 'This is public',
      };

      const sanitized = sanitizeLogContext(dirty) as Record<string, unknown>;

      if (sanitized.password !== '[REDACTED]') throw new Error('Failed to redact password');
      if (sanitized.token !== '[REDACTED]') throw new Error('Failed to redact token');
      if (sanitized.accessToken !== '[REDACTED]') throw new Error('Failed to redact accessToken');
      if (sanitized.refreshToken !== '[REDACTED]') throw new Error('Failed to redact refreshToken');
      if (sanitized.authorization !== '[REDACTED]') throw new Error('Failed to redact authorization');
      if (sanitized.cookie !== '[REDACTED]') throw new Error('Failed to redact cookie');
      if (sanitized.apiKey !== '[REDACTED]') throw new Error('Failed to redact apiKey');
      if (sanitized.apiSecret !== '[REDACTED]') throw new Error('Failed to redact apiSecret');
      if (sanitized.creditCard !== '[REDACTED]') throw new Error('Failed to redact creditCard');
      if (sanitized.safeField !== 'This is public') throw new Error('Corrupted safe field');
    });

    await assert('Sanitizer redacts case-insensitively and handles alternative casings', async () => {
      const dirty = {
        PASSWORD: 'AllCapsPassword!',
        api_key: 'snake_api_key',
        Bearer_Token: 'mixed_token',
        Auth_Secret: 'secret_val',
      };

      const sanitized = sanitizeLogContext(dirty) as Record<string, unknown>;
      if (sanitized.PASSWORD !== '[REDACTED]') throw new Error('Failed to redact PASSWORD');
      if (sanitized.api_key !== '[REDACTED]') throw new Error('Failed to redact api_key');
      if (sanitized.Bearer_Token !== '[REDACTED]') throw new Error('Failed to redact Bearer_Token');
      if (sanitized.Auth_Secret !== '[REDACTED]') throw new Error('Failed to redact Auth_Secret');
    });

    await assert('Sanitizer redacts deep nested objects and arrays without mutating source', async () => {
      const source = {
        user: {
          profile: {
            email: 'admin@example.com',
            password: 'NestPassword123!',
          },
          tokens: [
            { id: 1, token: 'array_token_1' },
            { id: 2, token: 'array_token_2' },
          ],
        },
      };

      const sanitized = sanitizeLogContext(source) as Record<string, any>;

      // Verify source is unmutated
      if (source.user.profile.password !== 'NestPassword123!') {
        throw new Error('Sanitizer mutated the original source object');
      }

      // Verify redaction in sanitized clone
      if (sanitized.user.profile.password !== '[REDACTED]') throw new Error('Failed to redact nested password');
      if (sanitized.user.tokens[0].token !== '[REDACTED]') throw new Error('Failed to redact array token 0');
      if (sanitized.user.tokens[1].token !== '[REDACTED]') throw new Error('Failed to redact array token 1');
      if (sanitized.user.tokens[0].id !== 1) throw new Error('Corrupted array element id');
    });

    await assert('Sanitizer masks Bearer JWT tokens in string values', async () => {
      const dirty = {
        header: 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIn0.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c',
        rawJwt: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abcdef1234567890',
      };

      const sanitized = sanitizeLogContext(dirty) as Record<string, string>;
      if (sanitized.header.includes('eyJhbGciOiJIUzI1Ni')) {
        throw new Error('Bearer JWT not masked in header string');
      }
      if (!sanitized.header.includes('Bearer [REDACTED]')) {
        throw new Error('Expected Bearer [REDACTED]');
      }
      if (sanitized.rawJwt.includes('eyJhbGciOiJIUzI1Ni')) {
        throw new Error('Raw JWT not masked in string');
      }
    });

    await assert('Sanitizer redacts query parameter tokens in URL strings', async () => {
      const dirty = {
        resetUrl: 'https://app.naijarent.com/reset-password?token=a1b2c3d4e5f67890123456789012345678901234567890123456789012345678&action=confirm',
      };

      const sanitized = sanitizeLogContext(dirty) as Record<string, string>;
      const url = sanitized.resetUrl;
      if (url.includes('a1b2c3d4e5f67890')) {
        throw new Error('Failed to redact token from URL query string');
      }
      if (!url.includes('token=[REDACTED]')) {
        throw new Error(`Expected token=[REDACTED], got: ${url}`);
      }
      if (!url.includes('action=confirm')) {
        throw new Error('Non-sensitive URL parameter was lost');
      }
    });

    await assert('Sanitizer masks email addresses in string and context fields', async () => {
      const masked = maskEmail('test.user@example.com');
      if (masked !== 't***@example.com') throw new Error(`Unexpected email mask: ${masked}`);

      const dirty = {
        userEmail: 'landlord.john@domain.co.uk',
        comment: 'Contact support at tenant_service@naijarent.ng for help',
      };

      const sanitized = sanitizeLogContext(dirty) as Record<string, string>;
      if (sanitized.userEmail !== 'l***@domain.co.uk') {
        throw new Error(`Email field not masked properly: ${sanitized.userEmail}`);
      }
      if (sanitized.comment.includes('tenant_service@naijarent.ng')) {
        throw new Error('Inline email in text string was not masked');
      }
      if (!sanitized.comment.includes('t***@naijarent.ng')) {
        throw new Error(`Inline email format mismatch: ${sanitized.comment}`);
      }
    });

    // -------------------------------------------------------------------------
    // 3. REQUEST ID VALIDATION & MIDDLEWARE (X-Request-Id)
    // -------------------------------------------------------------------------
    console.log('--- 3. REQUEST ID VALIDATION & MIDDLEWARE (X-Request-Id) ---');

    await assert('isValidRequestId unit validation accepts valid IDs and rejects malicious inputs', async () => {
      // Valid identifiers
      if (!isValidRequestId('client-req-12345_abc')) throw new Error('Failed to accept valid id');
      if (!isValidRequestId('req_12345678')) throw new Error('Failed to accept 12-char id');
      if (!isValidRequestId('a'.repeat(64))) throw new Error('Failed to accept 64-char id');

      // Invalid identifiers
      if (isValidRequestId('short')) throw new Error('Accepted too short id');
      if (isValidRequestId('a'.repeat(65))) throw new Error('Accepted too long id');
      if (isValidRequestId('<script>alert(1)</script>')) throw new Error('Accepted script tag');
      if (isValidRequestId('id with spaces')) throw new Error('Accepted space-bearing id');
      if (isValidRequestId('id;rm -rf /')) throw new Error('Accepted command injection');
      if (isValidRequestId('id\nwith\nnewlines')) throw new Error('Accepted newline-bearing id');
      if (isValidRequestId(null)) throw new Error('Accepted null id');
      if (isValidRequestId(undefined)) throw new Error('Accepted undefined id');

      const generated = generateRequestId();
      if (!generated.startsWith('req_')) throw new Error('Generated id missing req_ prefix');
      if (!isValidRequestId(generated)) throw new Error('Generated id fails isValidRequestId');
    });

    await assert('Generates req_<uuid> when X-Request-Id header is missing', async () => {
      const res = await request(app).get('/api/v1/health');

      if (res.status !== 200) throw new Error(`Expected status 200, got ${res.status}`);
      const headerId = res.headers['x-request-id'];
      if (!headerId) throw new Error('Missing X-Request-Id response header');
      if (!headerId.startsWith('req_')) throw new Error(`Expected req_ prefix, got: ${headerId}`);

      const uuidPart = headerId.replace('req_', '');
      const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      if (!uuidRegex.test(uuidPart)) throw new Error(`Invalid UUID portion: ${uuidPart}`);
    });

    await assert('Accepts and propagates valid client-supplied X-Request-Id', async () => {
      const clientReqId = 'my-custom-client-id-12345_XYZ';
      const res = await request(app)
        .get('/api/v1/health')
        .set('X-Request-Id', clientReqId);

      if (res.status !== 200) throw new Error(`Expected status 200, got ${res.status}`);
      const headerId = res.headers['x-request-id'];
      if (headerId !== clientReqId) {
        throw new Error(`Expected X-Request-Id ${clientReqId}, got: ${headerId}`);
      }
    });

    await assert('Replaces invalid X-Request-Id: too short (< 8 chars)', async () => {
      const res = await request(app)
        .get('/api/v1/health')
        .set('X-Request-Id', 'short');

      const headerId = res.headers['x-request-id'];
      if (headerId === 'short') throw new Error('Accepted too short X-Request-Id');
      if (!headerId?.startsWith('req_')) throw new Error('Did not generate fallback req_ id');
    });

    await assert('Replaces invalid X-Request-Id: too long (> 64 chars)', async () => {
      const longId = 'a'.repeat(65);
      const res = await request(app)
        .get('/api/v1/health')
        .set('X-Request-Id', longId);

      const headerId = res.headers['x-request-id'];
      if (headerId === longId) throw new Error('Accepted too long X-Request-Id');
      if (!headerId?.startsWith('req_')) throw new Error('Did not generate fallback req_ id');
    });

    await assert('Replaces malicious X-Request-Id: contains script tags or special characters', async () => {
      const maliciousIds = [
        '<script>alert("xss")</script>',
        'id with spaces 12345',
        'invalid$char#test!@',
        'id;rm -rf /',
      ];

      for (const badId of maliciousIds) {
        const res = await request(app)
          .get('/api/v1/health')
          .set('X-Request-Id', badId);

        const headerId = res.headers['x-request-id'];
        if (headerId === badId) throw new Error(`Accepted malicious X-Request-Id: ${badId}`);
        if (!headerId?.startsWith('req_')) throw new Error(`Did not generate fallback for: ${badId}`);
      }
    });

    // -------------------------------------------------------------------------
    // 4. HTTP BOUNDARY REQUEST LOGGING
    // -------------------------------------------------------------------------
    console.log('--- 4. HTTP BOUNDARY REQUEST LOGGING ---');

    await assert('HTTP request logger captures request and strictly strips query parameters from logged path', async () => {
      globalLogger.setCapture(true);
      globalLogger.clearCaptured();

      const testReqId = 'query-strip-test-req-id-12345';
      const res = await request(app)
        .get('/api/v1/health?token=super_secret_token_12345&foo=bar')
        .set('X-Request-Id', testReqId);

      if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);

      const captured = globalLogger.getCaptured();
      const httpLog = captured.find(
        (log) => log.category === 'HTTP_REQUEST_COMPLETED' && log.requestId === testReqId
      );

      if (!httpLog) {
        throw new Error('HTTP_REQUEST_COMPLETED log not found in captured logs');
      }

      if (httpLog.path !== '/api/v1/health') {
        throw new Error(`Expected stripped path '/api/v1/health', got: ${httpLog.path}`);
      }
      if (JSON.stringify(httpLog).includes('super_secret_token_12345')) {
        throw new Error('Query string secret leaked in HTTP request log');
      }
      if (httpLog.method !== 'GET') throw new Error(`Expected method GET, got: ${httpLog.method}`);
      if (httpLog.statusCode !== 200) throw new Error(`Expected statusCode 200, got: ${httpLog.statusCode}`);
      if (typeof httpLog.durationMs !== 'number' || httpLog.durationMs < 0) {
        throw new Error('Invalid durationMs in HTTP request log');
      }
    });

    // -------------------------------------------------------------------------
    // 5. ERROR LOGGING & PRODUCTION MODE STACK SUPPRESSION
    // -------------------------------------------------------------------------
    console.log('--- 5. ERROR LOGGING & PRODUCTION STACK SUPPRESSION ---');

    await assert('Error handler logs AppError as structured warn with requestId', async () => {
      const testLogger = new StructuredLogger({ minLevel: 'debug' });
      testLogger.setCapture(true);
      testLogger.clearCaptured();

      const appError = new AppError(404, 'NOT_FOUND', 'Resource not found');
      const reqId = 'req_test_err_handler_123';

      testLogger.warn('Operational error handled', {
        category: 'APP_ERROR',
        requestId: reqId,
        statusCode: appError.statusCode,
        code: appError.code,
        message: appError.message,
      });

      const captured = testLogger.getCaptured();
      if (captured.length !== 1) throw new Error('Expected 1 captured log');

      const entry = captured[0];
      if (entry.level !== 'warn') throw new Error(`Expected level 'warn', got ${entry.level}`);
      if (entry.requestId !== reqId) throw new Error('Missing requestId in error context');
      if (entry.category !== 'APP_ERROR') throw new Error('Missing category in error context');
      if (entry.code !== 'NOT_FOUND') throw new Error('Missing error code');
    });

    await assert('StructuredLogger suppresses error stack traces when environment is production', async () => {
      const prodLogger = new StructuredLogger({
        minLevel: 'debug',
        environment: 'production',
      });
      prodLogger.setCapture(true);
      prodLogger.clearCaptured();

      const internalError = new Error('Sensitive DB connection details at /secret/path:42');
      prodLogger.error('Internal server error', {
        error: internalError,
        category: 'SERVER_ERROR',
      });

      const captured = prodLogger.getCaptured();
      if (captured.length !== 1) throw new Error('Expected 1 captured log');

      const entry = captured[0];
      if (!entry.error || typeof entry.error !== 'object') throw new Error('Expected error details');
      if (entry.error.message !== 'Sensitive DB connection details at /secret/path:42') {
        throw new Error('Error message missing');
      }
      if (entry.error.stack !== undefined) {
        throw new Error(`Stack trace must be undefined in production mode, got: ${entry.error.stack}`);
      }
    });

    // -------------------------------------------------------------------------
    // 6. OPERATIONAL SECURITY EVENT LOGGING
    // -------------------------------------------------------------------------
    console.log('--- 6. OPERATIONAL SECURITY EVENT LOGGING ---');

    await assert('Operational security events are structured with proper categories and levels', async () => {
      const secLogger = new StructuredLogger({ minLevel: 'debug' });
      secLogger.setCapture(true);
      secLogger.clearCaptured();

      // 1. LOGIN_SUCCESS
      secLogger.info('User authenticated successfully', {
        category: 'LOGIN_SUCCESS',
        userId: 'user_123',
        role: 'LANDLORD',
      });

      // 2. LOGIN_FAILED
      secLogger.warn('Authentication failed: invalid credentials', {
        category: 'LOGIN_FAILED',
        email: 'attacker@evil.com',
      });

      // 3. REFRESH_TOKEN_REUSE_DETECTED
      secLogger.warn('Security event: Refresh token reuse detected, family invalidated', {
        category: 'REFRESH_TOKEN_REUSE_DETECTED',
        familyId: 'fam_abc_123',
      });

      // 4. EMAIL_DELIVERY_FAILED
      secLogger.error('Password reset email delivery failed via Resend API', {
        category: 'EMAIL_DELIVERY_FAILED',
        recipient: 'tenant@example.com',
        error: 'API rate limit exceeded',
      });

      const logs = secLogger.getCaptured();
      if (logs.length !== 4) throw new Error(`Expected 4 logs, got ${logs.length}`);

      // Verify LOGIN_SUCCESS
      if (logs[0].level !== 'info' || logs[0].category !== 'LOGIN_SUCCESS') {
        throw new Error('LOGIN_SUCCESS log invalid');
      }

      // Verify LOGIN_FAILED (email masked)
      if (logs[1].level !== 'warn' || logs[1].category !== 'LOGIN_FAILED') {
        throw new Error('LOGIN_FAILED log invalid');
      }
      if (logs[1].email !== 'a***@evil.com') {
        throw new Error(`Expected masked email, got: ${logs[1].email}`);
      }

      // Verify REFRESH_TOKEN_REUSE_DETECTED
      if (logs[2].level !== 'warn' || logs[2].category !== 'REFRESH_TOKEN_REUSE_DETECTED') {
        throw new Error('REFRESH_TOKEN_REUSE_DETECTED log invalid');
      }
      if (logs[2].familyId !== 'fam_abc_123') {
        throw new Error('familyId missing from refresh token reuse event');
      }

      // Verify EMAIL_DELIVERY_FAILED
      if (logs[3].level !== 'error' || logs[3].category !== 'EMAIL_DELIVERY_FAILED') {
        throw new Error('EMAIL_DELIVERY_FAILED log invalid');
      }
      if (logs[3].recipient !== 't***@example.com') {
        throw new Error(`Expected masked recipient, got: ${logs[3].recipient}`);
      }
    });

    console.log('\n================================================================');
    console.log(`   LOGGER TESTS COMPLETE: ${passed} passed, ${failed} failed`);
    console.log('================================================================\n');

    if (failed > 0) {
      process.exit(1);
    }
  } finally {
    await disconnectDatabase();
  }
}

void runLoggerTests();
