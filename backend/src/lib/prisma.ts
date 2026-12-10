import { PrismaClient } from '@prisma/client';
import { env } from '../config/env';
import { logger } from './logger';

// Prevent multiple instances of Prisma Client in development (hot reload safety)
declare global {
  // eslint-disable-next-line no-var
  var prismaGlobal: PrismaClient | undefined;
}

export const prisma =
  globalThis.prismaGlobal ??
  new PrismaClient({
    log: env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
  });

if (env.NODE_ENV !== 'production') {
  globalThis.prismaGlobal = prisma;
}

export interface DatabasePragmas {
  journalMode: string;
  busyTimeout: number;
  foreignKeys: boolean;
  synchronous: string;
}

export function isSqliteDatabaseUrl(databaseUrl: string = env.DATABASE_URL): boolean {
  const normalized = databaseUrl.trim().toLowerCase();
  return normalized.startsWith('file:') || normalized.startsWith('sqlite:');
}

/**
 * Connects to the database and verifies connectivity.
 *
 * For SQLite (local dev/tests) we apply production-grade PRAGMAs (WAL, busy_timeout,
 * NORMAL synchronous, foreign_keys). These are SQLite-only and are skipped for
 * PostgreSQL production connections.
 *
 * NOTE: While WAL mode enables concurrent readers alongside a writer, SQLite continues to enforce
 * a single-writer limitation across the database file. Concurrent writers wait up to busyTimeout (5000ms).
 */
export async function connectDatabase(): Promise<void> {
  try {
    await prisma.$connect();

    if (isSqliteDatabaseUrl()) {
      // 1. Configure SQLite Write-Ahead Logging (WAL) for concurrent read/write throughput (FR-P1-04)
      await prisma.$queryRawUnsafe('PRAGMA journal_mode = WAL;');

      // 2. Configure SQLite busy timeout to 5000ms to eliminate instant SQLITE_BUSY lockouts
      await prisma.$queryRawUnsafe('PRAGMA busy_timeout = 5000;');

      // 3. Configure synchronous mode to NORMAL (optimal performance with full durability in WAL mode)
      await prisma.$queryRawUnsafe('PRAGMA synchronous = NORMAL;');

      // 4. Enforce SQLite foreign key constraint checks
      await prisma.$queryRawUnsafe('PRAGMA foreign_keys = ON;');
    }

    // 5. Verify basic connectivity (works for both SQLite and PostgreSQL)
    await prisma.$queryRaw`SELECT 1`;
  } catch (error) {
    logger.error('Database connection failure', {
      category: 'DATABASE_CONNECT_FAILED',
      error: error instanceof Error ? error.message : String(error),
    });
    throw error;
  }
}

/**
 * Inspects and returns active SQLite PRAGMA configuration for diagnostics and testing.
 * Returns a not-applicable result when connected to a non-SQLite database (e.g. PostgreSQL).
 */
export async function getDatabasePragmas(): Promise<DatabasePragmas> {
  if (!isSqliteDatabaseUrl()) {
    return {
      journalMode: 'n/a',
      busyTimeout: 0,
      foreignKeys: false,
      synchronous: 'n/a',
    };
  }

  const jm = await prisma.$queryRawUnsafe<Array<{ journal_mode: string }>>('PRAGMA journal_mode;');
  const bt = await prisma.$queryRawUnsafe<Array<{ timeout: number | bigint }>>('PRAGMA busy_timeout;');
  const fk = await prisma.$queryRawUnsafe<Array<{ foreign_keys: number | bigint }>>('PRAGMA foreign_keys;');
  const sync = await prisma.$queryRawUnsafe<Array<{ synchronous: number | bigint }>>('PRAGMA synchronous;');

  const syncMap: Record<number, string> = { 0: 'OFF', 1: 'NORMAL', 2: 'FULL', 3: 'EXTRA' };
  const syncVal = Number(sync[0]?.synchronous ?? 0);

  return {
    journalMode: jm[0]?.journal_mode?.toLowerCase() ?? 'unknown',
    busyTimeout: Number(bt[0]?.timeout ?? 0),
    foreignKeys: Number(fk[0]?.foreign_keys ?? 0) === 1,
    synchronous: syncMap[syncVal] ?? String(syncVal),
  };
}

/**
 * Gracefully disconnects Prisma Client.
 */
export async function disconnectDatabase(): Promise<void> {
  try {
    await prisma.$disconnect();
  } catch (error) {
    logger.error('Error disconnecting from database', {
      category: 'DATABASE_DISCONNECT_FAILED',
      error: error instanceof Error ? error.message : String(error),
    });
  }
}
