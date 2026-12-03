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

async function runDiscoveryTests() {
  console.log('================================================================');
  console.log('       HOUSE RENTAL — PROPERTY DISCOVERY & FAVOURITES TESTS     ');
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
  const createdAmenityIds: string[] = [];
  const createdViewingIds: string[] = [];

  console.log('--- 1. TEST FIXTURES SETUP ---');

  // Create Users: Tenant A, Tenant B, Landlord, Agent, Admin
  const tenantA = await prisma.user.create({
    data: {
      email: `${unique('tenant_a')}@test.example.com`,
      passwordHash: 'dummy_hash',
      name: 'Tenant Alice',
      role: 'TENANT',
    },
  });
  createdUserIds.push(tenantA.id);
  const tenantAToken = generateAccessToken({ sub: tenantA.id, email: tenantA.email, role: tenantA.role });

  const tenantB = await prisma.user.create({
    data: {
      email: `${unique('tenant_b')}@test.example.com`,
      passwordHash: 'dummy_hash',
      name: 'Tenant Bob',
      role: 'TENANT',
    },
  });
  createdUserIds.push(tenantB.id);
  const tenantBToken = generateAccessToken({ sub: tenantB.id, email: tenantB.email, role: tenantB.role });

  const landlord = await prisma.user.create({
    data: {
      email: `${unique('landlord')}@test.example.com`,
      passwordHash: 'dummy_hash',
      name: 'Landlord Larry',
      role: 'LANDLORD',
    },
  });
  createdUserIds.push(landlord.id);
  const landlordToken = generateAccessToken({ sub: landlord.id, email: landlord.email, role: landlord.role });

  const agent = await prisma.user.create({
    data: {
      email: `${unique('agent')}@test.example.com`,
      passwordHash: 'dummy_hash',
      name: 'Agent Arthur',
      role: 'AGENT',
    },
  });
  createdUserIds.push(agent.id);
  const agentToken = generateAccessToken({ sub: agent.id, email: agent.email, role: agent.role });

  const admin = await prisma.user.create({
    data: {
      email: `${unique('admin')}@test.example.com`,
      passwordHash: 'dummy_hash',
      name: 'Admin Angela',
      role: 'ADMIN',
    },
  });
  createdUserIds.push(admin.id);
  const adminToken = generateAccessToken({ sub: admin.id, email: admin.email, role: admin.role });

  // Create Amenities
  const gymAmenity = await prisma.amenity.create({
    data: { name: `Fitness Gym ${unique('amenity')}` },
  });
  createdAmenityIds.push(gymAmenity.id);

  const poolAmenity = await prisma.amenity.create({
    data: { name: `Swimming Pool ${unique('amenity')}` },
  });
  createdAmenityIds.push(poolAmenity.id);

  // Seed Properties:
  // Property 1: PUBLISHED Luxury 3-bed Apartment in Lekki Phase 1 with Gym & Pool
  const prop1 = await prisma.property.create({
    data: {
      ownerId: landlord.id,
      title: 'Luxury 3 Bedroom Apartment Lekki Phase 1',
      description: 'Stunning luxury apartment with ocean view, 24/7 power and modern fittings.',
      propertyType: 'APARTMENT',
      rentalPeriod: 'YEARLY',
      price: 6000000,
      displayAddress: 'Admiralty Way, Lekki Phase 1',
      exactAddress: 'Plot 12 Admiralty Way, Lekki Phase 1, Lagos',
      neighborhood: 'Lekki Phase 1',
      city: 'Lekki',
      state: 'Lagos',
      bedrooms: 3,
      bathrooms: 3,
      toilets: 4,
      isFurnished: true,
      isServiced: true,
      status: 'PUBLISHED',
      approxLatitude: 6.4474,
      approxLongitude: 3.4723,
      exactLatitude: 6.447412,
      exactLongitude: 3.472345,
    },
  });
  createdPropertyIds.push(prop1.id);

  await prisma.propertyAmenity.create({ data: { propertyId: prop1.id, amenityId: gymAmenity.id } });
  await prisma.propertyAmenity.create({ data: { propertyId: prop1.id, amenityId: poolAmenity.id } });
  await prisma.propertyImage.create({
    data: {
      propertyId: prop1.id,
      imageUrl: 'https://images.example.com/prop1_cover.jpg',
      displayOrder: 0,
      isCover: true,
    },
  });

  // Property 2: PUBLISHED Affordable 2-bed Flat in Yaba (Furnished, Not Serviced)
  const prop2 = await prisma.property.create({
    data: {
      ownerId: landlord.id,
      title: 'Cozy 2 Bedroom Flat Yaba Tech Area',
      description: 'Charming flat close to university and tech hubs in central Yaba.',
      propertyType: 'APARTMENT',
      rentalPeriod: 'YEARLY',
      price: 2500000,
      displayAddress: 'Commercial Avenue, Sabo Yaba',
      exactAddress: '15 Commercial Avenue, Sabo Yaba, Lagos',
      neighborhood: 'Sabo',
      city: 'Yaba',
      state: 'Lagos',
      bedrooms: 2,
      bathrooms: 2,
      toilets: 2,
      isFurnished: true,
      isServiced: false,
      status: 'PUBLISHED',
    },
  });
  createdPropertyIds.push(prop2.id);

  // Property 3: PUBLISHED 5-bed Duplex in Victoria Island with Pool (Unfurnished, Serviced)
  const prop3 = await prisma.property.create({
    data: {
      ownerId: landlord.id,
      title: 'Executive 5 Bedroom Detached Duplex VI',
      description: 'Spacious detached duplex with private swimming pool and dedicated security.',
      propertyType: 'DUPLEX',
      rentalPeriod: 'YEARLY',
      price: 18000000,
      displayAddress: 'Ahmadu Bello Way, Victoria Island',
      exactAddress: '77 Ahmadu Bello Way, Victoria Island, Lagos',
      neighborhood: 'Victoria Island',
      city: 'Lagos Island',
      state: 'Lagos',
      bedrooms: 5,
      bathrooms: 5,
      toilets: 6,
      isFurnished: false,
      isServiced: true,
      status: 'PUBLISHED',
    },
  });
  createdPropertyIds.push(prop3.id);
  await prisma.propertyAmenity.create({ data: { propertyId: prop3.id, amenityId: poolAmenity.id } });

  // Property 4: DRAFT Property (must NEVER appear in public discovery)
  const propDraft = await prisma.property.create({
    data: {
      ownerId: landlord.id,
      title: 'Draft Unapproved Listing In Lekki',
      description: 'This listing is still being drafted and is not approved.',
      propertyType: 'APARTMENT',
      rentalPeriod: 'YEARLY',
      price: 3000000,
      displayAddress: 'Lekki Toll Gate',
      exactAddress: 'Secret Lekki Toll Gate Address',
      neighborhood: 'Lekki',
      city: 'Lekki',
      state: 'Lagos',
      bedrooms: 2,
      bathrooms: 2,
      status: 'DRAFT',
    },
  });
  createdPropertyIds.push(propDraft.id);

  // Property 5: ARCHIVED Property (must NEVER appear in public discovery)
  const propArchived = await prisma.property.create({
    data: {
      ownerId: landlord.id,
      title: 'Archived Soft-Deleted Listing In Yaba',
      description: 'Historical compliance archived listing.',
      propertyType: 'APARTMENT',
      rentalPeriod: 'YEARLY',
      price: 2000000,
      displayAddress: 'Herbert Macaulay Way',
      exactAddress: 'Herbert Macaulay Way Exact',
      neighborhood: 'Yaba',
      city: 'Yaba',
      state: 'Lagos',
      bedrooms: 1,
      bathrooms: 1,
      status: 'ARCHIVED',
      deletedAt: new Date(),
    },
  });
  createdPropertyIds.push(propArchived.id);

  console.log('\n--- 2. PROPERTY SEARCH & MULTI-CRITERIA FILTERING (FR-04, FR-05) ---');

  await assert('Search by query keyword (matches title or location)', async () => {
    const res = await request(app).get('/api/v1/properties?q=Lekki');
    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    if (!Array.isArray(res.body.data)) throw new Error('Expected data array');
    const hasProp1 = res.body.data.some((p: any) => p.id === prop1.id);
    const hasDraft = res.body.data.some((p: any) => p.id === propDraft.id);
    if (!hasProp1) throw new Error('Expected Lekki property in search results');
    if (hasDraft) throw new Error('SECURITY VIOLATION: DRAFT property returned in search');
  });

  await assert('Search with location parameter (matches neighborhood or city)', async () => {
    const res = await request(app).get('/api/v1/properties?location=Yaba');
    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    const hasProp2 = res.body.data.some((p: any) => p.id === prop2.id);
    const hasArchived = res.body.data.some((p: any) => p.id === propArchived.id);
    if (!hasProp2) throw new Error('Expected Yaba property in results');
    if (hasArchived) throw new Error('SECURITY VIOLATION: ARCHIVED property returned in search');
  });

  await assert('Filter by propertyType (APARTMENT vs DUPLEX)', async () => {
    const res = await request(app).get('/api/v1/properties?propertyType=DUPLEX');
    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    const hasProp3 = res.body.data.some((p: any) => p.id === prop3.id);
    const hasProp1 = res.body.data.some((p: any) => p.id === prop1.id);
    if (!hasProp3) throw new Error('Expected DUPLEX property');
    if (hasProp1) throw new Error('Did not expect APARTMENT in DUPLEX filter');
  });

  await assert('Filter by price range (minPrice and maxPrice)', async () => {
    const res = await request(app).get('/api/v1/properties?minPrice=5000000&maxPrice=10000000');
    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    const hasProp1 = res.body.data.some((p: any) => p.id === prop1.id); // 6,000,000
    const hasProp2 = res.body.data.some((p: any) => p.id === prop2.id); // 2,500,000
    const hasProp3 = res.body.data.some((p: any) => p.id === prop3.id); // 18,000,000
    if (!hasProp1) throw new Error('Expected 6M property in 5M-10M range');
    if (hasProp2 || hasProp3) throw new Error('Out-of-range properties returned');
  });

  await assert('Filter by capacity (bedrooms and bathrooms)', async () => {
    const res = await request(app).get('/api/v1/properties?bedrooms=3&bathrooms=3');
    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    const hasProp1 = res.body.data.some((p: any) => p.id === prop1.id); // 3 bed, 3 bath
    const hasProp2 = res.body.data.some((p: any) => p.id === prop2.id); // 2 bed, 2 bath
    if (!hasProp1) throw new Error('Expected 3-bedroom property');
    if (hasProp2) throw new Error('2-bedroom property should not match bedrooms >= 3');
  });

  await assert('Filter by boolean features (isFurnished=true and isServiced=true)', async () => {
    const res = await request(app).get('/api/v1/properties?isFurnished=true&isServiced=true');
    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    const hasProp1 = res.body.data.some((p: any) => p.id === prop1.id); // Furnished + Serviced
    const hasProp2 = res.body.data.some((p: any) => p.id === prop2.id); // Furnished, Not Serviced
    const hasProp3 = res.body.data.some((p: any) => p.id === prop3.id); // Not Furnished, Serviced
    if (!hasProp1) throw new Error('Expected furnished & serviced property');
    if (hasProp2 || hasProp3) throw new Error('Filter did not exclude non-matching properties');
  });

  await assert('Filter by single amenity ID', async () => {
    const res = await request(app).get(`/api/v1/properties?amenities=${gymAmenity.id}`);
    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    const hasProp1 = res.body.data.some((p: any) => p.id === prop1.id);
    const hasProp2 = res.body.data.some((p: any) => p.id === prop2.id);
    const hasProp3 = res.body.data.some((p: any) => p.id === prop3.id);
    if (!hasProp1) throw new Error('Expected prop1 with gym');
    if (hasProp2 || hasProp3) throw new Error('Properties without gym should not be returned');
  });

  await assert('Filter by multiple amenity IDs (Gym AND Swimming Pool)', async () => {
    const res = await request(app).get(`/api/v1/properties?amenities=${gymAmenity.id},${poolAmenity.id}`);
    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    const hasProp1 = res.body.data.some((p: any) => p.id === prop1.id); // Has both
    const hasProp3 = res.body.data.some((p: any) => p.id === prop3.id); // Has only pool
    if (!hasProp1) throw new Error('Expected prop1 with both amenities');
    if (hasProp3) throw new Error('prop3 lacks gym and should be excluded');
  });

  console.log('\n--- 3. PROPERTY SORTING & PAGINATION (FR-06) ---');

  await assert('Sort by price ascending (lowest price first)', async () => {
    const res = await request(app).get('/api/v1/properties?sortBy=price&sortOrder=asc');
    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    const prices = res.body.data.map((p: any) => p.price);
    for (let i = 0; i < prices.length - 1; i++) {
      if (prices[i] > prices[i + 1]) throw new Error(`Prices not ascending: ${prices}`);
    }
  });

  await assert('Sort by price descending (highest price first)', async () => {
    const res = await request(app).get('/api/v1/properties?sortBy=price&sortOrder=desc');
    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    const prices = res.body.data.map((p: any) => p.price);
    for (let i = 0; i < prices.length - 1; i++) {
      if (prices[i] < prices[i + 1]) throw new Error(`Prices not descending: ${prices}`);
    }
  });

  await assert('Pagination metadata is correct and stable', async () => {
    const res = await request(app).get('/api/v1/properties?page=1&limit=2');
    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    if (res.body.data.length > 2) throw new Error(`Expected at most 2 items, got ${res.body.data.length}`);
    const meta = res.body.meta;
    if (meta.page !== 1 || meta.limit !== 2) throw new Error(`Meta mismatch: ${JSON.stringify(meta)}`);
    if (typeof meta.total !== 'number' || typeof meta.totalPages !== 'number') {
      throw new Error('Meta missing total / totalPages');
    }
  });

  console.log('\n--- 4. PROPERTY DETAILS & DUAL-TIER PRIVACY (FR-07) ---');

  await assert('Guest retrieves property details: public fields present, exact address stripped', async () => {
    const res = await request(app).get(`/api/v1/properties/${prop1.id}`);
    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    const d = res.body.data;
    if (d.id !== prop1.id) throw new Error('ID mismatch');
    if (!d.title || !d.description || !d.displayAddress) throw new Error('Missing public fields');
    if ('exactAddress' in d) throw new Error('SECURITY VIOLATION: exactAddress exposed to guest');
    if ('exactLatitude' in d) throw new Error('SECURITY VIOLATION: exactLatitude exposed to guest');
    if ('exactLongitude' in d) throw new Error('SECURITY VIOLATION: exactLongitude exposed to guest');
  });

  await assert('Tenant WITHOUT accepted viewing sees public details only, isFavourited=false initially', async () => {
    const res = await request(app)
      .get(`/api/v1/properties/${prop1.id}`)
      .set('Authorization', `Bearer ${tenantAToken}`);
    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    const d = res.body.data;
    if ('exactAddress' in d) throw new Error('SECURITY VIOLATION: exactAddress exposed without accepted viewing');
    if (d.isFavourited !== false) throw new Error(`Expected isFavourited=false, got ${d.isFavourited}`);
  });

  await assert('Tenant WITH accepted viewing can view exactAddress & exact coordinates', async () => {
    const vr = await prisma.viewingRequest.create({
      data: {
        propertyId: prop1.id,
        tenantId: tenantA.id,
        requestedAt: new Date(Date.now() + 86400000),
        status: 'ACCEPTED',
      },
    });
    createdViewingIds.push(vr.id);

    const res = await request(app)
      .get(`/api/v1/properties/${prop1.id}`)
      .set('Authorization', `Bearer ${tenantAToken}`);
    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    const d = res.body.data;
    if (!d.exactAddress) throw new Error('Expected exactAddress for tenant with accepted viewing');
    if (d.exactLatitude == null || d.exactLongitude == null) {
      throw new Error('Expected exact coordinates for tenant with accepted viewing');
    }
  });

  await assert('Retrieving non-published listing returns 404 for unauthenticated / unauthorized users', async () => {
    const guestRes = await request(app).get(`/api/v1/properties/${propDraft.id}`);
    if (guestRes.status !== 404) throw new Error(`Expected 404, got ${guestRes.status}`);

    const tenantRes = await request(app)
      .get(`/api/v1/properties/${propDraft.id}`)
      .set('Authorization', `Bearer ${tenantAToken}`);
    if (tenantRes.status !== 404) throw new Error(`Expected 404, got ${tenantRes.status}`);
  });

  await assert('Retrieving soft-deleted ARCHIVED listing returns 404 for non-admins', async () => {
    const res = await request(app)
      .get(`/api/v1/properties/${propArchived.id}`)
      .set('Authorization', `Bearer ${tenantAToken}`);
    if (res.status !== 404) throw new Error(`Expected 404 for archived property, got ${res.status}`);
  });

  console.log('\n--- 5. FAVOURITES WORKFLOW & RBAC ENFORCEMENT (FR-08) ---');

  await assert('Tenant adds published property to favourites (201 Created)', async () => {
    const res = await request(app)
      .post('/api/v1/favourites')
      .set('Authorization', `Bearer ${tenantAToken}`)
      .send({ propertyId: prop1.id });

    if (res.status !== 201) throw new Error(`Expected 201 Created, got ${res.status}: ${JSON.stringify(res.body)}`);
    if (!res.body.success) throw new Error('Expected success: true');
    if (res.body.data.propertyId !== prop1.id) throw new Error('Property ID mismatch');
    if (res.body.data.userId !== tenantA.id) throw new Error('User ID mismatch');
    if (!res.body.data.property || res.body.data.property.title !== prop1.title) {
      throw new Error('Expected serialized property in favourite response');
    }
  });

  await assert('Property details now reports isFavourited=true for Tenant A', async () => {
    const res = await request(app)
      .get(`/api/v1/properties/${prop1.id}`)
      .set('Authorization', `Bearer ${tenantAToken}`);
    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    if (res.body.data.isFavourited !== true) {
      throw new Error(`Expected isFavourited=true, got ${res.body.data.isFavourited}`);
    }
  });

  await assert('Duplicate favourite returns 409 Conflict', async () => {
    const res = await request(app)
      .post('/api/v1/favourites')
      .set('Authorization', `Bearer ${tenantAToken}`)
      .send({ propertyId: prop1.id });

    if (res.status !== 409) throw new Error(`Expected 409 Conflict, got ${res.status}: ${JSON.stringify(res.body)}`);
    if (res.body.error?.code !== 'CONFLICT') throw new Error('Expected error code CONFLICT');
  });

  await assert('Adding non-existent property returns 404 Not Found', async () => {
    const fakeId = '00000000-0000-0000-0000-000000000000';
    const res = await request(app)
      .post('/api/v1/favourites')
      .set('Authorization', `Bearer ${tenantAToken}`)
      .send({ propertyId: fakeId });

    if (res.status !== 404) throw new Error(`Expected 404, got ${res.status}`);
  });

  await assert('Adding unpublished DRAFT property returns 400 Bad Request', async () => {
    const res = await request(app)
      .post('/api/v1/favourites')
      .set('Authorization', `Bearer ${tenantAToken}`)
      .send({ propertyId: propDraft.id });

    if (res.status !== 400) throw new Error(`Expected 400 Bad Request, got ${res.status}`);
  });

  await assert('Adding soft-deleted ARCHIVED property returns 404 Not Found', async () => {
    const res = await request(app)
      .post('/api/v1/favourites')
      .set('Authorization', `Bearer ${tenantAToken}`)
      .send({ propertyId: propArchived.id });

    if (res.status !== 404) throw new Error(`Expected 404, got ${res.status}`);
  });

  await assert('Landlord role is forbidden from adding favourites (403 Forbidden)', async () => {
    const res = await request(app)
      .post('/api/v1/favourites')
      .set('Authorization', `Bearer ${landlordToken}`)
      .send({ propertyId: prop1.id });

    if (res.status !== 403) throw new Error(`Expected 403 Forbidden for Landlord, got ${res.status}`);
  });

  await assert('Agent role is forbidden from adding favourites (403 Forbidden)', async () => {
    const res = await request(app)
      .post('/api/v1/favourites')
      .set('Authorization', `Bearer ${agentToken}`)
      .send({ propertyId: prop1.id });

    if (res.status !== 403) throw new Error(`Expected 403 Forbidden for Agent, got ${res.status}`);
  });

  await assert('Admin role is forbidden from adding favourites (403 Forbidden)', async () => {
    const res = await request(app)
      .post('/api/v1/favourites')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ propertyId: prop1.id });

    if (res.status !== 403) throw new Error(`Expected 403 Forbidden for Admin, got ${res.status}`);
  });

  await assert('Unauthenticated user cannot access favourites endpoints (401 Unauthorized)', async () => {
    const res = await request(app).get('/api/v1/favourites');
    if (res.status !== 401) throw new Error(`Expected 401, got ${res.status}`);
  });

  await assert('Tenant A adds a second property to favourites (prop2)', async () => {
    const res = await request(app)
      .post('/api/v1/favourites')
      .set('Authorization', `Bearer ${tenantAToken}`)
      .send({ propertyId: prop2.id });

    if (res.status !== 201) throw new Error(`Expected 201, got ${res.status}`);
  });

  await assert('Tenant A lists all saved favourites (200 OK with pagination)', async () => {
    const res = await request(app)
      .get('/api/v1/favourites')
      .set('Authorization', `Bearer ${tenantAToken}`);

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    if (!Array.isArray(res.body.data)) throw new Error('Expected data array');
    if (res.body.data.length !== 2) throw new Error(`Expected 2 favourites, got ${res.body.data.length}`);
    if (res.body.meta.total !== 2) throw new Error(`Expected meta.total = 2, got ${res.body.meta.total}`);

    // Verify properties are properly serialized
    const fav1 = res.body.data.find((f: any) => f.propertyId === prop1.id);
    if (!fav1 || !fav1.property || fav1.property.title !== prop1.title) {
      throw new Error('Serialized property details missing or incorrect');
    }
  });

  await assert('Multi-tenant data isolation: Tenant B sees 0 favourites (cannot view Tenant A\'s favourites)', async () => {
    const res = await request(app)
      .get('/api/v1/favourites')
      .set('Authorization', `Bearer ${tenantBToken}`);

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    if (res.body.data.length !== 0) throw new Error(`Expected 0 favourites for Tenant B, got ${res.body.data.length}`);
    if (res.body.meta.total !== 0) throw new Error(`Expected total 0, got ${res.body.meta.total}`);
  });

  await assert('Tenant A removes property from favourites (200 OK)', async () => {
    const res = await request(app)
      .delete(`/api/v1/favourites/${prop1.id}`)
      .set('Authorization', `Bearer ${tenantAToken}`);

    if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
    if (!res.body.success) throw new Error('Expected success: true');

    // Verify count decreased to 1
    const listRes = await request(app)
      .get('/api/v1/favourites')
      .set('Authorization', `Bearer ${tenantAToken}`);
    if (listRes.body.data.length !== 1) throw new Error(`Expected 1 favourite, got ${listRes.body.data.length}`);
    if (listRes.body.data[0].propertyId !== prop2.id) throw new Error('Remaining favourite is not prop2');
  });

  await assert('Removing already removed / non-existent favourite returns 404 Not Found', async () => {
    const res = await request(app)
      .delete(`/api/v1/favourites/${prop1.id}`)
      .set('Authorization', `Bearer ${tenantAToken}`);

    if (res.status !== 404) throw new Error(`Expected 404, got ${res.status}`);
  });

  await assert('Tenant B cannot delete Tenant A\'s favourite (404 Not Found isolation)', async () => {
    const res = await request(app)
      .delete(`/api/v1/favourites/${prop2.id}`)
      .set('Authorization', `Bearer ${tenantBToken}`);

    if (res.status !== 404) throw new Error(`Expected 404 for unauthorized deletion, got ${res.status}`);
  });

  console.log('\n--- 6. TEARDOWN & CLEANUP ---');

  // Clean viewing requests
  if (createdViewingIds.length > 0) {
    await prisma.viewingRequest.deleteMany({ where: { id: { in: createdViewingIds } } });
  }

  // Clean favourites
  await prisma.favourite.deleteMany({
    where: { userId: { in: createdUserIds } },
  });

  // Clean properties
  if (createdPropertyIds.length > 0) {
    await prisma.propertyAmenity.deleteMany({ where: { propertyId: { in: createdPropertyIds } } });
    await prisma.propertyImage.deleteMany({ where: { propertyId: { in: createdPropertyIds } } });
    await prisma.property.deleteMany({ where: { id: { in: createdPropertyIds } } });
  }

  // Clean amenities
  if (createdAmenityIds.length > 0) {
    await prisma.amenity.deleteMany({ where: { id: { in: createdAmenityIds } } });
  }

  // Clean users
  if (createdUserIds.length > 0) {
    await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
  }

  await disconnectDatabase();

  console.log('\n================================================================');
  console.log(`   DISCOVERY TEST RESULTS: ${passed} PASSED, ${failed} FAILED (TOTAL: ${passed + failed})`);
  console.log('================================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runDiscoveryTests().catch((error) => {
  console.error('Fatal discovery test execution error:', error);
  process.exit(1);
});
