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

async function runProfileTests() {
  console.log('================================================================');
  console.log('     HOUSE RENTAL — PROFILE MANAGEMENT & PASSWORD CHANGE TESTS   ');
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
  const initialPassword = 'OldPassword123!';
  const updatedPassword = 'NewSecretPassword456#';

  console.log('--- 1. TEST FIXTURES SETUP ---');

  const initialPasswordHash = await hashPassword(initialPassword);

  const testUser = await prisma.user.create({
    data: {
      email: `${unique('profile_user')}@test.example.com`,
      passwordHash: initialPasswordHash,
      name: 'Original Name',
      phone: '+2348012345678',
      avatarUrl: 'https://images.example.com/original.jpg',
      role: 'TENANT',
      isEmailVerified: true,
      emailVerifiedAt: new Date(),
    },
  });
  createdUserIds.push(testUser.id);
  let userToken = generateAccessToken({
    sub: testUser.id,
    email: testUser.email,
    role: testUser.role,
  });

  // Create an active refresh token session for testUser
  const rawRefreshToken = 'initial_refresh_token_to_revoke_12345';
  await prisma.refreshToken.create({
    data: {
      userId: testUser.id,
      tokenHash: hashToken(rawRefreshToken),
      family: 'session-family-1',
      expiresAt: new Date(Date.now() + 7 * 86400000),
      isRevoked: false,
    },
  });

  console.log('\n--- 2. PROFILE RETRIEVAL TESTS (GET /auth/me) ---');

  await assert('Authenticated user retrieves safe profile fields', async () => {
    const res = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${userToken}`);

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}: ${JSON.stringify(res.body)}`);
    if (!res.body.success) throw new Error('Expected success: true');

    const data = res.body.data;
    if (data.id !== testUser.id) throw new Error('User ID mismatch');
    if (data.email !== testUser.email) throw new Error('Email mismatch');
    if (data.name !== 'Original Name') throw new Error('Name mismatch');
    if (data.phone !== '+2348012345678') throw new Error('Phone mismatch');
    if (data.role !== 'TENANT') throw new Error('Role mismatch');
    if (data.avatarUrl !== 'https://images.example.com/original.jpg') throw new Error('Avatar mismatch');
    if (data.isSuspended !== false) throw new Error('isSuspended mismatch');

    // Strict security audit: ensure sensitive fields are never present
    if ('passwordHash' in data || 'password' in data) {
      throw new Error('SECURITY VIOLATION: passwordHash disclosed in profile response');
    }
  });

  await assert('Unauthenticated profile retrieval returns 401 Unauthorized', async () => {
    const res = await request(app).get('/api/v1/auth/me');
    if (res.status !== 401) throw new Error(`Expected 401, got ${res.status}`);
  });

  console.log('\n--- 3. PROFILE UPDATE TESTS (PATCH /auth/me) ---');

  await assert('Update name successfully (200 OK)', async () => {
    const res = await request(app)
      .patch('/api/v1/auth/me')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ name: 'Updated Full Name' });

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}: ${JSON.stringify(res.body)}`);
    if (res.body.data.name !== 'Updated Full Name') throw new Error('Name was not updated');
    // Ensure phone and avatar were preserved
    if (res.body.data.phone !== '+2348012345678') throw new Error('Phone was unintentionally modified');
    if (res.body.data.avatarUrl !== 'https://images.example.com/original.jpg') {
      throw new Error('Avatar was unintentionally modified');
    }
  });

  await assert('Update phone number with normalization (200 OK)', async () => {
    const res = await request(app)
      .patch('/api/v1/auth/me')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ phone: '+234 809 999 8888' });

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    if (res.body.data.phone !== '+2348099998888') {
      throw new Error(`Expected normalized phone '+2348099998888', got '${res.body.data.phone}'`);
    }
  });

  await assert('Clear phone number by passing null (200 OK)', async () => {
    const res = await request(app)
      .patch('/api/v1/auth/me')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ phone: null });

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    if (res.body.data.phone !== null) throw new Error(`Expected null phone, got '${res.body.data.phone}'`);
  });

  await assert('Update avatar URL (200 OK)', async () => {
    const res = await request(app)
      .patch('/api/v1/auth/me')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ avatarUrl: 'https://images.example.com/new_avatar.png' });

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    if (res.body.data.avatarUrl !== 'https://images.example.com/new_avatar.png') {
      throw new Error('Avatar was not updated');
    }
  });

  await assert('Clear avatar URL by passing null (200 OK)', async () => {
    const res = await request(app)
      .patch('/api/v1/auth/me')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ avatarUrl: null });

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    if (res.body.data.avatarUrl !== null) throw new Error('Avatar was not cleared to null');
  });

  await assert('Reject empty update request {} with 422 Validation Error', async () => {
    const res = await request(app)
      .patch('/api/v1/auth/me')
      .set('Authorization', `Bearer ${userToken}`)
      .send({});

    if (res.status !== 422) throw new Error(`Expected 422 Validation Error, got ${res.status}`);
  });

  await assert('Reject unauthorized privilege escalation attempt to change role (422 Validation Error)', async () => {
    const res = await request(app)
      .patch('/api/v1/auth/me')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ role: 'ADMIN' });

    if (res.status !== 422) throw new Error(`Expected 422 for role change attempt, got ${res.status}`);

    // Verify role in database was not compromised
    const freshUser = await prisma.user.findUniqueOrThrow({ where: { id: testUser.id } });
    if (freshUser.role !== 'TENANT') throw new Error('SECURITY VIOLATION: Role was altered');
  });

  await assert('Reject attempt to modify email via profile update (422 Validation Error)', async () => {
    const res = await request(app)
      .patch('/api/v1/auth/me')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ email: 'hacked@test.example.com' });

    if (res.status !== 422) throw new Error(`Expected 422 for email update attempt, got ${res.status}`);
  });

  await assert('Reject attempt to modify isSuspended status (422 Validation Error)', async () => {
    const res = await request(app)
      .patch('/api/v1/auth/me')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ isSuspended: true });

    if (res.status !== 422) throw new Error(`Expected 422 for isSuspended attempt, got ${res.status}`);
  });

  await assert('Reject attempt to supply arbitrary account ID (422 Validation Error)', async () => {
    const res = await request(app)
      .patch('/api/v1/auth/me')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ id: '00000000-0000-0000-0000-000000000000' });

    if (res.status !== 422) throw new Error(`Expected 422 for id attempt, got ${res.status}`);
  });

  await assert('Reject invalid avatarUrl format (422 Validation Error)', async () => {
    const res = await request(app)
      .patch('/api/v1/auth/me')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ avatarUrl: 'invalid-not-a-url' });

    if (res.status !== 422) throw new Error(`Expected 422, got ${res.status}`);
  });

  await assert('Reject invalid phone number format (422 Validation Error)', async () => {
    const res = await request(app)
      .patch('/api/v1/auth/me')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ phone: 'abc-def-invalid' });

    if (res.status !== 422) throw new Error(`Expected 422, got ${res.status}`);
  });

  await assert('Unauthenticated profile update returns 401 Unauthorized', async () => {
    const res = await request(app)
      .patch('/api/v1/auth/me')
      .send({ name: 'Hacker' });

    if (res.status !== 401) throw new Error(`Expected 401, got ${res.status}`);
  });

  console.log('\n--- 4. PASSWORD CHANGE TESTS (POST /auth/change-password) ---');

  await assert('Reject password change when current password is incorrect (400 Bad Request)', async () => {
    const res = await request(app)
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        currentPassword: 'WrongPassword999#',
        newPassword: updatedPassword,
        confirmPassword: updatedPassword,
      });

    if (res.status !== 400) throw new Error(`Expected 400 Bad Request, got ${res.status}: ${JSON.stringify(res.body)}`);
  });

  await assert('Reject password change when new password equals current password (422 Validation Error)', async () => {
    const res = await request(app)
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        currentPassword: initialPassword,
        newPassword: initialPassword,
        confirmPassword: initialPassword,
      });

    if (res.status !== 422) throw new Error(`Expected 422, got ${res.status}`);
  });

  await assert('Reject password change when confirm password does not match (422 Validation Error)', async () => {
    const res = await request(app)
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        currentPassword: initialPassword,
        newPassword: updatedPassword,
        confirmPassword: 'MismatchPassword888!',
      });

    if (res.status !== 422) throw new Error(`Expected 422, got ${res.status}`);
  });

  await assert('Reject weak new password (422 Validation Error)', async () => {
    const res = await request(app)
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        currentPassword: initialPassword,
        newPassword: 'weak',
        confirmPassword: 'weak',
      });

    if (res.status !== 422) throw new Error(`Expected 422, got ${res.status}`);
  });

  await assert('Unauthenticated password change returns 401 Unauthorized', async () => {
    const res = await request(app)
      .post('/api/v1/auth/change-password')
      .send({
        currentPassword: initialPassword,
        newPassword: updatedPassword,
        confirmPassword: updatedPassword,
      });

    if (res.status !== 401) throw new Error(`Expected 401, got ${res.status}`);
  });

  await assert('Valid password change succeeds and revokes all active refresh token sessions (200 OK)', async () => {
    const res = await request(app)
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        currentPassword: initialPassword,
        newPassword: updatedPassword,
        confirmPassword: updatedPassword,
      });

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}: ${JSON.stringify(res.body)}`);
    if (!res.body.success) throw new Error('Expected success: true');

    // 1. Verify existing refresh token was revoked in database
    const tokenRecord = await prisma.refreshToken.findUnique({
      where: { tokenHash: hashToken(rawRefreshToken) },
    });
    if (!tokenRecord || !tokenRecord.isRevoked) {
      throw new Error('SECURITY VIOLATION: Existing refresh token was not revoked upon password change');
    }

    // 2. Verify refreshing with old session token fails
    const refreshRes = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: rawRefreshToken });
    if (refreshRes.status !== 401) {
      throw new Error(`Expected 401 when using revoked refresh token, got ${refreshRes.status}`);
    }

    // 3. Verify logging in with old password fails
    const oldLoginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({
        email: testUser.email,
        password: initialPassword,
      });
    if (oldLoginRes.status !== 401) {
      throw new Error(`Expected 401 when logging in with old password, got ${oldLoginRes.status}`);
    }

    // 4. Verify logging in with new password succeeds
    const newLoginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({
        email: testUser.email,
        password: updatedPassword,
      });
    if (newLoginRes.status !== 200) {
      throw new Error(`Expected 200 when logging in with new password, got ${newLoginRes.status}`);
    }
    if (!newLoginRes.body.data.accessToken) {
      throw new Error('Missing accessToken on new login');
    }
  });

  console.log('\n--- 5. TEARDOWN & CLEANUP ---');

  if (createdUserIds.length > 0) {
    await prisma.refreshToken.deleteMany({ where: { userId: { in: createdUserIds } } });
    await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
  }

  await disconnectDatabase();

  console.log('\n================================================================');
  console.log(`   PROFILE MANAGEMENT RESULTS: ${passed} PASSED, ${failed} FAILED (TOTAL: ${passed + failed})`);
  console.log('================================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runProfileTests().catch((error) => {
  console.error('Fatal profile test execution error:', error);
  process.exit(1);
});
