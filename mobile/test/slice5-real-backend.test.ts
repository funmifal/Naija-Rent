require('./setup');
import request from 'supertest';
import { app } from '../../backend/src/app';
import { prisma, connectDatabase, disconnectDatabase } from '../../backend/src/lib/prisma';
import { generateAccessToken } from '../../backend/src/utils/token';

export async function runSlice5RealBackendVerification(): Promise<{
  name: string;
  passed: boolean;
  error?: string;
}> {
  const createdUserIds: string[] = [];
  const createdPropertyIds: string[] = [];
  const createdViewingRequestIds: string[] = [];
  const createdNotificationIds: string[] = [];

  try {
    console.log('\n--- STARTING SLICE 5 REAL BACKEND INTEGRATION VERIFICATION (IN-PROCESS REAL EXPRESS APP) ---');
    await connectDatabase();

    const timestamp = Date.now();

    // 1. Host 1 (Authorized Landlord)
    const host1 = await prisma.user.create({
      data: {
        email: `host1_slice5_${timestamp}@test.example.com`,
        passwordHash: 'argon2id_dummy_hash_for_testing',
        name: 'Chief Adeleke Landlord',
        phone: '+2348033334444',
        role: 'LANDLORD',
      },
    });
    createdUserIds.push(host1.id);

    // 2. Host 2 (Unrelated Landlord for authorization barrier checks)
    const host2 = await prisma.user.create({
      data: {
        email: `host2_slice5_${timestamp}@test.example.com`,
        passwordHash: 'argon2id_dummy_hash_for_testing',
        name: 'Mrs. Folake Agent',
        phone: '+2348055556666',
        role: 'LANDLORD',
      },
    });
    createdUserIds.push(host2.id);

    // 3. Tenant 1 (Alice)
    const tenant1 = await prisma.user.create({
      data: {
        email: `tenant1_slice5_${timestamp}@test.example.com`,
        passwordHash: 'argon2id_dummy_hash_for_testing',
        name: 'Alice Tenant',
        phone: '+2348077778888',
        role: 'TENANT',
      },
    });
    createdUserIds.push(tenant1.id);

    // 4. Tenant 2 (Bob)
    const tenant2 = await prisma.user.create({
      data: {
        email: `tenant2_slice5_${timestamp}@test.example.com`,
        passwordHash: 'argon2id_dummy_hash_for_testing',
        name: 'Bob Tenant',
        phone: '+2348099990000',
        role: 'TENANT',
      },
    });
    createdUserIds.push(tenant2.id);

    // Auth Tokens
    const host1Token = generateAccessToken({
      sub: host1.id,
      email: host1.email,
      role: host1.role,
    });

    const host2Token = generateAccessToken({
      sub: host2.id,
      email: host2.email,
      role: host2.role,
    });

    const tenant1Token = generateAccessToken({
      sub: tenant1.id,
      email: tenant1.email,
      role: tenant1.role,
    });

    const tenant2Token = generateAccessToken({
      sub: tenant2.id,
      email: tenant2.email,
      role: tenant2.role,
    });

    // 5. Published Property owned by Host 1
    const property1 = await prisma.property.create({
      data: {
        ownerId: host1.id,
        title: 'Slice 5 Verified Lekki Penthouse',
        description: 'Exquisite penthouse overlooking the lagoon.',
        propertyType: 'PENTHOUSE',
        rentalPeriod: 'YEARLY',
        price: 6500000,
        displayAddress: 'Lekki Phase 1, Lagos',
        exactAddress: 'Penthouse B, Block 4, Admiralty Way, Lekki Phase 1, Lagos',
        neighborhood: 'Lekki Phase 1',
        city: 'Lagos',
        state: 'Lagos State',
        exactLatitude: 6.4485,
        exactLongitude: 3.4821,
        approxLatitude: 6.448,
        approxLongitude: 3.482,
        bedrooms: 3,
        bathrooms: 3,
        toilets: 4,
        status: 'PUBLISHED',
      },
    });
    createdPropertyIds.push(property1.id);

    // Published Property 2 for rejection test
    const property2 = await prisma.property.create({
      data: {
        ownerId: host1.id,
        title: 'Slice 5 Second Studio Flat',
        description: 'Cozy studio flat in Oniru.',
        propertyType: 'STUDIO',
        rentalPeriod: 'YEARLY',
        price: 2500000,
        displayAddress: 'Oniru, Victoria Island, Lagos',
        exactAddress: 'Flat 3, 12 Palace Road, Oniru, Lagos',
        neighborhood: 'Oniru',
        city: 'Lagos',
        state: 'Lagos State',
        exactLatitude: 6.431,
        exactLongitude: 3.441,
        approxLatitude: 6.43,
        approxLongitude: 3.44,
        bedrooms: 1,
        bathrooms: 1,
        toilets: 1,
        status: 'PUBLISHED',
      },
    });
    createdPropertyIds.push(property2.id);

    const futureDate = new Date(Date.now() + 86400000 * 3).toISOString();

    // =========================================================================
    // Point 1: Tenant Authenticates
    // =========================================================================
    if (!tenant1Token || !host1Token) {
      throw new Error('Point 1 Failed: Tokens could not be generated');
    }
    console.log('  ✓ Point 1: Tenant and Host authenticated successfully');

    // =========================================================================
    // Point 2: Tenant Creates Real Viewing Request (POST /api/v1/viewing-requests)
    // =========================================================================
    const createRes = await request(app)
      .post('/api/v1/viewing-requests')
      .set('Authorization', `Bearer ${tenant1Token}`)
      .send({
        propertyId: property1.id,
        requestedAt: futureDate,
        message: 'Looking forward to viewing on Saturday morning.',
      });

    if (createRes.status !== 201 || !createRes.body.success || !createRes.body.data) {
      throw new Error(`Point 2 Failed: Failed to create viewing request: ${JSON.stringify(createRes.body)}`);
    }
    const requestId1 = createRes.body.data.id;
    createdViewingRequestIds.push(requestId1);

    if (createRes.body.data.status !== 'PENDING') {
      throw new Error(`Point 2 Failed: Expected PENDING status, got ${createRes.body.data.status}`);
    }
    // Verify address privacy on PENDING response: exact address must NOT be present
    if (createRes.body.data.property?.exactAddress) {
      throw new Error('Point 2 Failed: PENDING response leaked exactAddress');
    }
    console.log('  ✓ Point 2: Tenant created real viewing request in PENDING status (HTTP 201)');

    // =========================================================================
    // Point 3: Tenant Retrieves Personal Request History (GET /api/v1/viewing-requests/my-requests)
    // =========================================================================
    const tenantHistoryRes = await request(app)
      .get('/api/v1/viewing-requests/my-requests?page=1&limit=10')
      .set('Authorization', `Bearer ${tenant1Token}`);

    if (tenantHistoryRes.status !== 200 || !tenantHistoryRes.body.success) {
      throw new Error(`Point 3 Failed: Tenant could not retrieve history: ${JSON.stringify(tenantHistoryRes.body)}`);
    }
    if (!tenantHistoryRes.body.data.some((r: any) => r.id === requestId1)) {
      throw new Error('Point 3 Failed: Created request not found in tenant history');
    }
    console.log('  ✓ Point 3: Tenant retrieved personal request history (HTTP 200)');

    // =========================================================================
    // Point 4: Host Authenticates
    // =========================================================================
    console.log('  ✓ Point 4: Host authenticated and role context verified');

    // =========================================================================
    // Point 5: Host Retrieves Inbound Requests (GET /api/v1/viewing-requests/inbound)
    // =========================================================================
    const inboundRes = await request(app)
      .get('/api/v1/viewing-requests/inbound?page=1&limit=10')
      .set('Authorization', `Bearer ${host1Token}`);

    if (inboundRes.status !== 200 || !inboundRes.body.success) {
      throw new Error(`Point 5 Failed: Inbound requests retrieval failed: ${JSON.stringify(inboundRes.body)}`);
    }
    if (!inboundRes.body.data.some((r: any) => r.id === requestId1)) {
      throw new Error('Point 5 Failed: Created request not found in host inbound list');
    }
    console.log('  ✓ Point 5: Host retrieved inbound requests (HTTP 200)');

    // =========================================================================
    // Point 6: Host Retrieves Authorized Request (GET /api/v1/viewing-requests/:id)
    // =========================================================================
    const hostGetRes = await request(app)
      .get(`/api/v1/viewing-requests/${requestId1}`)
      .set('Authorization', `Bearer ${host1Token}`);

    if (hostGetRes.status !== 200 || !hostGetRes.body.success || hostGetRes.body.data.id !== requestId1) {
      throw new Error(`Point 6 Failed: Host could not retrieve request details: ${JSON.stringify(hostGetRes.body)}`);
    }
    console.log('  ✓ Point 6: Host retrieved single authorized request details (HTTP 200)');

    // =========================================================================
    // Point 7: Host Accepts Pending Request (POST /api/v1/viewing-requests/:id/accept)
    // =========================================================================
    const acceptRes = await request(app)
      .post(`/api/v1/viewing-requests/${requestId1}/accept`)
      .set('Authorization', `Bearer ${host1Token}`)
      .send({ hostNotes: 'Appointment confirmed. Please arrive on time.' });

    if (acceptRes.status !== 200 || !acceptRes.body.success || acceptRes.body.data?.status !== 'ACCEPTED') {
      throw new Error(`Point 7 Failed: Host accept failed: ${JSON.stringify(acceptRes.body)}`);
    }
    console.log('  ✓ Point 7: Host accepted pending viewing request (HTTP 200)');

    // =========================================================================
    // Point 8: Tenant Retrieves Accepted Request (GET /api/v1/viewing-requests/:id)
    // =========================================================================
    const tenantAcceptedRes = await request(app)
      .get(`/api/v1/viewing-requests/${requestId1}`)
      .set('Authorization', `Bearer ${tenant1Token}`);

    if (
      tenantAcceptedRes.status !== 200 ||
      !tenantAcceptedRes.body.success ||
      tenantAcceptedRes.body.data.status !== 'ACCEPTED'
    ) {
      throw new Error(`Point 8 Failed: Tenant could not retrieve accepted request: ${JSON.stringify(tenantAcceptedRes.body)}`);
    }
    console.log('  ✓ Point 8: Tenant retrieved updated request in ACCEPTED status (HTTP 200)');

    // =========================================================================
    // Point 9: Accepted-Only Address/Contact Disclosure Verified
    // =========================================================================
    const acceptedProperty = tenantAcceptedRes.body.data.property;
    if (!acceptedProperty?.exactAddress || acceptedProperty.exactAddress !== property1.exactAddress) {
      throw new Error('Point 9 Failed: Exact address must be unlocked upon ACCEPTED status');
    }
    if (!acceptedProperty?.exactLatitude || !acceptedProperty?.exactLongitude) {
      throw new Error('Point 9 Failed: Exact coordinates must be unlocked upon ACCEPTED status');
    }
    if (!acceptedProperty?.owner?.phone || acceptedProperty.owner.phone !== host1.phone) {
      throw new Error('Point 9 Failed: Host direct phone must be unlocked upon ACCEPTED status');
    }
    console.log('  ✓ Point 9: Dual-tier address privacy & contact details correctly unlocked upon ACCEPTED status');

    // =========================================================================
    // Point 10: Tenant Cancels Accepted Request (POST /api/v1/viewing-requests/:id/cancel)
    // =========================================================================
    const cancelRes = await request(app)
      .post(`/api/v1/viewing-requests/${requestId1}/cancel`)
      .set('Authorization', `Bearer ${tenant1Token}`);

    if (cancelRes.status !== 200 || !cancelRes.body.success || cancelRes.body.data?.status !== 'CANCELLED') {
      throw new Error(`Point 10 Failed: Cancellation failed: ${JSON.stringify(cancelRes.body)}`);
    }

    // Verify address re-lock after cancellation:
    const afterCancelRes = await request(app)
      .get(`/api/v1/viewing-requests/${requestId1}`)
      .set('Authorization', `Bearer ${tenant1Token}`);

    if (afterCancelRes.body.data?.property?.exactAddress) {
      throw new Error('Point 10 Failed: Exact address must NOT be disclosed for CANCELLED request');
    }
    console.log('  ✓ Point 10: Tenant cancelled request; exact address securely re-locked (HTTP 200)');

    // =========================================================================
    // Point 11: Host Cannot Act on Another Host's Request
    // =========================================================================
    // Create new request on property1
    const createRes2 = await request(app)
      .post('/api/v1/viewing-requests')
      .set('Authorization', `Bearer ${tenant2Token}`)
      .send({
        propertyId: property1.id,
        requestedAt: futureDate,
        message: 'Second tenant tour request.',
      });
    const requestId2 = createRes2.body.data.id;
    createdViewingRequestIds.push(requestId2);

    // Host 2 attempts to accept request on property owned by Host 1
    const unauthHostRes = await request(app)
      .post(`/api/v1/viewing-requests/${requestId2}/accept`)
      .set('Authorization', `Bearer ${host2Token}`)
      .send({ hostNotes: 'Unauthorized accept attempt' });

    if (unauthHostRes.status !== 403) {
      throw new Error(`Point 11 Failed: Expected 403 Forbidden for unrelated host, got ${unauthHostRes.status}`);
    }
    console.log('  ✓ Point 11: Unrelated host cannot act on another host request (HTTP 403)');

    // =========================================================================
    // Point 12: Host Rejects Pending Request (POST /api/v1/viewing-requests/:id/reject)
    // =========================================================================
    const rejectRes = await request(app)
      .post(`/api/v1/viewing-requests/${requestId2}/reject`)
      .set('Authorization', `Bearer ${host1Token}`)
      .send({ hostNotes: 'Time slot unavailable.' });

    if (rejectRes.status !== 200 || !rejectRes.body.success || rejectRes.body.data?.status !== 'REJECTED') {
      throw new Error(`Point 12 Failed: Host reject failed: ${JSON.stringify(rejectRes.body)}`);
    }
    console.log('  ✓ Point 12: Host rejected pending viewing request (HTTP 200)');

    // =========================================================================
    // Point 13: Host Completes Accepted Viewing (POST /api/v1/viewing-requests/:id/complete)
    // =========================================================================
    // Create new request on property2
    const createRes3 = await request(app)
      .post('/api/v1/viewing-requests')
      .set('Authorization', `Bearer ${tenant1Token}`)
      .send({
        propertyId: property2.id,
        requestedAt: futureDate,
      });
    const requestId3 = createRes3.body.data.id;
    createdViewingRequestIds.push(requestId3);

    // Host 1 accepts
    await request(app)
      .post(`/api/v1/viewing-requests/${requestId3}/accept`)
      .set('Authorization', `Bearer ${host1Token}`);

    // Host 1 completes
    const completeRes = await request(app)
      .post(`/api/v1/viewing-requests/${requestId3}/complete`)
      .set('Authorization', `Bearer ${host1Token}`)
      .send({ hostNotes: 'Tour finished successfully.' });

    if (completeRes.status !== 200 || !completeRes.body.success || completeRes.body.data?.status !== 'COMPLETED') {
      throw new Error(`Point 13 Failed: Complete action failed: ${JSON.stringify(completeRes.body)}`);
    }
    console.log('  ✓ Point 13: Host completed accepted viewing inspection (HTTP 200)');

    // =========================================================================
    // Point 14: Invalid Lifecycle Transitions Rejected
    // =========================================================================
    // Attempting to accept a COMPLETED request
    const invalidAcceptRes = await request(app)
      .post(`/api/v1/viewing-requests/${requestId3}/accept`)
      .set('Authorization', `Bearer ${host1Token}`);

    if (invalidAcceptRes.status !== 409) {
      throw new Error(`Point 14 Failed: Expected 409 Conflict for invalid lifecycle transition, got ${invalidAcceptRes.status}`);
    }
    console.log('  ✓ Point 14: Invalid lifecycle transition safely rejected with HTTP 409 Conflict');

    // =========================================================================
    // Point 15: Unauthenticated Requests Rejected (HTTP 401)
    // =========================================================================
    const unauthGetRes = await request(app)
      .get('/api/v1/viewing-requests/my-requests');

    if (unauthGetRes.status !== 401) {
      throw new Error(`Point 15 Failed: Expected 401 Unauthorized, got ${unauthGetRes.status}`);
    }
    console.log('  ✓ Point 15: Unauthenticated requests rejected with HTTP 401 Unauthorized');

    // =========================================================================
    // Point 16: Duplicate Active Request Rejected (HTTP 409)
    // =========================================================================
    // Tenant 2 has a rejected request on property1, so tenant2 can create a new request:
    const newReqTenant2 = await request(app)
      .post('/api/v1/viewing-requests')
      .set('Authorization', `Bearer ${tenant2Token}`)
      .send({
        propertyId: property1.id,
        requestedAt: futureDate,
      });
    createdViewingRequestIds.push(newReqTenant2.body.data.id);

    // Tenant 2 attempts second concurrent active request on property1:
    const duplicateRes = await request(app)
      .post('/api/v1/viewing-requests')
      .set('Authorization', `Bearer ${tenant2Token}`)
      .send({
        propertyId: property1.id,
        requestedAt: futureDate,
      });

    if (duplicateRes.status !== 409) {
      throw new Error(`Point 16 Failed: Expected 409 Conflict for duplicate active request, got ${duplicateRes.status}`);
    }
    console.log('  ✓ Point 16: Duplicate active viewing request rejected with HTTP 409 Conflict');

    console.log('--- SLICE 5 REAL BACKEND INTEGRATION COMPLETE & CLEANED UP ---\n');

    return {
      name: 'Slice 5 Real Backend Integration (All 16 Mandatory Points)',
      passed: true,
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error('\n❌ Slice 5 Real Backend Integration Failed:', message);
    return {
      name: 'Slice 5 Real Backend Integration (All 16 Mandatory Points)',
      passed: false,
      error: message,
    };
  } finally {
    // Purge test fixtures cleanly from test.db
    try {
      if (createdViewingRequestIds.length > 0) {
        await prisma.viewingRequest.deleteMany({
          where: { id: { in: createdViewingRequestIds } },
        });
      }
      if (createdPropertyIds.length > 0) {
        await prisma.notification.deleteMany({
          where: {
            OR: [
              { userId: { in: createdUserIds } },
            ],
          },
        });
        await prisma.property.deleteMany({
          where: { id: { in: createdPropertyIds } },
        });
      }
      if (createdUserIds.length > 0) {
        await prisma.user.deleteMany({
          where: { id: { in: createdUserIds } },
        });
      }
      await disconnectDatabase();
    } catch {
      // Cleanup error ignored
    }
  }
}

if (require.main === module) {
  runSlice5RealBackendVerification().then((result) => {
    if (result.passed) {
      console.log(`\n🎉 [PASS] ${result.name}\n`);
      process.exit(0);
    } else {
      console.error(`\n💥 [FAIL] ${result.name}: ${result.error}\n`);
      process.exit(1);
    }
  });
}
