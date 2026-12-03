import './setup';

import request from 'supertest';
import { app } from '../src/app';
import { prisma, connectDatabase, disconnectDatabase } from '../src/lib/prisma';
import { generateAccessToken } from '../src/utils/token';

let counter = 0;
function unique(prefix: string): string {
  counter++;
  return `${prefix}_${Date.now()}_${counter}`;
}

async function runNotificationTests() {
  console.log('================================================================');
  console.log('       HOUSE RENTAL — NOTIFICATIONS TEST SUITE                 ');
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

  // Cleanup tracking
  const createdUserIds: string[] = [];
  const createdNotificationIds: string[] = [];

  console.log('--- 1. TEST FIXTURES SETUP ---');

  // 1. Create User A
  const userA = await prisma.user.create({
    data: {
      email: `${unique('user_a')}@test.example.com`,
      passwordHash: 'dummy_hash',
      name: 'User Alice',
      role: 'TENANT',
    },
  });
  createdUserIds.push(userA.id);
  const userAToken = generateAccessToken({ sub: userA.id, email: userA.email, role: userA.role });

  // 2. Create User B
  const userB = await prisma.user.create({
    data: {
      email: `${unique('user_b')}@test.example.com`,
      passwordHash: 'dummy_hash',
      name: 'User Bob',
      role: 'LANDLORD',
    },
  });
  createdUserIds.push(userB.id);
  const userBToken = generateAccessToken({ sub: userB.id, email: userB.email, role: userB.role });

  // 3. Seed notifications for User A: 3 unread, 1 already read
  const notifA1 = await prisma.notification.create({
    data: {
      userId: userA.id,
      type: 'VIEWING_ACCEPTED',
      title: 'Viewing Request Accepted',
      message: 'Your inspection request for Lekki Apartment has been accepted.',
      data: JSON.stringify({ propertyId: 'prop-123', appointmentTime: '2026-11-25T10:00:00Z' }),
      readAt: null,
    },
  });
  const notifA2 = await prisma.notification.create({
    data: {
      userId: userA.id,
      type: 'VIEWING_REJECTED',
      title: 'Viewing Request Declined',
      message: 'Host was unavailable on the selected date.',
      data: JSON.stringify({ propertyId: 'prop-456', reason: 'Conflict with schedule' }),
      readAt: null,
    },
  });
  const notifA3 = await prisma.notification.create({
    data: {
      userId: userA.id,
      type: 'SYSTEM',
      title: 'Welcome to House Rental',
      message: 'Explore vetted properties across Lagos.',
      data: null,
      readAt: null,
    },
  });
  const notifA4_Read = await prisma.notification.create({
    data: {
      userId: userA.id,
      type: 'LISTING_APPROVED',
      title: 'Listing Approved',
      message: 'Your listing is now published.',
      data: JSON.stringify({ propertyId: 'prop-789' }),
      readAt: new Date(Date.now() - 3600000), // 1 hour ago
    },
  });
  createdNotificationIds.push(notifA1.id, notifA2.id, notifA3.id, notifA4_Read.id);

  // 4. Seed notifications for User B: 2 unread
  const notifB1 = await prisma.notification.create({
    data: {
      userId: userB.id,
      type: 'VIEWING_REQUESTED',
      title: 'New Viewing Request',
      message: 'A tenant requested a viewing for your Ikoyi Duplex.',
      data: JSON.stringify({ propertyId: 'prop-999' }),
      readAt: null,
    },
  });
  const notifB2 = await prisma.notification.create({
    data: {
      userId: userB.id,
      type: 'VIEWING_CANCELLED',
      title: 'Viewing Request Cancelled',
      message: 'Tenant cancelled the tour appointment.',
      data: JSON.stringify({ propertyId: 'prop-999' }),
      readAt: null,
    },
  });
  createdNotificationIds.push(notifB1.id, notifB2.id);

  console.log('\n--- 2. AUTHENTICATION & ACCESS CONTROL TESTS ---');

  await assert('Unauthenticated request to list notifications is rejected (401 Unauthorized)', async () => {
    const res = await request(app).get('/api/v1/notifications');
    if (res.status !== 401) throw new Error(`Expected 401, got ${res.status}`);
  });

  await assert('Unauthenticated request for unread count is rejected (401 Unauthorized)', async () => {
    const res = await request(app).get('/api/v1/notifications/unread-count');
    if (res.status !== 401) throw new Error(`Expected 401, got ${res.status}`);
  });

  await assert('Unauthenticated request to mark all read is rejected (401 Unauthorized)', async () => {
    const res = await request(app).patch('/api/v1/notifications/read-all');
    if (res.status !== 401) throw new Error(`Expected 401, got ${res.status}`);
  });

  await assert('Unauthenticated request to mark single notification read is rejected (401 Unauthorized)', async () => {
    const res = await request(app).patch(`/api/v1/notifications/${notifA1.id}/read`);
    if (res.status !== 401) throw new Error(`Expected 401, got ${res.status}`);
  });

  console.log('\n--- 3. NOTIFICATION RETRIEVAL & UNREAD COUNT TESTS ---');

  await assert('User A retrieves their notifications (strictly scoped, excludes User B)', async () => {
    const res = await request(app)
      .get('/api/v1/notifications')
      .set('Authorization', `Bearer ${userAToken}`);

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}: ${JSON.stringify(res.body)}`);
    if (!res.body.success) throw new Error('Expected success: true');
    if (res.body.data.length !== 4) throw new Error(`Expected 4 notifications for User A, got ${res.body.data.length}`);

    // Verify all returned notifications belong to User A
    const allBelongToA = res.body.data.every((n: any) => n.userId === userA.id);
    if (!allBelongToA) throw new Error('DATA ISOLATION FAILURE: Leaked other user notifications');

    // Verify meta pagination envelope
    if (res.body.meta.total !== 4) throw new Error(`Expected meta.total = 4, got ${res.body.meta.total}`);
  });

  await assert('User A retrieves unread count (expected 3 unread)', async () => {
    const res = await request(app)
      .get('/api/v1/notifications/unread-count')
      .set('Authorization', `Bearer ${userAToken}`);

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    if (res.body.data.unreadCount !== 3) {
      throw new Error(`Expected unreadCount = 3, got ${res.body.data.unreadCount}`);
    }
  });

  await assert('User B retrieves unread count (expected 2 unread)', async () => {
    const res = await request(app)
      .get('/api/v1/notifications/unread-count')
      .set('Authorization', `Bearer ${userBToken}`);

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    if (res.body.data.unreadCount !== 2) {
      throw new Error(`Expected unreadCount = 2, got ${res.body.data.unreadCount}`);
    }
  });

  console.log('\n--- 4. FILTERING & PAGINATION TESTS ---');

  await assert('Filter by isRead=false returns only unread notifications (3 items)', async () => {
    const res = await request(app)
      .get('/api/v1/notifications?isRead=false')
      .set('Authorization', `Bearer ${userAToken}`);

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    if (res.body.data.length !== 3) throw new Error(`Expected 3 unread, got ${res.body.data.length}`);
    const allUnread = res.body.data.every((n: any) => n.isRead === false && n.readAt === null);
    if (!allUnread) throw new Error('Filter isRead=false returned read items');
  });

  await assert('Filter by isRead=true returns only read notifications (1 item)', async () => {
    const res = await request(app)
      .get('/api/v1/notifications?isRead=true')
      .set('Authorization', `Bearer ${userAToken}`);

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    if (res.body.data.length !== 1) throw new Error(`Expected 1 read, got ${res.body.data.length}`);
    if (res.body.data[0].id !== notifA4_Read.id) throw new Error('Returned wrong read notification');
    if (!res.body.data[0].isRead || !res.body.data[0].readAt) throw new Error('isRead should be true');
  });

  await assert('Pagination limits and pages are strictly respected', async () => {
    const res = await request(app)
      .get('/api/v1/notifications?page=1&limit=2')
      .set('Authorization', `Bearer ${userAToken}`);

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    if (res.body.data.length !== 2) throw new Error(`Expected 2 items, got ${res.body.data.length}`);
    if (res.body.meta.hasNextPage !== true) throw new Error('Expected hasNextPage = true');
    if (res.body.meta.totalPages !== 2) throw new Error('Expected totalPages = 2');
  });

  console.log('\n--- 5. MARK SINGLE NOTIFICATION AS READ & IDEMPOTENCY ---');

  await assert('User A marks notification notifA1 as read (isRead becomes true)', async () => {
    const res = await request(app)
      .patch(`/api/v1/notifications/${notifA1.id}/read`)
      .set('Authorization', `Bearer ${userAToken}`);

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    if (!res.body.data.isRead) throw new Error('Expected isRead = true');
    if (!res.body.data.readAt) throw new Error('Expected non-null readAt');

    // Verify unread count for User A dropped from 3 to 2
    const countRes = await request(app)
      .get('/api/v1/notifications/unread-count')
      .set('Authorization', `Bearer ${userAToken}`);
    if (countRes.body.data.unreadCount !== 2) {
      throw new Error(`Expected unreadCount = 2, got ${countRes.body.data.unreadCount}`);
    }
  });

  await assert('Marking already-read notification is idempotent (200 OK without error)', async () => {
    const res = await request(app)
      .patch(`/api/v1/notifications/${notifA1.id}/read`)
      .set('Authorization', `Bearer ${userAToken}`);

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    if (!res.body.data.isRead) throw new Error('Expected isRead = true');
  });

  console.log('\n--- 6. DATA ISOLATION & IDOR PREVENTION TESTS ---');

  await assert('User B cannot view User A notification by ID (404 Not Found)', async () => {
    const res = await request(app)
      .get(`/api/v1/notifications/${notifA2.id}`)
      .set('Authorization', `Bearer ${userBToken}`);

    if (res.status !== 404) throw new Error(`Expected 404 Not Found, got ${res.status}`);
  });

  await assert('User B cannot mark User A notification as read (404 Not Found)', async () => {
    const res = await request(app)
      .patch(`/api/v1/notifications/${notifA2.id}/read`)
      .set('Authorization', `Bearer ${userBToken}`);

    if (res.status !== 404) throw new Error(`Expected 404 Not Found, got ${res.status}`);
  });

  await assert('User B cannot delete User A notification (404 Not Found)', async () => {
    const res = await request(app)
      .delete(`/api/v1/notifications/${notifA2.id}`)
      .set('Authorization', `Bearer ${userBToken}`);

    if (res.status !== 404) throw new Error(`Expected 404 Not Found, got ${res.status}`);
  });

  console.log('\n--- 7. MARK ALL AS READ TESTS ---');

  await assert('User A marks all notifications as read (read-all)', async () => {
    const res = await request(app)
      .patch('/api/v1/notifications/read-all')
      .set('Authorization', `Bearer ${userAToken}`);

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    if (res.body.data.count !== 2) throw new Error(`Expected 2 updated, got ${res.body.data.count}`);

    // Verify User A unread count is now 0
    const countA = await request(app)
      .get('/api/v1/notifications/unread-count')
      .set('Authorization', `Bearer ${userAToken}`);
    if (countA.body.data.unreadCount !== 0) {
      throw new Error(`Expected 0 unread for User A, got ${countA.body.data.unreadCount}`);
    }

    // Verify User B unread count is untouched (still 2)
    const countB = await request(app)
      .get('/api/v1/notifications/unread-count')
      .set('Authorization', `Bearer ${userBToken}`);
    if (countB.body.data.unreadCount !== 2) {
      throw new Error(`Expected 2 unread for User B, got ${countB.body.data.unreadCount}`);
    }
  });

  console.log('\n--- 8. SINGLE NOTIFICATION RETRIEVAL & DELETION ---');

  await assert('User A retrieves single notification detail (200 OK with parsed JSON data)', async () => {
    const res = await request(app)
      .get(`/api/v1/notifications/${notifA1.id}`)
      .set('Authorization', `Bearer ${userAToken}`);

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    if (res.body.data.id !== notifA1.id) throw new Error('ID mismatch');
    if (!res.body.data.data || res.body.data.data.propertyId !== 'prop-123') {
      throw new Error('Expected parsed JSON metadata in data field');
    }
  });

  await assert('User A deletes a notification (200 OK)', async () => {
    const res = await request(app)
      .delete(`/api/v1/notifications/${notifA3.id}`)
      .set('Authorization', `Bearer ${userAToken}`);

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);

    // Verify subsequent lookup returns 404
    const getRes = await request(app)
      .get(`/api/v1/notifications/${notifA3.id}`)
      .set('Authorization', `Bearer ${userAToken}`);
    if (getRes.status !== 404) throw new Error(`Expected 404 after deletion, got ${getRes.status}`);
  });

  console.log('\n--- 9. CLEANUP & TEARDOWN ---');

  if (createdNotificationIds.length > 0) {
    await prisma.notification.deleteMany({ where: { id: { in: createdNotificationIds } } });
  }
  if (createdUserIds.length > 0) {
    await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
  }

  await disconnectDatabase();

  console.log('\n================================================================');
  console.log(`   NOTIFICATION TEST RESULTS: ${passed} PASSED, ${failed} FAILED (TOTAL: ${passed + failed})`);
  console.log('================================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runNotificationTests().catch((error) => {
  console.error('Fatal notification test execution error:', error);
  process.exit(1);
});
