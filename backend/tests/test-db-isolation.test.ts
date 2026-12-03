import './setup';
import fs from 'fs';
import path from 'path';
import {
  assertTestDatabase,
  isDevelopmentDatabase,
  getResolvedDatabasePath,
  safeTestTeardown,
} from './test-db-guard';
import { env } from '../src/config/env';
import { prisma, connectDatabase, disconnectDatabase } from '../src/lib/prisma';

async function runTestDatabaseIsolationTests(): Promise<void> {
  console.log('================================================================');
  console.log('   HOUSE RENTAL — FR-P1-06 TEST DATABASE ISOLATION TESTS       ');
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

  const devDbPath = path.resolve(__dirname, '../prisma/dev.db');
  let devDbInitialStats: fs.Stats | null = null;
  if (fs.existsSync(devDbPath)) {
    devDbInitialStats = fs.statSync(devDbPath);
  }

  // 1. DEDICATED TEST DATABASE RESOLUTION
  await assert('Tests use dedicated test database (test.db) and never dev.db', async () => {
    const resolvedPath = getResolvedDatabasePath();
    const basename = path.basename(resolvedPath);
    if (basename !== 'test.db') {
      throw new Error(`Expected test database to be 'test.db', but got '${basename}' (full: ${resolvedPath})`);
    }
    if (env.DATABASE_URL.includes('dev.db')) {
      throw new Error(`env.DATABASE_URL points to development database: ${env.DATABASE_URL}`);
    }
  });

  // 2. DETECTION OF DEVELOPMENT DATABASE
  await assert('isDevelopmentDatabase accurately identifies development and production database URLs', async () => {
    if (!isDevelopmentDatabase('file:./dev.db')) {
      throw new Error("Failed to detect 'file:./dev.db' as development database");
    }
    if (!isDevelopmentDatabase('file:/var/data/dev.db')) {
      throw new Error("Failed to detect '/var/data/dev.db' as development database");
    }
    if (!isDevelopmentDatabase('file:./production.db')) {
      throw new Error("Failed to detect 'file:./production.db' as non-test database");
    }
    if (isDevelopmentDatabase('file:./test.db')) {
      throw new Error("Incorrectly identified 'file:./test.db' as development database");
    }
    if (isDevelopmentDatabase('file:./custom-integration-test.db')) {
      throw new Error("Incorrectly identified 'custom-integration-test.db' as development database");
    }
  });

  // 3. HARD SAFETY GUARD REFUSAL
  await assert('assertTestDatabase throws safety violation when pointing to dev.db', async () => {
    let threw = false;
    try {
      assertTestDatabase('file:./dev.db');
    } catch (err: unknown) {
      threw = true;
      const msg = err instanceof Error ? err.message : String(err);
      if (!msg.includes('SAFETY VIOLATION')) {
        throw new Error(`Expected error message to contain 'SAFETY VIOLATION', got: ${msg}`);
      }
      if (!msg.includes('dev.db')) {
        throw new Error(`Expected error message to reference 'dev.db', got: ${msg}`);
      }
    }
    if (!threw) {
      throw new Error('assertTestDatabase failed to throw error when pointed to dev.db');
    }
  });

  // 4. DESTRUCTIVE TEST TEARDOWN REFUSAL ON DEV DATABASE
  await assert('safeTestTeardown refuses destructive cleanup targeting dev.db', async () => {
    let cleanupRan = false;
    let errorCaught = false;

    try {
      await safeTestTeardown(async () => {
        cleanupRan = true;
      }, 'file:./dev.db');
    } catch (err: unknown) {
      errorCaught = true;
      const msg = err instanceof Error ? err.message : String(err);
      if (!msg.includes('SAFETY VIOLATION')) {
        throw new Error(`Expected error to contain 'SAFETY VIOLATION', got: ${msg}`);
      }
    }

    if (!errorCaught) {
      throw new Error('safeTestTeardown did not throw when pointed to dev.db');
    }
    if (cleanupRan) {
      throw new Error('Destructive cleanup function ran despite pointing to dev.db!');
    }
  });

  // 5. TEST TEARDOWN PRESERVES DEV.DB
  await assert('Test execution leaves development database file intact and unaltered', async () => {
    if (fs.existsSync(devDbPath) && devDbInitialStats) {
      const currentStats = fs.statSync(devDbPath);
      if (currentStats.size !== devDbInitialStats.size) {
        throw new Error(
          `dev.db size changed during test run! Initial: ${devDbInitialStats.size}, Current: ${currentStats.size}`
        );
      }
    }
  });

  // 6. SAFE EXECUTION ON TEST DATABASE
  await assert('safeTestTeardown succeeds without error on dedicated test database', async () => {
    let cleanupExecuted = false;
    await safeTestTeardown(async () => {
      cleanupExecuted = true;
    }, 'file:./test.db');
    if (!cleanupExecuted) {
      throw new Error('safeTestTeardown did not execute callback on valid test database');
    }
  });

  await disconnectDatabase();

  console.log('\n================================================================');
  console.log(`TEST DATABASE ISOLATION RESULTS: ${passed} passed, ${failed} failed`);
  console.log('================================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

void runTestDatabaseIsolationTests();
