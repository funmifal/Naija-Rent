// Setup native mocks first before any imports
require('./setup');

async function runAllTests() {
  console.log('\n========================================================================');
  console.log('House Rental Mobile — Frontend Test Suite (Slices 1–6)');
  console.log('========================================================================\n');

  const { runThemeTokensTests } = require('./theme-tokens.test');
  const { runSecureStoreTests } = require('./secure-store.test');
  const { runApiClientTests } = require('./api-client.test');
  const { runNavigationGuardTests } = require('./navigation-guard.test');
  const { runAuthContextStateTests } = require('./auth-context-state.test');
  const { runAuthValidationTests } = require('./auth-validation.test');
  const { runTokenRefreshMutexTests } = require('./token-refresh-mutex.test');
  const { runOfflineBootstrapTests } = require('./offline-bootstrap.test');
  const { runAuthServiceLifecycleTests } = require('./auth-service-lifecycle.test');

  // Slice 3 Suites
  const { runPropertyServiceTests } = require('./property-service.test');
  const { runPropertyDiscoveryTests } = require('./property-discovery.test');
  const { runPropertyDetailsTests } = require('./property-details.test');

  // Remediation Suites
  const { runOptionalAuthRemediationTests } = require('./optional-auth-remediation.test');

  // Slice 4 Suites
  const { runFavouriteServiceTests } = require('./favourite-service.test');
  const { runContactHostTests } = require('./contact-host.test');

  // Slice 5 Suites
  const { runViewingRequestTests } = require('./viewing-request.test');

  // Slice 6 Suites
  const { runHostPropertyTests } = require('./host-property.test');

  // Slice 7 Suites
  const { runSlice7UnitTests } = require('./slice7-unit.test');

  // Billing & Upgrade Plans Suite
  const { runSubscriptionPlansTests } = require('./subscription-plans.test');

  // Phase 3 web auth hardening
  const { runWebAuthHardeningTests } = require('./web-auth-hardening.test');
  // Phase 4 web UX/responsive hardening
  const { runWebUxPhase4Tests } = require('./web-ux-phase4.test');

  const startTime = Date.now();
  const testSuites = [
    // Slice 1 Suites
    runThemeTokensTests,
    runSecureStoreTests,
    runApiClientTests,
    runNavigationGuardTests,
    runAuthContextStateTests,

    // Slice 2 Suites
    runAuthValidationTests,
    runTokenRefreshMutexTests,
    runOfflineBootstrapTests,
    runAuthServiceLifecycleTests,

    // Slice 3 Suites
    runPropertyServiceTests,
    runPropertyDiscoveryTests,
    runPropertyDetailsTests,

    // Remediation Suites
    runOptionalAuthRemediationTests,

    // Slice 4 Suites
    runFavouriteServiceTests,
    runContactHostTests,

    // Slice 5 Suites
    runViewingRequestTests,

    // Slice 6 Suites
    runHostPropertyTests,

    // Slice 7 Suites
    runSlice7UnitTests,

    // Billing & Upgrade Plans Suite
    runSubscriptionPlansTests,

    // Phase 3 web auth hardening
    runWebAuthHardeningTests,
    // Phase 4 web UX/responsive hardening
    runWebUxPhase4Tests,
  ];

  let passedCount = 0;
  let failedCount = 0;
  const results: Array<{ name: string; passed: boolean; error?: string }> = [];

  for (const suite of testSuites) {
    const res = await suite();
    results.push(res);
    if (res.passed) {
      passedCount++;
      console.log(`  ✓ [PASS] ${res.name}`);
    } else {
      failedCount++;
      console.log(`  ✗ [FAIL] ${res.name}`);
      console.log(`    Error: ${res.error}\n`);
    }
  }

  const durationMs = Date.now() - startTime;

  console.log('\n------------------------------------------------------------------------');
  console.log(`Test Suites: ${passedCount} passed, ${failedCount} failed, ${results.length} total`);
  console.log(`Duration:    ${durationMs}ms`);
  console.log('------------------------------------------------------------------------\n');

  if (failedCount > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

runAllTests().catch((err) => {
  console.error('Test runner fatal error:', err);
  process.exit(1);
});
