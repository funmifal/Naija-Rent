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

async function runContactDashboardTests() {
  console.log('================================================================');
  console.log('   HOUSE RENTAL — CONTACT & LANDLORD/AGENT DASHBOARD TESTS       ');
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
  const createdViewingIds: string[] = [];
  const createdNotificationIds: string[] = [];

  console.log('--- 1. TEST FIXTURES SETUP ---');

  // Users:
  // 1. Tenant Alice
  const tenantAlice = await prisma.user.create({
    data: {
      email: `${unique('tenant_alice')}@test.example.com`,
      passwordHash: 'dummy_hash',
      name: 'Alice Tenant',
      phone: '+2348011112222',
      role: 'TENANT',
    },
  });
  createdUserIds.push(tenantAlice.id);
  const tenantAliceToken = generateAccessToken({
    sub: tenantAlice.id,
    email: tenantAlice.email,
    role: tenantAlice.role,
  });

  // 2. Tenant Bob
  const tenantBob = await prisma.user.create({
    data: {
      email: `${unique('tenant_bob')}@test.example.com`,
      passwordHash: 'dummy_hash',
      name: 'Bob Tenant',
      phone: '+2348033334444',
      role: 'TENANT',
    },
  });
  createdUserIds.push(tenantBob.id);
  const tenantBobToken = generateAccessToken({
    sub: tenantBob.id,
    email: tenantBob.email,
    role: tenantBob.role,
  });

  // 3. Landlord Larry
  const landlordLarry = await prisma.user.create({
    data: {
      email: `${unique('landlord_larry')}@test.example.com`,
      passwordHash: 'dummy_hash',
      name: 'Larry Landlord',
      phone: '+2348055556666',
      avatarUrl: 'https://images.example.com/larry.jpg',
      role: 'LANDLORD',
    },
  });
  createdUserIds.push(landlordLarry.id);
  const landlordLarryToken = generateAccessToken({
    sub: landlordLarry.id,
    email: landlordLarry.email,
    role: landlordLarry.role,
  });

  // 4. Landlord Luke (for multi-tenant isolation testing)
  const landlordLuke = await prisma.user.create({
    data: {
      email: `${unique('landlord_luke')}@test.example.com`,
      passwordHash: 'dummy_hash',
      name: 'Luke Landlord',
      phone: '+2348077778888',
      role: 'LANDLORD',
    },
  });
  createdUserIds.push(landlordLuke.id);
  const landlordLukeToken = generateAccessToken({
    sub: landlordLuke.id,
    email: landlordLuke.email,
    role: landlordLuke.role,
  });

  // 5. Agent Arthur
  const agentArthur = await prisma.user.create({
    data: {
      email: `${unique('agent_arthur')}@test.example.com`,
      passwordHash: 'dummy_hash',
      name: 'Arthur Agent',
      phone: '+2348099990000',
      avatarUrl: 'https://images.example.com/arthur.jpg',
      role: 'AGENT',
    },
  });
  createdUserIds.push(agentArthur.id);
  const agentArthurToken = generateAccessToken({
    sub: agentArthur.id,
    email: agentArthur.email,
    role: agentArthur.role,
  });

  // 6. Admin Angela
  const adminAngela = await prisma.user.create({
    data: {
      email: `${unique('admin_angela')}@test.example.com`,
      passwordHash: 'dummy_hash',
      name: 'Angela Admin',
      role: 'ADMIN',
    },
  });
  createdUserIds.push(adminAngela.id);
  const adminAngelaToken = generateAccessToken({
    sub: adminAngela.id,
    email: adminAngela.email,
    role: adminAngela.role,
  });

  // Properties:
  // Larry Prop 1: PUBLISHED (Active)
  const larryProp1 = await prisma.property.create({
    data: {
      ownerId: landlordLarry.id,
      title: 'Larry Admiralty Luxury 3 Bed Flat',
      description: 'Prime Lekki Phase 1 apartment overlooking Admiralty way.',
      propertyType: 'APARTMENT',
      rentalPeriod: 'YEARLY',
      price: 5500000,
      displayAddress: 'Admiralty Way, Lekki Phase 1',
      exactAddress: 'Block 4, Flat 12, Admiralty Way, Lekki Phase 1, Lagos',
      neighborhood: 'Lekki Phase 1',
      city: 'Lekki',
      state: 'Lagos',
      bedrooms: 3,
      bathrooms: 3,
      status: 'PUBLISHED',
      approxLatitude: 6.4474,
      approxLongitude: 3.4723,
      exactLatitude: 6.447499,
      exactLongitude: 3.472399,
    },
  });
  createdPropertyIds.push(larryProp1.id);

  // Larry Prop 2: DRAFT (Inactive / in editing)
  const larryPropDraft = await prisma.property.create({
    data: {
      ownerId: landlordLarry.id,
      title: 'Larry Unfinished Draft Studio',
      description: 'Draft studio not yet submitted for review.',
      propertyType: 'STUDIO',
      rentalPeriod: 'YEARLY',
      price: 1500000,
      displayAddress: 'Freedom Way, Lekki',
      exactAddress: 'Private Draft Address Freedom Way',
      neighborhood: 'Lekki',
      city: 'Lekki',
      state: 'Lagos',
      bedrooms: 1,
      bathrooms: 1,
      status: 'DRAFT',
    },
  });
  createdPropertyIds.push(larryPropDraft.id);

  // Larry Prop 3: RENTED (Occupied)
  const larryPropRented = await prisma.property.create({
    data: {
      ownerId: landlordLarry.id,
      title: 'Larry Rented 2 Bedroom Flat',
      description: 'Currently occupied by a tenant.',
      propertyType: 'APARTMENT',
      rentalPeriod: 'YEARLY',
      price: 3500000,
      displayAddress: 'Chevron Drive, Lekki',
      exactAddress: 'Chevron Drive Exact Address',
      neighborhood: 'Chevron',
      city: 'Lekki',
      state: 'Lagos',
      bedrooms: 2,
      bathrooms: 2,
      status: 'RENTED',
    },
  });
  createdPropertyIds.push(larryPropRented.id);

  // Larry Prop 4: ARCHIVED (Soft-deleted)
  const larryPropArchived = await prisma.property.create({
    data: {
      ownerId: landlordLarry.id,
      title: 'Larry Retired Old Listing',
      description: 'Old archived listing.',
      propertyType: 'APARTMENT',
      rentalPeriod: 'YEARLY',
      price: 2000000,
      displayAddress: 'Old Lekki',
      exactAddress: 'Old Lekki Exact Address',
      neighborhood: 'Lekki',
      city: 'Lekki',
      state: 'Lagos',
      bedrooms: 2,
      bathrooms: 2,
      status: 'ARCHIVED',
      deletedAt: new Date(),
    },
  });
  createdPropertyIds.push(larryPropArchived.id);

  // Luke Prop 1: PUBLISHED (Active, belongs to Luke)
  const lukeProp1 = await prisma.property.create({
    data: {
      ownerId: landlordLuke.id,
      title: 'Luke Victoria Island Penthouse',
      description: 'Luxury penthouse in VI.',
      propertyType: 'PENTHOUSE',
      rentalPeriod: 'YEARLY',
      price: 25000000,
      displayAddress: 'Kofo Abayomi, Victoria Island',
      exactAddress: 'Private Kofo Abayomi Address',
      neighborhood: 'Victoria Island',
      city: 'Lagos Island',
      state: 'Lagos',
      bedrooms: 4,
      bathrooms: 5,
      status: 'PUBLISHED',
    },
  });
  createdPropertyIds.push(lukeProp1.id);

  // Arthur Prop 1: PUBLISHED (Active, belongs to Agent Arthur)
  const arthurProp1 = await prisma.property.create({
    data: {
      ownerId: agentArthur.id,
      title: 'Arthur Managed Duplex Ikeja GRA',
      description: 'Prestigious duplex in Ikeja GRA managed by Arthur.',
      propertyType: 'DUPLEX',
      rentalPeriod: 'YEARLY',
      price: 12000000,
      displayAddress: 'Isaac John Street, Ikeja GRA',
      exactAddress: 'Plot 88 Isaac John Street, Ikeja GRA',
      neighborhood: 'Ikeja GRA',
      city: 'Ikeja',
      state: 'Lagos',
      bedrooms: 4,
      bathrooms: 4,
      status: 'PUBLISHED',
    },
  });
  createdPropertyIds.push(arthurProp1.id);

  // Seed Viewing Requests:
  // VR 1 on larryProp1 by Alice (PENDING)
  const vr1 = await prisma.viewingRequest.create({
    data: {
      propertyId: larryProp1.id,
      tenantId: tenantAlice.id,
      requestedAt: new Date(Date.now() + 86400000),
      message: 'Looking forward to viewing on Saturday morning.',
      status: 'PENDING',
    },
  });
  createdViewingIds.push(vr1.id);

  // VR 2 on larryProp1 by Bob (ACCEPTED)
  const vr2 = await prisma.viewingRequest.create({
    data: {
      propertyId: larryProp1.id,
      tenantId: tenantBob.id,
      requestedAt: new Date(Date.now() + 172800000),
      message: 'Need to inspect for family relocation.',
      status: 'ACCEPTED',
      hostNotes: 'Host confirmed appointment at 2:00 PM.',
    },
  });
  createdViewingIds.push(vr2.id);

  // VR 3 on lukeProp1 by Alice (PENDING, on Luke's property)
  const vr3 = await prisma.viewingRequest.create({
    data: {
      propertyId: lukeProp1.id,
      tenantId: tenantAlice.id,
      requestedAt: new Date(Date.now() + 259200000),
      status: 'PENDING',
    },
  });
  createdViewingIds.push(vr3.id);

  // Seed Notifications for Larry:
  const notif1 = await prisma.notification.create({
    data: {
      userId: landlordLarry.id,
      type: 'VIEWING_REQUESTED',
      title: 'New Viewing Request',
      message: `You have received a new viewing request for "${larryProp1.title}".`,
      data: JSON.stringify({ propertyId: larryProp1.id, requestId: vr1.id }),
    },
  });
  createdNotificationIds.push(notif1.id);

  const notif2 = await prisma.notification.create({
    data: {
      userId: landlordLarry.id,
      type: 'LISTING_APPROVED',
      title: 'Listing Approved',
      message: `Your listing "${larryProp1.title}" has been approved.`,
      data: JSON.stringify({ propertyId: larryProp1.id }),
    },
  });
  createdNotificationIds.push(notif2.id);

  console.log('\n--- 2. CONTACT API TESTS (FR-11) ---');

  await assert('Authenticated tenant retrieves permitted contact info for published listing (200 OK)', async () => {
    const res = await request(app)
      .get(`/api/v1/properties/${larryProp1.id}/contact`)
      .set('Authorization', `Bearer ${tenantAliceToken}`);

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}: ${JSON.stringify(res.body)}`);
    if (!res.body.success) throw new Error('Expected success: true');

    const data = res.body.data;
    if (data.propertyId !== larryProp1.id) throw new Error('Property ID mismatch');
    if (data.propertyTitle !== larryProp1.title) throw new Error('Property title mismatch');

    // Host identity verification
    if (data.host.id !== landlordLarry.id) throw new Error('Host ID mismatch');
    if (data.host.name !== landlordLarry.name) throw new Error('Host name mismatch');
    if (data.host.role !== 'LANDLORD') throw new Error('Host role mismatch');
    if (data.host.phone !== landlordLarry.phone) throw new Error('Host phone mismatch');
    if (data.host.email !== landlordLarry.email) throw new Error('Host email mismatch');

    // Contact channels verification
    if (!data.contactChannels.hasPhone) throw new Error('Expected hasPhone to be true');
    if (!data.contactChannels.hasEmail) throw new Error('Expected hasEmail to be true');
    if (!data.contactChannels.inAppActionAvailable) throw new Error('Expected inAppActionAvailable: true');
  });

  await assert('Contact info strictly sanitizes exact address and private coordinates', async () => {
    const res = await request(app)
      .get(`/api/v1/properties/${larryProp1.id}/contact`)
      .set('Authorization', `Bearer ${tenantAliceToken}`);

    const data = res.body.data;
    if ('exactAddress' in data) throw new Error('SECURITY VIOLATION: exactAddress exposed in contact endpoint');
    if ('exactLatitude' in data) throw new Error('SECURITY VIOLATION: exactLatitude exposed in contact endpoint');
    if ('exactLongitude' in data) throw new Error('SECURITY VIOLATION: exactLongitude exposed in contact endpoint');
    if ('passwordHash' in data.host) throw new Error('SECURITY VIOLATION: passwordHash exposed');
    if (!data.displayAddress) throw new Error('Expected displayAddress to be present');
  });

  await assert('Unauthenticated user cannot access contact endpoint (401 Unauthorized)', async () => {
    const res = await request(app).get(`/api/v1/properties/${larryProp1.id}/contact`);
    if (res.status !== 401) throw new Error(`Expected 401, got ${res.status}`);
  });

  await assert('Contact info on non-existent property returns 404 Not Found', async () => {
    const fakeId = '00000000-0000-0000-0000-000000000000';
    const res = await request(app)
      .get(`/api/v1/properties/${fakeId}/contact`)
      .set('Authorization', `Bearer ${tenantAliceToken}`);

    if (res.status !== 404) throw new Error(`Expected 404, got ${res.status}`);
  });

  await assert('Contact info on unpublished DRAFT property returns 400 Bad Request', async () => {
    const res = await request(app)
      .get(`/api/v1/properties/${larryPropDraft.id}/contact`)
      .set('Authorization', `Bearer ${tenantAliceToken}`);

    if (res.status !== 400) throw new Error(`Expected 400 Bad Request, got ${res.status}`);
  });

  await assert('Contact info on soft-deleted ARCHIVED property returns 404 Not Found', async () => {
    const res = await request(app)
      .get(`/api/v1/properties/${larryPropArchived.id}/contact`)
      .set('Authorization', `Bearer ${tenantAliceToken}`);

    if (res.status !== 404) throw new Error(`Expected 404 Not Found, got ${res.status}`);
  });

  await assert('Tenant submits in-app contact inquiry to host (200 OK)', async () => {
    const res = await request(app)
      .post(`/api/v1/properties/${larryProp1.id}/contact`)
      .set('Authorization', `Bearer ${tenantAliceToken}`)
      .send({
        message: 'Hello, is this apartment available for a 2-year lease agreement?',
        phone: '+2348011112222',
      });

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}: ${JSON.stringify(res.body)}`);
    if (!res.body.success) throw new Error('Expected success: true');

    // Verify notification was created for Larry
    const inquiryNotif = await prisma.notification.findFirst({
      where: {
        userId: landlordLarry.id,
        type: 'SYSTEM',
        title: 'New Property Inquiry',
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!inquiryNotif) throw new Error('Expected notification to be created for property host');
    createdNotificationIds.push(inquiryNotif.id);

    const parsedData = JSON.parse(inquiryNotif.data || '{}');
    if (parsedData.propertyId !== larryProp1.id) throw new Error('Notification propertyId mismatch');
    if (parsedData.tenantId !== tenantAlice.id) throw new Error('Notification tenantId mismatch');
  });

  await assert('Landlord is forbidden from retrieving contact info on other properties (403 Forbidden)', async () => {
    const res = await request(app)
      .get(`/api/v1/properties/${larryProp1.id}/contact`)
      .set('Authorization', `Bearer ${landlordLukeToken}`);

    if (res.status !== 403) throw new Error(`Expected 403 Forbidden for Landlord, got ${res.status}`);
  });

  await assert('Agent is forbidden from retrieving contact info on properties (403 Forbidden)', async () => {
    const res = await request(app)
      .get(`/api/v1/properties/${larryProp1.id}/contact`)
      .set('Authorization', `Bearer ${agentArthurToken}`);

    if (res.status !== 403) throw new Error(`Expected 403 Forbidden for Agent, got ${res.status}`);
  });

  await assert('Landlord is forbidden from submitting property inquiries (403 Forbidden)', async () => {
    const res = await request(app)
      .post(`/api/v1/properties/${larryProp1.id}/contact`)
      .set('Authorization', `Bearer ${landlordLukeToken}`)
      .send({ message: 'Sending message as landlord to another host.' });

    if (res.status !== 403) throw new Error(`Expected 403 Forbidden for Landlord inquiry, got ${res.status}`);
  });

  await assert('Agent is forbidden from submitting property inquiries (403 Forbidden)', async () => {
    const res = await request(app)
      .post(`/api/v1/properties/${larryProp1.id}/contact`)
      .set('Authorization', `Bearer ${agentArthurToken}`)
      .send({ message: 'Sending message as agent to host.' });

    if (res.status !== 403) throw new Error(`Expected 403 Forbidden for Agent inquiry, got ${res.status}`);
  });

  await assert('Admin can retrieve contact info (200 OK)', async () => {
    const res = await request(app)
      .get(`/api/v1/properties/${larryProp1.id}/contact`)
      .set('Authorization', `Bearer ${adminAngelaToken}`);

    if (res.status !== 200) throw new Error(`Expected 200 for Admin, got ${res.status}`);
    if (res.body.data.host.id !== landlordLarry.id) throw new Error('Host ID mismatch');
  });

  await assert('In-app inquiry on own property by Admin returns 400 Bad Request', async () => {
    // Admin creates property owned by Admin Angela
    const adminProp = await prisma.property.create({
      data: {
        ownerId: adminAngela.id,
        title: 'Admin Angela Direct Listing',
        description: 'Prime property directly listed by Angela Admin.',
        propertyType: 'APARTMENT',
        rentalPeriod: 'YEARLY',
        price: 7000000,
        displayAddress: 'Kofo Abayomi Street',
        exactAddress: 'Exact Kofo Abayomi',
        neighborhood: 'VI',
        city: 'Lagos',
        state: 'Lagos',
        bedrooms: 2,
        bathrooms: 2,
        status: 'PUBLISHED',
      },
    });
    createdPropertyIds.push(adminProp.id);

    const res = await request(app)
      .post(`/api/v1/properties/${adminProp.id}/contact`)
      .set('Authorization', `Bearer ${adminAngelaToken}`)
      .send({ message: 'Sending inquiry to my own property.' });

    if (res.status !== 400) throw new Error(`Expected 400 Bad Request, got ${res.status}`);
  });

  await assert('In-app inquiry with invalid short message is rejected (422 Validation Error)', async () => {
    const res = await request(app)
      .post(`/api/v1/properties/${larryProp1.id}/contact`)
      .set('Authorization', `Bearer ${tenantAliceToken}`)
      .send({ message: 'Hi' });

    if (res.status !== 422) throw new Error(`Expected 422 Validation Error, got ${res.status}`);
  });

  console.log('\n--- 3. LANDLORD / AGENT DASHBOARD TESTS (FR-13) ---');

  await assert('Landlord Larry retrieves dashboard summary (200 OK)', async () => {
    const res = await request(app)
      .get('/api/v1/dashboard')
      .set('Authorization', `Bearer ${landlordLarryToken}`);

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}: ${JSON.stringify(res.body)}`);
    if (!res.body.success) throw new Error('Expected success: true');

    const d = res.body.data;

    // Property metrics
    // Larry has: 1 PUBLISHED, 1 DRAFT, 1 RENTED, 1 ARCHIVED (archived excluded from total)
    if (d.properties.active !== 1) {
      throw new Error(`Expected 1 active (PUBLISHED) property, got ${d.properties.active}`);
    }
    if (d.properties.total !== 3) {
      throw new Error(`Expected 3 total non-archived properties, got ${d.properties.total}`);
    }
    if (d.properties.byStatus.published !== 1) throw new Error('byStatus.published mismatch');
    if (d.properties.byStatus.draft !== 1) throw new Error('byStatus.draft mismatch');
    if (d.properties.byStatus.rented !== 1) throw new Error('byStatus.rented mismatch');

    // Viewing requests metrics
    // Larry has 2 viewing requests on larryProp1: 1 PENDING, 1 ACCEPTED
    if (d.viewingRequests.total !== 2) {
      throw new Error(`Expected 2 viewing requests on Larry's properties, got ${d.viewingRequests.total}`);
    }
    if (d.viewingRequests.active !== 2) {
      throw new Error(`Expected 2 active viewing requests (PENDING + ACCEPTED), got ${d.viewingRequests.active}`);
    }
    if (d.viewingRequests.pending !== 1) throw new Error('Expected 1 pending request');
    if (d.viewingRequests.accepted !== 1) throw new Error('Expected 1 accepted request');
    if (d.viewingRequests.rejected !== 0) throw new Error('Expected 0 rejected requests');

    // Recent activity metrics
    if (!Array.isArray(d.recentActivity)) throw new Error('Expected recentActivity array');
    if (d.recentActivity.length === 0) throw new Error('Expected recent activity items for Larry');
    // Ensure chronological descending order
    for (let i = 0; i < d.recentActivity.length - 1; i++) {
      const t1 = new Date(d.recentActivity[i].createdAt).getTime();
      const t2 = new Date(d.recentActivity[i + 1].createdAt).getTime();
      if (t1 < t2) throw new Error('Recent activity not sorted descending');
    }
  });

  await assert('Multi-tenant data isolation: Landlord Luke does NOT see Larry\'s properties or requests', async () => {
    const res = await request(app)
      .get('/api/v1/dashboard')
      .set('Authorization', `Bearer ${landlordLukeToken}`);

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    const d = res.body.data;

    // Luke has 1 PUBLISHED property (lukeProp1)
    if (d.properties.active !== 1) {
      throw new Error(`Expected 1 active property for Luke, got ${d.properties.active}`);
    }
    if (d.properties.total !== 1) {
      throw new Error(`Expected 1 total property for Luke, got ${d.properties.total}`);
    }

    // Luke has 1 viewing request (vr3 on lukeProp1)
    if (d.viewingRequests.total !== 1) {
      throw new Error(`Expected 1 viewing request on Luke's property, got ${d.viewingRequests.total}`);
    }
    if (d.viewingRequests.pending !== 1) throw new Error('Expected 1 pending request for Luke');
    if (d.viewingRequests.accepted !== 0) throw new Error('Expected 0 accepted requests for Luke');

    // Luke has 0 notifications seeded
    if (d.recentActivity.length !== 0) {
      throw new Error(`Expected 0 activity items for Luke, got ${d.recentActivity.length}`);
    }
  });

  await assert('Agent Arthur retrieves agent-specific dashboard summary (200 OK)', async () => {
    const res = await request(app)
      .get('/api/v1/dashboard')
      .set('Authorization', `Bearer ${agentArthurToken}`);

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    const d = res.body.data;

    // Arthur has 1 PUBLISHED property, 0 requests
    if (d.properties.active !== 1) throw new Error(`Expected 1 active property for Arthur, got ${d.properties.active}`);
    if (d.viewingRequests.total !== 0) throw new Error(`Expected 0 viewing requests for Arthur, got ${d.viewingRequests.total}`);
  });

  await assert('Tenant role is strictly forbidden from accessing the dashboard (403 Forbidden)', async () => {
    const res = await request(app)
      .get('/api/v1/dashboard')
      .set('Authorization', `Bearer ${tenantAliceToken}`);

    if (res.status !== 403) throw new Error(`Expected 403 Forbidden for Tenant, got ${res.status}`);
  });

  await assert('Unauthenticated user is rejected when accessing dashboard (401 Unauthorized)', async () => {
    const res = await request(app).get('/api/v1/dashboard');
    if (res.status !== 401) throw new Error(`Expected 401 Unauthorized, got ${res.status}`);
  });

  await assert('Admin Angela can access dashboard (200 OK)', async () => {
    const res = await request(app)
      .get('/api/v1/dashboard')
      .set('Authorization', `Bearer ${adminAngelaToken}`);

    if (res.status !== 200) throw new Error(`Expected 200 for Admin, got ${res.status}`);
    if (!res.body.success) throw new Error('Expected success: true');
  });

  await assert('Admin dashboard recent activity is isolated to admin\'s own notifications (does NOT leak tenant/landlord notifications)', async () => {
    const res = await request(app)
      .get('/api/v1/dashboard')
      .set('Authorization', `Bearer ${adminAngelaToken}`);

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    // Admin Angela has 0 personal notifications.
    // Larry and Alice have private notifications seeded in the database.
    // Verify Admin Angela sees 0 recent activity items and NOT Larry's or Alice's notifications!
    if (res.body.data.recentActivity.length !== 0) {
      throw new Error(`SECURITY VIOLATION: Admin activity exposed other users' notifications! Count: ${res.body.data.recentActivity.length}`);
    }

    // Platform-wide statistics must still be aggregate:
    if (res.body.data.properties.active < 3) {
      throw new Error(`Expected platform-wide active properties >= 3, got ${res.body.data.properties.active}`);
    }
  });

  await assert('Dashboard recentLimit query parameter limits recent activity output', async () => {
    const res = await request(app)
      .get('/api/v1/dashboard?recentLimit=1')
      .set('Authorization', `Bearer ${landlordLarryToken}`);

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    if (res.body.data.recentActivity.length > 1) {
      throw new Error(`Expected at most 1 recent activity item, got ${res.body.data.recentActivity.length}`);
    }
  });

  console.log('\n--- 4. CLEANUP & TEARDOWN ---');

  if (createdViewingIds.length > 0) {
    await prisma.viewingRequest.deleteMany({ where: { id: { in: createdViewingIds } } });
  }

  if (createdNotificationIds.length > 0) {
    await prisma.notification.deleteMany({ where: { id: { in: createdNotificationIds } } });
  }

  if (createdPropertyIds.length > 0) {
    await prisma.propertyAmenity.deleteMany({ where: { propertyId: { in: createdPropertyIds } } });
    await prisma.propertyImage.deleteMany({ where: { propertyId: { in: createdPropertyIds } } });
    await prisma.property.deleteMany({ where: { id: { in: createdPropertyIds } } });
  }

  if (createdUserIds.length > 0) {
    await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
  }

  await disconnectDatabase();

  console.log('\n================================================================');
  console.log(`   CONTACT & DASHBOARD RESULTS: ${passed} PASSED, ${failed} FAILED (TOTAL: ${passed + failed})`);
  console.log('================================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runContactDashboardTests().catch((error) => {
  console.error('Fatal contact & dashboard test execution error:', error);
  process.exit(1);
});
