/**
 * UNSAFE LEGACY SEED (disabled).
 *
 * This file previously created hardcoded demo/admin credentials.
 * Use the guarded demo seed instead:
 *   npm run seed:demo --workspace backend
 *
 * Safety: refuses to run unless ALLOW_LEGACY_UNSAFE_SEED=true.
 */
async function main() {
  if (process.env.ALLOW_LEGACY_UNSAFE_SEED !== 'true') {
    throw new Error(
      'Legacy seed is disabled for safety. Use `npm run seed:demo --workspace backend` (explicit, guarded, non-destructive).'
    );
  }
  throw new Error('Legacy unsafe seed implementation was removed. Use seed-demo.ts.');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
