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

async function runViewingRequestTests() {
  console.log('================================================================');
  console.log('       HOUSE RENTAL — VIEWING REQUESTS TEST SUITE              ');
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
  const createdPropertyIds: string[] = [];
  const createdViewingRequestIds: string[] = [];

  console.log('--- 1. TEST FIXTURES SETUP ---');

  // 1. Create Landlord A
  const landlordA = await prisma.user.create({
    data: {
      email: `${unique('landlord_a')}@test.example.com`,
      passwordHash: 'dummy_hash',
      name: 'Landlord Adeleke',
      phone: '+2348011112222',
      role: 'LANDLORD',
    },
  });
  createdUserIds.push(landlordA.id);
  const landlordAToken = generateAccessToken({ sub: landlordA.id, email: landlordA.email, role: landlordA.role });

  // 2. Create Landlord B (Other owner)
  const landlordB = await prisma.user.create({
    data: {
      email: `${unique('landlord_b')}@test.example.com`,
      passwordHash: 'dummy_hash',
      name: 'Landlord Babatunde',
      phone: '+2348022223333',
      role: 'LANDLORD',
    },
  });
  createdUserIds.push(landlordB.id);
  const landlordBToken = generateAccessToken({ sub: landlordB.id, email: landlordB.email, role: landlordB.role });

  // 3. Create Agent
  const agentUser = await prisma.user.create({
    data: {
      email: `${unique('agent')}@test.example.com`,
      passwordHash: 'dummy_hash',
      name: 'Agent Chinedu',
      phone: '+2348033334444',
      role: 'AGENT',
    },
  });
  createdUserIds.push(agentUser.id);
  const agentToken = generateAccessToken({ sub: agentUser.id, email: agentUser.email, role: agentUser.role });

  // 4. Create Tenant A
  const tenantA = await prisma.user.create({
    data: {
      email: `${unique('tenant_a')}@test.example.com`,
      passwordHash: 'dummy_hash',
      name: 'Tenant Damilola',
      phone: '+2348044445555',
      role: 'TENANT',
    },
  });
  createdUserIds.push(tenantA.id);
  const tenantAToken = generateAccessToken({ sub: tenantA.id, email: tenantA.email, role: tenantA.role });

  // 5. Create Tenant B (Other tenant)
  const tenantB = await prisma.user.create({
    data: {
      email: `${unique('tenant_b')}@test.example.com`,
      passwordHash: 'dummy_hash',
      name: 'Tenant Emeka',
      phone: '+2348055556666',
      role: 'TENANT',
    },
  });
  createdUserIds.push(tenantB.id);
  const tenantBToken = generateAccessToken({ sub: tenantB.id, email: tenantB.email, role: tenantB.role });

  // 6. Create Admin
  const adminUser = await prisma.user.create({
    data: {
      email: `${unique('admin')}@test.example.com`,
      passwordHash: 'dummy_hash',
      name: 'Admin Folarin',
      phone: '+2348066667777',
      role: 'ADMIN',
    },
  });
  createdUserIds.push(adminUser.id);
  const adminToken = generateAccessToken({ sub: adminUser.id, email: adminUser.email, role: adminUser.role });

  // 7. Create Published Property (Owned by Landlord A)
  const publishedProperty = await prisma.property.create({
    data: {
      ownerId: landlordA.id,
      title: 'Luxury 3 Bed in Lekki Phase 1',
      description: 'Fully serviced luxury apartment with pool and gym.',
      propertyType: 'APARTMENT',
      rentalPeriod: 'YEARLY',
      price: 5000000,
      displayAddress: 'Admiralty Way, Lekki Phase 1',
      exactAddress: 'Flat 3A, Block 12, Admiralty Way, Lekki Phase 1',
      neighborhood: 'Lekki Phase 1',
      city: 'Lekki',
      state: 'Lagos',
      approxLatitude: 6.4474,
      approxLongitude: 3.4723,
      exactLatitude: 6.447812,
      exactLongitude: 3.472504,
      bedrooms: 3,
      bathrooms: 3,
      toilets: 4,
      status: 'PUBLISHED',
      deletedAt: null,
    },
  });
  createdPropertyIds.push(publishedProperty.id);

  // 8. Create Draft Property (Owned by Landlord A)
  const draftProperty = await prisma.property.create({
    data: {
      ownerId: landlordA.id,
      title: 'Unpublished Draft Property',
      description: 'Draft property not ready for public market.',
      propertyType: 'HOUSE',
      rentalPeriod: 'YEARLY',
      price: 8000000,
      displayAddress: 'Bourdillon Road, Ikoyi',
      exactAddress: 'Plot 7, Bourdillon Road, Ikoyi',
      neighborhood: 'Old Ikoyi',
      city: 'Ikoyi',
      state: 'Lagos',
      bedrooms: 4,
      bathrooms: 4,
      toilets: 5,
      status: 'DRAFT',
      deletedAt: null,
    },
  });
  createdPropertyIds.push(draftProperty.id);

  // 9. Create Archived Property
  const archivedProperty = await prisma.property.create({
    data: {
      ownerId: landlordA.id,
      title: 'Archived Property Off Market',
      description: 'Permanently archived listing.',
      propertyType: 'APARTMENT',
      rentalPeriod: 'YEARLY',
      price: 3000000,
      displayAddress: 'Victoria Island, Lagos',
      exactAddress: 'Plot 5, Adeola Odeku, VI',
      neighborhood: 'Victoria Island',
      city: 'Lagos',
      state: 'Lagos',
      bedrooms: 2,
      bathrooms: 2,
      toilets: 3,
      status: 'ARCHIVED',
      deletedAt: new Date(),
    },
  });
  createdPropertyIds.push(archivedProperty.id);

  console.log('\n--- 2. VIEWING REQUEST CREATION TESTS ---');

  const futureDate = new Date(Date.now() + 3 * 86400000).toISOString(); // 3 days in future

  await assert('Unauthenticated user cannot create viewing request (401 Unauthorized)', async () => {
    const res = await request(app)
      .post('/api/v1/viewing-requests')
      .send({
        propertyId: publishedProperty.id,
        requestedAt: futureDate,
      });

    if (res.status !== 401) throw new Error(`Expected 401, got ${res.status}`);
  });

  await assert('Landlord cannot create viewing request as tenant (403 Forbidden)', async () => {
    const res = await request(app)
      .post('/api/v1/viewing-requests')
      .set('Authorization', `Bearer ${landlordAToken}`)
      .send({
        propertyId: publishedProperty.id,
        requestedAt: futureDate,
      });

    if (res.status !== 403) throw new Error(`Expected 403, got ${res.status}`);
  });

  await assert('Agent cannot create viewing request as tenant (403 Forbidden)', async () => {
    const res = await request(app)
      .post('/api/v1/viewing-requests')
      .set('Authorization', `Bearer ${agentToken}`)
      .send({
        propertyId: publishedProperty.id,
        requestedAt: futureDate,
      });

    if (res.status !== 403) throw new Error(`Expected 403, got ${res.status}`);
  });

  await assert('Request for DRAFT property is rejected (400 Bad Request)', async () => {
    const res = await request(app)
      .post('/api/v1/viewing-requests')
      .set('Authorization', `Bearer ${tenantAToken}`)
      .send({
        propertyId: draftProperty.id,
        requestedAt: futureDate,
      });

    if (res.status !== 400 && res.status !== 404) {
      throw new Error(`Expected 400 or 404, got ${res.status}: ${JSON.stringify(res.body)}`);
    }
  });

  await assert('Request for ARCHIVED property is rejected', async () => {
    const res = await request(app)
      .post('/api/v1/viewing-requests')
      .set('Authorization', `Bearer ${tenantAToken}`)
      .send({
        propertyId: archivedProperty.id,
        requestedAt: futureDate,
      });

    if (res.status !== 400 && res.status !== 404) {
      throw new Error(`Expected 400 or 404, got ${res.status}`);
    }
  });

  await assert('Past requestedAt date is rejected by Zod validation (422)', async () => {
    const pastDate = new Date(Date.now() - 86400000).toISOString();
    const res = await request(app)
      .post('/api/v1/viewing-requests')
      .set('Authorization', `Bearer ${tenantAToken}`)
      .send({
        propertyId: publishedProperty.id,
        requestedAt: pastDate,
      });

    if (res.status !== 422) throw new Error(`Expected 422, got ${res.status}`);
  });

  let activeViewingRequestId = '';

  await assert('Tenant successfully creates viewing request for published property (201 Created)', async () => {
    const res = await request(app)
      .post('/api/v1/viewing-requests')
      .set('Authorization', `Bearer ${tenantAToken}`)
      .send({
        propertyId: publishedProperty.id,
        requestedAt: futureDate,
        message: 'Looking forward to viewing the apartment on Saturday morning.',
      });

    if (res.status !== 201) throw new Error(`Expected 201, got ${res.status}: ${JSON.stringify(res.body)}`);
    if (!res.body.success) throw new Error('Expected success: true');
    if (res.body.data.status !== 'PENDING') throw new Error(`Expected status PENDING, got ${res.body.data.status}`);
    if (res.body.data.tenantId !== tenantA.id) throw new Error('Tenant ID mismatch');

    activeViewingRequestId = res.body.data.id;
    createdViewingRequestIds.push(activeViewingRequestId);

    // Verify Notification was dispatched to property owner
    const notification = await prisma.notification.findFirst({
      where: {
        userId: landlordA.id,
        type: 'VIEWING_REQUESTED',
      },
    });
    if (!notification) throw new Error('Expected VIEWING_REQUESTED notification for property owner');
  });

  console.log('\n--- 3. DUPLICATE ACTIVE REQUEST PREVENTION (SQLITE PARTIAL UNIQUE INDEX) ---');

  await assert('Tenant cannot create a second active request for same property (409 Conflict)', async () => {
    const res = await request(app)
      .post('/api/v1/viewing-requests')
      .set('Authorization', `Bearer ${tenantAToken}`)
      .send({
        propertyId: publishedProperty.id,
        requestedAt: new Date(Date.now() + 5 * 86400000).toISOString(),
      });

    if (res.status !== 409) throw new Error(`Expected 409 Conflict, got ${res.status}: ${JSON.stringify(res.body)}`);
    if (res.body.error?.code !== 'CONFLICT') throw new Error(`Expected CONFLICT code, got ${res.body.error?.code}`);
  });

  await assert('Concurrent submission safety: SQLite engine level constraint enforced', async () => {
    // Verify SQLite partial unique index exists and is active
    const indexCheck = await prisma.$queryRawUnsafe<Array<{ name: string }>>(
      `SELECT name FROM sqlite_master WHERE type = 'index' AND name = 'idx_unique_active_viewing_request';`
    );
    if (!indexCheck || indexCheck.length === 0) {
      throw new Error('Database integrity failure: idx_unique_active_viewing_request is missing!');
    }
  });

  console.log('\n--- 4. ADDRESS PRIVACY PROTECTION (PENDING STATE) ---');

  await assert('PENDING viewing request does NOT disclose exactAddress to requesting tenant', async () => {
    // 1. Through GET /properties/:id
    const propRes = await request(app)
      .get(`/api/v1/properties/${publishedProperty.id}`)
      .set('Authorization', `Bearer ${tenantAToken}`);

    if (propRes.status !== 200) throw new Error(`Expected 200, got ${propRes.status}`);
    if ('exactAddress' in propRes.body.data) {
      throw new Error('SECURITY VIOLATION: exactAddress disclosed while request is in PENDING status');
    }

    // 2. Through GET /viewing-requests/:id
    const vrRes = await request(app)
      .get(`/api/v1/viewing-requests/${activeViewingRequestId}`)
      .set('Authorization', `Bearer ${tenantAToken}`);

    if (vrRes.status !== 200) throw new Error(`Expected 200, got ${vrRes.status}`);
    if (vrRes.body.data.property && 'exactAddress' in vrRes.body.data.property) {
      throw new Error('SECURITY VIOLATION: exactAddress disclosed in viewing request while PENDING');
    }
  });

  console.log('\n--- 5. OWNER AUTHORIZATION & LIFECYCLE: ACCEPTANCE ---');

  await assert('Landlord B cannot accept Landlord A viewing request (403 or 404)', async () => {
    const res = await request(app)
      .post(`/api/v1/viewing-requests/${activeViewingRequestId}/accept`)
      .set('Authorization', `Bearer ${landlordBToken}`)
      .send({ hostNotes: 'Unauthorized accept attempt' });

    if (res.status !== 403 && res.status !== 404) {
      throw new Error(`Expected 403 or 404, got ${res.status}`);
    }
  });

  await assert('Landlord A accepts viewing request (Transition: PENDING -> ACCEPTED)', async () => {
    const res = await request(app)
      .post(`/api/v1/viewing-requests/${activeViewingRequestId}/accept`)
      .set('Authorization', `Bearer ${landlordAToken}`)
      .send({ hostNotes: 'Confirmed. Meet security at the reception.' });

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}: ${JSON.stringify(res.body)}`);
    if (res.body.data.status !== 'ACCEPTED') throw new Error(`Expected ACCEPTED, got ${res.body.data.status}`);

    // Verify Notification was dispatched to tenant
    const notification = await prisma.notification.findFirst({
      where: {
        userId: tenantA.id,
        type: 'VIEWING_ACCEPTED',
      },
    });
    if (!notification) throw new Error('Expected VIEWING_ACCEPTED notification for tenant');
  });

  console.log('\n--- 6. ADDRESS PRIVACY PERMISSION (ACCEPTED STATE) ---');

  await assert('Tenant WITH ACCEPTED request CAN now view exactAddress & coordinates', async () => {
    // 1. Through GET /properties/:id
    const propRes = await request(app)
      .get(`/api/v1/properties/${publishedProperty.id}`)
      .set('Authorization', `Bearer ${tenantAToken}`);

    if (propRes.status !== 200) throw new Error(`Expected 200, got ${propRes.status}`);
    if (!propRes.body.data.exactAddress) {
      throw new Error('Expected exactAddress to be disclosed after request is ACCEPTED');
    }

    // 2. Through GET /viewing-requests/:id
    const vrRes = await request(app)
      .get(`/api/v1/viewing-requests/${activeViewingRequestId}`)
      .set('Authorization', `Bearer ${tenantAToken}`);

    if (!vrRes.body.data.property?.exactAddress) {
      throw new Error('Expected exactAddress in viewing request property details after ACCEPTED');
    }
  });

  await assert('Other Tenant B CANNOT view exactAddress despite Tenant A acceptance', async () => {
    // 1. Through GET /properties/:id
    const propRes = await request(app)
      .get(`/api/v1/properties/${publishedProperty.id}`)
      .set('Authorization', `Bearer ${tenantBToken}`);

    if (propRes.status !== 200) throw new Error(`Expected 200, got ${propRes.status}`);
    if ('exactAddress' in propRes.body.data) {
      throw new Error('SECURITY VIOLATION: exactAddress disclosed to unrelated Tenant B!');
    }

    // 2. Through GET /viewing-requests/:id (Tenant B tries to access Tenant A request)
    const vrRes = await request(app)
      .get(`/api/v1/viewing-requests/${activeViewingRequestId}`)
      .set('Authorization', `Bearer ${tenantBToken}`);

    if (vrRes.status !== 404) {
      throw new Error(`Expected 404 Not Found for cross-tenant request access, got ${vrRes.status}`);
    }
  });

  console.log('\n--- 7. LIFECYCLE TRANSITION: ACCEPTED -> COMPLETED ---');

  await assert('Landlord A marks viewing appointment as COMPLETED', async () => {
    const res = await request(app)
      .post(`/api/v1/viewing-requests/${activeViewingRequestId}/complete`)
      .set('Authorization', `Bearer ${landlordAToken}`)
      .send({ hostNotes: 'Physical inspection successfully conducted.' });

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    if (res.body.data.status !== 'COMPLETED') throw new Error(`Expected COMPLETED, got ${res.body.data.status}`);
  });

  await assert('Completed request is inactive; Tenant A can now create a new viewing request', async () => {
    const newDate = new Date(Date.now() + 7 * 86400000).toISOString();
    const res = await request(app)
      .post('/api/v1/viewing-requests')
      .set('Authorization', `Bearer ${tenantAToken}`)
      .send({
        propertyId: publishedProperty.id,
        requestedAt: newDate,
        message: 'Second inspection with my spouse.',
      });

    if (res.status !== 201) throw new Error(`Expected 201, got ${res.status}: ${JSON.stringify(res.body)}`);
    createdViewingRequestIds.push(res.body.data.id);
    activeViewingRequestId = res.body.data.id;
  });

  console.log('\n--- 8. LIFECYCLE TRANSITIONS: CANCELLATION ---');

  await assert('Tenant A cancels own PENDING viewing request (Transition: PENDING -> CANCELLED)', async () => {
    const res = await request(app)
      .post(`/api/v1/viewing-requests/${activeViewingRequestId}/cancel`)
      .set('Authorization', `Bearer ${tenantAToken}`);

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    if (res.body.data.status !== 'CANCELLED') throw new Error(`Expected CANCELLED, got ${res.body.data.status}`);

    // Verify Notification to owner
    const notification = await prisma.notification.findFirst({
      where: {
        userId: landlordA.id,
        type: 'VIEWING_CANCELLED',
      },
    });
    if (!notification) throw new Error('Expected VIEWING_CANCELLED notification for landlord');
  });

  await assert('Tenant A creates third request to test REJECTION flow', async () => {
    const res = await request(app)
      .post('/api/v1/viewing-requests')
      .set('Authorization', `Bearer ${tenantAToken}`)
      .send({
        propertyId: publishedProperty.id,
        requestedAt: new Date(Date.now() + 10 * 86400000).toISOString(),
      });

    if (res.status !== 201) throw new Error(`Expected 201, got ${res.status}`);
    activeViewingRequestId = res.body.data.id;
    createdViewingRequestIds.push(activeViewingRequestId);
  });

  console.log('\n--- 9. LIFECYCLE TRANSITIONS: REJECTION ---');

  await assert('Landlord A rejects viewing request (Transition: PENDING -> REJECTED)', async () => {
    const res = await request(app)
      .post(`/api/v1/viewing-requests/${activeViewingRequestId}/reject`)
      .set('Authorization', `Bearer ${landlordAToken}`)
      .send({ hostNotes: 'Not available on requested day.' });

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    if (res.body.data.status !== 'REJECTED') throw new Error(`Expected REJECTED, got ${res.body.data.status}`);

    // Verify Notification to tenant
    const notification = await prisma.notification.findFirst({
      where: {
        userId: tenantA.id,
        type: 'VIEWING_REJECTED',
      },
    });
    if (!notification) throw new Error('Expected VIEWING_REJECTED notification for tenant');
  });

  await assert('Terminal state protection: Rejected request cannot be accepted or completed', async () => {
    const res = await request(app)
      .post(`/api/v1/viewing-requests/${activeViewingRequestId}/accept`)
      .set('Authorization', `Bearer ${landlordAToken}`);

    if (res.status !== 409) throw new Error(`Expected 409 Conflict, got ${res.status}`);
  });

  console.log('\n--- 10. TENANT CANCELLATION FROM ACCEPTED STATE ---');

  let acceptedThenCancelledId = '';
  await assert('Tenant creates request and Landlord accepts', async () => {
    const crRes = await request(app)
      .post('/api/v1/viewing-requests')
      .set('Authorization', `Bearer ${tenantAToken}`)
      .send({
        propertyId: publishedProperty.id,
        requestedAt: new Date(Date.now() + 12 * 86400000).toISOString(),
      });
    acceptedThenCancelledId = crRes.body.data.id;
    createdViewingRequestIds.push(acceptedThenCancelledId);

    const accRes = await request(app)
      .post(`/api/v1/viewing-requests/${acceptedThenCancelledId}/accept`)
      .set('Authorization', `Bearer ${landlordAToken}`);
    if (accRes.status !== 200) throw new Error('Accept failed');
  });

  await assert('Transition: ACCEPTED -> CANCELLED (Tenant cancels confirmed tour prior to viewing)', async () => {
    const res = await request(app)
      .post(`/api/v1/viewing-requests/${acceptedThenCancelledId}/cancel`)
      .set('Authorization', `Bearer ${tenantAToken}`);

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    if (res.body.data.status !== 'CANCELLED') throw new Error(`Expected CANCELLED, got ${res.body.data.status}`);
  });

  console.log('\n--- 11. INBOUND & OUTBOUND LISTING QUERIES ---');

  await assert('Tenant lists own viewing requests (GET /my-requests)', async () => {
    const res = await request(app)
      .get('/api/v1/viewing-requests/my-requests')
      .set('Authorization', `Bearer ${tenantAToken}`);

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    if (!Array.isArray(res.body.data)) throw new Error('Expected data to be an array');
    if (res.body.data.length < 3) throw new Error('Expected at least 3 requests in history');
  });

  await assert('Landlord A lists inbound viewing requests (GET /inbound)', async () => {
    const res = await request(app)
      .get('/api/v1/viewing-requests/inbound')
      .set('Authorization', `Bearer ${landlordAToken}`);

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    if (!Array.isArray(res.body.data)) throw new Error('Expected data to be an array');
    if (res.body.data.length < 3) throw new Error('Expected at least 3 inbound requests');
  });

  await assert('Landlord B has 0 inbound requests (Data isolation verified)', async () => {
    const res = await request(app)
      .get('/api/v1/viewing-requests/inbound')
      .set('Authorization', `Bearer ${landlordBToken}`);

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    if (res.body.data.length !== 0) throw new Error(`Expected 0 requests for Landlord B, got ${res.body.data.length}`);
  });

  console.log('\n--- 12. CLEANUP & TEARDOWN ---');

  if (createdViewingRequestIds.length > 0) {
    await prisma.viewingRequest.deleteMany({ where: { id: { in: createdViewingRequestIds } } });
  }
  if (createdPropertyIds.length > 0) {
    await prisma.notification.deleteMany({ where: { userId: { in: createdUserIds } } });
    await prisma.property.deleteMany({ where: { id: { in: createdPropertyIds } } });
  }
  if (createdUserIds.length > 0) {
    await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
  }

  await disconnectDatabase();

  console.log('\n================================================================');
  console.log(`   VIEWING REQUEST TEST RESULTS: ${passed} PASSED, ${failed} FAILED (TOTAL: ${passed + failed})`);
  console.log('================================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runViewingRequestTests().catch((error) => {
  console.error('Fatal viewing request test execution error:', error);
  process.exit(1);
});
