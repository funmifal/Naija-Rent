import path from 'path';

/**
 * Normalizes and extracts the file path from a database URL.
 * Handles forms like:
 * - 'file:./test.db'
 * - 'file:test.db'
 * - 'file:/absolute/path/to/test.db'
 * - 'file:../prisma/test.db'
 */
export function getResolvedDatabasePath(dbUrl?: string): string {
  const targetUrl = dbUrl || process.env.DATABASE_URL || 'file:./dev.db';
  const cleanPath = targetUrl.replace(/^file:/, '');
  
  if (path.isAbsolute(cleanPath)) {
    return path.normalize(cleanPath);
  }
  
  // Relative SQLite paths in Prisma are resolved relative to the prisma directory or process.cwd()
  // Normalizing to absolute path based on backend/prisma directory
  const prismaDir = path.resolve(__dirname, '../prisma');
  return path.resolve(prismaDir, cleanPath);
}

/**
 * Returns true if the database URL points to a development or production database rather than a test database.
 */
export function isDevelopmentDatabase(dbUrl?: string): boolean {
  const targetUrl = (dbUrl || process.env.DATABASE_URL || '').toLowerCase();
  const resolved = getResolvedDatabasePath(dbUrl).toLowerCase();
  
  const devFilePatterns = ['dev.db', 'development.db', 'prod.db', 'production.db'];
  
  return (
    devFilePatterns.some((pattern) => resolved.endsWith(pattern) || targetUrl.includes(pattern)) ||
    (!resolved.includes('test') && !targetUrl.includes('test'))
  );
}

/**
 * Safety guard that verifies the active database is strictly a designated test database.
 * Throws a fatal Error if attempting to run against dev.db, prod.db, or an arbitrary non-test file.
 */
export function assertTestDatabase(dbUrl?: string): string {
  const targetUrl = dbUrl || process.env.DATABASE_URL || '';
  const resolved = getResolvedDatabasePath(targetUrl);
  const basename = path.basename(resolved);

  if (isDevelopmentDatabase(targetUrl)) {
    throw new Error(
      `SAFETY VIOLATION: Destructive test operation refused! Database URL points to development or production database ('${basename}'). Tests must use a dedicated test database (e.g. 'test.db').`
    );
  }

  // Ensure test database file name follows safe naming convention
  if (!basename.includes('test')) {
    throw new Error(
      `SAFETY VIOLATION: Test database filename '${basename}' must contain 'test' to prevent arbitrary file corruption.`
    );
  }

  return resolved;
}

/**
 * Wraps destructive test cleanup / teardown functions with the test database safety guard.
 */
export async function safeTestTeardown(cleanupFn: () => Promise<void>, dbUrl?: string): Promise<void> {
  assertTestDatabase(dbUrl);
  await cleanupFn();
}
