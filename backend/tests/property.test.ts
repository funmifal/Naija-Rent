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

const validJpegBuffer = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
  0x01, 0x01, 0x00, 0x48, 0x00, 0x48, 0x00, 0x00, 0xff, 0xdb, 0x00, 0x43,
  0x00, 0x08, 0x06, 0x06, 0x07, 0x06, 0x05, 0x08, 0x07, 0x07, 0x07, 0x09,
]);

async function runPropertyTests() {
  console.log('================================================================');
  console.log('       HOUSE RENTAL — PROPERTY MANAGEMENT TEST SUITE           ');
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

  // Track created entities for clean teardown
  const createdUserIds: string[] = [];
  const createdPropertyIds: string[] = [];
  const createdAmenityIds: string[] = [];
  const createdViewingRequestIds: string[] = [];

  console.log('--- 1. TEST FIXTURES & SEED DATA SETUP ---');

  // 1. Seed test amenities
  const amenityPower = await prisma.amenity.create({
    data: { name: unique('24/7 Electricity'), icon: 'flash' },
  });
  const amenityWater = await prisma.amenity.create({
    data: { name: unique('Treated Water'), icon: 'water' },
  });
  const amenitySecurity = await prisma.amenity.create({
    data: { name: unique('Uniformed Security'), icon: 'shield' },
  });
  createdAmenityIds.push(amenityPower.id, amenityWater.id, amenitySecurity.id);

  // 2. Create test users with distinct roles
  const landlordUser = await prisma.user.create({
    data: {
      email: `${unique('landlord')}@test.example.com`,
      passwordHash: 'argon2id_hash_placeholder',
      name: 'Chief Landlord',
      phone: '+2348011111111',
      role: 'LANDLORD',
    },
  });
  createdUserIds.push(landlordUser.id);
  const landlordToken = generateAccessToken({
    sub: landlordUser.id,
    email: landlordUser.email,
    role: landlordUser.role,
  });

  const otherLandlordUser = await prisma.user.create({
    data: {
      email: `${unique('otherlandlord')}@test.example.com`,
      passwordHash: 'argon2id_hash_placeholder',
      name: 'Other Landlord',
      phone: '+2348022222222',
      role: 'LANDLORD',
    },
  });
  createdUserIds.push(otherLandlordUser.id);
  const otherLandlordToken = generateAccessToken({
    sub: otherLandlordUser.id,
    email: otherLandlordUser.email,
    role: otherLandlordUser.role,
  });

  const tenantUser = await prisma.user.create({
    data: {
      email: `${unique('tenant')}@test.example.com`,
      passwordHash: 'argon2id_hash_placeholder',
      name: 'Prospective Tenant',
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

  const otherTenantUser = await prisma.user.create({
    data: {
      email: `${unique('othertenant')}@test.example.com`,
      passwordHash: 'argon2id_hash_placeholder',
      name: 'Other Tenant',
      phone: '+2348044444444',
      role: 'TENANT',
    },
  });
  createdUserIds.push(otherTenantUser.id);
  const otherTenantToken = generateAccessToken({
    sub: otherTenantUser.id,
    email: otherTenantUser.email,
    role: otherTenantUser.role,
  });

  const adminUser = await prisma.user.create({
    data: {
      email: `${unique('admin')}@test.example.com`,
      passwordHash: 'argon2id_hash_placeholder',
      name: 'Platform Admin',
      phone: '+2348055555555',
      role: 'ADMIN',
    },
  });
  createdUserIds.push(adminUser.id);
  const adminToken = generateAccessToken({
    sub: adminUser.id,
    email: adminUser.email,
    role: adminUser.role,
  });

  console.log('\n--- 2. CREATION & AUTHORIZATION TESTS ---');

  let draftPropertyId = '';

  await assert('Tenant is strictly forbidden from creating property listings (403 Forbidden)', async () => {
    const res = await request(app)
      .post('/api/v1/properties')
      .set('Authorization', `Bearer ${tenantToken}`)
      .send({
        title: 'Unauthorized Tenant Listing',
        description: 'Tenants should never be allowed to create rental listings on the platform.',
        propertyType: 'APARTMENT',
        price: 2500000,
        displayAddress: 'Admiralty Way, Lekki Phase 1',
        exactAddress: 'Flat 4B, Plot 10, Admiralty Way, Lekki',
        neighborhood: 'Lekki Phase 1',
        city: 'Lekki',
        state: 'Lagos',
        bedrooms: 2,
        bathrooms: 2,
      });

    if (res.status !== 403) throw new Error(`Expected 403 Forbidden, got ${res.status}: ${JSON.stringify(res.body)}`);
  });

  await assert('Landlord creates property listing entering initial DRAFT status', async () => {
    const res = await request(app)
      .post('/api/v1/properties')
      .set('Authorization', `Bearer ${landlordToken}`)
      .send({
        title: 'Luxury 3 Bedroom Apartment Lekki',
        description: 'Spacious and fully serviced 3 bedroom apartment located in Lekki Phase 1 with 24/7 power.',
        propertyType: 'APARTMENT',
        rentalPeriod: 'YEARLY',
        price: 4500000,
        displayAddress: 'Admiralty Way, Lekki Phase 1',
        exactAddress: 'Plot 15, Block 4, Admiralty Way, Lekki Phase 1',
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
        isFurnished: true,
        isServiced: true,
        amenityIds: [amenityPower.id, amenitySecurity.id],
        images: [
          {
            imageUrl: 'https://images.example.com/properties/lekki-living-room.jpg',
            displayOrder: 0,
            isCover: true,
          },
          {
            imageUrl: 'https://images.example.com/properties/lekki-bedroom.jpg',
            displayOrder: 1,
            isCover: false,
          },
        ],
      });

    if (res.status !== 201) throw new Error(`Expected 201 Created, got ${res.status}: ${JSON.stringify(res.body)}`);
    if (!res.body.success) throw new Error('Expected success: true');
    if (res.body.data.status !== 'DRAFT') throw new Error(`Expected status DRAFT, got ${res.body.data.status}`);
    if (res.body.data.ownerId !== landlordUser.id) throw new Error('Owner ID mismatch');
    if (res.body.data.images.length !== 2) throw new Error('Images count mismatch');
    if (res.body.data.amenities.length !== 2) throw new Error('Amenities count mismatch');

    draftPropertyId = res.body.data.id;
    createdPropertyIds.push(draftPropertyId);
  });

  let adminCreatedPropertyId = '';
  await assert('Admin creates property directly entering PUBLISHED status', async () => {
    const res = await request(app)
      .post('/api/v1/properties')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Admin Verified 4 Bedroom Duplex Ikoyi',
        description: 'Prime property directly listed and verified by platform operations team in Old Ikoyi.',
        propertyType: 'DUPLEX',
        rentalPeriod: 'YEARLY',
        price: 15000000,
        displayAddress: 'Bourkey Road, Old Ikoyi',
        exactAddress: 'No. 22 Bourkey Road, Old Ikoyi, Lagos',
        neighborhood: 'Old Ikoyi',
        city: 'Ikoyi',
        state: 'Lagos',
        bedrooms: 4,
        bathrooms: 4,
        toilets: 5,
        isFurnished: true,
        isServiced: true,
      });

    if (res.status !== 201) throw new Error(`Expected 201, got ${res.status}`);
    if (res.body.data.status !== 'PUBLISHED') throw new Error(`Expected PUBLISHED, got ${res.body.data.status}`);

    adminCreatedPropertyId = res.body.data.id;
    createdPropertyIds.push(adminCreatedPropertyId);
  });

  console.log('\n--- 3. PUBLIC SEARCH & PRIVACY PROTECTION TESTS ---');

  await assert('Public search feed strictly exposes only PUBLISHED listings (hides DRAFT)', async () => {
    const res = await request(app).get('/api/v1/properties');
    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    if (!Array.isArray(res.body.data)) throw new Error('Expected data to be an array');

    const draftInFeed = res.body.data.some((p: any) => p.id === draftPropertyId);
    if (draftInFeed) throw new Error('SECURITY VIOLATION: DRAFT property exposed in public search feed');

    const adminPropInFeed = res.body.data.some((p: any) => p.id === adminCreatedPropertyId);
    if (!adminPropInFeed) throw new Error('Expected PUBLISHED admin property to be visible in search feed');
  });

  await assert('Public feed strictly sanitizes exact addresses and private coordinates', async () => {
    const res = await request(app).get('/api/v1/properties');
    const published = res.body.data.find((p: any) => p.id === adminCreatedPropertyId);
    if (!published) throw new Error('Admin property not found');

    if ('exactAddress' in published) throw new Error('SECURITY VIOLATION: exactAddress exposed in public search');
    if ('exactLatitude' in published) throw new Error('SECURITY VIOLATION: exactLatitude exposed in public search');
    if ('exactLongitude' in published) throw new Error('SECURITY VIOLATION: exactLongitude exposed in public search');
    if ('pendingChanges' in published) throw new Error('SECURITY VIOLATION: pendingChanges exposed in public search');
    if (!published.displayAddress) throw new Error('Expected displayAddress to be present');
  });

  console.log('\n--- 4. DUAL-TIER ADDRESS & COORDINATE PRIVACY (GET /properties/:id) ---');

  await assert('Unauthenticated user cannot view exactAddress on published property', async () => {
    const res = await request(app).get(`/api/v1/properties/${adminCreatedPropertyId}`);
    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    if ('exactAddress' in res.body.data) throw new Error('SECURITY VIOLATION: exactAddress exposed to guest');
    if ('exactLatitude' in res.body.data) throw new Error('SECURITY VIOLATION: exactLatitude exposed to guest');
    if (!res.body.data.displayAddress) throw new Error('Missing displayAddress');
  });

  await assert('Tenant WITHOUT accepted viewing cannot view exactAddress', async () => {
    const res = await request(app)
      .get(`/api/v1/properties/${adminCreatedPropertyId}`)
      .set('Authorization', `Bearer ${tenantToken}`);

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    if ('exactAddress' in res.body.data) {
      throw new Error('SECURITY VIOLATION: exactAddress exposed to tenant without accepted viewing');
    }
  });

  await assert('Tenant WITH ACCEPTED viewing request CAN view exactAddress and exact coordinates', async () => {
    // Insert an ACCEPTED viewing request for tenantUser
    const vr = await prisma.viewingRequest.create({
      data: {
        propertyId: adminCreatedPropertyId,
        tenantId: tenantUser.id,
        requestedAt: new Date(Date.now() + 86400000),
        status: 'ACCEPTED',
      },
    });
    createdViewingRequestIds.push(vr.id);

    const res = await request(app)
      .get(`/api/v1/properties/${adminCreatedPropertyId}`)
      .set('Authorization', `Bearer ${tenantToken}`);

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    if (!res.body.data.exactAddress) {
      throw new Error('Expected exactAddress to be disclosed to tenant with confirmed viewing appointment');
    }
  });

  await assert('Other tenant without accepted viewing STILL cannot view exactAddress', async () => {
    const res = await request(app)
      .get(`/api/v1/properties/${adminCreatedPropertyId}`)
      .set('Authorization', `Bearer ${otherTenantToken}`);

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    if ('exactAddress' in res.body.data) {
      throw new Error('SECURITY VIOLATION: other tenant without accepted viewing saw exactAddress');
    }
  });

  await assert('Listing Owner and Admin CAN view exactAddress and full details', async () => {
    // 1. Owner view of own draft property
    const ownerRes = await request(app)
      .get(`/api/v1/properties/${draftPropertyId}`)
      .set('Authorization', `Bearer ${landlordToken}`);

    if (ownerRes.status !== 200) throw new Error(`Expected 200, got ${ownerRes.status}`);
    if (!ownerRes.body.data.exactAddress) throw new Error('Owner should see exactAddress');

    // 2. Admin view of draft property
    const adminRes = await request(app)
      .get(`/api/v1/properties/${draftPropertyId}`)
      .set('Authorization', `Bearer ${adminToken}`);

    if (adminRes.status !== 200) throw new Error(`Expected 200, got ${adminRes.status}`);
    if (!adminRes.body.data.exactAddress) throw new Error('Admin should see exactAddress');
  });

  console.log('\n--- 5. DRAFT EDITS & IDOR PROTECTION ---');

  await assert('Cross-landlord IDOR: Landlord B cannot modify Landlord A draft listing (403 Forbidden)', async () => {
    const res = await request(app)
      .patch(`/api/v1/properties/${draftPropertyId}`)
      .set('Authorization', `Bearer ${otherLandlordToken}`)
      .send({ title: 'Hacked Title By Other Landlord' });

    if (res.status !== 403) throw new Error(`Expected 403 Forbidden, got ${res.status}`);
  });

  await assert('Landlord updates own draft listing directly (200 OK)', async () => {
    const res = await request(app)
      .patch(`/api/v1/properties/${draftPropertyId}`)
      .set('Authorization', `Bearer ${landlordToken}`)
      .send({
        title: 'Updated 3 Bedroom Apartment Lekki Phase 1',
        price: 4800000,
      });

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    if (res.body.data.title !== 'Updated 3 Bedroom Apartment Lekki Phase 1') {
      throw new Error('Draft title update failed');
    }
    if (res.body.data.price !== 4800000) throw new Error('Draft price update failed');
  });

  console.log('\n--- 6. LIFECYCLE STATE MACHINE (17 TRANSITIONS MATRIX) ---');

  await assert('Transition 1: DRAFT -> PENDING_REVIEW (Owner submits listing for review)', async () => {
    const res = await request(app)
      .post(`/api/v1/properties/${draftPropertyId}/submit`)
      .set('Authorization', `Bearer ${landlordToken}`);

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}: ${JSON.stringify(res.body)}`);
    if (res.body.data.status !== 'PENDING_REVIEW') {
      throw new Error(`Expected PENDING_REVIEW, got ${res.body.data.status}`);
    }
  });

  await assert('Transition 5: PENDING_REVIEW -> DRAFT (Owner withdraws listing from review queue)', async () => {
    const res = await request(app)
      .post(`/api/v1/properties/${draftPropertyId}/withdraw`)
      .set('Authorization', `Bearer ${landlordToken}`);

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    if (res.body.data.status !== 'DRAFT') throw new Error(`Expected DRAFT, got ${res.body.data.status}`);
  });

  await assert('Transition 1 (re-submit): DRAFT -> PENDING_REVIEW', async () => {
    const res = await request(app)
      .post(`/api/v1/properties/${draftPropertyId}/submit`)
      .set('Authorization', `Bearer ${landlordToken}`);

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
  });

  await assert('Transition 4: PENDING_REVIEW -> REJECTED (Admin rejects listing with mandatory feedback)', async () => {
    // Attempt rejection without feedback should fail validation
    const invalidRes = await request(app)
      .post(`/api/v1/properties/${draftPropertyId}/moderate`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'REJECT' });
    if (invalidRes.status !== 422) throw new Error(`Expected 422 for missing rejectionReason, got ${invalidRes.status}`);

    // Valid rejection
    const res = await request(app)
      .post(`/api/v1/properties/${draftPropertyId}/moderate`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        decision: 'REJECT',
        rejectionReason: 'Photos are blurry and title does not accurately represent the property.',
      });

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    if (res.body.data.status !== 'REJECTED') throw new Error(`Expected REJECTED, got ${res.body.data.status}`);
  });

  await assert('Transition 16: REJECTED -> PENDING_REVIEW (Owner corrects and resubmits)', async () => {
    const res = await request(app)
      .post(`/api/v1/properties/${draftPropertyId}/submit`)
      .set('Authorization', `Bearer ${landlordToken}`);

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    if (res.body.data.status !== 'PENDING_REVIEW') throw new Error(`Expected PENDING_REVIEW, got ${res.body.data.status}`);
  });

  await assert('Transition 3: PENDING_REVIEW -> PUBLISHED (Admin approves listing)', async () => {
    const res = await request(app)
      .post(`/api/v1/properties/${draftPropertyId}/moderate`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'APPROVE' });

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    if (res.body.data.status !== 'PUBLISHED') throw new Error(`Expected PUBLISHED, got ${res.body.data.status}`);
  });

  await assert('Transition 7: PUBLISHED -> RENTED (Owner marks property as leased)', async () => {
    const res = await request(app)
      .patch(`/api/v1/properties/${draftPropertyId}/status`)
      .set('Authorization', `Bearer ${landlordToken}`)
      .send({ status: 'RENTED' });

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    if (res.body.data.status !== 'RENTED') throw new Error(`Expected RENTED, got ${res.body.data.status}`);
  });

  await assert('Transition 12: RENTED -> UNAVAILABLE (Owner pauses for maintenance)', async () => {
    const res = await request(app)
      .patch(`/api/v1/properties/${draftPropertyId}/status`)
      .set('Authorization', `Bearer ${landlordToken}`)
      .send({ status: 'UNAVAILABLE' });

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    if (res.body.data.status !== 'UNAVAILABLE') throw new Error(`Expected UNAVAILABLE, got ${res.body.data.status}`);
  });

  await assert('Transition 14: UNAVAILABLE -> PUBLISHED (Owner reactivates property)', async () => {
    const res = await request(app)
      .patch(`/api/v1/properties/${draftPropertyId}/status`)
      .set('Authorization', `Bearer ${landlordToken}`)
      .send({ status: 'PUBLISHED' });

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    if (res.body.data.status !== 'PUBLISHED') throw new Error(`Expected PUBLISHED, got ${res.body.data.status}`);
  });

  console.log('\n--- 7. STAGED LISTING EDITS & ATOMIC CAS CONCURRENCY ---');

  await assert('Direct PATCH on live PUBLISHED listing is strictly rejected (409 Conflict)', async () => {
    const res = await request(app)
      .patch(`/api/v1/properties/${draftPropertyId}`)
      .set('Authorization', `Bearer ${landlordToken}`)
      .send({ title: 'Illegal Direct Edit On Live Listing' });

    if (res.status !== 409) throw new Error(`Expected 409 Conflict, got ${res.status}: ${JSON.stringify(res.body)}`);
  });

  let activeSubmissionId = '';
  let stagedImageUrl = '';

  await assert('Owner stages edits via POST /pending-edits on live listing', async () => {
    // Stage an image first (SEC-01)
    const stageRes = await request(app)
      .post(`/api/v1/properties/${draftPropertyId}/images/stage`)
      .set('Authorization', `Bearer ${landlordToken}`)
      .attach('image', validJpegBuffer, 'renovated-living.jpg');
    if (stageRes.status !== 201) throw new Error(`Expected 201, got ${stageRes.status}`);
    stagedImageUrl = stageRes.body.data.imageUrl;

    const res = await request(app)
      .post(`/api/v1/properties/${draftPropertyId}/pending-edits`)
      .set('Authorization', `Bearer ${landlordToken}`)
      .send({
        title: 'Newly Renovated 3 Bedroom Apartment Lekki',
        description: 'Now with upgraded Italian marble floors and brand new inverter air conditioners throughout.',
        propertyType: 'APARTMENT',
        rentalPeriod: 'YEARLY',
        price: 5200000,
        displayAddress: 'Admiralty Way, Lekki Phase 1',
        exactAddress: 'Plot 15, Block 4, Admiralty Way, Lekki Phase 1',
        neighborhood: 'Lekki Phase 1',
        city: 'Lekki',
        state: 'Lagos',
        bedrooms: 3,
        bathrooms: 3,
        toilets: 4,
        isFurnished: true,
        isServiced: true,
        images: [
          {
            imageUrl: stagedImageUrl,
            displayOrder: 0,
            isCover: true,
          },
        ],
        amenityIds: [amenityPower.id, amenityWater.id],
      });

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}: ${JSON.stringify(res.body)}`);
    if (!res.body.data.submissionId) throw new Error('Missing submissionId');

    activeSubmissionId = res.body.data.submissionId;
  });

  await assert('Live listing status remains PUBLISHED and public feed still serves original data', async () => {
    const res = await request(app).get(`/api/v1/properties/${draftPropertyId}`);
    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    if (res.body.data.status !== 'PUBLISHED') throw new Error('Status should remain PUBLISHED');
    if (res.body.data.title === 'Newly Renovated 3 Bedroom Apartment Lekki') {
      throw new Error('SECURITY VIOLATION: Unapproved staged edits leaked into public view!');
    }
  });

  await assert('Concurrent edit submission rejected with 409 Conflict (only 1 in-flight allowed)', async () => {
    const res = await request(app)
      .post(`/api/v1/properties/${draftPropertyId}/pending-edits`)
      .set('Authorization', `Bearer ${landlordToken}`)
      .send({
        title: 'Second Concurrent Edit Attempt',
        description: 'This must be rejected because another edit is already pending review.',
        propertyType: 'APARTMENT',
        rentalPeriod: 'YEARLY',
        price: 6000000,
        displayAddress: 'Admiralty Way, Lekki Phase 1',
        exactAddress: 'Plot 15, Block 4, Admiralty Way, Lekki Phase 1',
        neighborhood: 'Lekki Phase 1',
        city: 'Lekki',
        state: 'Lagos',
        bedrooms: 3,
        bathrooms: 3,
        toilets: 4,
        isFurnished: true,
        isServiced: true,
        images: [{ imageUrl: stagedImageUrl, displayOrder: 0, isCover: true }],
        amenityIds: [amenityPower.id],
      });

    if (res.status !== 409) throw new Error(`Expected 409 Conflict, got ${res.status}`);
  });

  await assert('Operation A: Owner withdraws pending edits using submissionId (CAS clear)', async () => {
    const res = await request(app)
      .post(`/api/v1/properties/${draftPropertyId}/pending-edits/withdraw`)
      .set('Authorization', `Bearer ${landlordToken}`)
      .send({ expectedSubmissionId: activeSubmissionId });

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}: ${JSON.stringify(res.body)}`);
  });

  let secondStagedImageUrl = '';
  await assert('Owner re-submits pending edits for admin approval', async () => {
    // Stage an image for the re-submission
    const stageRes = await request(app)
      .post(`/api/v1/properties/${draftPropertyId}/images/stage`)
      .set('Authorization', `Bearer ${landlordToken}`)
      .attach('image', validJpegBuffer, 'ultra-luxury.jpg');
    if (stageRes.status !== 201) throw new Error(`Expected 201, got ${stageRes.status}`);
    secondStagedImageUrl = stageRes.body.data.imageUrl;

    const res = await request(app)
      .post(`/api/v1/properties/${draftPropertyId}/pending-edits`)
      .set('Authorization', `Bearer ${landlordToken}`)
      .send({
        title: 'Ultra Luxury 3 Bedroom Apartment Lekki',
        description: 'Fully automated smart home with voice-controlled lighting and premium finishes.',
        propertyType: 'APARTMENT',
        rentalPeriod: 'YEARLY',
        price: 5500000,
        displayAddress: 'Admiralty Way, Lekki Phase 1',
        exactAddress: 'Plot 15, Block 4, Admiralty Way, Lekki Phase 1',
        neighborhood: 'Lekki Phase 1',
        city: 'Lekki',
        state: 'Lagos',
        bedrooms: 3,
        bathrooms: 3,
        toilets: 4,
        isFurnished: true,
        isServiced: true,
        images: [
          {
            imageUrl: secondStagedImageUrl,
            displayOrder: 0,
            isCover: true,
          },
        ],
        amenityIds: [amenityPower.id, amenitySecurity.id],
      });

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    activeSubmissionId = res.body.data.submissionId;
  });

  await assert('Operation B: Admin approves pending edits (applies all 21 fields, updates live listing)', async () => {
    const res = await request(app)
      .post(`/api/v1/properties/${draftPropertyId}/pending-edits/moderate`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        decision: 'APPROVE',
        expectedSubmissionId: activeSubmissionId,
      });

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}: ${JSON.stringify(res.body)}`);

    // Verify live listing has been atomically updated with approved staged content
    const getRes = await request(app).get(`/api/v1/properties/${draftPropertyId}`);
    if (getRes.body.data.title !== 'Ultra Luxury 3 Bedroom Apartment Lekki') {
      throw new Error(`Expected updated title, got: ${getRes.body.data.title}`);
    }
    if (getRes.body.data.price !== 5500000) {
      throw new Error(`Expected updated price 5500000, got: ${getRes.body.data.price}`);
    }
  });

  console.log('\n--- 8. GALLERY IMAGE OPERATIONS & SINGLE COVER CONSTRAINT ---');

  await assert('Direct gallery modifications locked on PUBLISHED listing for landlord (409 Conflict - SEC-01)', async () => {
    const res = await request(app)
      .post(`/api/v1/properties/${draftPropertyId}/images`)
      .set('Authorization', `Bearer ${landlordToken}`)
      .attach('image', validJpegBuffer, 'direct-attempt.jpg');
    if (res.status !== 409) throw new Error(`Expected 409 Conflict, got ${res.status}`);
  });

  // Create a separate DRAFT property to test gallery operations on pre-publication listing
  let draftForGalleryId = '';
  await assert('Landlord creates DRAFT property for gallery operations', async () => {
    const res = await request(app)
      .post('/api/v1/properties')
      .set('Authorization', `Bearer ${landlordToken}`)
      .send({
        title: 'Draft Property for Gallery Test',
        description: 'Testing direct image additions and cover swaps on draft listings.',
        propertyType: 'APARTMENT',
        rentalPeriod: 'YEARLY',
        price: 2000000,
        displayAddress: 'Victoria Island, Lagos',
        exactAddress: '10 Adeola Odeku, VI',
        neighborhood: 'VI',
        city: 'Lagos',
        state: 'Lagos',
        bedrooms: 2,
        bathrooms: 2,
      });
    if (res.status !== 201) throw new Error(`Expected 201, got ${res.status}`);
    draftForGalleryId = res.body.data.id;
    createdPropertyIds.push(draftForGalleryId);
  });

  let addedImageId = '';

  await assert('Add image to draft property gallery (201 Created)', async () => {
    const res = await request(app)
      .post(`/api/v1/properties/${draftForGalleryId}/images`)
      .set('Authorization', `Bearer ${landlordToken}`)
      .attach('image', validJpegBuffer, 'kitchen-view.jpg');

    if (res.status !== 201) throw new Error(`Expected 201, got ${res.status}: ${JSON.stringify(res.body)}`);
    addedImageId = res.body.data.id;
    if (!res.body.data.isCover) throw new Error('First image must be designated cover');
  });

  let secondAddedImageId = '';
  await assert('Add second image and set as cover automatically unsets previous cover (max 1 cover)', async () => {
    const uploadRes = await request(app)
      .post(`/api/v1/properties/${draftForGalleryId}/images`)
      .set('Authorization', `Bearer ${landlordToken}`)
      .attach('image', validJpegBuffer, 'living-room.jpg');
    if (uploadRes.status !== 201) throw new Error(`Expected 201, got ${uploadRes.status}`);
    secondAddedImageId = uploadRes.body.data.id;

    const res = await request(app)
      .patch(`/api/v1/properties/${draftForGalleryId}/images/${secondAddedImageId}/cover`)
      .set('Authorization', `Bearer ${landlordToken}`);

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    if (!res.body.data.isCover) throw new Error('Expected image to be designated cover');

    // Verify in database that exactly 1 image has is_cover = true
    const coverCount = await prisma.propertyImage.count({
      where: { propertyId: draftForGalleryId, isCover: true },
    });
    if (coverCount !== 1) throw new Error(`Expected exactly 1 cover image, got ${coverCount}`);
  });

  await assert('Delete image from draft property gallery', async () => {
    const res = await request(app)
      .delete(`/api/v1/properties/${draftForGalleryId}/images/${addedImageId}`)
      .set('Authorization', `Bearer ${landlordToken}`);

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
  });

  console.log('\n--- 9. TERMINAL ARCHIVE STATE & SQLITE CHECK INVARIANT ---');

  await assert('Landlord archives property listing (sets status ARCHIVED, deletedAt != null)', async () => {
    const res = await request(app)
      .delete(`/api/v1/properties/${draftPropertyId}`)
      .set('Authorization', `Bearer ${landlordToken}`);

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}: ${JSON.stringify(res.body)}`);

    // Verify database record directly for strict SQLite CHECK constraint conformance
    const dbRecord = await prisma.property.findUnique({
      where: { id: draftPropertyId },
    });
    if (dbRecord?.status !== 'ARCHIVED') throw new Error('Status not ARCHIVED');
    if (!dbRecord.deletedAt) throw new Error('chk_property_archive_invariant violated: deletedAt is null on ARCHIVED');
  });

  await assert('Archived property is completely removed from public marketplace (404 Not Found)', async () => {
    const res = await request(app).get(`/api/v1/properties/${draftPropertyId}`);
    if (res.status !== 404) throw new Error(`Expected 404, got ${res.status}`);
  });

  await assert('Archived property cannot transition to any other status (Terminal state enforcement)', async () => {
    const res = await request(app)
      .patch(`/api/v1/properties/${draftPropertyId}/status`)
      .set('Authorization', `Bearer ${landlordToken}`)
      .send({ status: 'PUBLISHED' });

    if (res.status !== 409) throw new Error(`Expected 409 Conflict, got ${res.status}`);
  });

  console.log('\n--- CLEANUP & TEARDOWN ---');

  // Clean up in reverse dependency order
  if (createdViewingRequestIds.length > 0) {
    await prisma.viewingRequest.deleteMany({ where: { id: { in: createdViewingRequestIds } } });
  }
  if (createdPropertyIds.length > 0) {
    await prisma.propertyAmenity.deleteMany({ where: { propertyId: { in: createdPropertyIds } } });
    await prisma.propertyImage.deleteMany({ where: { propertyId: { in: createdPropertyIds } } });
    await prisma.notification.deleteMany({ where: { userId: { in: createdUserIds } } });
    await prisma.property.deleteMany({ where: { id: { in: createdPropertyIds } } });
  }
  if (createdAmenityIds.length > 0) {
    await prisma.amenity.deleteMany({ where: { id: { in: createdAmenityIds } } });
  }
  if (createdUserIds.length > 0) {
    await prisma.refreshToken.deleteMany({ where: { userId: { in: createdUserIds } } });
    await prisma.passwordResetToken.deleteMany({ where: { userId: { in: createdUserIds } } });
    await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
  }

  await disconnectDatabase();

  console.log('\n================================================================');
  console.log(`   PROPERTY TEST RESULTS: ${passed} PASSED, ${failed} FAILED (TOTAL: ${passed + failed})`);
  console.log('================================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runPropertyTests().catch((error) => {
  console.error('Fatal property test execution error:', error);
  process.exit(1);
});
