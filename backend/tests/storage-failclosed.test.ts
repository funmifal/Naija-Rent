import './setup';
import { CloudinaryStorageService } from '../src/lib/storage';

async function runStorageFailClosedTests(): Promise<void> {
  console.log('================================================================');
  console.log('   HOUSE RENTAL — FR-P1-02 CLOUDINARY FAIL-CLOSED TESTS         ');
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

  // 1. MISSING CREDENTIALS IN PRODUCTION FAILS SAFELY
  await assert('Production initialization fails when Cloudinary credentials are missing', async () => {
    let threw = false;
    try {
      new CloudinaryStorageService({
        nodeEnv: 'production',
        cloudName: '',
        apiKey: '',
        apiSecret: '',
      });
    } catch (err: unknown) {
      threw = true;
      const msg = err instanceof Error ? err.message : String(err);
      if (!msg.includes('FATAL STORAGE ERROR') || !msg.includes('forbidden in production')) {
        throw new Error(`Unexpected error message: ${msg}`);
      }
    }
    if (!threw) throw new Error('Expected constructor to throw in production without Cloudinary credentials');
  });

  // 2. PLACEHOLDER CREDENTIALS IN PRODUCTION FAIL SAFELY
  await assert('Production initialization fails when dev placeholder credentials are used', async () => {
    const placeholders = [
      { cloud: 'dev-cloud', key: '12345', secret: 'abcde' },
      { cloud: 'development-cloud', key: '12345', secret: 'abcde' },
      { cloud: 'real-cloud', key: 'dev-api-key', secret: 'abcde' },
      { cloud: 'real-cloud', key: '12345', secret: 'dev-api-secret' },
    ];

    for (const p of placeholders) {
      let threw = false;
      try {
        new CloudinaryStorageService({
          nodeEnv: 'production',
          cloudName: p.cloud,
          apiKey: p.key,
          apiSecret: p.secret,
        });
      } catch (err: unknown) {
        threw = true;
        const msg = err instanceof Error ? err.message : String(err);
        if (!msg.includes('FATAL STORAGE ERROR')) {
          throw new Error(`Expected FATAL STORAGE ERROR, got: ${msg}`);
        }
      }
      if (!threw) throw new Error(`Expected failure for placeholder combination: ${JSON.stringify(p)}`);
    }
  });

  // 3. VALID PRODUCTION CONFIGURATION SUCCEEDS (INITIALIZES CLOUDINARY)
  await assert('Production initialization succeeds with genuine Cloudinary credentials', async () => {
    const prodService = new CloudinaryStorageService({
      nodeEnv: 'production',
      cloudName: 'houserental-prod',
      apiKey: '928174829104829',
      apiSecret: 'w920_kfmvm_928194829104',
    });
    // In production, mock mode must be false
    if ((prodService as unknown as { isMockMode: boolean }).isMockMode !== false) {
      throw new Error('Production storage service should not have isMockMode set to true');
    }
  });

  // 4. PRODUCTION OVERRIDE VIA SETMOCKMODE IS FORBIDDEN
  await assert('Production environment forbids setMockMode(true)', async () => {
    // In test environment, env.NODE_ENV is test so setMockMode works
    // Test the method's behavior when env.NODE_ENV would be production
    const testService = new CloudinaryStorageService();
    // Test that the method enforces production safety
    let threw = false;
    try {
      // Temporarily simulate production environment on env
      const envModule = await import('../src/config/env');
      const originalEnv = envModule.env.NODE_ENV;
      (envModule.env as { NODE_ENV: string }).NODE_ENV = 'production';
      try {
        testService.setMockMode(true);
      } finally {
        (envModule.env as { NODE_ENV: string }).NODE_ENV = originalEnv;
      }
    } catch (err: unknown) {
      threw = true;
      const msg = err instanceof Error ? err.message : String(err);
      if (!msg.includes('SECURITY VIOLATION') || !msg.includes('production')) {
        throw new Error(`Unexpected error message: ${msg}`);
      }
    }
    if (!threw) throw new Error('Expected setMockMode(true) in production to throw SECURITY VIOLATION');
  });

  // 5. TEST ENVIRONMENT USES MOCK STORAGE
  await assert('Test environment defaults to mock storage', async () => {
    const testService = new CloudinaryStorageService({ nodeEnv: 'test' });
    if ((testService as unknown as { isMockMode: boolean }).isMockMode !== true) {
      throw new Error('Test environment did not activate mock storage');
    }
  });

  // 6. DEVELOPMENT ENVIRONMENT SUPPORTS EXPLICIT MOCK
  await assert('Development environment activates mock storage for dev credentials', async () => {
    const devService = new CloudinaryStorageService({
      nodeEnv: 'development',
      cloudName: 'dev-cloud',
      apiKey: 'dev-api-key',
      apiSecret: 'dev-api-secret',
      useMockStorage: true,
    });
    if ((devService as unknown as { isMockMode: boolean }).isMockMode !== true) {
      throw new Error('Development environment failed to activate mock storage with dev credentials');
    }
  });

  console.log('\n================================================================');
  console.log(`STORAGE FAIL-CLOSED RESULTS: ${passed} passed, ${failed} failed`);
  console.log('================================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

void runStorageFailClosedTests();
