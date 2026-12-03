import crypto from 'crypto';
import jwt, { SignOptions } from 'jsonwebtoken';
import { env } from '../config/env';

export interface TokenUserPayload {
  sub: string;
  email: string;
  role: string;
}

/**
 * Signs a short-lived JWT access token (15m).
 */
export function generateAccessToken(payload: TokenUserPayload): string {
  const options: SignOptions = {
    expiresIn: env.JWT_ACCESS_EXPIRATION as jwt.SignOptions['expiresIn'],
  };
  return jwt.sign(payload, env.JWT_SECRET, options);
}

/**
 * Verifies a JWT access token.
 */
export function verifyAccessToken(token: string): TokenUserPayload {
  return jwt.verify(token, env.JWT_SECRET) as TokenUserPayload;
}

/**
 * Generates a cryptographically secure random refresh token string.
 */
export function generateRawRefreshToken(): string {
  return crypto.randomBytes(40).toString('hex');
}

/**
 * Generates a cryptographically secure random password reset token string.
 */
export function generateRawResetToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

/**
 * Creates a deterministic SHA-256 hash of a raw token for safe database persistence.
 */
export function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}
