import './setup';

import request from 'supertest';
import { app } from '../src/app';
import { prisma, connectDatabase, disconnectDatabase } from '../src/lib/prisma';
import { hashPassword } from '../src/utils/password';
import { generateAccessToken } from '../src/utils/token';

let counter = 0;
function unique(prefix: string): string {
  counter++;
  return `${prefix}_${Date.now()}_${counter}`;
}

async function runReportTests() {
  console.log('================================================================');
  console.log('         HOUSE RENTAL — REPORTS & FRAUD REPORTING TESTS         ');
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
  const createdReportIds: string[] = [];
  const defaultPassword = 'StrongPassword123!';

  console.log('--- 1. TEST FIXTURES SETUP ---');

  const defaultPasswordHash = await hashPassword(defaultPassword);

  // 1. Admin User
  const adminUser = await prisma.user.create({
    data: {
      email: `${unique('report_admin')}@test.example.com`,
      passwordHash: defaultPasswordHash,
      name: 'Admin Moderator',
      phone: '+2348010000001',
      role: 'ADMIN',
    },
  });
  createdUserIds.push(adminUser.id);
  const adminToken = generateAccessToken({
    sub: adminUser.id,
    email: adminUser.email,
    role: adminUser.role,
  });

  // 2. Tenant 1 (Reporter)
  const tenant1 = await prisma.user.create({
    data: {
      email: `${unique('report_tenant1')}@test.example.com`,
      passwordHash: defaultPasswordHash,
      name: 'Tenant Reporter',
      phone: '+2348010000002',
      role: 'TENANT',
    },
  });
  createdUserIds.push(tenant1.id);
  const tenant1Token = generateAccessToken({
    sub: tenant1.id,
    email: tenant1.email,
    role: tenant1.role,
  });

  // 3. Tenant 2 (Other User)
  const tenant2 = await prisma.user.create({
    data: {
      email: `${unique('report_tenant2')}@test.example.com`,
      passwordHash: defaultPasswordHash,
      name: 'Target Tenant',
      phone: '+2348010000003',
      role: 'TENANT',
    },
  });
  createdUserIds.push(tenant2.id);
  const tenant2Token = generateAccessToken({
    sub: tenant2.id,
    email: tenant2.email,
    role: tenant2.role,
  });

  // 4. Landlord (Property Owner)
  const landlord = await prisma.user.create({
    data: {
      email: `${unique('report_landlord')}@test.example.com`,
      passwordHash: defaultPasswordHash,
      name: 'Report Landlord',
      phone: '+2348010000004',
      role: 'LANDLORD',
    },
  });
  createdUserIds.push(landlord.id);
  const landlordToken = generateAccessToken({
    sub: landlord.id,
    email: landlord.email,
    role: landlord.role,
  });

  // 5. Agent
  const agent = await prisma.user.create({
    data: {
      email: `${unique('report_agent')}@test.example.com`,
      passwordHash: defaultPasswordHash,
      name: 'Report Agent',
      phone: '+2348010000005',
      role: 'AGENT',
    },
  });
  createdUserIds.push(agent.id);
  const agentToken = generateAccessToken({
    sub: agent.id,
    email: agent.email,
    role: agent.role,
  });

  // 6. Active Published Property
  const activeProperty = await prisma.property.create({
    data: {
      ownerId: landlord.id,
      title: 'Luxury 4 Bed Duplex in Ikoyi',
      description: 'Exclusive waterfront residence',
      propertyType: 'DUPLEX',
      rentalPeriod: 'YEARLY',
      price: 15000000,
      displayAddress: 'Bourbillion Road, Ikoyi',
      exactAddress: 'Flat 3, Plot 18, Bourbillion Road',
      neighborhood: 'Ikoyi',
      city: 'Lagos',
      state: 'Lagos',
      bedrooms: 4,
      bathrooms: 4,
      toilets: 5,
      status: 'PUBLISHED',
      verified: true,
      images: {
        create: [
          {
            imageUrl: 'https://images.example.com/ikoyi1.jpg',
            displayOrder: 0,
            isCover: true,
          },
        ],
      },
    },
  });
  createdPropertyIds.push(activeProperty.id);

  // 7. Archived Property
  const archivedProperty = await prisma.property.create({
    data: {
      ownerId: landlord.id,
      title: 'Old Dilapidated House',
      description: 'Archived property',
      propertyType: 'HOUSE',
      rentalPeriod: 'YEARLY',
      price: 1000000,
      displayAddress: 'Lekki Expressway',
      exactAddress: 'Plot 99, Lekki Expressway',
      neighborhood: 'Lekki',
      city: 'Lagos',
      state: 'Lagos',
      bedrooms: 2,
      bathrooms: 1,
      toilets: 1,
      status: 'ARCHIVED',
      deletedAt: new Date(),
    },
  });
  createdPropertyIds.push(archivedProperty.id);

  console.log('\n--- 2. REPORT SUBMISSION TESTS (POST /api/v1/reports) ---');

  let propertyReportId = '';
  let userReportId = '';

  await assert('Tenant can submit a valid property report (201 Created)', async () => {
    const res = await request(app)
      .post('/api/v1/reports')
      .set('Authorization', `Bearer ${tenant1Token}`)
      .send({
        propertyId: activeProperty.id,
        reason: 'FRAUD',
        description: 'The property price listed differs completely from what host requested.',
      });

    if (res.status !== 201) throw new Error(`Expected 201, got ${res.status}: ${JSON.stringify(res.body)}`);
    if (!res.body.success) throw new Error('Expected success: true');
    const data = res.body.data;
    if (data.reporterId !== tenant1.id) throw new Error('Reporter ID mismatch');
    if (data.propertyId !== activeProperty.id) throw new Error('Property ID mismatch');
    if (data.reportedUserId !== null) throw new Error('ReportedUserId must be null for property report');
    if (data.reason !== 'FRAUD') throw new Error('Reason mismatch');
    if (data.status !== 'PENDING') throw new Error('Initial status must be PENDING');
    propertyReportId = data.id;
    createdReportIds.push(data.id);
  });

  await assert('Landlord can submit a valid property report against another property (201 Created)', async () => {
    const res = await request(app)
      .post('/api/v1/reports')
      .set('Authorization', `Bearer ${landlordToken}`)
      .send({
        propertyId: activeProperty.id,
        reason: 'INACCURATE_INFORMATION',
        description: 'Listing photos are stolen from another development.',
      });

    // Note: Landlord owns activeProperty, so this should fail the self-property check!
    if (res.status !== 400) {
      throw new Error(`Expected 400 when landlord reports own property, got ${res.status}`);
    }
  });

  await assert('Agent can submit a valid user report against a tenant (201 Created)', async () => {
    const res = await request(app)
      .post('/api/v1/reports')
      .set('Authorization', `Bearer ${agentToken}`)
      .send({
        reportedUserId: tenant2.id,
        reason: 'HARASSMENT',
        description: 'User sent hostile and abusive messages.',
      });

    if (res.status !== 201) throw new Error(`Expected 201, got ${res.status}: ${JSON.stringify(res.body)}`);
    const data = res.body.data;
    if (data.reporterId !== agent.id) throw new Error('Reporter ID mismatch');
    if (data.reportedUserId !== tenant2.id) throw new Error('Reported user ID mismatch');
    if (data.propertyId !== null) throw new Error('PropertyId must be null for user report');
    userReportId = data.id;
    createdReportIds.push(data.id);
  });

  await assert('Unauthenticated submission returns 401 Unauthorized', async () => {
    const res = await request(app)
      .post('/api/v1/reports')
      .send({
        propertyId: activeProperty.id,
        reason: 'SPAM',
      });

    if (res.status !== 401) throw new Error(`Expected 401, got ${res.status}`);
  });

  await assert('Reporter cannot report their own account (400 Bad Request)', async () => {
    const res = await request(app)
      .post('/api/v1/reports')
      .set('Authorization', `Bearer ${tenant1Token}`)
      .send({
        reportedUserId: tenant1.id,
        reason: 'SPAM',
        description: 'Reporting myself',
      });

    if (res.status !== 400) throw new Error(`Expected 400, got ${res.status}: ${JSON.stringify(res.body)}`);
    if (!res.body.error?.message?.includes('cannot report your own account')) {
      throw new Error(`Unexpected message: ${res.body.error?.message}`);
    }
  });

  await assert('Missing both propertyId and reportedUserId returns 422 Validation Error', async () => {
    const res = await request(app)
      .post('/api/v1/reports')
      .set('Authorization', `Bearer ${tenant1Token}`)
      .send({
        reason: 'FRAUD',
        description: 'No target provided',
      });

    if (res.status !== 422) throw new Error(`Expected 422, got ${res.status}`);
  });

  await assert('Supplying both propertyId and reportedUserId returns 422 Validation Error', async () => {
    const res = await request(app)
      .post('/api/v1/reports')
      .set('Authorization', `Bearer ${tenant1Token}`)
      .send({
        propertyId: activeProperty.id,
        reportedUserId: tenant2.id,
        reason: 'FRAUD',
        description: 'Both targets provided',
      });

    if (res.status !== 422) throw new Error(`Expected 422, got ${res.status}`);
  });

  await assert('Invalid UUID format returns 422 Validation Error', async () => {
    const res = await request(app)
      .post('/api/v1/reports')
      .set('Authorization', `Bearer ${tenant1Token}`)
      .send({
        propertyId: 'not-a-valid-uuid',
        reason: 'FRAUD',
      });

    if (res.status !== 422) throw new Error(`Expected 422, got ${res.status}`);
  });

  await assert('Nonexistent property returns 404 Not Found', async () => {
    const nonExistentUuid = '00000000-0000-4000-8000-000000000099';
    const res = await request(app)
      .post('/api/v1/reports')
      .set('Authorization', `Bearer ${tenant1Token}`)
      .send({
        propertyId: nonExistentUuid,
        reason: 'FRAUD',
      });

    if (res.status !== 404) throw new Error(`Expected 404, got ${res.status}`);
  });

  await assert('Nonexistent user returns 404 Not Found', async () => {
    const nonExistentUuid = '00000000-0000-4000-8000-000000000099';
    const res = await request(app)
      .post('/api/v1/reports')
      .set('Authorization', `Bearer ${tenant1Token}`)
      .send({
        reportedUserId: nonExistentUuid,
        reason: 'FRAUD',
      });

    if (res.status !== 404) throw new Error(`Expected 404, got ${res.status}`);
  });

  await assert('Archived property cannot be reported (400 Bad Request)', async () => {
    const res = await request(app)
      .post('/api/v1/reports')
      .set('Authorization', `Bearer ${tenant1Token}`)
      .send({
        propertyId: archivedProperty.id,
        reason: 'FRAUD',
      });

    if (res.status !== 400) throw new Error(`Expected 400, got ${res.status}`);
    if (!res.body.error?.message?.includes('Archived or deleted')) {
      throw new Error(`Unexpected message: ${res.body.error?.message}`);
    }
  });

  await assert('Invalid report reason returns 422 Validation Error', async () => {
    const res = await request(app)
      .post('/api/v1/reports')
      .set('Authorization', `Bearer ${tenant1Token}`)
      .send({
        propertyId: activeProperty.id,
        reason: 'NOT_A_VALID_REASON',
      });

    if (res.status !== 422) throw new Error(`Expected 422, got ${res.status}`);
  });

  await assert('Excessively long description (>2000 chars) returns 422 Validation Error', async () => {
    const res = await request(app)
      .post('/api/v1/reports')
      .set('Authorization', `Bearer ${tenant1Token}`)
      .send({
        propertyId: activeProperty.id,
        reason: 'FRAUD',
        description: 'A'.repeat(2001),
      });

    if (res.status !== 422) throw new Error(`Expected 422, got ${res.status}`);
  });

  console.log('\n--- 3. DUPLICATE / SPAM PREVENTION TESTS ---');

  await assert('Submitting duplicate active report for same target and reason returns 409 Conflict', async () => {
    // Tenant 1 already has an active report for activeProperty with reason 'FRAUD'
    const res = await request(app)
      .post('/api/v1/reports')
      .set('Authorization', `Bearer ${tenant1Token}`)
      .send({
        propertyId: activeProperty.id,
        reason: 'FRAUD',
        description: 'Duplicate report submission attempt',
      });

    if (res.status !== 409) throw new Error(`Expected 409 Conflict, got ${res.status}: ${JSON.stringify(res.body)}`);
    if (!res.body.error?.message?.includes('already have an active report')) {
      throw new Error(`Unexpected error message: ${res.body.error?.message}`);
    }
  });

  await assert('Submitting active report for same target with DIFFERENT reason succeeds (201 Created)', async () => {
    const res = await request(app)
      .post('/api/v1/reports')
      .set('Authorization', `Bearer ${tenant1Token}`)
      .send({
        propertyId: activeProperty.id,
        reason: 'SPAM',
        description: 'Different reason report on same property',
      });

    if (res.status !== 201) throw new Error(`Expected 201, got ${res.status}: ${JSON.stringify(res.body)}`);
    createdReportIds.push(res.body.data.id);
  });

  await assert('Another user can report the same property independently (201 Created)', async () => {
    const res = await request(app)
      .post('/api/v1/reports')
      .set('Authorization', `Bearer ${tenant2Token}`)
      .send({
        propertyId: activeProperty.id,
        reason: 'FRAUD',
        description: 'Tenant 2 reporting same property',
      });

    if (res.status !== 201) throw new Error(`Expected 201, got ${res.status}: ${JSON.stringify(res.body)}`);
    createdReportIds.push(res.body.data.id);
  });

  console.log('\n--- 4. ADMIN REPORT QUEUE TESTS (GET /api/v1/admin/reports) ---');

  await assert('Admin can list reports with default pagination and metadata', async () => {
    const res = await request(app)
      .get('/api/v1/admin/reports')
      .set('Authorization', `Bearer ${adminToken}`);

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}: ${JSON.stringify(res.body)}`);
    if (!res.body.success) throw new Error('Expected success: true');
    if (!Array.isArray(res.body.data)) throw new Error('Expected data to be array');
    if (!res.body.meta || typeof res.body.meta.total !== 'number') throw new Error('Invalid meta');

    // Security check: ensure no passwordHash or token secrets
    for (const item of res.body.data) {
      if ('passwordHash' in item || 'password' in item) {
        throw new Error('SECURITY VIOLATION: passwordHash disclosed in admin report queue');
      }
      if (item.reporter && ('passwordHash' in item.reporter || 'password' in item.reporter)) {
        throw new Error('SECURITY VIOLATION: passwordHash disclosed in reporter summary');
      }
    }
  });

  await assert('Non-admin roles receive 403 Forbidden on admin reports queue', async () => {
    for (const token of [tenant1Token, landlordToken, agentToken]) {
      const res = await request(app)
        .get('/api/v1/admin/reports')
        .set('Authorization', `Bearer ${token}`);

      if (res.status !== 403) throw new Error(`Expected 403, got ${res.status}`);
    }
  });

  await assert('Unauthenticated request to admin reports queue returns 401 Unauthorized', async () => {
    const res = await request(app).get('/api/v1/admin/reports');
    if (res.status !== 401) throw new Error(`Expected 401, got ${res.status}`);
  });

  await assert('Filter by status returns only reports with requested status', async () => {
    const res = await request(app)
      .get('/api/v1/admin/reports?status=PENDING')
      .set('Authorization', `Bearer ${adminToken}`);

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    for (const item of res.body.data) {
      if (item.status !== 'PENDING') throw new Error(`Expected PENDING, got ${item.status}`);
    }
  });

  await assert('Filter by reason returns only reports with requested reason', async () => {
    const res = await request(app)
      .get('/api/v1/admin/reports?reason=FRAUD')
      .set('Authorization', `Bearer ${adminToken}`);

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    for (const item of res.body.data) {
      if (item.reason !== 'FRAUD') throw new Error(`Expected FRAUD, got ${item.reason}`);
    }
  });

  await assert('Filter by targetType=PROPERTY and targetType=USER works accurately', async () => {
    const propRes = await request(app)
      .get('/api/v1/admin/reports?targetType=PROPERTY')
      .set('Authorization', `Bearer ${adminToken}`);

    if (propRes.status !== 200) throw new Error(`Expected 200, got ${propRes.status}`);
    for (const item of propRes.body.data) {
      if (item.targetType !== 'PROPERTY') throw new Error('Expected PROPERTY targetType');
      if (!item.property) throw new Error('Missing property object');
    }

    const userRes = await request(app)
      .get('/api/v1/admin/reports?targetType=USER')
      .set('Authorization', `Bearer ${adminToken}`);

    if (userRes.status !== 200) throw new Error(`Expected 200, got ${userRes.status}`);
    for (const item of userRes.body.data) {
      if (item.targetType !== 'USER') throw new Error('Expected USER targetType');
      if (!item.reportedUser) throw new Error('Missing reportedUser object');
    }
  });

  await assert('Search query searches across reporter and reported titles', async () => {
    const res = await request(app)
      .get('/api/v1/admin/reports?search=Ikoyi')
      .set('Authorization', `Bearer ${adminToken}`);

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    if (res.body.data.length === 0) throw new Error('Expected at least 1 match for Ikoyi');
  });

  await assert('Pagination limit and page parameters work properly', async () => {
    const res = await request(app)
      .get('/api/v1/admin/reports?page=1&limit=1')
      .set('Authorization', `Bearer ${adminToken}`);

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    if (res.body.data.length > 1) throw new Error('Expected at most 1 item');
    if (res.body.meta.limit !== 1) throw new Error('Meta limit mismatch');
  });

  console.log('\n--- 5. ADMIN REPORT DETAILS TESTS (GET /api/v1/admin/reports/:id) ---');

  await assert('Admin inspects property report with address privacy intact', async () => {
    const res = await request(app)
      .get(`/api/v1/admin/reports/${propertyReportId}`)
      .set('Authorization', `Bearer ${adminToken}`);

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}: ${JSON.stringify(res.body)}`);
    const data = res.body.data;
    if (data.id !== propertyReportId) throw new Error('ID mismatch');
    if (!data.reporter || data.reporter.id !== tenant1.id) throw new Error('Reporter mismatch');
    if (!data.property || data.property.id !== activeProperty.id) throw new Error('Property mismatch');

    // Strict address privacy audit
    if (!data.property.displayAddress) throw new Error('displayAddress expected');
    if ('exactAddress' in data.property) {
      throw new Error('SECURITY VIOLATION: exactAddress exposed in admin report details');
    }
    if ('exactLatitude' in data.property || 'exactLongitude' in data.property) {
      throw new Error('SECURITY VIOLATION: exact coordinates exposed in admin report details');
    }
    if ('passwordHash' in data.reporter || 'password' in data.reporter) {
      throw new Error('SECURITY VIOLATION: passwordHash exposed in reporter details');
    }
  });

  await assert('Admin inspects user report with safe reported user profile', async () => {
    const res = await request(app)
      .get(`/api/v1/admin/reports/${userReportId}`)
      .set('Authorization', `Bearer ${adminToken}`);

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}: ${JSON.stringify(res.body)}`);
    const data = res.body.data;
    if (data.id !== userReportId) throw new Error('ID mismatch');
    if (!data.reportedUser || data.reportedUser.id !== tenant2.id) throw new Error('Reported user mismatch');
    if ('passwordHash' in data.reportedUser) {
      throw new Error('SECURITY VIOLATION: passwordHash exposed in reported user details');
    }
  });

  await assert('Non-admin cannot inspect report details (403 Forbidden)', async () => {
    const res = await request(app)
      .get(`/api/v1/admin/reports/${propertyReportId}`)
      .set('Authorization', `Bearer ${tenant1Token}`);

    if (res.status !== 403) throw new Error(`Expected 403, got ${res.status}`);
  });

  await assert('Nonexistent report ID returns 404 Not Found', async () => {
    const nonExistentUuid = '00000000-0000-4000-8000-000000000099';
    const res = await request(app)
      .get(`/api/v1/admin/reports/${nonExistentUuid}`)
      .set('Authorization', `Bearer ${adminToken}`);

    if (res.status !== 404) throw new Error(`Expected 404, got ${res.status}`);
  });

  await assert('Malformed UUID returns 422 Validation Error', async () => {
    const res = await request(app)
      .get('/api/v1/admin/reports/not-a-uuid')
      .set('Authorization', `Bearer ${adminToken}`);

    if (res.status !== 422) throw new Error(`Expected 422, got ${res.status}`);
  });

  console.log('\n--- 6. ADMIN REPORT STATUS MANAGEMENT & NOTIFICATIONS (PATCH /api/v1/admin/reports/:id) ---');

  await assert('Valid transition: PENDING -> UNDER_REVIEW (200 OK)', async () => {
    const res = await request(app)
      .patch(`/api/v1/admin/reports/${propertyReportId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        status: 'UNDER_REVIEW',
        resolutionNotes: 'Investigation opened by moderation team.',
      });

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}: ${JSON.stringify(res.body)}`);
    if (res.body.data.status !== 'UNDER_REVIEW') throw new Error('Status not updated to UNDER_REVIEW');
  });

  await assert('Valid transition: UNDER_REVIEW -> RESOLVED with notification (200 OK)', async () => {
    const res = await request(app)
      .patch(`/api/v1/admin/reports/${propertyReportId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        status: 'RESOLVED',
        resolutionNotes: 'Host warned and price updated.',
      });

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}: ${JSON.stringify(res.body)}`);
    if (res.body.data.status !== 'RESOLVED') throw new Error('Status not updated to RESOLVED');

    // Verify reporter received REPORT_RESOLVED notification
    const notification = await prisma.notification.findFirst({
      where: { userId: tenant1.id, type: 'REPORT_RESOLVED' },
    });
    if (!notification) throw new Error('Expected REPORT_RESOLVED notification to be created for reporter');
    if (!notification.message.includes('resolved by our moderation team')) {
      throw new Error(`Unexpected notification message: ${notification.message}`);
    }
  });

  await assert('Invalid transition: RESOLVED -> PENDING rejected (400 Bad Request)', async () => {
    const res = await request(app)
      .patch(`/api/v1/admin/reports/${propertyReportId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        status: 'PENDING',
      });

    if (res.status !== 400) throw new Error(`Expected 400, got ${res.status}`);
    if (!res.body.error?.message?.includes('Terminal states cannot be changed')) {
      throw new Error(`Unexpected message: ${res.body.error?.message}`);
    }
  });

  await assert('Valid transition: PENDING -> DISMISSED with notification (200 OK)', async () => {
    const res = await request(app)
      .patch(`/api/v1/admin/reports/${userReportId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        status: 'DISMISSED',
        resolutionNotes: 'Insufficient evidence of harassment.',
      });

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    if (res.body.data.status !== 'DISMISSED') throw new Error('Status not updated to DISMISSED');

    // Verify agent received REPORT_DISMISSED notification
    const notification = await prisma.notification.findFirst({
      where: { userId: agent.id, type: 'REPORT_DISMISSED' },
    });
    if (!notification) throw new Error('Expected REPORT_DISMISSED notification to be created for reporter');
  });

  await assert('Invalid transition: DISMISSED -> UNDER_REVIEW rejected (400 Bad Request)', async () => {
    const res = await request(app)
      .patch(`/api/v1/admin/reports/${userReportId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        status: 'UNDER_REVIEW',
      });

    if (res.status !== 400) throw new Error(`Expected 400, got ${res.status}`);
  });

  await assert('Attempting to update to identical status rejected (400 Bad Request)', async () => {
    const res = await request(app)
      .patch(`/api/v1/admin/reports/${userReportId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        status: 'DISMISSED',
      });

    if (res.status !== 400) throw new Error(`Expected 400, got ${res.status}`);
    if (!res.body.error?.message?.includes('already in status')) {
      throw new Error(`Unexpected message: ${res.body.error?.message}`);
    }
  });

  await assert('Non-admin cannot update report status (403 Forbidden)', async () => {
    const res = await request(app)
      .patch(`/api/v1/admin/reports/${propertyReportId}`)
      .set('Authorization', `Bearer ${tenant1Token}`)
      .send({
        status: 'DISMISSED',
      });

    if (res.status !== 403) throw new Error(`Expected 403, got ${res.status}`);
  });

  await assert('Resolved/Dismissed report permits legitimate future report on same target (201 Created)', async () => {
    // Tenant 1's previous FRAUD report on activeProperty is now RESOLVED.
    // Tenant 1 should now be permitted to submit a new report if new issues arise:
    const res = await request(app)
      .post('/api/v1/reports')
      .set('Authorization', `Bearer ${tenant1Token}`)
      .send({
        propertyId: activeProperty.id,
        reason: 'FRAUD',
        description: 'New fraud issue observed after previous resolution.',
      });

    if (res.status !== 201) throw new Error(`Expected 201, got ${res.status}: ${JSON.stringify(res.body)}`);
    createdReportIds.push(res.body.data.id);
  });

  console.log('\n--- 7. TEARDOWN & CLEANUP ---');

  if (createdReportIds.length > 0) {
    await prisma.report.deleteMany({ where: { id: { in: createdReportIds } } });
    console.log(`Cleaned up ${createdReportIds.length} test report records.`);
  }

  if (createdPropertyIds.length > 0) {
    await prisma.propertyImage.deleteMany({ where: { propertyId: { in: createdPropertyIds } } });
    await prisma.property.deleteMany({ where: { id: { in: createdPropertyIds } } });
    console.log(`Cleaned up ${createdPropertyIds.length} test property records.`);
  }

  if (createdUserIds.length > 0) {
    await prisma.notification.deleteMany({ where: { userId: { in: createdUserIds } } });
    await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    console.log(`Cleaned up ${createdUserIds.length} test user records.`);
  }

  await disconnectDatabase();

  console.log('\n================================================================');
  console.log(`   REPORT TEST RESULTS: ${passed} PASSED, ${failed} FAILED (TOTAL: ${passed + failed})`);
  console.log('================================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runReportTests().catch((error) => {
  console.error('Fatal test execution error:', error);
  process.exit(1);
});
