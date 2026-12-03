import crypto from 'crypto';
import { hashToken } from './token';

const CODE_DIGITS = 6;
const CODE_MODULO = 1_000_000;
// Largest multiple of 1_000_000 strictly below 2^32 (4_294_967_296) to prevent modulo bias
const UNBIASED_UPPER_BOUND = 4_294_000_000;

/**
 * Generates a cryptographically secure, unbiased 6-digit verification code
 * strictly derived from `crypto.randomBytes(32)` (never Math.random or crypto.randomInt).
 */
export function generateVerificationCode(): string {
  while (true) {
    const buffer = crypto.randomBytes(32);
    for (let offset = 0; offset <= buffer.length - 4; offset += 4) {
      const value = buffer.readUInt32BE(offset);
      if (value < UNBIASED_UPPER_BOUND) {
        return String(value % CODE_MODULO).padStart(CODE_DIGITS, '0');
      }
    }
  }
}

/**
 * Produces a deterministic per-user SHA-256 hash of a verification code for database storage.
 * Salting with `userId` avoids unique hash collisions across concurrent users.
 */
export function hashVerificationCode(userId: string, code: string): string {
  return hashToken(`${userId}:${code.trim()}`);
}
