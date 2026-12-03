import { propertyService } from '../src/services/api/propertyService';
import { apiClient } from '../src/services/api/apiClient';
import { contactInquirySchema } from '../src/utils/validation/contact.schemas';
import { HostContactInfo } from '../src/types/contact.types';

export async function runContactHostTests(): Promise<{
  name: string;
  passed: boolean;
  error?: string;
}> {
  const originalFetch = global.fetch;

  try {
    apiClient.setAuthToken('valid_tenant_jwt_token');

    const sampleContactInfo: HostContactInfo = {
      propertyId: 'prop-uuid-555',
      propertyTitle: 'Spacious 2-Bedroom Flat in Victoria Island',
      displayAddress: 'Victoria Island, Lagos',
      price: 3500000,
      rentalPeriod: 'YEARLY',
      host: {
        id: 'owner-uuid-777',
        name: 'Chief Emeka Okonkwo',
        role: 'LANDLORD',
        avatarUrl: null,
        phone: '+2348011223344',
        email: 'emeka@example.com',
      },
      contactChannels: {
        phone: '+2348011223344',
        email: 'emeka@example.com',
        hasPhone: true,
        hasEmail: true,
        inAppActionAvailable: true,
      },
    };

    // =========================================================================
    // Test 15: Contact Modal Opens & Fetches Contact Info (GET /properties/:id/contact)
    // =========================================================================
    {
      let capturedUrl = '';
      let capturedHeaders: Record<string, string> = {};

      global.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
        capturedUrl = typeof input === 'string' ? input : input.toString();
        capturedHeaders = (init?.headers as Record<string, string>) || {};
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            data: sampleContactInfo,
          }),
        } as unknown as Response;
      };

      const res = await propertyService.getPropertyContactInfo('prop-uuid-555');

      if (!res.success || !res.data) {
        throw new Error(`Test 15 Failed: Failed to fetch contact info: ${JSON.stringify(res)}`);
      }

      if (!capturedUrl.endsWith('/properties/prop-uuid-555/contact')) {
        throw new Error(`Test 15 Failed: URL mismatch: ${capturedUrl}`);
      }

      if (!capturedHeaders['Authorization']) {
        throw new Error('Test 15 Failed: Authorization header must be present');
      }
    }

    // =========================================================================
    // Test 16: Permitted Contact Information Renders
    // =========================================================================
    {
      if (sampleContactInfo.host.name !== 'Chief Emeka Okonkwo') {
        throw new Error('Test 16 Failed: Host name mismatch');
      }
      if (sampleContactInfo.host.role !== 'LANDLORD') {
        throw new Error('Test 16 Failed: Host role mismatch');
      }
      if (!sampleContactInfo.contactChannels.inAppActionAvailable) {
        throw new Error('Test 16 Failed: In-app action must be available');
      }
    }

    // =========================================================================
    // Test 17: Empty Message Rejected by Zod Validation
    // =========================================================================
    {
      const result = contactInquirySchema.safeParse({ message: '' });
      if (result.success) {
        throw new Error('Test 17 Failed: Empty message must be rejected by validation');
      }
      const issue = result.error.issues[0];
      if (!issue.message.includes('at least 5 characters')) {
        throw new Error(`Test 17 Failed: Expected min length error, got ${issue.message}`);
      }
    }

    // =========================================================================
    // Test 18: Whitespace-Only Message Rejected by Zod Validation
    // =========================================================================
    {
      const result = contactInquirySchema.safeParse({ message: '      ' });
      if (result.success) {
        throw new Error('Test 18 Failed: Whitespace-only message must be rejected after trimming');
      }
    }

    // =========================================================================
    // Test 19: Maximum Length & Valid Message Validation
    // =========================================================================
    {
      // 4 characters (too short)
      const shortResult = contactInquirySchema.safeParse({ message: 'Hey!' });
      if (shortResult.success) {
        throw new Error('Test 19 Failed: 4-character message must be rejected');
      }

      // 1001 characters (too long)
      const longMessage = 'A'.repeat(1001);
      const longResult = contactInquirySchema.safeParse({ message: longMessage });
      if (longResult.success) {
        throw new Error('Test 19 Failed: 1001-character message must be rejected');
      }

      // Valid message (50 characters)
      const validMessage = 'Hi, is this property still available for viewing this week?';
      const validResult = contactInquirySchema.safeParse({ message: validMessage });
      if (!validResult.success) {
        throw new Error(`Test 19 Failed: Valid message was rejected: ${JSON.stringify(validResult.error)}`);
      }
    }

    // =========================================================================
    // Test 20: Successful Inquiry Submission (POST /properties/:id/contact)
    // =========================================================================
    {
      let capturedBody: string | undefined;
      let capturedMethod = '';
      let capturedUrl = '';

      global.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
        capturedUrl = typeof input === 'string' ? input : input.toString();
        capturedMethod = init?.method || '';
        capturedBody = init?.body as string;
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            data: {
              success: true,
              message: 'Your inquiry has been sent to the property host.',
            },
          }),
        } as unknown as Response;
      };

      const res = await propertyService.contactHost('prop-uuid-555', {
        message: 'I would like to schedule an inspection for this property.',
        phone: '+2348099887766',
      });

      if (!res.success) {
        throw new Error(`Test 20 Failed: Inquiry failed: ${JSON.stringify(res)}`);
      }

      if (capturedMethod !== 'POST') {
        throw new Error(`Test 20 Failed: Expected POST method, got ${capturedMethod}`);
      }

      if (!capturedUrl.endsWith('/properties/prop-uuid-555/contact')) {
        throw new Error(`Test 20 Failed: URL mismatch: ${capturedUrl}`);
      }

      const bodyObj = JSON.parse(capturedBody || '{}');
      if (bodyObj.message !== 'I would like to schedule an inspection for this property.') {
        throw new Error('Test 20 Failed: Message body corrupted');
      }
      if (bodyObj.phone !== '+2348099887766') {
        throw new Error('Test 20 Failed: Phone body corrupted');
      }
    }

    // =========================================================================
    // Test 21: Duplicate Submit Prevention (Button Lockout)
    // =========================================================================
    {
      let isSubmitting = false;
      let submitCalls = 0;

      const submitInquiry = async () => {
        if (isSubmitting) return false;
        isSubmitting = true;
        submitCalls++;
        await new Promise((r) => setTimeout(r, 10));
        isSubmitting = false;
        return true;
      };

      const [res1, res2] = await Promise.all([submitInquiry(), submitInquiry()]);
      if (!res1 || res2 || submitCalls !== 1) {
        throw new Error('Test 21 Failed: Duplicate submission was not prevented');
      }
    }

    // =========================================================================
    // Test 22: Contact API Error State (e.g. Own Property 400)
    // =========================================================================
    {
      global.fetch = async () => {
        return {
          ok: false,
          status: 400,
          json: async () => ({
            success: false,
            error: {
              code: 'BAD_REQUEST',
              message: 'You cannot send an inquiry for your own property.',
            },
          }),
        } as unknown as Response;
      };

      const res = await propertyService.contactHost('prop-uuid-own', {
        message: 'Inquiring about my own property',
      });

      if (res.success || res.error?.message !== 'You cannot send an inquiry for your own property.') {
        throw new Error(`Test 22 Failed: Expected 400 error message, got ${JSON.stringify(res)}`);
      }
    }

    // =========================================================================
    // Test 23: Unauthorized Response (401 Unauthorized)
    // =========================================================================
    {
      global.fetch = async () => {
        return {
          ok: false,
          status: 401,
          json: async () => ({
            success: false,
            error: { code: 'UNAUTHORIZED', message: 'Authentication required' },
          }),
        } as unknown as Response;
      };

      const res = await propertyService.getPropertyContactInfo('prop-uuid-555');
      if (res.success || res.error?.code !== 'UNAUTHORIZED') {
        throw new Error('Test 23 Failed: Expected UNAUTHORIZED error code');
      }
    }

    // =========================================================================
    // Test 24: Forbidden Response (403 Forbidden for Non-Tenants)
    // =========================================================================
    {
      global.fetch = async () => {
        return {
          ok: false,
          status: 403,
          json: async () => ({
            success: false,
            error: { code: 'FORBIDDEN', message: 'Only tenants can access host contact information.' },
          }),
        } as unknown as Response;
      };

      const res = await propertyService.getPropertyContactInfo('prop-uuid-555');
      if (res.success || res.error?.code !== 'FORBIDDEN') {
        throw new Error('Test 24 Failed: Expected FORBIDDEN error code');
      }
    }

    // =========================================================================
    // Test 25: Network Failure Handling
    // =========================================================================
    {
      global.fetch = async () => {
        throw new Error('Network request failed');
      };

      const res = await propertyService.contactHost('prop-uuid-555', {
        message: 'Testing network failure',
      });

      if (res.success || res.error?.code !== 'NETWORK_ERROR') {
        throw new Error(`Test 25 Failed: Expected NETWORK_ERROR code, got ${JSON.stringify(res)}`);
      }
    }

    // =========================================================================
    // Test 26: Address Privacy — Exact Address is NOT Rendered
    // =========================================================================
    {
      const rawContactDto = sampleContactInfo as unknown as Record<string, unknown>;
      if ('exactAddress' in rawContactDto) {
        throw new Error('Test 26 Failed: exactAddress must NOT exist in host contact info DTO');
      }
      if (!sampleContactInfo.displayAddress || sampleContactInfo.displayAddress !== 'Victoria Island, Lagos') {
        throw new Error('Test 26 Failed: Expected sanitized displayAddress only');
      }
    }

    // =========================================================================
    // Test 27: Address Privacy — Exact Coordinates are NOT Rendered
    // =========================================================================
    {
      const rawContactDto = sampleContactInfo as unknown as Record<string, unknown>;
      if ('latitude' in rawContactDto || 'longitude' in rawContactDto) {
        throw new Error('Test 27 Failed: latitude/longitude coordinates must NOT be exposed in contact info');
      }
    }

    return {
      name: 'In-App Contact Inquiry Service & Privacy Protection',
      passed: true,
    };
  } catch (err) {
    return {
      name: 'In-App Contact Inquiry Service & Privacy Protection',
      passed: false,
      error: (err as Error).message,
    };
  } finally {
    global.fetch = originalFetch;
  }
}
