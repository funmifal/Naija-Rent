import './setup';
import { validateEnv, KNOWN_DEV_PLACEHOLDERS } from '../src/config/env';

async function runEnvValidationTests(): Promise<void> {
  console.log('================================================================');
  console.log('   HOUSE RENTAL — FR-P1-01 ENVIRONMENT SECURITY TESTS          ');
  console.log('================================================================\n');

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

  const validProductionEnv = {
    NODE_ENV: 'production',
    PORT: '5000',
    // Production uses PostgreSQL (separate schema/migrations). SQLite is dev/test only.
    DATABASE_URL: 'postgresql://user:pass@db.example.com:5432/house_rental?schema=public',
    CORS_ORIGIN: 'https://houserental.ng',
    JWT_SECRET: 'k9#vF7!xL2$mQ8@wZ4*pT1^yB6&cJ3(eH5)rN0_dG8=sK2~',
    CLOUDINARY_CLOUD_NAME: 'prod-houserental-media',
    CLOUDINARY_API_KEY: '847291048291048',
    CLOUDINARY_API_SECRET: 'w9X_kL294jFmv0831jklmn082193',
    EMAIL_PROVIDER: 'resend',
    EMAIL_FROM: 'House Rental <noreply@houserental.ng>',
    RESEND_API_KEY: 're_production_verified_key_987654321',
    PASSWORD_RESET_URL_BASE: 'https://app.houserental.ng/reset-password',
  };

  // 1. MISSING JWT_SECRET IN PRODUCTION
  await assert('Production fails when JWT_SECRET is omitted', async () => {
    const envToTest = { ...validProductionEnv };
    delete (envToTest as Record<string, unknown>).JWT_SECRET;
    const res = validateEnv(envToTest);
    if (res.success) throw new Error('Expected validation failure when JWT_SECRET is missing');
    const hasJwtError = res.errors?.some((e) => e.variable === 'JWT_SECRET');
    if (!hasJwtError) throw new Error('Missing specific JWT_SECRET error detail');
  });

  // 2. SHORT JWT_SECRET IN PRODUCTION
  await assert('Production fails when JWT_SECRET is shorter than 32 characters', async () => {
    const res = validateEnv({
      ...validProductionEnv,
      JWT_SECRET: 'short_secret_under_32',
    });
    if (res.success) throw new Error('Expected validation failure for short JWT_SECRET');
    const hasJwtError = res.errors?.some((e) => e.variable === 'JWT_SECRET' && e.message.includes('32 characters'));
    if (!hasJwtError) throw new Error('Missing 32 character length error detail');
  });

  // 3. KNOWN DEV PLACEHOLDERS REJECTED IN PRODUCTION
  await assert('Production rejects known development placeholders for JWT_SECRET', async () => {
    for (const placeholder of KNOWN_DEV_PLACEHOLDERS) {
      const res = validateEnv({
        ...validProductionEnv,
        JWT_SECRET: placeholder.length >= 32 ? placeholder : `${placeholder}_padded_to_reach_32_chars_123`,
      });
      if (res.success) {
        throw new Error(`Expected validation failure for placeholder: ${placeholder}`);
      }
      const hasPlaceholderError = res.errors?.some(
        (e) => e.variable === 'JWT_SECRET' && e.message.includes('placeholders')
      );
      if (!hasPlaceholderError) {
        throw new Error(`Missing placeholder error for: ${placeholder}`);
      }
    }
  });

  // 4. LOW ENTROPY JWT_SECRET REJECTED IN PRODUCTION
  await assert('Production rejects low-entropy JWT_SECRET (repeated characters)', async () => {
    const res = validateEnv({
      ...validProductionEnv,
      JWT_SECRET: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    });
    if (res.success) throw new Error('Expected validation failure for low-entropy secret');
    const hasEntropyError = res.errors?.some(
      (e) => e.variable === 'JWT_SECRET' && e.message.includes('entropy')
    );
    if (!hasEntropyError) throw new Error('Missing entropy error detail');
  });

  // 5. MISSING OR PLACEHOLDER CLOUDINARY CREDENTIALS REJECTED IN PRODUCTION
  await assert('Production rejects missing or placeholder Cloudinary credentials', async () => {
    // Missing cloud name
    const missingCloudName = validateEnv({
      ...validProductionEnv,
      CLOUDINARY_CLOUD_NAME: 'development-cloud',
    });
    if (missingCloudName.success) throw new Error('Expected failure for development-cloud in production');

    // Missing api key
    const missingApiKey = validateEnv({
      ...validProductionEnv,
      CLOUDINARY_API_KEY: 'dev-api-key',
    });
    if (missingApiKey.success) throw new Error('Expected failure for dev-api-key in production');

    // Missing api secret
    const missingApiSecret = validateEnv({
      ...validProductionEnv,
      CLOUDINARY_API_SECRET: '',
    });
    if (missingApiSecret.success) throw new Error('Expected failure for empty api secret in production');
  });

  // 6. USE_MOCK_STORAGE REJECTED IN PRODUCTION
  await assert('Production rejects USE_MOCK_STORAGE=true', async () => {
    const res = validateEnv({
      ...validProductionEnv,
      USE_MOCK_STORAGE: 'true',
    });
    if (res.success) throw new Error('Expected failure for USE_MOCK_STORAGE=true in production');
    const hasMockError = res.errors?.some((e) => e.variable === 'USE_MOCK_STORAGE');
    if (!hasMockError) throw new Error('Missing USE_MOCK_STORAGE error detail');
  });

  // 7. SECRETS NEVER EXPOSED IN ERROR MESSAGES
  await assert('Validation errors never leak secret values', async () => {
    const sensitiveValue = 'SuperSecretStringThatShouldNeverAppearInLogs123!';
    const res = validateEnv({
      ...validProductionEnv,
      JWT_SECRET: 'short',
    });
    const errorJson = JSON.stringify(res.errors);
    if (errorJson.includes('short') || errorJson.includes(sensitiveValue)) {
      throw new Error('Secret value was leaked in error message!');
    }
  });

  // 8. VALID PRODUCTION CONFIGURATION SUCCEEDS
  await assert('Valid production configuration passes validation successfully', async () => {
    const res = validateEnv(validProductionEnv);
    if (!res.success) {
      throw new Error(`Expected success for valid production configuration, got errors: ${JSON.stringify(res.errors)}`);
    }
    if (res.data?.JWT_SECRET !== validProductionEnv.JWT_SECRET) {
      throw new Error('JWT_SECRET mismatch in parsed data');
    }
  });

  // 9. DEVELOPMENT AND TEST CONFIGURATIONS SUCCEED WITH DEFAULTS
  await assert('Development and test environments succeed with development defaults', async () => {
    const devRes = validateEnv({ NODE_ENV: 'development' });
    if (!devRes.success) {
      throw new Error(`Development validation failed: ${JSON.stringify(devRes.errors)}`);
    }

    const testRes = validateEnv({ NODE_ENV: 'test' });
    if (!testRes.success) {
      throw new Error(`Test validation failed: ${JSON.stringify(testRes.errors)}`);
    }
  });

  // 10. JWT_REFRESH_SECRET IS OPTIONAL AND DOES NOT BLOCK PRODUCTION
  await assert('JWT_REFRESH_SECRET is optional and omitting it does not block production', async () => {
    const envWithoutRefreshSecret = { ...validProductionEnv };
    delete (envWithoutRefreshSecret as Record<string, unknown>).JWT_REFRESH_SECRET;
    const res = validateEnv(envWithoutRefreshSecret);
    if (!res.success) {
      throw new Error(`Expected success without JWT_REFRESH_SECRET, got errors: ${JSON.stringify(res.errors)}`);
    }
  });

  // 11. PRODUCTION REJECTS MOCK EMAIL PROVIDER (FR-P2-01)
  await assert('Production rejects EMAIL_PROVIDER="mock"', async () => {
    const res = validateEnv({
      ...validProductionEnv,
      EMAIL_PROVIDER: 'mock',
    });
    if (res.success) throw new Error('Expected validation failure when EMAIL_PROVIDER is mock in production');
    const hasEmailError = res.errors?.some((e) => e.variable === 'EMAIL_PROVIDER');
    if (!hasEmailError) throw new Error('Missing EMAIL_PROVIDER error detail');
  });

  // 12. PRODUCTION REQUIRES RESEND_API_KEY
  await assert('Production requires RESEND_API_KEY and rejects dev placeholders', async () => {
    // Missing key
    const envWithoutKey = { ...validProductionEnv };
    delete (envWithoutKey as Record<string, unknown>).RESEND_API_KEY;
    const missingRes = validateEnv(envWithoutKey);
    if (missingRes.success) throw new Error('Expected validation failure when RESEND_API_KEY is omitted');

    // Placeholder key
    const placeholderRes = validateEnv({
      ...validProductionEnv,
      RESEND_API_KEY: 'dev-resend-key',
    });
    if (placeholderRes.success) throw new Error('Expected validation failure for placeholder RESEND_API_KEY');
  });

  // 13. PRODUCTION REQUIRES SECURE HTTPS PASSWORD_RESET_URL_BASE
  await assert('Production rejects insecure HTTP PASSWORD_RESET_URL_BASE', async () => {
    const res = validateEnv({
      ...validProductionEnv,
      PASSWORD_RESET_URL_BASE: 'http://app.houserental.ng/reset-password',
    });
    if (res.success) throw new Error('Expected validation failure for HTTP PASSWORD_RESET_URL_BASE in production');
    const hasUrlError = res.errors?.some((e) => e.variable === 'PASSWORD_RESET_URL_BASE');
    if (!hasUrlError) throw new Error('Missing PASSWORD_RESET_URL_BASE error detail');
  });

  // 14. PRODUCTION REJECTS PASSWORD_RESET_URL_BASE WITH QUERY STRINGS OR FRAGMENTS (AUDIT-SEC-P2-04)
  await assert('Production rejects PASSWORD_RESET_URL_BASE with query parameters or fragments', async () => {
    const queryRes = validateEnv({
      ...validProductionEnv,
      PASSWORD_RESET_URL_BASE: 'https://app.houserental.ng/reset-password?source=email',
    });
    if (queryRes.success) throw new Error('Expected failure for URL with pre-existing query parameters');

    const fragmentRes = validateEnv({
      ...validProductionEnv,
      PASSWORD_RESET_URL_BASE: 'https://app.houserental.ng/reset-password#token',
    });
    if (fragmentRes.success) throw new Error('Expected failure for URL with fragment');
  });

  // 15. PRODUCTION REQUIRES POSTGRESQL DATABASE_URL (Phase 1 dual-schema strategy)
  await assert('Production rejects SQLite dev.db and requires PostgreSQL DATABASE_URL', async () => {
    const sqliteRes = validateEnv({
      ...validProductionEnv,
      DATABASE_URL: 'file:./dev.db',
    });
    if (sqliteRes.success) throw new Error('Expected failure for SQLite dev.db in production');
    const hasDbError = sqliteRes.errors?.some((e) => e.variable === 'DATABASE_URL');
    if (!hasDbError) throw new Error('Missing DATABASE_URL error detail for SQLite production config');

    const sqliteTestRes = validateEnv({
      ...validProductionEnv,
      DATABASE_URL: 'file:./test.db',
    });
    if (sqliteTestRes.success) throw new Error('Expected failure for test.db in production');

    const pgRes = validateEnv({
      ...validProductionEnv,
      DATABASE_URL: 'postgresql://user:pass@db.example.com:5432/house_rental?schema=public',
    });
    if (!pgRes.success) {
      throw new Error(`Expected success for PostgreSQL production DATABASE_URL, got: ${JSON.stringify(pgRes.errors)}`);
    }
  });
  // 15. PRODUCTION EMAIL_FROM VALIDATION (AUDIT-SEC-P2-06)
  await assert('Production rejects missing, empty, or whitespace-only EMAIL_FROM', async () => {
    // Missing
    const envWithoutEmailFrom = { ...validProductionEnv };
    delete (envWithoutEmailFrom as Record<string, unknown>).EMAIL_FROM;
    const missingRes = validateEnv(envWithoutEmailFrom);
    if (missingRes.success) throw new Error('Expected failure when EMAIL_FROM is omitted in production');

    // Empty string
    const emptyRes = validateEnv({
      ...validProductionEnv,
      EMAIL_FROM: '',
    });
    if (emptyRes.success) throw new Error('Expected failure when EMAIL_FROM is empty string');

    // Whitespace
    const wsRes = validateEnv({
      ...validProductionEnv,
      EMAIL_FROM: '    ',
    });
    if (wsRes.success) throw new Error('Expected failure when EMAIL_FROM is whitespace only');
  });

  await assert('Production rejects malformed EMAIL_FROM and accepts valid formats', async () => {
    // Malformed (missing @)
    const malformedRes = validateEnv({
      ...validProductionEnv,
      EMAIL_FROM: 'House Rental noreply.houserental.ng',
    });
    if (malformedRes.success) throw new Error('Expected failure for malformed EMAIL_FROM');

    // Valid display-name format
    const displayRes = validateEnv({
      ...validProductionEnv,
      EMAIL_FROM: 'House Rental Support <noreply@houserental.ng>',
    });
    if (!displayRes.success) throw new Error(`Expected success for valid display-name EMAIL_FROM, got: ${JSON.stringify(displayRes.errors)}`);

    // Valid plain email address format
    const plainRes = validateEnv({
      ...validProductionEnv,
      EMAIL_FROM: 'noreply@houserental.ng',
    });
    if (!plainRes.success) throw new Error(`Expected success for valid plain EMAIL_FROM, got: ${JSON.stringify(plainRes.errors)}`);
  });

  // 16. PRODUCTION CORS / COOKIE HARDENING (Phase 5 deployment prep)
  await assert('Production rejects wildcard/non-https CORS and COOKIE_SECURE=false', async () => {
    const wildcard = validateEnv({ ...validProductionEnv, CORS_ORIGIN: '*' });
    if (wildcard.success) throw new Error('Expected failure for wildcard CORS in production');
    if (!wildcard.errors?.some((e) => e.variable === 'CORS_ORIGIN')) throw new Error('Missing CORS_ORIGIN wildcard error');

    const httpOrigin = validateEnv({ ...validProductionEnv, CORS_ORIGIN: 'http://app.houserental.ng' });
    if (httpOrigin.success) throw new Error('Expected failure for non-https CORS origin in production');
    if (!httpOrigin.errors?.some((e) => e.variable === 'CORS_ORIGIN')) throw new Error('Missing CORS_ORIGIN https error');

    const insecureCookie = validateEnv({ ...validProductionEnv, COOKIE_SECURE: 'false' });
    if (insecureCookie.success) throw new Error('Expected failure for COOKIE_SECURE=false in production');
    if (!insecureCookie.errors?.some((e) => e.variable === 'COOKIE_SECURE')) throw new Error('Missing COOKIE_SECURE error');
  });

  console.log('\n================================================================');
  console.log(`ENVIRONMENT SECURITY RESULTS: ${passed} passed, ${failed} failed`);
  console.log('================================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

void runEnvValidationTests();
