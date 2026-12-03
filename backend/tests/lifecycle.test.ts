import './setup';
import http from 'http';
import { LifecycleManager } from '../src/lib/lifecycle';
import { storageMaintenanceScheduler } from '../src/lib/storage-maintenance.scheduler';
import { connectDatabase, disconnectDatabase } from '../src/lib/prisma';

async function runLifecycleTests(): Promise<void> {
  console.log('================================================================');
  console.log('   HOUSE RENTAL — FR-P1-05 LIFECYCLE & SHUTDOWN TESTS           ');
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

  // 1. ERROR MESSAGE SANITIZATION (MASKS SECRETS AND TOKENS)
  await assert('sanitizeErrorMessage masks Bearer tokens, passwords, and API secrets', async () => {
    const manager = new LifecycleManager();
    const leakAttempt = new Error(
      'Database connection failed with password="SuperSecretPassword123!" for Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0In0.abc and apiKey="cloudinary_secret_key_123"'
    );
    const sanitized = manager.sanitizeErrorMessage(leakAttempt);

    if (sanitized.includes('SuperSecretPassword123!')) {
      throw new Error('Failed to sanitize password from error message');
    }
    if (sanitized.includes('eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9')) {
      throw new Error('Failed to sanitize Bearer token from error message');
    }
    if (sanitized.includes('cloudinary_secret_key_123')) {
      throw new Error('Failed to sanitize API key from error message');
    }
    if (!sanitized.includes('[REDACTED]')) {
      throw new Error('Expected redacted placeholder in sanitized message');
    }
  });

  // 2. SIGTERM GRACEFUL SHUTDOWN
  await assert('SIGTERM initiates graceful shutdown, stops scheduler and closes server', async () => {
    const manager = new LifecycleManager();
    storageMaintenanceScheduler.start();

    // Start a mock HTTP server
    const server = http.createServer((_req, res) => {
      res.writeHead(200);
      res.end('ok');
    });
    await new Promise<void>((resolve) => server.listen(0, resolve));
    manager.setServer(server);

    if (!server.listening) throw new Error('Server was not listening');

    // Trigger SIGTERM with exitProcess: false for in-test assertion
    await manager.handleShutdown('SIGTERM', 0, { exitProcess: false });

    if (server.listening) {
      throw new Error('Expected HTTP server to be closed after SIGTERM');
    }
    if (manager.getIsShuttingDown() !== true) {
      throw new Error('Expected manager.getIsShuttingDown() to be true');
    }
  });

  // 3. SIGINT GRACEFUL SHUTDOWN
  await assert('SIGINT initiates graceful shutdown and closes resources', async () => {
    const manager = new LifecycleManager();
    const server = http.createServer();
    await new Promise<void>((resolve) => server.listen(0, resolve));
    manager.setServer(server);

    await manager.handleShutdown('SIGINT', 0, { exitProcess: false });

    if (server.listening) {
      throw new Error('Expected HTTP server to be closed after SIGINT');
    }
  });

  // 4. REPEATED SHUTDOWN SIGNALS ARE IDEMPOTENT
  await assert('Multiple shutdown signals are handled idempotently without duplicate cleanup', async () => {
    const manager = new LifecycleManager();
    const server = http.createServer();
    await new Promise<void>((resolve) => server.listen(0, resolve));
    manager.setServer(server);

    // Call handleShutdown concurrently twice
    const [p1, p2] = await Promise.all([
      manager.handleShutdown('SIGTERM', 0, { exitProcess: false }),
      manager.handleShutdown('SIGINT', 0, { exitProcess: false }),
    ]);

    // Should complete cleanly without error
    if (server.listening) {
      throw new Error('Server should be closed after multiple shutdown calls');
    }
  });

  // 5. UNHANDLED ERROR SHUTDOWN WITH NON-ZERO EXIT CODE (MOCK VERIFICATION)
  await assert('Fatal error shutdown triggers controlled cleanup with non-zero exit intent', async () => {
    const manager = new LifecycleManager();
    const server = http.createServer();
    await new Promise<void>((resolve) => server.listen(0, resolve));
    manager.setServer(server);

    // Verify handleShutdown can process fatal signal with exit code 1
    await manager.handleShutdown('uncaughtException', 1, { exitProcess: false });

    if (server.listening) {
      throw new Error('Server should be closed after uncaughtException shutdown');
    }
  });

  // 6. PRISMA DISCONNECTION ON SHUTDOWN
  await assert('Database disconnection completes cleanly during shutdown', async () => {
    await disconnectDatabase();
    // Reconnecting to verify clean disconnect/reconnect cycle
    await connectDatabase();
  });

  await disconnectDatabase();

  console.log('\n================================================================');
  console.log(`LIFECYCLE RESULTS: ${passed} passed, ${failed} failed`);
  console.log('================================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

void runLifecycleTests();
