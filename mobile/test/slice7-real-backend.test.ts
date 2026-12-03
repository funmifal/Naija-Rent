require('./setup');
import request from 'supertest';
import { app } from '../../backend/src/app';
import { prisma, connectDatabase, disconnectDatabase } from '../../backend/src/lib/prisma';
import { generateAccessToken } from '../../backend/src/utils/token';

export async function runSlice7RealBackendVerification(): Promise<{
  name: string;
  passed: boolean;
  error?: string;
}> {
  const createdUserIds: string[] = [];
  const createdPropertyIds: string[] = [];
  const createdReportIds: string[] = [];
  const createdNotificationIds: string[] = [];

  try {
    console.log('\n--- STARTING SLICE 7 REAL BACKEND INTEGRATION VERIFICATION ---');
    await connectDatabase();

    const timestamp = Date.now();

    // 1. Fixture: Admin Moderator
    const admin = await prisma.user.create({
      data: {
        email: `admin_slice7_${timestamp}@test.example.com`,
        passwordHash: 'argon2id_dummy_hash_for_testing',
        name: 'Chief Moderator Admin',
        phone: '+2348011110001',
        role: 'ADMIN',
      },
    });
    createdUserIds.push(admin.id);
    const adminToken = generateAccessToken({ sub: admin.id, email: admin.email, role: admin.role });

    // 2. Fixture: Second Admin (for last-admin protection checks)
    const admin2 = await prisma.user.create({
      data: {
        email: `admin2_slice7_${timestamp}@test.example.com`,
        passwordHash: 'argon2id_dummy_hash_for_testing',
        name: 'Backup Admin',
        phone: '+2348011110002',
        role: 'ADMIN',
      },
    });
    createdUserIds.push(admin2.id);

    // 3. Fixture: Landlord Host
    const landlord = await prisma.user.create({
      data: {
        email: `landlord_slice7_${timestamp}@test.example.com`,
        passwordHash: 'argon2id_dummy_hash_for_testing',
        name: 'Oluwaseun Host',
        phone: '+2348022220001',
        role: 'LANDLORD',
      },
    });
    createdUserIds.push(landlord.id);
    const landlordToken = generateAccessToken({ sub: landlord.id, email: landlord.email, role: landlord.role });

    // 4. Fixture: Tenant Alice (Reporter)
    const tenantAlice = await prisma.user.create({
      data: {
        email: `alice_slice7_${timestamp}@test.example.com`,
        passwordHash: 'argon2id_dummy_hash_for_testing',
        name: 'Alice Reporter',
        phone: '+2348033330001',
        role: 'TENANT',
      },
    });
    createdUserIds.push(tenantAlice.id);
    const aliceToken = generateAccessToken({ sub: tenantAlice.id, email: tenantAlice.email, role: tenantAlice.role });

    // 5. Fixture: Tenant Bob (Unrelated User)
    const tenantBob = await prisma.user.create({
      data: {
        email: `bob_slice7_${timestamp}@test.example.com`,
        passwordHash: 'argon2id_dummy_hash_for_testing',
        name: 'Bob Unrelated',
        phone: '+2348044440001',
        role: 'TENANT',
      },
    });
    createdUserIds.push(tenantBob.id);
    const bobToken = generateAccessToken({ sub: tenantBob.id, email: tenantBob.email, role: tenantBob.role });

    // 6. Fixture: Published Property owned by Landlord
    const property = await prisma.property.create({
      data: {
        ownerId: landlord.id,
        title: 'Modern 2 Bedroom Flat in Ikeja GRA',
        description: 'Exquisite serviced apartment with swimming pool and generator.',
        propertyType: 'APARTMENT',
        rentalPeriod: 'YEARLY',
        price: 3500000,
        displayAddress: 'Isaac John Street, Ikeja GRA',
        exactAddress: 'Plot 14, Isaac John Street, Ikeja GRA',
        neighborhood: 'Ikeja GRA',
        city: 'Ikeja',
        state: 'Lagos',
        bedrooms: 2,
        bathrooms: 2,
        toilets: 2,
        status: 'PUBLISHED',
      },
    });
    createdPropertyIds.push(property.id);

    console.log('  ✓ Test fixtures created in test.db.');

    // =========================================================================
    // FEATURE A: NOTIFICATIONS CENTER
    // =========================================================================

    // Create 2 test notifications directly for Alice
    const notif1 = await prisma.notification.create({
      data: {
        userId: tenantAlice.id,
        type: 'LISTING_APPROVED',
        title: 'Listing Approved',
        message: 'Your property listing has been approved and published.',
        data: JSON.stringify({ propertyId: property.id }),
      },
    });
    createdNotificationIds.push(notif1.id);

    const notif2 = await prisma.notification.create({
      data: {
        userId: tenantAlice.id,
        type: 'VIEWING_ACCEPTED',
        title: 'Viewing Accepted',
        message: 'The landlord accepted your viewing appointment.',
        data: JSON.stringify({ propertyId: property.id }),
      },
    });
    createdNotificationIds.push(notif2.id);

    // STEP 1: GET /api/v1/notifications/unread-count
    const unreadCountRes = await request(app)
      .get('/api/v1/notifications/unread-count')
      .set('Authorization', `Bearer ${aliceToken}`);

    if (unreadCountRes.status !== 200 || unreadCountRes.body.data?.unreadCount !== 2) {
      throw new Error(`Expected unreadCount=2, got ${unreadCountRes.status}: ${JSON.stringify(unreadCountRes.body)}`);
    }
    console.log('  ✓ Step 1: GET /api/v1/notifications/unread-count returns accurate unread count (2).');

    // STEP 2: GET /api/v1/notifications
    const listNotifRes = await request(app)
      .get('/api/v1/notifications')
      .set('Authorization', `Bearer ${aliceToken}`);

    if (listNotifRes.status !== 200 || listNotifRes.body.data?.length < 2) {
      throw new Error(`Expected at least 2 notifications, got ${listNotifRes.status}: ${JSON.stringify(listNotifRes.body)}`);
    }
    console.log('  ✓ Step 2: GET /api/v1/notifications lists user notifications.');

    // STEP 3: PATCH /api/v1/notifications/:id/read (single mark read)
    const readSingleRes = await request(app)
      .patch(`/api/v1/notifications/${notif1.id}/read`)
      .set('Authorization', `Bearer ${aliceToken}`);

    if (readSingleRes.status !== 200 || !readSingleRes.body.data?.isRead) {
      throw new Error(`Mark single read failed: ${JSON.stringify(readSingleRes.body)}`);
    }
    console.log('  ✓ Step 3: PATCH /api/v1/notifications/:id/read marks single notification as read.');

    // Verify unread count is now 1
    const unreadCountAfterSingle = await request(app)
      .get('/api/v1/notifications/unread-count')
      .set('Authorization', `Bearer ${aliceToken}`);

    if (unreadCountAfterSingle.body.data?.unreadCount !== 1) {
      throw new Error(`Expected unreadCount=1 after single read, got: ${unreadCountAfterSingle.body.data?.unreadCount}`);
    }

    // STEP 4: PATCH /api/v1/notifications/read-all (mark all read)
    const readAllRes = await request(app)
      .patch('/api/v1/notifications/read-all')
      .set('Authorization', `Bearer ${aliceToken}`);

    if (readAllRes.status !== 200) {
      throw new Error(`Mark all read failed: ${JSON.stringify(readAllRes.body)}`);
    }

    const unreadCountAfterAll = await request(app)
      .get('/api/v1/notifications/unread-count')
      .set('Authorization', `Bearer ${aliceToken}`);

    if (unreadCountAfterAll.body.data?.unreadCount !== 0) {
      throw new Error(`Expected unreadCount=0 after mark all read, got: ${unreadCountAfterAll.body.data?.unreadCount}`);
    }
    console.log('  ✓ Step 4: PATCH /api/v1/notifications/read-all marks all notifications as read.');

    // STEP 5: User Isolation - Bob cannot read or delete Alice's notification
    const crossUserReadRes = await request(app)
      .patch(`/api/v1/notifications/${notif1.id}/read`)
      .set('Authorization', `Bearer ${bobToken}`);

    if (crossUserReadRes.status !== 404 && crossUserReadRes.status !== 403) {
      throw new Error(`Cross-user notification access should return 404/403, got: ${crossUserReadRes.status}`);
    }

    const crossUserDeleteRes = await request(app)
      .delete(`/api/v1/notifications/${notif1.id}`)
      .set('Authorization', `Bearer ${bobToken}`);

    if (crossUserDeleteRes.status !== 404 && crossUserDeleteRes.status !== 403) {
      throw new Error(`Cross-user notification deletion should return 404/403, got: ${crossUserDeleteRes.status}`);
    }
    console.log('  ✓ Step 5: Notification privacy barrier prevents cross-user access or deletion (404/403).');

    // STEP 6: DELETE /api/v1/notifications/:id
    const deleteNotifRes = await request(app)
      .delete(`/api/v1/notifications/${notif1.id}`)
      .set('Authorization', `Bearer ${aliceToken}`);

    if (deleteNotifRes.status !== 200) {
      throw new Error(`Delete notification failed: ${JSON.stringify(deleteNotifRes.body)}`);
    }
    console.log('  ✓ Step 6: DELETE /api/v1/notifications/:id removes notification.');

    // =========================================================================
    // FEATURE B: ABUSE REPORTS
    // =========================================================================

    // STEP 7: POST /api/v1/reports (Tenant reports property)
    const reportPropRes = await request(app)
      .post('/api/v1/reports')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({
        propertyId: property.id,
        reason: 'FRAUD',
        description: 'Listing requested wire transfer prior to in-person tour.',
      });

    if (reportPropRes.status !== 201 || !reportPropRes.body.data?.id) {
      throw new Error(`Create property report failed: ${JSON.stringify(reportPropRes.body)}`);
    }
    const propReportId = reportPropRes.body.data.id;
    createdReportIds.push(propReportId);
    console.log('  ✓ Step 7: POST /api/v1/reports successfully creates property abuse report.');

    // STEP 8: Duplicate active report prevention (409 Conflict)
    const dupReportRes = await request(app)
      .post('/api/v1/reports')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({
        propertyId: property.id,
        reason: 'FRAUD',
        description: 'Submitting again.',
      });

    if (dupReportRes.status !== 409) {
      throw new Error(`Expected 409 Conflict for duplicate active report, got: ${dupReportRes.status}`);
    }
    console.log('  ✓ Step 8: POST /api/v1/reports rejects duplicate active report (409 Conflict).');

    // STEP 9: Self-reporting property prevention (400 Bad Request)
    const selfReportPropRes = await request(app)
      .post('/api/v1/reports')
      .set('Authorization', `Bearer ${landlordToken}`)
      .send({
        propertyId: property.id,
        reason: 'FRAUD',
        description: 'Reporting my own property.',
      });

    if (selfReportPropRes.status !== 400) {
      throw new Error(`Expected 400 Bad Request when landlord reports their own property, got: ${selfReportPropRes.status}`);
    }
    console.log('  ✓ Step 9: POST /api/v1/reports rejects host reporting their own property (400 Bad Request).');

    // STEP 10: POST /api/v1/reports (Tenant reports user)
    const reportUserRes = await request(app)
      .post('/api/v1/reports')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({
        reportedUserId: landlord.id,
        reason: 'HARASSMENT',
        description: 'Host used offensive language.',
      });

    if (reportUserRes.status !== 201 || !reportUserRes.body.data?.id) {
      throw new Error(`Create user report failed: ${JSON.stringify(reportUserRes.body)}`);
    }
    const userReportId = reportUserRes.body.data.id;
    createdReportIds.push(userReportId);
    console.log('  ✓ Step 10: POST /api/v1/reports successfully creates user abuse report.');

    // STEP 11: Self-reporting account prevention (400 Bad Request)
    const selfReportUserRes = await request(app)
      .post('/api/v1/reports')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({
        reportedUserId: tenantAlice.id,
        reason: 'SPAM',
        description: 'Reporting myself.',
      });

    if (selfReportUserRes.status !== 400) {
      throw new Error(`Expected 400 Bad Request when reporting self, got: ${selfReportUserRes.status}`);
    }
    console.log('  ✓ Step 11: POST /api/v1/reports rejects reporting own account (400 Bad Request).');

    // =========================================================================
    // FEATURE C: ADMINISTRATOR CONSOLE
    // =========================================================================

    // STEP 12: Role Guard - Non-admin rejected with 403 Forbidden
    const nonAdminUserListRes = await request(app)
      .get('/api/v1/admin/users')
      .set('Authorization', `Bearer ${aliceToken}`);

    if (nonAdminUserListRes.status !== 403) {
      throw new Error(`Expected 403 Forbidden for non-admin on /admin/users, got: ${nonAdminUserListRes.status}`);
    }
    console.log('  ✓ Step 12: Admin route guard rejects non-admin users with 403 Forbidden.');

    // STEP 13: GET /api/v1/admin/users (Admin lists users)
    const adminUserListRes = await request(app)
      .get('/api/v1/admin/users?limit=50')
      .set('Authorization', `Bearer ${adminToken}`);

    if (adminUserListRes.status !== 200 || !Array.isArray(adminUserListRes.body.data)) {
      throw new Error(`Admin list users failed: ${JSON.stringify(adminUserListRes.body)}`);
    }
    console.log('  ✓ Step 13: GET /api/v1/admin/users returns user directory for administrator.');

    // STEP 14: GET /api/v1/admin/users/:id (Admin user details & property catalog)
    const adminUserDetailsRes = await request(app)
      .get(`/api/v1/admin/users/${landlord.id}`)
      .set('Authorization', `Bearer ${adminToken}`);

    if (
      adminUserDetailsRes.status !== 200 ||
      adminUserDetailsRes.body.data?.user?.id !== landlord.id ||
      adminUserDetailsRes.body.data?.propertySummary?.total !== 1
    ) {
      throw new Error(`Admin get user details failed: ${JSON.stringify(adminUserDetailsRes.body)}`);
    }
    console.log('  ✓ Step 14: GET /api/v1/admin/users/:id returns user details & property breakdown.');

    // STEP 15: Self-suspension safeguard (Admin cannot suspend self)
    const selfSuspendRes = await request(app)
      .post(`/api/v1/admin/users/${admin.id}/suspend`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'Self suspension test' });

    if (selfSuspendRes.status !== 400) {
      throw new Error(`Expected 400 Bad Request for self-suspension, got: ${selfSuspendRes.status}`);
    }
    console.log('  ✓ Step 15: POST /api/v1/admin/users/:id/suspend prevents self-suspension (400 Bad Request).');

    // STEP 16: POST /api/v1/admin/users/:id/suspend (Admin suspends user)
    const suspendRes = await request(app)
      .post(`/api/v1/admin/users/${tenantBob.id}/suspend`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'Violation of marketplace terms.' });

    if (suspendRes.status !== 200 || !suspendRes.body.data?.user?.isSuspended) {
      throw new Error(`Suspend user failed: ${JSON.stringify(suspendRes.body)}`);
    }
    console.log('  ✓ Step 16: POST /api/v1/admin/users/:id/suspend suspends target account.');

    // Verify suspended user is rejected on authenticated routes
    const suspendedReq = await request(app)
      .get('/api/v1/notifications')
      .set('Authorization', `Bearer ${bobToken}`);

    if (suspendedReq.status !== 403) {
      throw new Error(`Suspended user should receive 403 Forbidden on API endpoints, got: ${suspendedReq.status}`);
    }
    console.log('  ✓ Step 17: Suspended user token is immediately rejected across authenticated endpoints (403 Forbidden).');

    // STEP 18: POST /api/v1/admin/users/:id/unsuspend (Admin restores user)
    const unsuspendRes = await request(app)
      .post(`/api/v1/admin/users/${tenantBob.id}/unsuspend`)
      .set('Authorization', `Bearer ${adminToken}`);

    if (unsuspendRes.status !== 200 || unsuspendRes.body.data?.user?.isSuspended) {
      throw new Error(`Unsuspend user failed: ${JSON.stringify(unsuspendRes.body)}`);
    }
    console.log('  ✓ Step 18: POST /api/v1/admin/users/:id/unsuspend restores user account.');

    // STEP 19: GET /api/v1/admin/reports (List moderation queue)
    const adminReportsRes = await request(app)
      .get('/api/v1/admin/reports?status=PENDING')
      .set('Authorization', `Bearer ${adminToken}`);

    if (adminReportsRes.status !== 200 || adminReportsRes.body.data?.length < 2) {
      throw new Error(`List admin reports failed: ${JSON.stringify(adminReportsRes.body)}`);
    }
    console.log('  ✓ Step 19: GET /api/v1/admin/reports lists reports queue.');

    // STEP 20: GET /api/v1/admin/reports/:id (Report inspection)
    const adminReportDetailRes = await request(app)
      .get(`/api/v1/admin/reports/${propReportId}`)
      .set('Authorization', `Bearer ${adminToken}`);

    if (
      adminReportDetailRes.status !== 200 ||
      adminReportDetailRes.body.data?.id !== propReportId ||
      adminReportDetailRes.body.data?.property?.id !== property.id
    ) {
      throw new Error(`Get admin report details failed: ${JSON.stringify(adminReportDetailRes.body)}`);
    }
    console.log('  ✓ Step 20: GET /api/v1/admin/reports/:id returns full inspection details & target preview.');

    // STEP 21: PATCH /api/v1/admin/reports/:id (Move to UNDER_REVIEW)
    const moveReviewRes = await request(app)
      .patch(`/api/v1/admin/reports/${propReportId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'UNDER_REVIEW' });

    if (moveReviewRes.status !== 200 || moveReviewRes.body.data?.status !== 'UNDER_REVIEW') {
      throw new Error(`Move to under review failed: ${JSON.stringify(moveReviewRes.body)}`);
    }
    console.log('  ✓ Step 21: PATCH /api/v1/admin/reports/:id transitions report to UNDER_REVIEW.');

    // STEP 22: PATCH /api/v1/admin/reports/:id (Resolve report with notes)
    const resolveRes = await request(app)
      .patch(`/api/v1/admin/reports/${propReportId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        status: 'RESOLVED',
        resolutionNotes: 'Investigated fraudulent listing and confirmed wire transfer demand.',
      });

    if (resolveRes.status !== 200 || resolveRes.body.data?.status !== 'RESOLVED') {
      throw new Error(`Resolve report failed: ${JSON.stringify(resolveRes.body)}`);
    }
    console.log('  ✓ Step 22: PATCH /api/v1/admin/reports/:id transitions report to RESOLVED with notes.');

    // STEP 23: Terminal state transition rejection (400 Bad Request)
    const terminalTransitionRes = await request(app)
      .patch(`/api/v1/admin/reports/${propReportId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'DISMISSED' });

    if (terminalTransitionRes.status !== 400) {
      throw new Error(`Expected 400 Bad Request when transitioning terminal report, got: ${terminalTransitionRes.status}`);
    }
    console.log('  ✓ Step 23: Report lifecycle rejects illegal transitions from terminal state (400 Bad Request).');

    // STEP 24: Notification delivery to reporter upon resolution
    const aliceNotifsAfterResolve = await request(app)
      .get('/api/v1/notifications')
      .set('Authorization', `Bearer ${aliceToken}`);

    const resolutionNotif = aliceNotifsAfterResolve.body.data?.find(
      (n: any) => n.type === 'REPORT_RESOLVED'
    );

    if (!resolutionNotif) {
      throw new Error('Reporter did not receive REPORT_RESOLVED notification upon report resolution.');
    }
    createdNotificationIds.push(resolutionNotif.id);
    console.log('  ✓ Step 24: Reporter receives REPORT_RESOLVED notification upon report resolution.');

    console.log('\n--- SLICE 7 REAL BACKEND INTEGRATION VERIFICATION PASSED ---');
    return { name: 'Slice 7 Real Backend Integration Verification', passed: true };
  } catch (err) {
    return {
      name: 'Slice 7 Real Backend Integration Verification',
      passed: false,
      error: err instanceof Error ? err.message : String(err),
    };
  } finally {
    // Clean up created entities
    try {
      if (createdNotificationIds.length > 0) {
        await prisma.notification.deleteMany({
          where: { id: { in: createdNotificationIds } },
        });
      }
      if (createdReportIds.length > 0) {
        await prisma.report.deleteMany({
          where: { id: { in: createdReportIds } },
        });
      }
      if (createdPropertyIds.length > 0) {
        await prisma.property.deleteMany({
          where: { id: { in: createdPropertyIds } },
        });
      }
      if (createdUserIds.length > 0) {
        await prisma.refreshToken.deleteMany({
          where: { userId: { in: createdUserIds } },
        });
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
  runSlice7RealBackendVerification().then((result) => {
    if (!result.passed) {
      console.error('Slice 7 verification failed:', result.error);
      process.exit(1);
    } else {
      console.log('Slice 7 verification succeeded.');
      process.exit(0);
    }
  });
}
