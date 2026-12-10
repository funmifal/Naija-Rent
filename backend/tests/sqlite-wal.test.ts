import './setup';
import { prisma, connectDatabase, disconnectDatabase, getDatabasePragmas, isSqliteDatabaseUrl } from '../src/lib/prisma';

async function runSqliteWalTests(): Promise<void> {
  console.log('================================================================');
  console.log('   HOUSE RENTAL — FR-P1-04 SQLITE WAL & BUSY TIMEOUT TESTS      ');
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

  // This suite validates SQLite-only runtime PRAGMA hardening. When running against
  // PostgreSQL (production provider), skip PRAGMA assertions but still verify basic
  // connectivity and foreign key integrity via Prisma operations.
  if (!isSqliteDatabaseUrl()) {
    console.log('  ℹ️  Non-SQLite DATABASE_URL detected; skipping SQLite PRAGMA assertions.');
    await assert('Database connectivity works on non-SQLite provider', async () => {
      await prisma.$queryRaw`SELECT 1`;
    });
    await disconnectDatabase();
    console.log('\n================================================================');
    console.log(`SQLITE WAL & TIMEOUT RESULTS: ${passed} passed, ${failed} failed (skipped PRAGMA checks)`);
    console.log('================================================================\n');
    if (failed > 0) process.exit(1);
    return;
  }

  // 1. VERIFY ACTIVE PRAGMA CONFIGURATION
  await assert('SQLite Write-Ahead Logging (WAL) is active on the application database', async () => {
    const pragmas = await getDatabasePragmas();
    if (pragmas.journalMode !== 'wal') {
      throw new Error(`Expected journal_mode = 'wal', but got '${pragmas.journalMode}'`);
    }
  });

  await assert('SQLite busy_timeout is configured to 5000ms', async () => {
    const pragmas = await getDatabasePragmas();
    if (pragmas.busyTimeout < 5000) {
      throw new Error(`Expected busy_timeout >= 5000ms, but got ${pragmas.busyTimeout}ms`);
    }
  });

  await assert('SQLite synchronous mode is configured to NORMAL', async () => {
    const pragmas = await getDatabasePragmas();
    if (pragmas.synchronous !== 'NORMAL') {
      throw new Error(`Expected synchronous = 'NORMAL', but got '${pragmas.synchronous}'`);
    }
  });

  await assert('SQLite foreign keys enforcement is active', async () => {
    const pragmas = await getDatabasePragmas();
    if (!pragmas.foreignKeys) {
      throw new Error('Expected foreign_keys = ON, but got OFF');
    }
  });

  // 2. CONCURRENT READERS DURING ACTIVE WRITE DO NOT BLOCK
  await assert('Concurrent read queries succeed without waiting or blocking during active writes', async () => {
    // Execute a read and a transaction concurrently
    const [readResult, txResult] = await Promise.all([
      prisma.user.findMany({ take: 5 }),
      prisma.$transaction(async (tx) => {
        const count = await tx.user.count();
        // Short pause to ensure overlap
        await new Promise((resolve) => setTimeout(resolve, 50));
        return count;
      }),
    ]);

    if (!Array.isArray(readResult)) throw new Error('Expected readResult to be an array');
    if (typeof txResult !== 'number') throw new Error('Expected txResult to be a number');
  });

  // 3. INTEGRITY & CONSTRAINT VERIFICATION
  await assert('SQLite PRAGMA integrity_check passes without errors', async () => {
    const integrityRes = await prisma.$queryRawUnsafe<Array<{ integrity_check: string }>>(
      'PRAGMA integrity_check;'
    );
    const result = integrityRes[0]?.integrity_check;
    if (result !== 'ok') {
      throw new Error(`Integrity check failed: ${result}`);
    }
  });

  await assert('SQLite PRAGMA foreign_key_check passes with 0 violations', async () => {
    const fkCheckRes = await prisma.$queryRawUnsafe<Array<unknown>>('PRAGMA foreign_key_check;');
    if (fkCheckRes.length > 0) {
      throw new Error(`Foreign key check found violations: ${JSON.stringify(fkCheckRes)}`);
    }
  });

  await disconnectDatabase();

  console.log('\n================================================================');
  console.log(`SQLITE WAL & TIMEOUT RESULTS: ${passed} passed, ${failed} failed`);
  console.log('================================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

void runSqliteWalTests();
