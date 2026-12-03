require('./setup');
import request from 'supertest';
import { app } from '../../backend/src/app';
import { prisma, connectDatabase, disconnectDatabase } from '../../backend/src/lib/prisma';
import { generateAccessToken } from '../../backend/src/utils/token';

export async function runSlice4RealBackendVerification(): Promise<{
  name: string;
  passed: boolean;
  error?: string;
}> {
  const createdUserIds: string[] = [];
  const createdPropertyIds: string[] = [];
  const createdFavouriteIds: string[] = [];
  const createdNotificationIds: string[] = [];

  try {
    console.log('\n--- STARTING REAL BACKEND INTEGRATION VERIFICATION (IN-PROCESS REAL EXPRESS APP) ---');
    await connectDatabase();

    // Setup Real Database Fixtures in test.db
    const timestamp = Date.now();

    // Landlord
    const landlord = await prisma.user.create({
      data: {
        email: `landlord_slice4_${timestamp}@test.example.com`,
        passwordHash: 'argon2id_dummy_hash_for_testing',
        name: 'Chief Bob Landlord',
        phone: '+2348022223333',
        role: 'LANDLORD',
      },
    });
    createdUserIds.push(landlord.id);

    // Tenant Alice
    const tenantAlice = await prisma.user.create({
      data: {
        email: `tenant_slice4_${timestamp}@test.example.com`,
        passwordHash: 'argon2id_dummy_hash_for_testing',
        name: 'Alice Tenant',
        phone: '+2348011112222',
        role: 'TENANT',
      },
    });
    createdUserIds.push(tenantAlice.id);

    const tenantToken = generateAccessToken({
      sub: tenantAlice.id,
      email: tenantAlice.email,
      role: tenantAlice.role,
    });

    const landlordToken = generateAccessToken({
      sub: landlord.id,
      email: landlord.email,
      role: landlord.role,
    });

    // Published Property
    const property = await prisma.property.create({
      data: {
        ownerId: landlord.id,
        title: 'Slice 4 Verified Waterfront Apartment',
        description: 'Exquisite waterfront luxury apartment in Lekki Phase 1.',
        propertyType: 'APARTMENT',
        rentalPeriod: 'YEARLY',
        price: 3800000,
        displayAddress: 'Lekki Phase 1, Lagos',
        exactAddress: 'Plot 42 Admiralty Way, Lekki Phase 1, Lagos',
        neighborhood: 'Lekki Phase 1',
        city: 'Lagos',
        state: 'Lagos State',
        exactLatitude: 6.4422,
        exactLongitude: 3.4811,
        approxLatitude: 6.442,
        approxLongitude: 3.481,
        bedrooms: 2,
        bathrooms: 2,
        toilets: 3,
        status: 'PUBLISHED',
      },
    });
    createdPropertyIds.push(property.id);

    // =========================================================================
    // Point 1: Authenticated tenant can fetch favourites (GET /api/v1/favourites)
    // =========================================================================
    const initialListRes = await request(app)
      .get('/api/v1/favourites?page=1&limit=10')
      .set('Authorization', `Bearer ${tenantToken}`);

    if (initialListRes.status !== 200 || !initialListRes.body.success) {
      throw new Error(`Point 1 Failed: Could not fetch favourites: ${JSON.stringify(initialListRes.body)}`);
    }
    if (!Array.isArray(initialListRes.body.data)) {
      throw new Error('Point 1 Failed: Expected array of favourites from backend');
    }
    console.log('  ✓ Point 1: Authenticated tenant fetched favourites successfully (HTTP 200)');

    // =========================================================================
    // Point 2: Tenant can add a real property to favourites (POST /api/v1/favourites)
    // =========================================================================
    const addRes = await request(app)
      .post('/api/v1/favourites')
      .set('Authorization', `Bearer ${tenantToken}`)
      .send({ propertyId: property.id });

    if (addRes.status !== 201 || !addRes.body.success || addRes.body.data.propertyId !== property.id) {
      throw new Error(`Point 2 Failed: Add favourite failed: ${JSON.stringify(addRes.body)}`);
    }
    createdFavouriteIds.push(addRes.body.data.id);
    console.log('  ✓ Point 2: Tenant added real property to favourites (HTTP 201)');

    // =========================================================================
    // Point 4: Duplicate favourite is handled correctly (HTTP 409 Conflict)
    // =========================================================================
    const duplicateRes = await request(app)
      .post('/api/v1/favourites')
      .set('Authorization', `Bearer ${tenantToken}`)
      .send({ propertyId: property.id });

    if (duplicateRes.status !== 409 || duplicateRes.body.error?.code !== 'CONFLICT') {
      throw new Error(
        `Point 4 Failed: Expected 409 CONFLICT, got ${duplicateRes.status} ${JSON.stringify(duplicateRes.body)}`
      );
    }
    console.log('  ✓ Point 4: Duplicate favourite correctly rejected with HTTP 409 Conflict');

    // =========================================================================
    // Point 5: Saved screen reflects the backend state
    // =========================================================================
    const listAfterAdd = await request(app)
      .get('/api/v1/favourites?page=1&limit=10')
      .set('Authorization', `Bearer ${tenantToken}`);

    if (listAfterAdd.status !== 200 || !listAfterAdd.body.data) {
      throw new Error('Point 5 Failed: Could not fetch favourites after add');
    }
    const foundAdded = listAfterAdd.body.data.find(
      (f: { propertyId: string }) => f.propertyId === property.id
    );
    if (!foundAdded) {
      throw new Error('Point 5 Failed: Added property not reflected in favourites list');
    }
    console.log('  ✓ Point 5: Saved listings screen reflects real backend state');

    // =========================================================================
    // Point 3: Tenant can remove it (DELETE /api/v1/favourites/:propertyId)
    // =========================================================================
    const removeRes = await request(app)
      .delete(`/api/v1/favourites/${property.id}`)
      .set('Authorization', `Bearer ${tenantToken}`);

    if (removeRes.status !== 200 || !removeRes.body.success) {
      throw new Error(`Point 3 Failed: Remove favourite failed: ${JSON.stringify(removeRes.body)}`);
    }
    const listAfterRemove = await request(app)
      .get('/api/v1/favourites?page=1&limit=10')
      .set('Authorization', `Bearer ${tenantToken}`);

    const foundRemoved = listAfterRemove.body.data?.find(
      (f: { propertyId: string }) => f.propertyId === property.id
    );
    if (foundRemoved) {
      throw new Error('Point 3 Failed: Removed property is still present in favourites list');
    }
    console.log('  ✓ Point 3: Tenant removed property from favourites (HTTP 200)');

    // =========================================================================
    // Point 6: Tenant can retrieve permitted contact information (GET /properties/:id/contact)
    // =========================================================================
    const contactInfoRes = await request(app)
      .get(`/api/v1/properties/${property.id}/contact`)
      .set('Authorization', `Bearer ${tenantToken}`);

    if (contactInfoRes.status !== 200 || !contactInfoRes.body.success || !contactInfoRes.body.data) {
      throw new Error(`Point 6 Failed: Could not get contact info: ${JSON.stringify(contactInfoRes.body)}`);
    }
    if (contactInfoRes.body.data.host.name !== 'Chief Bob Landlord') {
      throw new Error(`Point 6 Failed: Host name mismatch: ${contactInfoRes.body.data.host.name}`);
    }
    if (!contactInfoRes.body.data.contactChannels.inAppActionAvailable) {
      throw new Error('Point 6 Failed: In-app contact action not available');
    }
    console.log('  ✓ Point 6: Tenant retrieved permitted host contact info (HTTP 200)');

    // =========================================================================
    // Point 7: Tenant can submit a real inquiry (POST /properties/:id/contact)
    // =========================================================================
    const contactSubmitRes = await request(app)
      .post(`/api/v1/properties/${property.id}/contact`)
      .set('Authorization', `Bearer ${tenantToken}`)
      .send({
        message: 'Hello Chief Bob, I am interested in inspecting this apartment this Saturday.',
        phone: '+2348011112222',
      });

    if (contactSubmitRes.status !== 200 || !contactSubmitRes.body.success) {
      throw new Error(`Point 7 Failed: Contact submission failed: ${JSON.stringify(contactSubmitRes.body)}`);
    }

    // Verify Notification was generated in real database for landlord
    const notifications = await prisma.notification.findMany({
      where: { userId: landlord.id },
    });
    if (notifications.length === 0) {
      throw new Error('Point 7 Failed: No notification created in database for host');
    }
    notifications.forEach((n) => createdNotificationIds.push(n.id));
    console.log('  ✓ Point 7: Real inquiry submitted and verified in database notification queue');

    // =========================================================================
    // Point 8: Unauthorized access is rejected
    // =========================================================================
    // 8a. No auth token -> 401
    const unauthRes = await request(app).get('/api/v1/favourites');
    if (unauthRes.status !== 401) {
      throw new Error(`Point 8a Failed: Expected 401 without auth token, got ${unauthRes.status}`);
    }

    // 8b. Landlord role on tenant favourites endpoint -> 403 Forbidden
    const forbiddenRes = await request(app)
      .get('/api/v1/favourites')
      .set('Authorization', `Bearer ${landlordToken}`);
    if (forbiddenRes.status !== 403) {
      throw new Error(`Point 8b Failed: Expected 403 Forbidden for landlord, got ${forbiddenRes.status}`);
    }
    console.log('  ✓ Point 8: Unauthorized (401) and forbidden role (403) access safely rejected');

    // =========================================================================
    // Point 9: Privacy restrictions remain enforced
    // =========================================================================
    const contactData = contactInfoRes.body.data;
    if ('exactAddress' in contactData) {
      throw new Error('Point 9 Failed (PRIVACY LEAK): exactAddress exposed in contact response');
    }
    if ('exactLatitude' in contactData || 'exactLongitude' in contactData || 'latitude' in contactData || 'longitude' in contactData) {
      throw new Error('Point 9 Failed (PRIVACY LEAK): exact coordinates exposed in contact response');
    }
    if (contactData.displayAddress !== 'Lekki Phase 1, Lagos') {
      throw new Error(`Point 9 Failed: displayAddress mismatch: ${contactData.displayAddress}`);
    }
    console.log('  ✓ Point 9: Dual-tier address privacy strictly enforced on live responses');

    return {
      name: 'Slice 4 Real Backend Integration (All 9 Mandatory Points)',
      passed: true,
    };
  } catch (err) {
    return {
      name: 'Slice 4 Real Backend Integration (All 9 Mandatory Points)',
      passed: false,
      error: (err as Error).message,
    };
  } finally {
    // Teardown database fixtures in test.db
    try {
      if (createdNotificationIds.length > 0) {
        await prisma.notification.deleteMany({
          where: { id: { in: createdNotificationIds } },
        });
      }
      if (createdFavouriteIds.length > 0) {
        await prisma.favourite.deleteMany({
          where: { id: { in: createdFavouriteIds } },
        });
      }
      if (createdPropertyIds.length > 0) {
        await prisma.property.deleteMany({
          where: { id: { in: createdPropertyIds } },
        });
      }
      if (createdUserIds.length > 0) {
        await prisma.user.deleteMany({
          where: { id: { in: createdUserIds } },
        });
      }
    } catch {
      // Ignore cleanup error
    }

    await disconnectDatabase();
    console.log('--- REAL BACKEND INTEGRATION COMPLETE & CLEANED UP ---\n');
  }
}

// Standalone execution runner
if (require.main === module) {
  runSlice4RealBackendVerification()
    .then((result) => {
      if (result.passed) {
        console.log(`\n🎉 [PASS] ${result.name}\n`);
        process.exit(0);
      } else {
        console.error(`\n❌ [FAIL] ${result.name}: ${result.error}\n`);
        process.exit(1);
      }
    })
    .catch((err) => {
      console.error('Fatal execution error:', err);
      process.exit(1);
    });
}
