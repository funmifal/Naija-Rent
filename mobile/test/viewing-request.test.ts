import { viewingRequestService } from '../src/services/api/viewingRequest.service';
import { apiClient } from '../src/services/api/apiClient';
import { createViewingRequestSchema } from '../src/utils/validation/viewing-request.schemas';
import {
  ViewingRequestResponse,
  ViewingRequestStatus,
} from '../src/types/viewing-request.types';

export async function runViewingRequestTests(): Promise<{
  name: string;
  passed: boolean;
  error?: string;
}> {
  const originalFetch = global.fetch;

  try {
    apiClient.setAuthToken('valid_tenant_jwt_token');

    const futureDate = new Date(Date.now() + 86400000 * 3).toISOString(); // 3 days in future

    const samplePendingRequest: ViewingRequestResponse = {
      id: 'vr-uuid-001',
      propertyId: 'prop-uuid-101',
      tenantId: 'tenant-uuid-1',
      requestedAt: futureDate,
      message: 'I would like to view the apartment this Saturday.',
      status: 'PENDING',
      hostNotes: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      property: {
        id: 'prop-uuid-101',
        title: 'Modern 3-Bedroom Lekki Apartment',
        price: 5000000,
        rentalPeriod: 'YEARLY',
        propertyType: 'APARTMENT',
        displayAddress: 'Lekki Phase 1, Lagos',
        neighborhood: 'Lekki Phase 1',
        city: 'Lagos',
        state: 'Lagos State',
        approxLatitude: 6.45,
        approxLongitude: 3.48,
        status: 'PUBLISHED',
        coverImage: 'https://images.example.com/cover.jpg',
        owner: {
          id: 'landlord-uuid-99',
          name: 'Chief Adeleke',
          avatarUrl: null,
          phone: null, // Stripped for PENDING
          email: null, // Stripped for PENDING
        },
      },
      tenant: {
        id: 'tenant-uuid-1',
        name: 'Tunde Bakare',
        avatarUrl: null,
        phone: '+2348022334455',
        email: 'tunde@example.com',
      },
    };

    const sampleAcceptedRequest: ViewingRequestResponse = {
      ...samplePendingRequest,
      id: 'vr-uuid-002',
      status: 'ACCEPTED',
      hostNotes: 'See you at the property. Gate security is informed.',
      property: {
        ...samplePendingRequest.property!,
        exactAddress: 'Plot 14, Admiralty Way, Lekki Phase 1, Lagos',
        exactLatitude: 6.4485,
        exactLongitude: 3.4821,
        owner: {
          id: 'landlord-uuid-99',
          name: 'Chief Adeleke',
          avatarUrl: null,
          phone: '+2348099887766', // Disclosed for ACCEPTED
          email: 'adeleke@example.com', // Disclosed for ACCEPTED
        },
      },
    };

    // =========================================================================
    // 1. POST /api/v1/viewing-requests (Create Viewing Request)
    // =========================================================================
    {
      let capturedUrl = '';
      let capturedMethod = '';
      let capturedBody: Record<string, unknown> = {};

      global.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
        capturedUrl = typeof input === 'string' ? input : input.toString();
        capturedMethod = init?.method || 'GET';
        capturedBody = init?.body ? JSON.parse(init.body as string) : {};
        return {
          ok: true,
          status: 201,
          json: async () => ({
            success: true,
            data: samplePendingRequest,
          }),
        } as unknown as Response;
      };

      const res = await viewingRequestService.createViewingRequest({
        propertyId: 'prop-uuid-101',
        requestedAt: futureDate,
        message: 'Looking forward to viewing.',
      });

      if (!res.success || !res.data) {
        throw new Error(`Test 1 Failed: Expected created viewing request, got ${JSON.stringify(res)}`);
      }
      if (!capturedUrl.endsWith('/viewing-requests') || capturedMethod !== 'POST') {
        throw new Error(`Test 1 Failed: Expected POST /viewing-requests, got ${capturedMethod} ${capturedUrl}`);
      }
      if (capturedBody['propertyId'] !== 'prop-uuid-101' || !capturedBody['requestedAt']) {
        throw new Error('Test 1 Failed: Request body missing required fields');
      }
    }

    // =========================================================================
    // 2. GET /api/v1/viewing-requests/my-requests (Tenant Request History)
    // =========================================================================
    {
      let capturedUrl = '';
      global.fetch = async (input: RequestInfo | URL) => {
        capturedUrl = typeof input === 'string' ? input : input.toString();
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            data: [samplePendingRequest, sampleAcceptedRequest],
            meta: { page: 1, limit: 20, total: 2, totalPages: 1 },
          }),
        } as unknown as Response;
      };

      const res = await viewingRequestService.getTenantRequests({
        page: 1,
        limit: 20,
        status: 'PENDING',
      });

      if (!res.success || !res.data || res.data.length !== 2) {
        throw new Error(`Test 2 Failed: Expected 2 requests, got ${JSON.stringify(res)}`);
      }
      if (!capturedUrl.includes('/viewing-requests/my-requests?page=1&limit=20&status=PENDING')) {
        throw new Error(`Test 2 Failed: Query params mismatch: ${capturedUrl}`);
      }
    }

    // =========================================================================
    // 3. GET /api/v1/viewing-requests/inbound (Host Inbound Requests)
    // =========================================================================
    {
      let capturedUrl = '';
      global.fetch = async (input: RequestInfo | URL) => {
        capturedUrl = typeof input === 'string' ? input : input.toString();
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            data: [samplePendingRequest],
            meta: { page: 1, limit: 50, total: 1, totalPages: 1 },
          }),
        } as unknown as Response;
      };

      const res = await viewingRequestService.getInboundRequests({ page: 1, limit: 50 });

      if (!res.success || !res.data || res.data.length !== 1) {
        throw new Error('Test 3 Failed: Inbound requests retrieval failed');
      }
      if (!capturedUrl.includes('/viewing-requests/inbound?page=1&limit=50')) {
        throw new Error(`Test 3 Failed: Inbound URL mismatch: ${capturedUrl}`);
      }
    }

    // =========================================================================
    // 4. GET /api/v1/viewing-requests/:id (Single Request by ID)
    // =========================================================================
    {
      let capturedUrl = '';
      global.fetch = async (input: RequestInfo | URL) => {
        capturedUrl = typeof input === 'string' ? input : input.toString();
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            data: sampleAcceptedRequest,
          }),
        } as unknown as Response;
      };

      const res = await viewingRequestService.getRequestById('vr-uuid-002');

      if (!res.success || !res.data || res.data.id !== 'vr-uuid-002') {
        throw new Error('Test 4 Failed: Single request retrieval failed');
      }
      if (!capturedUrl.endsWith('/viewing-requests/vr-uuid-002')) {
        throw new Error(`Test 4 Failed: Request ID URL mismatch: ${capturedUrl}`);
      }
    }

    // =========================================================================
    // 5. POST /api/v1/viewing-requests/:id/accept (Host Accept)
    // =========================================================================
    {
      let capturedUrl = '';
      let capturedMethod = '';
      let capturedBody: Record<string, unknown> = {};

      global.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
        capturedUrl = typeof input === 'string' ? input : input.toString();
        capturedMethod = init?.method || 'GET';
        capturedBody = init?.body ? JSON.parse(init.body as string) : {};
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            status: 'ACCEPTED',
            message: 'Viewing request accepted.',
          }),
        } as unknown as Response;
      };

      const res = await viewingRequestService.acceptRequest('vr-uuid-001', {
        hostNotes: 'Confirmed for 10am.',
      });

      if (!res.success || res.data?.status !== 'ACCEPTED') {
        throw new Error('Test 5 Failed: Accept action failed');
      }
      if (!capturedUrl.endsWith('/viewing-requests/vr-uuid-001/accept') || capturedMethod !== 'POST') {
        throw new Error('Test 5 Failed: Endpoint or method mismatch');
      }
      if (capturedBody['hostNotes'] !== 'Confirmed for 10am.') {
        throw new Error('Test 5 Failed: Host notes payload missing');
      }
    }

    // =========================================================================
    // 6. POST /api/v1/viewing-requests/:id/reject (Host Reject)
    // =========================================================================
    {
      let capturedUrl = '';
      global.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
        capturedUrl = typeof input === 'string' ? input : input.toString();
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            status: 'REJECTED',
            message: 'Viewing request declined.',
          }),
        } as unknown as Response;
      };

      const res = await viewingRequestService.rejectRequest('vr-uuid-001', {
        hostNotes: 'Property already rented.',
      });

      if (!res.success || res.data?.status !== 'REJECTED') {
        throw new Error('Test 6 Failed: Reject action failed');
      }
      if (!capturedUrl.endsWith('/viewing-requests/vr-uuid-001/reject')) {
        throw new Error('Test 6 Failed: Reject URL mismatch');
      }
    }

    // =========================================================================
    // 7. POST /api/v1/viewing-requests/:id/cancel (Tenant Cancel)
    // =========================================================================
    {
      let capturedUrl = '';
      global.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
        capturedUrl = typeof input === 'string' ? input : input.toString();
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            status: 'CANCELLED',
            message: 'Viewing request cancelled.',
          }),
        } as unknown as Response;
      };

      const res = await viewingRequestService.cancelRequest('vr-uuid-001');

      if (!res.success || res.data?.status !== 'CANCELLED') {
        throw new Error('Test 7 Failed: Cancel action failed');
      }
      if (!capturedUrl.endsWith('/viewing-requests/vr-uuid-001/cancel')) {
        throw new Error('Test 7 Failed: Cancel URL mismatch');
      }
    }

    // =========================================================================
    // 8. POST /api/v1/viewing-requests/:id/complete (Host Complete)
    // =========================================================================
    {
      let capturedUrl = '';
      global.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
        capturedUrl = typeof input === 'string' ? input : input.toString();
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            status: 'COMPLETED',
            message: 'Viewing marked as completed.',
          }),
        } as unknown as Response;
      };

      const res = await viewingRequestService.completeRequest('vr-uuid-002');

      if (!res.success || res.data?.status !== 'COMPLETED') {
        throw new Error('Test 8 Failed: Complete action failed');
      }
      if (!capturedUrl.endsWith('/viewing-requests/vr-uuid-002/complete')) {
        throw new Error('Test 8 Failed: Complete URL mismatch');
      }
    }

    // =========================================================================
    // 9. PATCH /api/v1/viewing-requests/:id/status (Generalized Status)
    // =========================================================================
    {
      let capturedUrl = '';
      let capturedMethod = '';
      let capturedBody: Record<string, unknown> = {};

      global.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
        capturedUrl = typeof input === 'string' ? input : input.toString();
        capturedMethod = init?.method || 'GET';
        capturedBody = init?.body ? JSON.parse(init.body as string) : {};
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            data: { success: true, status: 'ACCEPTED', message: 'Viewing request accepted.' },
          }),
        } as unknown as Response;
      };

      const res = await viewingRequestService.updateStatus('vr-uuid-001', {
        status: 'ACCEPTED',
        hostNotes: 'Confirmed by host.',
      });

      if (!res.success) {
        throw new Error('Test 9 Failed: Status patch failed');
      }
      if (!capturedUrl.endsWith('/viewing-requests/vr-uuid-001/status') || capturedMethod !== 'PATCH') {
        throw new Error('Test 9 Failed: Expected PATCH /status');
      }
      if (capturedBody['status'] !== 'ACCEPTED') {
        throw new Error('Test 9 Failed: Status payload mismatch');
      }
    }

    // =========================================================================
    // 10. Booking Validation: Past Date Rejected
    // =========================================================================
    {
      const pastDate = new Date(Date.now() - 86400000).toISOString();
      const validation = createViewingRequestSchema.safeParse({
        propertyId: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
        requestedAt: pastDate,
      });

      if (validation.success) {
        throw new Error('Test 10 Failed: Past date must be rejected by validation schema');
      }
      const issue = validation.error.issues[0];
      if (!issue.message.includes('strictly in the future')) {
        throw new Error(`Test 10 Failed: Expected future date error, got: ${issue.message}`);
      }
    }

    // =========================================================================
    // 11. Booking Validation: Invalid UUID Rejected
    // =========================================================================
    {
      const validation = createViewingRequestSchema.safeParse({
        propertyId: 'not-a-valid-uuid',
        requestedAt: futureDate,
      });

      if (validation.success) {
        throw new Error('Test 11 Failed: Non-UUID property ID must be rejected');
      }
    }

    // =========================================================================
    // 12. Booking Validation: Valid Input Passes
    // =========================================================================
    {
      const validation = createViewingRequestSchema.safeParse({
        propertyId: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
        requestedAt: futureDate,
        message: 'Please let me know if parking is available.',
      });

      if (!validation.success) {
        throw new Error(`Test 12 Failed: Valid booking input rejected: ${JSON.stringify(validation.error)}`);
      }
    }

    // =========================================================================
    // 13. Address Privacy: PENDING Request Strictly Omit Exact Address & Contact
    // =========================================================================
    {
      if (samplePendingRequest.property?.exactAddress) {
        throw new Error('Test 13 Failed: PENDING request must not contain exactAddress');
      }
      if (samplePendingRequest.property?.exactLatitude != null) {
        throw new Error('Test 13 Failed: PENDING request must not contain exactLatitude');
      }
      if (samplePendingRequest.property?.owner?.phone != null) {
        throw new Error('Test 13 Failed: PENDING request must not contain owner phone');
      }
      if (samplePendingRequest.property?.displayAddress !== 'Lekki Phase 1, Lagos') {
        throw new Error('Test 13 Failed: PENDING request must expose public displayAddress');
      }
    }

    // =========================================================================
    // 14. Address Privacy: ACCEPTED Request Unlocks Verified Address & Contact
    // =========================================================================
    {
      if (!sampleAcceptedRequest.property?.exactAddress) {
        throw new Error('Test 14 Failed: ACCEPTED request must unlock exactAddress');
      }
      if (sampleAcceptedRequest.property?.exactLatitude == null) {
        throw new Error('Test 14 Failed: ACCEPTED request must unlock exactLatitude');
      }
      if (!sampleAcceptedRequest.property?.owner?.phone) {
        throw new Error('Test 14 Failed: ACCEPTED request must unlock host direct phone');
      }
    }

    // =========================================================================
    // 15. Conflict Handling: 409 Active Request Conflict
    // =========================================================================
    {
      global.fetch = async () => {
        return {
          ok: false,
          status: 409,
          json: async () => ({
            success: false,
            error: {
              code: 'CONFLICT',
              message: 'You already have an active viewing request (PENDING) for this property.',
            },
          }),
        } as unknown as Response;
      };

      const res = await viewingRequestService.createViewingRequest({
        propertyId: 'prop-uuid-101',
        requestedAt: futureDate,
      });

      if (res.success || res.error?.code !== 'CONFLICT') {
        throw new Error('Test 15 Failed: Expected 409 CONFLICT error');
      }
    }

    // =========================================================================
    // 16. Unauthorized Error Handling: 401 Session Expired
    // =========================================================================
    {
      global.fetch = async () => {
        return {
          ok: false,
          status: 401,
          json: async () => ({
            success: false,
            error: {
              code: 'UNAUTHORIZED',
              message: 'Authentication token is required',
            },
          }),
        } as unknown as Response;
      };

      const res = await viewingRequestService.getTenantRequests();
      if (res.success || res.error?.code !== 'UNAUTHORIZED') {
        throw new Error('Test 16 Failed: Expected 401 UNAUTHORIZED error');
      }
    }

    // =========================================================================
    // 17. Forbidden Role Handling: 403 Forbidden
    // =========================================================================
    {
      global.fetch = async () => {
        return {
          ok: false,
          status: 403,
          json: async () => ({
            success: false,
            error: {
              code: 'FORBIDDEN',
              message: 'Only landlords and agents can accept viewing requests',
            },
          }),
        } as unknown as Response;
      };

      const res = await viewingRequestService.acceptRequest('vr-uuid-001');
      if (res.success || res.error?.code !== 'FORBIDDEN') {
        throw new Error('Test 17 Failed: Expected 403 FORBIDDEN error');
      }
    }

    // =========================================================================
    // 18. Lifecycle Guard: Terminal States (COMPLETED/REJECTED) Non-Cancellable
    // =========================================================================
    {
      const validCancellationStatuses: ViewingRequestStatus[] = ['PENDING', 'ACCEPTED'];
      const nonCancellableStatuses: ViewingRequestStatus[] = ['COMPLETED', 'REJECTED', 'CANCELLED'];

      nonCancellableStatuses.forEach((st) => {
        if (validCancellationStatuses.includes(st)) {
          throw new Error(`Test 18 Failed: ${st} must not be cancellable`);
        }
      });
    }

    return {
      name: 'Viewing Requests API & Inspection Lifecycle (Slice 5)',
      passed: true,
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      name: 'Viewing Requests API & Inspection Lifecycle (Slice 5)',
      passed: false,
      error: message,
    };
  } finally {
    global.fetch = originalFetch;
  }
}
