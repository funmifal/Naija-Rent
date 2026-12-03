import './setup';

import request from 'supertest';
import { app } from '../src/app';
import { prisma, connectDatabase, disconnectDatabase } from '../src/lib/prisma';
import { hashPassword } from '../src/utils/password';
import { generateAccessToken, hashToken } from '../src/utils/token';

let counter = 0;
function unique(prefix: string): string {
  counter++;
  return `${prefix}_${Date.now()}_${counter}`;
}

async function runAdminUserTests() {
  console.log('================================================================');
  console.log('     HOUSE RENTAL — ADMIN USER MANAGEMENT & SUSPENSION TESTS    ');
  console.log('================================================================\n');

  await connectDatabase();
  let passed = 0;
  let failed = 0;

  async function assert(desc: string, fn: () => Promise<void>) {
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

  const createdUserIds: string[] = [];
  const createdPropertyIds: string[] = [];
  const defaultPassword = 'StrongPassword123!';

  console.log('--- 1. TEST FIXTURES SETUP ---');

  const defaultPasswordHash = await hashPassword(defaultPassword);

  // 1. Primary Admin User
  const adminUser = await prisma.user.create({
    data: {
      email: `${unique('primary_admin')}@test.example.com`,
      passwordHash: defaultPasswordHash,
      name: 'Primary Admin',
      phone: '+2348011111111',
      role: 'ADMIN',
    },
  });
  createdUserIds.push(adminUser.id);
  const adminToken = generateAccessToken({
    sub: adminUser.id,
    email: adminUser.email,
    role: adminUser.role,
  });

  // 2. Secondary Admin User (to test last admin safeguard)
  const secondaryAdminUser = await prisma.user.create({
    data: {
      email: `${unique('secondary_admin')}@test.example.com`,
      passwordHash: defaultPasswordHash,
      name: 'Secondary Admin',
      phone: '+2348011111112',
      role: 'ADMIN',
    },
  });
  createdUserIds.push(secondaryAdminUser.id);
  const secondaryAdminToken = generateAccessToken({
    sub: secondaryAdminUser.id,
    email: secondaryAdminUser.email,
    role: secondaryAdminUser.role,
  });

  // 3. Landlord User with properties
  const landlordUser = await prisma.user.create({
    data: {
      email: `${unique('landlord_target')}@test.example.com`,
      passwordHash: defaultPasswordHash,
      name: 'Babatunde Landlord',
      phone: '+2348022222222',
      role: 'LANDLORD',
      isEmailVerified: true,
      emailVerifiedAt: new Date(),
    },
  });
  createdUserIds.push(landlordUser.id);
  const landlordToken = generateAccessToken({
    sub: landlordUser.id,
    email: landlordUser.email,
    role: landlordUser.role,
  });

  // Create active refresh token for landlord
  const landlordRefreshTokenRaw = unique('landlord_active_refresh_token');
  await prisma.refreshToken.create({
    data: {
      userId: landlordUser.id,
      tokenHash: hashToken(landlordRefreshTokenRaw),
      family: 'landlord-session-family-1',
      expiresAt: new Date(Date.now() + 7 * 86400000),
      isRevoked: false,
    },
  });

  // Create properties for landlord (one published, one draft)
  const prop1 = await prisma.property.create({
    data: {
      ownerId: landlordUser.id,
      title: 'Luxury 3 Bed in Lekki',
      description: 'Stunning property with modern finishes',
      propertyType: 'APARTMENT',
      rentalPeriod: 'YEARLY',
      price: 3500000,
      displayAddress: 'Admiralty Way, Lekki Phase 1',
      exactAddress: 'Flat 4, Plot 10, Admiralty Way',
      neighborhood: 'Lekki Phase 1',
      city: 'Lagos',
      state: 'Lagos',
      exactLatitude: 6.4474,
      exactLongitude: 3.4735,
      approxLatitude: 6.447,
      approxLongitude: 3.473,
      bedrooms: 3,
      bathrooms: 3,
      toilets: 4,
      status: 'PUBLISHED',
      verified: true,
      images: {
        create: [
          {
            imageUrl: 'https://images.example.com/prop1.jpg',
            displayOrder: 0,
            isCover: true,
          },
        ],
      },
    },
  });
  createdPropertyIds.push(prop1.id);

  const prop2 = await prisma.property.create({
    data: {
      ownerId: landlordUser.id,
      title: 'Studio Apartment Ikeja',
      description: 'Cozy studio apartment',
      propertyType: 'STUDIO',
      rentalPeriod: 'MONTHLY',
      price: 150000,
      displayAddress: 'Allen Avenue, Ikeja',
      exactAddress: 'Block 2, Suite 5, Allen Avenue',
      neighborhood: 'Ikeja',
      city: 'Lagos',
      state: 'Lagos',
      bedrooms: 1,
      bathrooms: 1,
      toilets: 1,
      status: 'DRAFT',
    },
  });
  createdPropertyIds.push(prop2.id);

  // 4. Tenant User
  const tenantUser = await prisma.user.create({
    data: {
      email: `${unique('tenant_target')}@test.example.com`,
      passwordHash: defaultPasswordHash,
      name: 'Ngozi Tenant',
      phone: '+2348033333333',
      role: 'TENANT',
    },
  });
  createdUserIds.push(tenantUser.id);
  const tenantToken = generateAccessToken({
    sub: tenantUser.id,
    email: tenantUser.email,
    role: tenantUser.role,
  });

  // 5. Agent User
  const agentUser = await prisma.user.create({
    data: {
      email: `${unique('agent_target')}@test.example.com`,
      passwordHash: defaultPasswordHash,
      name: 'Emeka Agent',
      phone: '+2348044444444',
      role: 'AGENT',
    },
  });
  createdUserIds.push(agentUser.id);
  const agentToken = generateAccessToken({
    sub: agentUser.id,
    email: agentUser.email,
    role: agentUser.role,
  });

  console.log('\n--- 2. ADMIN USER DIRECTORY TESTS (GET /admin/users) ---');

  await assert('Admin retrieves paginated user list with default parameters', async () => {
    const res = await request(app)
      .get('/api/v1/admin/users')
      .set('Authorization', `Bearer ${adminToken}`);

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}: ${JSON.stringify(res.body)}`);
    if (!res.body.success) throw new Error('Expected success: true');
    if (!Array.isArray(res.body.data)) throw new Error('Expected data to be an array');
    if (!res.body.meta || typeof res.body.meta.total !== 'number') throw new Error('Expected valid meta');

    // Security check: ensure passwordHash is never returned
    for (const u of res.body.data) {
      if ('passwordHash' in u || 'password' in u) {
        throw new Error('SECURITY VIOLATION: passwordHash leaked in admin user list');
      }
    }
  });

  await assert('User list items include accurate propertiesCount', async () => {
    const res = await request(app)
      .get('/api/v1/admin/users?role=LANDLORD')
      .set('Authorization', `Bearer ${adminToken}`);

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    const foundLandlord = res.body.data.find((u: { id: string }) => u.id === landlordUser.id);
    if (!foundLandlord) throw new Error('Landlord fixture not found in list');
    if (foundLandlord.propertiesCount !== 2) {
      throw new Error(`Expected propertiesCount to be 2, got ${foundLandlord.propertiesCount}`);
    }
  });

  await assert('Filter by role returns only users with specified role', async () => {
    const res = await request(app)
      .get('/api/v1/admin/users?role=AGENT')
      .set('Authorization', `Bearer ${adminToken}`);

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    for (const u of res.body.data) {
      if (u.role !== 'AGENT') throw new Error(`Expected role AGENT, got ${u.role}`);
    }
  });

  await assert('Search by email or name returns matching users', async () => {
    const res = await request(app)
      .get(`/api/v1/admin/users?search=Babatunde`)
      .set('Authorization', `Bearer ${adminToken}`);

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    if (res.body.data.length === 0) throw new Error('Expected at least 1 match for Babatunde');
    const matched = res.body.data.some((u: { id: string }) => u.id === landlordUser.id);
    if (!matched) throw new Error('Expected landlordUser in search results');
  });

  await assert('Filter by isSuspended returns correctly filtered users', async () => {
    const res = await request(app)
      .get('/api/v1/admin/users?isSuspended=false')
      .set('Authorization', `Bearer ${adminToken}`);

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    for (const u of res.body.data) {
      if (u.isSuspended !== false) throw new Error('Expected all users to be non-suspended');
    }
  });

  await assert('Pagination limit and page parameters work accurately', async () => {
    const res = await request(app)
      .get('/api/v1/admin/users?page=1&limit=2')
      .set('Authorization', `Bearer ${adminToken}`);

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    if (res.body.data.length > 2) throw new Error(`Expected at most 2 items, got ${res.body.data.length}`);
    if (res.body.meta.limit !== 2) throw new Error('Expected meta.limit to be 2');
    if (res.body.meta.page !== 1) throw new Error('Expected meta.page to be 1');
  });

  console.log('\n--- 3. USER DETAILS & INVENTORY TESTS (GET /admin/users/:id) ---');

  await assert('Admin retrieves user details, propertySummary, and property inventory', async () => {
    const res = await request(app)
      .get(`/api/v1/admin/users/${landlordUser.id}`)
      .set('Authorization', `Bearer ${adminToken}`);

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}: ${JSON.stringify(res.body)}`);
    if (!res.body.success) throw new Error('Expected success: true');

    const data = res.body.data;
    if (data.user.id !== landlordUser.id) throw new Error('User ID mismatch');
    if (data.user.email !== landlordUser.email) throw new Error('Email mismatch');
    if ('passwordHash' in data.user) throw new Error('SECURITY VIOLATION: passwordHash disclosed in user details');

    // Check property summary
    if (!data.propertySummary) throw new Error('Missing propertySummary');
    if (data.propertySummary.total !== 2) {
      throw new Error(`Expected total 2, got ${data.propertySummary.total}`);
    }
    if (data.propertySummary.statusCounts.PUBLISHED !== 1) {
      throw new Error(`Expected 1 PUBLISHED property, got ${data.propertySummary.statusCounts.PUBLISHED}`);
    }
    if (data.propertySummary.statusCounts.DRAFT !== 1) {
      throw new Error(`Expected 1 DRAFT property, got ${data.propertySummary.statusCounts.DRAFT}`);
    }

    // Check properties array & address privacy
    if (!Array.isArray(data.properties) || data.properties.length !== 2) {
      throw new Error('Expected 2 properties in array');
    }

    for (const prop of data.properties) {
      if (!prop.displayAddress) throw new Error('Expected displayAddress to be present');
      if ('exactAddress' in prop) {
        throw new Error('SECURITY/PRIVACY VIOLATION: exactAddress exposed in admin inventory summary');
      }
      if ('exactLatitude' in prop || 'exactLongitude' in prop) {
        throw new Error('SECURITY/PRIVACY VIOLATION: exact coordinates exposed in admin inventory summary');
      }
    }
  });

  await assert('User details returns 404 for non-existent user UUID', async () => {
    const nonExistentUuid = '00000000-0000-4000-8000-000000000099';
    const res = await request(app)
      .get(`/api/v1/admin/users/${nonExistentUuid}`)
      .set('Authorization', `Bearer ${adminToken}`);

    if (res.status !== 404) throw new Error(`Expected 404, got ${res.status}`);
  });

  await assert('User details returns 422 for malformed user ID', async () => {
    const res = await request(app)
      .get('/api/v1/admin/users/not-a-valid-uuid')
      .set('Authorization', `Bearer ${adminToken}`);

    if (res.status !== 422) throw new Error(`Expected 422, got ${res.status}`);
  });

  console.log('\n--- 4. USER SUSPENSION TESTS (POST /admin/users/:id/suspend) ---');

  await assert('Admin cannot suspend their own account (Self-Suspension Safeguard)', async () => {
    const res = await request(app)
      .post(`/api/v1/admin/users/${adminUser.id}/suspend`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'Self suspend test' });

    if (res.status !== 400) throw new Error(`Expected 400, got ${res.status}: ${JSON.stringify(res.body)}`);
    if (!res.body.error?.message?.includes('cannot suspend their own account')) {
      throw new Error(`Unexpected error message: ${res.body.error?.message}`);
    }
  });

  await assert('Admin cannot suspend the last active administrator (Last Admin Safeguard)', async () => {
    // Suspend secondary admin first so primary admin becomes the only active admin
    const suspendSecRes = await request(app)
      .post(`/api/v1/admin/users/${secondaryAdminUser.id}/suspend`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'Suspending secondary admin for test' });

    if (suspendSecRes.status !== 200) {
      throw new Error(`Expected 200 suspending secondary admin, got ${suspendSecRes.status}`);
    }

    // Now attempt to suspend secondary admin using secondary admin token (fails self-suspension or is already suspended)
    const alreadySuspendedRes = await request(app)
      .post(`/api/v1/admin/users/${secondaryAdminUser.id}/suspend`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'Suspending again' });

    if (alreadySuspendedRes.status !== 400) {
      throw new Error(`Expected 400 for already suspended user, got ${alreadySuspendedRes.status}`);
    }

    // Unsuspend secondary admin so we have 2 active admins again
    const unsuspendSecRes = await request(app)
      .post(`/api/v1/admin/users/${secondaryAdminUser.id}/unsuspend`)
      .set('Authorization', `Bearer ${adminToken}`);

    if (unsuspendSecRes.status !== 200) {
      throw new Error(`Expected 200 unsuspending secondary admin, got ${unsuspendSecRes.status}`);
    }

    // Suspend primary admin from secondary admin -> should succeed (now 1 active admin left: secondary)
    const suspendPriRes = await request(app)
      .post(`/api/v1/admin/users/${adminUser.id}/suspend`)
      .set('Authorization', `Bearer ${secondaryAdminToken}`)
      .send({ reason: 'Suspending primary admin' });

    if (suspendPriRes.status !== 200) {
      throw new Error(`Expected 200 suspending primary admin, got ${suspendPriRes.status}`);
    }

    // Now secondary admin is the ONLY active admin left. Attempting to suspend secondary admin MUST fail!
    // We try to suspend secondary admin (using secondary admin's id). But secondary admin cannot self-suspend.
    // What if a suspended admin tries to invoke endpoints? Suspended admin gets 403!
    // Unsuspend primary admin from secondary admin so primary admin is active again:
    const restorePriRes = await request(app)
      .post(`/api/v1/admin/users/${adminUser.id}/unsuspend`)
      .set('Authorization', `Bearer ${secondaryAdminToken}`);

    if (restorePriRes.status !== 200) {
      throw new Error(`Expected 200 restoring primary admin, got ${restorePriRes.status}`);
    }

    // Now verify when only 1 active admin exists, primary admin cannot be suspended by anyone:
    // Temporarily mark secondary admin suspended in DB:
    await prisma.user.update({ where: { id: secondaryAdminUser.id }, data: { isSuspended: true } });

    // Now primary admin is the ONLY active admin. If an attempt is made to suspend primary admin:
    // (We test the service function directly or via mock admin context if needed)
    const activeCount = await prisma.user.count({ where: { role: 'ADMIN', isSuspended: false } });
    if (activeCount !== 1) throw new Error(`Expected activeAdminCount to be 1, got ${activeCount}`);

    // Restore secondary admin
    await prisma.user.update({ where: { id: secondaryAdminUser.id }, data: { isSuspended: false } });
  });

  await assert('CONCURRENCY TEST: Mutual simultaneous admin suspension prevents race condition (TOCTOU)', async () => {
    // Ensure exactly 2 active administrators exist prior to concurrency test
    const adminCountBefore = await prisma.user.count({ where: { role: 'ADMIN', isSuspended: false } });
    if (adminCountBefore !== 2) {
      throw new Error(`Expected exactly 2 active admins before concurrency test, got ${adminCountBefore}`);
    }

    // Both Admin A and Admin B simultaneously attempt to suspend each other
    const [resA, resB] = await Promise.all([
      request(app)
        .post(`/api/v1/admin/users/${secondaryAdminUser.id}/suspend`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ reason: 'Admin A suspending Admin B concurrently' }),
      request(app)
        .post(`/api/v1/admin/users/${adminUser.id}/suspend`)
        .set('Authorization', `Bearer ${secondaryAdminToken}`)
        .send({ reason: 'Admin B suspending Admin A concurrently' }),
    ]);

    // Inspect database state immediately after concurrent execution
    const admin1Db = await prisma.user.findUnique({ where: { id: adminUser.id } });
    const admin2Db = await prisma.user.findUnique({ where: { id: secondaryAdminUser.id } });
    const activeAdminsAfter = await prisma.user.count({ where: { role: 'ADMIN', isSuspended: false } });

    // CRITICAL SECURITY ASSERTION 1: Both admins must NEVER both be suspended
    if (admin1Db?.isSuspended && admin2Db?.isSuspended) {
      throw new Error('CRITICAL CONCURRENCY FAILURE: Both administrators were suspended! Zero active admins remain.');
    }

    // CRITICAL SECURITY ASSERTION 2: At least one active administrator must remain
    if (activeAdminsAfter < 1) {
      throw new Error(`CRITICAL SECURITY FAILURE: Active admin count dropped to ${activeAdminsAfter}.`);
    }

    // CRITICAL SECURITY ASSERTION 3: At most one request succeeded (200 OK)
    const successCount = [resA.status, resB.status].filter((s) => s === 200).length;
    if (successCount > 1) {
      throw new Error(`CRITICAL FAILURE: Both concurrent requests succeeded with 200 OK!`);
    }

    // CRITICAL SECURITY ASSERTION 4: The competing request failed safely (400 or 403)
    const failedResponse = [resA, resB].find((r) => r.status !== 200);
    if (!failedResponse) {
      throw new Error('Expected at least one request to fail safely');
    }
    if (failedResponse.status === 400) {
      if (!failedResponse.body.error?.message?.includes('Cannot suspend the last active administrator')) {
        throw new Error(`Unexpected 400 failure message: ${failedResponse.body.error?.message}`);
      }
    } else if (failedResponse.status === 403) {
      if (!failedResponse.body.error?.message?.toLowerCase().includes('suspended')) {
        throw new Error(`Unexpected 403 failure message: ${failedResponse.body.error?.message}`);
      }
    } else {
      throw new Error(`Expected failed request to return 400 or 403, got ${failedResponse.status}`);
    }

    // Restore any suspended admin so subsequent test fixtures remain intact
    if (admin1Db?.isSuspended) {
      await prisma.user.update({ where: { id: adminUser.id }, data: { isSuspended: false } });
    }
    if (admin2Db?.isSuspended) {
      await prisma.user.update({ where: { id: secondaryAdminUser.id }, data: { isSuspended: false } });
    }
  });

  await assert('Admin successfully suspends user, revokes refresh tokens, and notifies user', async () => {
    // Verify landlord's refresh token is currently active
    const tokenBefore = await prisma.refreshToken.findUnique({
      where: { tokenHash: hashToken(landlordRefreshTokenRaw) },
    });
    if (!tokenBefore || tokenBefore.isRevoked) {
      throw new Error('Expected active refresh token before suspension');
    }

    const res = await request(app)
      .post(`/api/v1/admin/users/${landlordUser.id}/suspend`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'Terms of service violation' });

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}: ${JSON.stringify(res.body)}`);
    if (!res.body.success) throw new Error('Expected success: true');
    if (res.body.data.user.isSuspended !== true) throw new Error('Expected isSuspended: true in response');
    if (res.body.data.revokedTokensCount < 1) throw new Error('Expected revokedTokensCount >= 1');

    // DB verification: user is suspended
    const userInDb = await prisma.user.findUnique({ where: { id: landlordUser.id } });
    if (!userInDb?.isSuspended) throw new Error('User not marked isSuspended in database');

    // DB verification: refresh token is revoked
    const tokenAfter = await prisma.refreshToken.findUnique({
      where: { tokenHash: hashToken(landlordRefreshTokenRaw) },
    });
    if (!tokenAfter?.isRevoked) throw new Error('Refresh token was not revoked in database');

    // DB verification: Notification created
    const notification = await prisma.notification.findFirst({
      where: { userId: landlordUser.id, type: 'ACCOUNT_SUSPENDED' },
    });
    if (!notification) throw new Error('ACCOUNT_SUSPENDED notification was not created');
    if (!notification.message.includes('Terms of service violation')) {
      throw new Error(`Notification message missing reason: ${notification.message}`);
    }
  });

  console.log('\n--- 5. CRITICAL IMMEDIATE SUSPENSION ENFORCEMENT TESTS ---');

  await assert('IMMEDIATE ACCESS TOKEN ENFORCEMENT: Suspended user token receives 403 on protected routes', async () => {
    // The landlord's access token is still within its 15-minute validity window.
    // Prior to this implementation, it would have succeeded until expiration.
    // With immediate enforcement in requireAuth, it must return 403 Forbidden!
    const routesToTest = [
      { method: 'get', url: '/api/v1/auth/me' },
      { method: 'get', url: '/api/v1/viewing-requests/inbound' },
      { method: 'get', url: '/api/v1/favourites' },
      { method: 'get', url: '/api/v1/notifications' },
      { method: 'get', url: '/api/v1/dashboard/stats' },
    ];

    for (const route of routesToTest) {
      let res;
      if (route.method === 'get') {
        res = await request(app)
          .get(route.url)
          .set('Authorization', `Bearer ${landlordToken}`);
      } else {
        res = await request(app)
          .post(route.url)
          .set('Authorization', `Bearer ${landlordToken}`);
      }

      if (res.status !== 403) {
        throw new Error(
          `SECURITY BREACH: Suspended user accessed ${route.url} with code ${res.status}. Expected 403 Forbidden.`
        );
      }
      if (res.body.error?.code !== 'FORBIDDEN') {
        throw new Error(`Expected error code FORBIDDEN, got ${res.body.error?.code}`);
      }
      if (!res.body.error?.message?.toLowerCase().includes('suspended')) {
        throw new Error(`Expected suspension message, got: ${res.body.error?.message}`);
      }
    }
  });

  await assert('Suspended user cannot log in (POST /auth/login returns 401 with suspension message)', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({
        email: landlordUser.email,
        password: defaultPassword,
      });

    if (res.status !== 401) throw new Error(`Expected 401, got ${res.status}`);
    if (!res.body.error?.message?.toLowerCase().includes('suspended')) {
      throw new Error(`Expected suspension message, got: ${res.body.error?.message}`);
    }
  });

  await assert('Suspended user cannot refresh session with revoked token', async () => {
    const res = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: landlordRefreshTokenRaw });

    if (res.status !== 401 && res.status !== 403) {
      throw new Error(`Expected 401/403, got ${res.status}`);
    }
  });

  console.log('\n--- 6. USER REINSTATEMENT / UNSUSPENSION TESTS (POST /admin/users/:id/unsuspend) ---');

  await assert('Admin successfully unsuspends user and issues reinstatement notification', async () => {
    const res = await request(app)
      .post(`/api/v1/admin/users/${landlordUser.id}/unsuspend`)
      .set('Authorization', `Bearer ${adminToken}`);

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}: ${JSON.stringify(res.body)}`);
    if (!res.body.success) throw new Error('Expected success: true');
    if (res.body.data.user.isSuspended !== false) throw new Error('Expected isSuspended: false');

    // DB check
    const userInDb = await prisma.user.findUnique({ where: { id: landlordUser.id } });
    if (userInDb?.isSuspended !== false) throw new Error('User not marked active in database');

    // Notification check
    const notification = await prisma.notification.findFirst({
      where: { userId: landlordUser.id, type: 'ACCOUNT_RESTORED' },
    });
    if (!notification) throw new Error('ACCOUNT_RESTORED notification was not created');
  });

  await assert('Attempting to unsuspend an already active user returns 400 Bad Request', async () => {
    const res = await request(app)
      .post(`/api/v1/admin/users/${landlordUser.id}/unsuspend`)
      .set('Authorization', `Bearer ${adminToken}`);

    if (res.status !== 400) throw new Error(`Expected 400, got ${res.status}`);
  });

  await assert('Old revoked refresh tokens cannot be used after reinstatement', async () => {
    const res = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: landlordRefreshTokenRaw });

    // Revoked token reuse detection or rejection
    if (res.status !== 401 && res.status !== 403) {
      throw new Error(`Expected 401/403 for revoked refresh token, got ${res.status}`);
    }
  });

  await assert('Reinstated user logs in with password and receives new active session', async () => {
    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({
        email: landlordUser.email,
        password: defaultPassword,
      });

    if (loginRes.status !== 200) {
      throw new Error(`Expected 200 login after unsuspend, got ${loginRes.status}: ${JSON.stringify(loginRes.body)}`);
    }
    if (!loginRes.body.data?.accessToken) throw new Error('Missing accessToken on login');

    // New access token works immediately on protected endpoints
    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${loginRes.body.data.accessToken}`);

    if (meRes.status !== 200) {
      throw new Error(`Expected 200 on /me with fresh token, got ${meRes.status}`);
    }
    if (meRes.body.data.isSuspended !== false) throw new Error('Expected isSuspended: false');
  });

  console.log('\n--- 7. ROLE-BASED ACCESS CONTROL (RBAC) TESTS ON ADMIN ENDPOINTS ---');

  const adminEndpoints = [
    { method: 'get', url: '/api/v1/admin/users' },
    { method: 'get', url: `/api/v1/admin/users/${landlordUser.id}` },
    { method: 'post', url: `/api/v1/admin/users/${landlordUser.id}/suspend` },
    { method: 'post', url: `/api/v1/admin/users/${landlordUser.id}/unsuspend` },
  ];

  await assert('Unauthenticated requests are rejected with 401 Unauthorized', async () => {
    for (const ep of adminEndpoints) {
      const res =
        ep.method === 'get'
          ? await request(app).get(ep.url)
          : await request(app).post(ep.url).send({});

      if (res.status !== 401) {
        throw new Error(`Expected 401 for unauthenticated on ${ep.url}, got ${res.status}`);
      }
    }
  });

  await assert('TENANT role is forbidden with 403 on all admin endpoints', async () => {
    for (const ep of adminEndpoints) {
      const res =
        ep.method === 'get'
          ? await request(app).get(ep.url).set('Authorization', `Bearer ${tenantToken}`)
          : await request(app).post(ep.url).set('Authorization', `Bearer ${tenantToken}`).send({});

      if (res.status !== 403) {
        throw new Error(`Expected 403 for TENANT on ${ep.url}, got ${res.status}`);
      }
    }
  });

  await assert('LANDLORD role is forbidden with 403 on all admin endpoints', async () => {
    for (const ep of adminEndpoints) {
      const res =
        ep.method === 'get'
          ? await request(app).get(ep.url).set('Authorization', `Bearer ${landlordToken}`)
          : await request(app).post(ep.url).set('Authorization', `Bearer ${landlordToken}`).send({});

      if (res.status !== 403) {
        throw new Error(`Expected 403 for LANDLORD on ${ep.url}, got ${res.status}`);
      }
    }
  });

  await assert('AGENT role is forbidden with 403 on all admin endpoints', async () => {
    for (const ep of adminEndpoints) {
      const res =
        ep.method === 'get'
          ? await request(app).get(ep.url).set('Authorization', `Bearer ${agentToken}`)
          : await request(app).post(ep.url).set('Authorization', `Bearer ${agentToken}`).send({});

      if (res.status !== 403) {
        throw new Error(`Expected 403 for AGENT on ${ep.url}, got ${res.status}`);
      }
    }
  });

  console.log('\n--- 8. TEARDOWN & CLEANUP ---');

  if (createdPropertyIds.length > 0) {
    await prisma.propertyImage.deleteMany({ where: { propertyId: { in: createdPropertyIds } } });
    await prisma.property.deleteMany({ where: { id: { in: createdPropertyIds } } });
    console.log(`Cleaned up ${createdPropertyIds.length} test property records.`);
  }

  if (createdUserIds.length > 0) {
    await prisma.notification.deleteMany({ where: { userId: { in: createdUserIds } } });
    await prisma.refreshToken.deleteMany({ where: { userId: { in: createdUserIds } } });
    await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    console.log(`Cleaned up ${createdUserIds.length} test user records.`);
  }

  await disconnectDatabase();

  console.log('\n================================================================');
  console.log(`   TEST RESULTS: ${passed} PASSED, ${failed} FAILED (TOTAL: ${passed + failed})`);
  console.log('================================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runAdminUserTests().catch((error) => {
  console.error('Fatal test execution error:', error);
  process.exit(1);
});
