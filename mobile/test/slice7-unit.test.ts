require('./setup');
import { apiClient } from '../src/services/api/apiClient';
import { notificationService } from '../src/services/api/notificationService';
import { reportService } from '../src/services/api/reportService';
import { adminService } from '../src/services/api/adminService';
import {
  createReportSchema,
  updateReportStatusSchema,
} from '../src/utils/validation/report.schemas';
import { suspendUserSchema } from '../src/utils/validation/admin.schemas';
import { REPORT_REASONS } from '../src/types/report.types';

export async function runSlice7UnitTests(): Promise<{
  name: string;
  passed: boolean;
  error?: string;
}> {
  const suiteName = 'Notifications Center, Abuse Reports & Admin Console (Slice 7)';
  try {
    console.log(`\n--- RUNNING ${suiteName} ---`);

    // -------------------------------------------------------------------------
    // TEST 1: createReportSchema Validation
    // -------------------------------------------------------------------------
    const validPropertyReport = {
      propertyId: '11111111-2222-3333-4444-555555555555',
      reason: 'FRAUD',
      description: 'Host requested offline wire transfer before inspection.',
    };
    const propReportResult = createReportSchema.safeParse(validPropertyReport);
    if (!propReportResult.success) {
      throw new Error(`Valid property report failed validation: ${propReportResult.error.message}`);
    }

    const validUserReport = {
      reportedUserId: '66666666-7777-8888-9999-000000000000',
      reason: 'HARASSMENT',
      description: 'User sent threatening messages in chat.',
    };
    const userReportResult = createReportSchema.safeParse(validUserReport);
    if (!userReportResult.success) {
      throw new Error(`Valid user report failed validation: ${userReportResult.error.message}`);
    }

    // Invalid: both propertyId and reportedUserId provided
    const bothTargetsResult = createReportSchema.safeParse({
      propertyId: '11111111-2222-3333-4444-555555555555',
      reportedUserId: '66666666-7777-8888-9999-000000000000',
      reason: 'SPAM',
    });
    if (bothTargetsResult.success) {
      throw new Error('createReportSchema should reject payloads with both propertyId and reportedUserId.');
    }

    // Invalid: neither target provided
    const neitherTargetResult = createReportSchema.safeParse({
      reason: 'SPAM',
      description: 'No target.',
    });
    if (neitherTargetResult.success) {
      throw new Error('createReportSchema should reject payloads without any target.');
    }

    // Invalid: reason not in enum
    const invalidReasonResult = createReportSchema.safeParse({
      propertyId: '11111111-2222-3333-4444-555555555555',
      reason: 'NOT_A_REAL_REASON',
    });
    if (invalidReasonResult.success) {
      throw new Error('createReportSchema should reject non-controlled reasons.');
    }

    // Invalid: description > 2000 chars
    const oversizedDescResult = createReportSchema.safeParse({
      propertyId: '11111111-2222-3333-4444-555555555555',
      reason: 'OTHER',
      description: 'a'.repeat(2001),
    });
    if (oversizedDescResult.success) {
      throw new Error('createReportSchema should reject descriptions exceeding 2000 characters.');
    }

    console.log('  ✓ Test 1: createReportSchema enforces controlled reasons and target invariants.');

    // -------------------------------------------------------------------------
    // TEST 2: updateReportStatusSchema Validation
    // -------------------------------------------------------------------------
    const validUpdate = updateReportStatusSchema.safeParse({
      status: 'RESOLVED',
      resolutionNotes: 'Verified fraudulent listing and removed from search feed.',
    });
    if (!validUpdate.success) {
      throw new Error(`Valid update report status failed: ${validUpdate.error.message}`);
    }

    const invalidStatus = updateReportStatusSchema.safeParse({
      status: 'INVALID_STATUS',
    });
    if (invalidStatus.success) {
      throw new Error('updateReportStatusSchema should reject invalid status values.');
    }

    console.log('  ✓ Test 2: updateReportStatusSchema correctly validates admin moderation inputs.');

    // -------------------------------------------------------------------------
    // TEST 3: Notification API Service Endpoint Contracts
    // -------------------------------------------------------------------------
    const originalRequest = apiClient.request;
    const interceptedCalls: Array<{ endpoint: string; options: any }> = [];

    apiClient.request = async (endpoint: string, options: any) => {
      interceptedCalls.push({ endpoint, options });
      return { success: true, data: { unreadCount: 3, count: 5 } } as any;
    };

    // 1. List notifications
    await notificationService.listNotifications({ page: 2, limit: 15, isRead: false });
    const listCall = interceptedCalls[interceptedCalls.length - 1];
    if (
      listCall.endpoint !== '/notifications?page=2&limit=15&isRead=false' ||
      listCall.options.method !== 'GET' ||
      !listCall.options.requiresAuth
    ) {
      throw new Error(`Unexpected notificationService.listNotifications call: ${JSON.stringify(listCall)}`);
    }

    // 2. Unread count
    await notificationService.getUnreadCount();
    const countCall = interceptedCalls[interceptedCalls.length - 1];
    if (
      countCall.endpoint !== '/notifications/unread-count' ||
      countCall.options.method !== 'GET' ||
      !countCall.options.requiresAuth
    ) {
      throw new Error(`Unexpected notificationService.getUnreadCount call: ${JSON.stringify(countCall)}`);
    }

    // 3. Mark all read
    await notificationService.markAllAsRead();
    const markAllCall = interceptedCalls[interceptedCalls.length - 1];
    if (
      markAllCall.endpoint !== '/notifications/read-all' ||
      markAllCall.options.method !== 'PATCH' ||
      !markAllCall.options.requiresAuth
    ) {
      throw new Error(`Unexpected notificationService.markAllAsRead call: ${JSON.stringify(markAllCall)}`);
    }

    // 4. Mark single read
    await notificationService.markAsRead('notif-123');
    const singleReadCall = interceptedCalls[interceptedCalls.length - 1];
    if (
      singleReadCall.endpoint !== '/notifications/notif-123/read' ||
      singleReadCall.options.method !== 'PATCH' ||
      !singleReadCall.options.requiresAuth
    ) {
      throw new Error(`Unexpected notificationService.markAsRead call: ${JSON.stringify(singleReadCall)}`);
    }

    // 5. Delete notification
    await notificationService.deleteNotification('notif-123');
    const deleteCall = interceptedCalls[interceptedCalls.length - 1];
    if (
      deleteCall.endpoint !== '/notifications/notif-123' ||
      deleteCall.options.method !== 'DELETE' ||
      !deleteCall.options.requiresAuth
    ) {
      throw new Error(`Unexpected notificationService.deleteNotification call: ${JSON.stringify(deleteCall)}`);
    }

    console.log('  ✓ Test 3: notificationService dispatches accurate endpoints & HTTP verbs.');

    // -------------------------------------------------------------------------
    // TEST 4: Abuse Report API Service Contracts
    // -------------------------------------------------------------------------
    // Create report
    await reportService.createReport({
      propertyId: '11111111-2222-3333-4444-555555555555',
      reason: 'SPAM',
      description: 'Repeated ads.',
    });
    const createReportCall = interceptedCalls[interceptedCalls.length - 1];
    if (
      createReportCall.endpoint !== '/reports' ||
      createReportCall.options.method !== 'POST' ||
      !createReportCall.options.requiresAuth
    ) {
      throw new Error(`Unexpected reportService.createReport call: ${JSON.stringify(createReportCall)}`);
    }

    // List admin reports
    await reportService.listAdminReports({ status: 'PENDING', targetType: 'PROPERTY' });
    const listAdminReportsCall = interceptedCalls[interceptedCalls.length - 1];
    if (
      !listAdminReportsCall.endpoint.startsWith('/admin/reports') ||
      !listAdminReportsCall.endpoint.includes('status=PENDING') ||
      !listAdminReportsCall.endpoint.includes('targetType=PROPERTY') ||
      listAdminReportsCall.options.method !== 'GET' ||
      !listAdminReportsCall.options.requiresAuth
    ) {
      throw new Error(`Unexpected reportService.listAdminReports call: ${JSON.stringify(listAdminReportsCall)}`);
    }

    // Update admin report status
    await reportService.updateAdminReportStatus('report-999', { status: 'RESOLVED', resolutionNotes: 'Closed.' });
    const updateReportCall = interceptedCalls[interceptedCalls.length - 1];
    if (
      updateReportCall.endpoint !== '/admin/reports/report-999' ||
      updateReportCall.options.method !== 'PATCH' ||
      !updateReportCall.options.requiresAuth
    ) {
      throw new Error(`Unexpected reportService.updateAdminReportStatus call: ${JSON.stringify(updateReportCall)}`);
    }

    console.log('  ✓ Test 4: reportService dispatches accurate report endpoints & HTTP verbs.');

    // -------------------------------------------------------------------------
    // TEST 5: Admin API Service Contracts
    // -------------------------------------------------------------------------
    // List users
    await adminService.listUsers({ search: 'chidi', role: 'LANDLORD', isSuspended: false });
    const listUsersCall = interceptedCalls[interceptedCalls.length - 1];
    if (
      !listUsersCall.endpoint.startsWith('/admin/users') ||
      !listUsersCall.endpoint.includes('search=chidi') ||
      !listUsersCall.endpoint.includes('role=LANDLORD') ||
      !listUsersCall.endpoint.includes('isSuspended=false') ||
      listUsersCall.options.method !== 'GET' ||
      !listUsersCall.options.requiresAuth
    ) {
      throw new Error(`Unexpected adminService.listUsers call: ${JSON.stringify(listUsersCall)}`);
    }

    // Get user details
    await adminService.getUserDetails('user-456');
    const getUserCall = interceptedCalls[interceptedCalls.length - 1];
    if (
      getUserCall.endpoint !== '/admin/users/user-456' ||
      getUserCall.options.method !== 'GET' ||
      !getUserCall.options.requiresAuth
    ) {
      throw new Error(`Unexpected adminService.getUserDetails call: ${JSON.stringify(getUserCall)}`);
    }

    // Suspend user
    await adminService.suspendUser('user-456', { reason: 'Violation of marketplace rules.' });
    const suspendCall = interceptedCalls[interceptedCalls.length - 1];
    if (
      suspendCall.endpoint !== '/admin/users/user-456/suspend' ||
      suspendCall.options.method !== 'POST' ||
      !suspendCall.options.requiresAuth
    ) {
      throw new Error(`Unexpected adminService.suspendUser call: ${JSON.stringify(suspendCall)}`);
    }

    // Unsuspend user
    await adminService.unsuspendUser('user-456');
    const unsuspendCall = interceptedCalls[interceptedCalls.length - 1];
    if (
      unsuspendCall.endpoint !== '/admin/users/user-456/unsuspend' ||
      unsuspendCall.options.method !== 'POST' ||
      !unsuspendCall.options.requiresAuth
    ) {
      throw new Error(`Unexpected adminService.unsuspendUser call: ${JSON.stringify(unsuspendCall)}`);
    }

    // Restore original apiClient.request
    apiClient.request = originalRequest;

    console.log('  ✓ Test 5: adminService correctly executes user management & suspension requests.');

    console.log(`\n--- ${suiteName} ALL TESTS PASSED ---`);
    return { name: suiteName, passed: true };
  } catch (err) {
    return {
      name: suiteName,
      passed: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
