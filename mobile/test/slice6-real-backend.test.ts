require('./setup');
import request from 'supertest';
import { app } from '../../backend/src/app';
import { prisma, connectDatabase, disconnectDatabase } from '../../backend/src/lib/prisma';
import { generateAccessToken } from '../../backend/src/utils/token';

export async function runSlice6RealBackendVerification(): Promise<{
  name: string;
  passed: boolean;
  error?: string;
}> {
  const createdUserIds: string[] = [];
  const createdPropertyIds: string[] = [];

  try {
    console.log('\n--- STARTING SLICE 6 REAL BACKEND INTEGRATION VERIFICATION ---');
    await connectDatabase();

    const timestamp = Date.now();

    // 1. Host 1 (Authorized Landlord)
    const host1 = await prisma.user.create({
      data: {
        email: `host1_slice6_${timestamp}@test.example.com`,
        passwordHash: 'argon2id_dummy_hash_for_testing',
        name: 'Chief Adebayo Host',
        phone: '+2348011112222',
        role: 'LANDLORD',
      },
    });
    createdUserIds.push(host1.id);
    const host1Token = generateAccessToken({ sub: host1.id, email: host1.email, role: host1.role });

    // 2. Host 2 (Unrelated Landlord for ownership barrier checks)
    const host2 = await prisma.user.create({
      data: {
        email: `host2_slice6_${timestamp}@test.example.com`,
        passwordHash: 'argon2id_dummy_hash_for_testing',
        name: 'Mrs. Kemi Host',
        phone: '+2348033334444',
        role: 'LANDLORD',
      },
    });
    createdUserIds.push(host2.id);
    const host2Token = generateAccessToken({ sub: host2.id, email: host2.email, role: host2.role });

    // 3. Tenant (Alice - to test authorization barriers)
    const tenant = await prisma.user.create({
      data: {
        email: `tenant_slice6_${timestamp}@test.example.com`,
        passwordHash: 'argon2id_dummy_hash_for_testing',
        name: 'Alice Tenant',
        phone: '+2348055556666',
        role: 'TENANT',
      },
    });
    createdUserIds.push(tenant.id);
    const tenantToken = generateAccessToken({ sub: tenant.id, email: tenant.email, role: tenant.role });

    // 4. Admin (to approve property)
    const admin = await prisma.user.create({
      data: {
        email: `admin_slice6_${timestamp}@test.example.com`,
        passwordHash: 'argon2id_dummy_hash_for_testing',
        name: 'Admin Moderator',
        phone: '+2348077778888',
        role: 'ADMIN',
      },
    });
    createdUserIds.push(admin.id);
    const adminToken = generateAccessToken({ sub: admin.id, email: admin.email, role: admin.role });

    console.log('  ✓ Test fixtures created in test.db.');

    // -------------------------------------------------------------------------
    // STEP 1: Landlord creates DRAFT property (POST /api/v1/properties)
    // -------------------------------------------------------------------------
    const createRes = await request(app)
      .post('/api/v1/properties')
      .set('Authorization', `Bearer ${host1Token}`)
      .send({
        title: 'Exquisite 3 Bedroom Apartment in Lekki Phase 1',
        description: 'Spectacular modern apartment featuring top-notch finishes, constant power supply, and serene security.',
        propertyType: 'APARTMENT',
        rentalPeriod: 'YEARLY',
        price: 4500000,
        displayAddress: 'Admiralty Way, Lekki Phase 1',
        exactAddress: 'Block 4, Flat 2B, Admiralty Way, Lekki Phase 1',
        neighborhood: 'Lekki Phase 1',
        city: 'Lagos',
        state: 'Lagos',
        bedrooms: 3,
        bathrooms: 3,
        toilets: 4,
        isFurnished: true,
        isServiced: true,
      });

    if (createRes.status !== 201 || !createRes.body.data?.id) {
      throw new Error(`Create property failed with status ${createRes.status}: ${JSON.stringify(createRes.body)}`);
    }

    const propertyId = createRes.body.data.id;
    createdPropertyIds.push(propertyId);
    if (createRes.body.data.status !== 'DRAFT') {
      throw new Error(`Newly created property should be DRAFT, got: ${createRes.body.data.status}`);
    }

    console.log('  ✓ Step 1: POST /api/v1/properties creates DRAFT property.');

    // -------------------------------------------------------------------------
    // STEP 2: Landlord updates DRAFT property (PATCH /api/v1/properties/:id)
    // -------------------------------------------------------------------------
    const updateRes = await request(app)
      .patch(`/api/v1/properties/${propertyId}`)
      .set('Authorization', `Bearer ${host1Token}`)
      .send({
        price: 4800000,
        description: 'Spectacular modern apartment with newly serviced power generator and 24/7 security guards.',
      });

    if (updateRes.status !== 200 || updateRes.body.data?.price !== 4800000) {
      throw new Error(`Update draft property failed: ${JSON.stringify(updateRes.body)}`);
    }

    console.log('  ✓ Step 2: PATCH /api/v1/properties/:id updates DRAFT property directly.');

    // -------------------------------------------------------------------------
    // STEP 3: Review submission precondition: Reject if 0 images
    // -------------------------------------------------------------------------
    const zeroImageSubmit = await request(app)
      .post(`/api/v1/properties/${propertyId}/submit`)
      .set('Authorization', `Bearer ${host1Token}`);

    if (zeroImageSubmit.status !== 400) {
      throw new Error(`Submitting property with 0 photos should return 400 Bad Request, got: ${zeroImageSubmit.status}`);
    }

    console.log('  ✓ Step 3: POST /api/v1/properties/:id/submit rejects listing with 0 photos (400 Bad Request).');

    // -------------------------------------------------------------------------
    // STEP 4: Image upload validation: reject oversized image (> 5MB)
    // -------------------------------------------------------------------------
    const oversizedBuffer = Buffer.alloc(6 * 1024 * 1024); // 6MB
    // Add JPEG magic bytes to pass buffer type check so size check fails
    oversizedBuffer[0] = 0xff;
    oversizedBuffer[1] = 0xd8;
    oversizedBuffer[2] = 0xff;

    const oversizedUpload = await request(app)
      .post(`/api/v1/properties/${propertyId}/images`)
      .set('Authorization', `Bearer ${host1Token}`)
      .attach('image', oversizedBuffer, 'oversized.jpg');

    if (oversizedUpload.status !== 422 && oversizedUpload.status !== 400) {
      throw new Error(`Uploading >5MB image should return 422/400, got: ${oversizedUpload.status}`);
    }

    console.log('  ✓ Step 4: POST /api/v1/properties/:id/images rejects >5MB image.');

    // -------------------------------------------------------------------------
    // STEP 5: Valid image upload (JPEG buffer)
    // -------------------------------------------------------------------------
    // Valid 1KB JPEG buffer with magic bytes FF D8 FF
    const validJpegBuffer = Buffer.alloc(1024);
    validJpegBuffer[0] = 0xff;
    validJpegBuffer[1] = 0xd8;
    validJpegBuffer[2] = 0xff;

    const upload1Res = await request(app)
      .post(`/api/v1/properties/${propertyId}/images`)
      .set('Authorization', `Bearer ${host1Token}`)
      .attach('image', validJpegBuffer, 'photo1.jpg');

    if (upload1Res.status !== 201 || !upload1Res.body.data?.id) {
      throw new Error(`Valid image upload failed: ${JSON.stringify(upload1Res.body)}`);
    }

    const image1Id = upload1Res.body.data.id;
    if (!upload1Res.body.data.isCover) {
      throw new Error('First uploaded image should automatically be designated as cover.');
    }

    console.log('  ✓ Step 5: POST /api/v1/properties/:id/images uploads valid image and sets as cover.');

    // -------------------------------------------------------------------------
    // STEP 6: Upload second image
    // -------------------------------------------------------------------------
    const upload2Res = await request(app)
      .post(`/api/v1/properties/${propertyId}/images`)
      .set('Authorization', `Bearer ${host1Token}`)
      .attach('image', validJpegBuffer, 'photo2.jpg');

    if (upload2Res.status !== 201 || !upload2Res.body.data?.id) {
      throw new Error(`Second image upload failed: ${JSON.stringify(upload2Res.body)}`);
    }

    const image2Id = upload2Res.body.data.id;
    if (upload2Res.body.data.isCover) {
      throw new Error('Second uploaded image should NOT be cover by default.');
    }

    console.log('  ✓ Step 6: Second image uploaded with isCover: false.');

    // -------------------------------------------------------------------------
    // STEP 7: Designate second image as cover
    // -------------------------------------------------------------------------
    const coverRes = await request(app)
      .patch(`/api/v1/properties/${propertyId}/images/${image2Id}/cover`)
      .set('Authorization', `Bearer ${host1Token}`);

    if (coverRes.status !== 200 || !coverRes.body.data?.isCover) {
      throw new Error(`Set cover failed: ${JSON.stringify(coverRes.body)}`);
    }

    console.log('  ✓ Step 7: PATCH /api/v1/properties/:id/images/:imageId/cover updates cover image.');

    // -------------------------------------------------------------------------
    // STEP 8: Delete second image
    // -------------------------------------------------------------------------
    const deleteImgRes = await request(app)
      .delete(`/api/v1/properties/${propertyId}/images/${image2Id}`)
      .set('Authorization', `Bearer ${host1Token}`);

    if (deleteImgRes.status !== 200) {
      throw new Error(`Delete image failed: ${JSON.stringify(deleteImgRes.body)}`);
    }

    console.log('  ✓ Step 8: DELETE /api/v1/properties/:id/images/:imageId removes image.');

    // -------------------------------------------------------------------------
    // STEP 9: Submit listing for review (POST /api/v1/properties/:id/submit)
    // -------------------------------------------------------------------------
    const submitRes = await request(app)
      .post(`/api/v1/properties/${propertyId}/submit`)
      .set('Authorization', `Bearer ${host1Token}`);

    if (submitRes.status !== 200 || submitRes.body.data?.status !== 'PENDING_REVIEW') {
      throw new Error(`Submit listing for review failed: ${JSON.stringify(submitRes.body)}`);
    }

    console.log('  ✓ Step 9: POST /api/v1/properties/:id/submit transitions listing to PENDING_REVIEW.');

    // -------------------------------------------------------------------------
    // STEP 10: Withdraw submission back to DRAFT
    // -------------------------------------------------------------------------
    const withdrawRes = await request(app)
      .post(`/api/v1/properties/${propertyId}/withdraw`)
      .set('Authorization', `Bearer ${host1Token}`);

    if (withdrawRes.status !== 200 || withdrawRes.body.data?.status !== 'DRAFT') {
      throw new Error(`Withdraw submission failed: ${JSON.stringify(withdrawRes.body)}`);
    }

    console.log('  ✓ Step 10: POST /api/v1/properties/:id/withdraw transitions listing back to DRAFT.');

    // -------------------------------------------------------------------------
    // STEP 11: Re-submit & Set to PUBLISHED
    // -------------------------------------------------------------------------
    await request(app)
      .post(`/api/v1/properties/${propertyId}/submit`)
      .set('Authorization', `Bearer ${host1Token}`);

    // Update to PUBLISHED in DB directly to simulate admin review approval
    await prisma.property.update({
      where: { id: propertyId },
      data: { status: 'PUBLISHED' },
    });

    console.log('  ✓ Step 11: Listing approved and set to PUBLISHED.');

    // -------------------------------------------------------------------------
    // STEP 12: Operational status transitions (PUBLISHED <-> RENTED <-> UNAVAILABLE)
    // -------------------------------------------------------------------------
    const rentedRes = await request(app)
      .patch(`/api/v1/properties/${propertyId}/status`)
      .set('Authorization', `Bearer ${host1Token}`)
      .send({ status: 'RENTED' });

    if (rentedRes.status !== 200 || rentedRes.body.data?.status !== 'RENTED') {
      throw new Error(`Transition to RENTED failed: ${JSON.stringify(rentedRes.body)}`);
    }

    const unavailRes = await request(app)
      .patch(`/api/v1/properties/${propertyId}/status`)
      .set('Authorization', `Bearer ${host1Token}`)
      .send({ status: 'UNAVAILABLE' });

    if (unavailRes.status !== 200 || unavailRes.body.data?.status !== 'UNAVAILABLE') {
      throw new Error(`Transition to UNAVAILABLE failed: ${JSON.stringify(unavailRes.body)}`);
    }

    const publishedRes = await request(app)
      .patch(`/api/v1/properties/${propertyId}/status`)
      .set('Authorization', `Bearer ${host1Token}`)
      .send({ status: 'PUBLISHED' });

    if (publishedRes.status !== 200 || publishedRes.body.data?.status !== 'PUBLISHED') {
      throw new Error(`Transition back to PUBLISHED failed: ${JSON.stringify(publishedRes.body)}`);
    }

    console.log('  ✓ Step 12: PATCH /api/v1/properties/:id/status supports PUBLISHED <-> RENTED <-> UNAVAILABLE.');

    // -------------------------------------------------------------------------
    // STEP 13: Direct image upload locked on active listing (409 Conflict)
    // -------------------------------------------------------------------------
    const lockedUploadRes = await request(app)
      .post(`/api/v1/properties/${propertyId}/images`)
      .set('Authorization', `Bearer ${host1Token}`)
      .attach('image', validJpegBuffer, 'direct-active.jpg');

    if (lockedUploadRes.status !== 409) {
      throw new Error(`Direct upload on PUBLISHED listing should return 409, got: ${lockedUploadRes.status}`);
    }

    console.log('  ✓ Step 13: Direct image upload on active listing correctly blocked with 409 Conflict.');

    // -------------------------------------------------------------------------
    // STEP 14: Stage image on active listing (POST /api/v1/properties/:id/images/stage)
    // -------------------------------------------------------------------------
    const stagedImgRes = await request(app)
      .post(`/api/v1/properties/${propertyId}/images/stage`)
      .set('Authorization', `Bearer ${host1Token}`)
      .attach('image', validJpegBuffer, 'staged-photo.jpg');

    if (stagedImgRes.status !== 201 || !stagedImgRes.body.data?.imageUrl) {
      throw new Error(`Stage image failed: ${JSON.stringify(stagedImgRes.body)}`);
    }

    const stagedImageUrl = stagedImgRes.body.data.imageUrl;
    console.log('  ✓ Step 14: POST /api/v1/properties/:id/images/stage successfully stages image.');

    // -------------------------------------------------------------------------
    // STEP 15: Submit pending edits proposal
    // -------------------------------------------------------------------------
    // Fetch current image to construct valid images array
    const currentProp = await prisma.property.findUnique({
      where: { id: propertyId },
      include: { images: true },
    });

    const pendingPayload = {
      title: 'Updated Title for Active Listing Awaiting Review',
      description: 'Newly added staged changes description that meets the twenty character minimum length requirement.',
      propertyType: 'APARTMENT',
      rentalPeriod: 'YEARLY',
      price: 5200000,
      displayAddress: 'Admiralty Way, Lekki Phase 1',
      exactAddress: 'Block 4, Flat 2B, Admiralty Way, Lekki Phase 1',
      neighborhood: 'Lekki Phase 1',
      city: 'Lagos',
      state: 'Lagos',
      bedrooms: 3,
      bathrooms: 3,
      toilets: 4,
      isFurnished: true,
      isServiced: true,
      images: [
        {
          imageUrl: currentProp!.images[0].imageUrl,
          displayOrder: 0,
          isCover: true,
        },
      ],
      amenityIds: [],
    };

    const submitEditsRes = await request(app)
      .post(`/api/v1/properties/${propertyId}/pending-edits`)
      .set('Authorization', `Bearer ${host1Token}`)
      .send(pendingPayload);

    if (submitEditsRes.status !== 200) {
      throw new Error(`Submit pending edits failed: ${JSON.stringify(submitEditsRes.body)}`);
    }

    const submissionId = submitEditsRes.body.data.submissionId;
    console.log('  ✓ Step 15: POST /api/v1/properties/:id/pending-edits proposes staged listing changes.');

    // -------------------------------------------------------------------------
    // STEP 16: Guard: cannot re-publish while staged edits exist
    // -------------------------------------------------------------------------
    // Set to UNAVAILABLE
    await request(app)
      .patch(`/api/v1/properties/${propertyId}/status`)
      .set('Authorization', `Bearer ${host1Token}`)
      .send({ status: 'UNAVAILABLE' });

    // Attempt to transition to PUBLISHED
    const blockedPublish = await request(app)
      .patch(`/api/v1/properties/${propertyId}/status`)
      .set('Authorization', `Bearer ${host1Token}`)
      .send({ status: 'PUBLISHED' });

    if (blockedPublish.status !== 409) {
      throw new Error(`Transition to PUBLISHED with pending changes should return 409 Conflict, got: ${blockedPublish.status}`);
    }

    console.log('  ✓ Step 16: Operational re-publishing guarded against pending staged changes (409 Conflict).');

    // -------------------------------------------------------------------------
    // STEP 17: Withdraw pending edits
    // -------------------------------------------------------------------------
    const withdrawEditsRes = await request(app)
      .post(`/api/v1/properties/${propertyId}/pending-edits/withdraw`)
      .set('Authorization', `Bearer ${host1Token}`)
      .send({ expectedSubmissionId: submissionId });

    if (withdrawEditsRes.status !== 200) {
      throw new Error(`Withdraw pending edits failed: ${JSON.stringify(withdrawEditsRes.body)}`);
    }

    console.log('  ✓ Step 17: POST /api/v1/properties/:id/pending-edits/withdraw clears staged edits.');

    // -------------------------------------------------------------------------
    // STEP 18: Tenant access restrictions (403 Forbidden)
    // -------------------------------------------------------------------------
    const tenantCreateRes = await request(app)
      .post('/api/v1/properties')
      .set('Authorization', `Bearer ${tenantToken}`)
      .send({
        title: 'Tenant Attempting Landlord Action',
        description: 'This operation should be strictly rejected with 403 Forbidden.',
        propertyType: 'APARTMENT',
        price: 1000000,
        displayAddress: 'Test Address',
        exactAddress: 'Test Address',
        neighborhood: 'Lekki',
        city: 'Lagos',
        state: 'Lagos',
        bedrooms: 1,
        bathrooms: 1,
        toilets: 1,
      });

    if (tenantCreateRes.status !== 403) {
      throw new Error(`Tenant creating property should return 403 Forbidden, got: ${tenantCreateRes.status}`);
    }

    console.log('  ✓ Step 18: Role guard restricts landlord endpoints from tenant accounts (403 Forbidden).');

    // -------------------------------------------------------------------------
    // STEP 19: Unrelated host ownership barrier (404/403)
    // -------------------------------------------------------------------------
    const otherHostRes = await request(app)
      .patch(`/api/v1/properties/${propertyId}`)
      .set('Authorization', `Bearer ${host2Token}`)
      .send({ title: 'Hacked Title' });

    if (otherHostRes.status !== 404 && otherHostRes.status !== 403) {
      throw new Error(`Unrelated host modifying property should return 404/403, got: ${otherHostRes.status}`);
    }

    console.log('  ✓ Step 19: Landlord ownership barrier prevents unauthorized mutation by unrelated host.');

    console.log('\n--- SLICE 6 REAL BACKEND INTEGRATION VERIFICATION PASSED ---');
    return { name: 'Slice 6 Real Backend Integration Verification', passed: true };
  } catch (err) {
    return {
      name: 'Slice 6 Real Backend Integration Verification',
      passed: false,
      error: err instanceof Error ? err.message : String(err),
    };
  } finally {
    // Clean up created entities
    try {
      if (createdPropertyIds.length > 0) {
        await prisma.propertyImage.deleteMany({
          where: { propertyId: { in: createdPropertyIds } },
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
      // Ignored in cleanup
    }
  }
}

if (require.main === module) {
  runSlice6RealBackendVerification().then((result) => {
    if (!result.passed) {
      console.error('Slice 6 verification failed:', result.error);
      process.exit(1);
    } else {
      console.log('Slice 6 verification succeeded.');
      process.exit(0);
    }
  });
}
