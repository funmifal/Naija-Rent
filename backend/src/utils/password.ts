import { Algorithm, hash, verify } from '@node-rs/argon2';

/**
 * Argon2id OWASP-compliant password hashing utility
 *
 * Parameters per OWASP recommendations and docs/DATABASE-DESIGN.md:
 * - Algorithm: Argon2id
 * - Memory Cost: 65,536 KiB (64 MiB)
 * - Time Cost: 3 iterations
 * - Parallelism: 4 threads
 */
export async function hashPassword(password: string): Promise<string> {
  return await hash(password, {
    algorithm: Algorithm.Argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 4,
  });
}

/**
 * Verifies a plaintext password against an Argon2id hash.
 */
export async function verifyPassword(passwordHash: string, candidate: string): Promise<boolean> {
  try {
    return await verify(passwordHash, candidate);
  } catch {
    return false;
  }
}
