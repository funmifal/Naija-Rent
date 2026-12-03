import { assertTestDatabase } from './test-db-guard';

// 1. Force NODE_ENV to test
process.env.NODE_ENV = 'test';

// 2. Ensure DATABASE_URL is explicitly set to test.db before any app or prisma module is imported
if (!process.env.DATABASE_URL || process.env.DATABASE_URL.includes('dev.db')) {
  process.env.DATABASE_URL = 'file:./test.db';
}

// 3. Assert test database safety immediately on load
assertTestDatabase(process.env.DATABASE_URL);
