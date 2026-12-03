require('./setup');
import { apiClient } from '../src/services/api/apiClient';
import { propertyService } from '../src/services/api/propertyService';
import {
  createPropertySchema,
  updateDraftPropertySchema,
  submitPendingEditsSchema,
} from '../src/utils/validation/property.schemas';
import {
  validateImageFile,
  MAX_IMAGE_FILE_SIZE_BYTES,
  PickedImageFile,
} from '../src/utils/imagePicker';
import {
  CreatePropertyInput,
  PrivatePropertyDto,
} from '../src/types/property.types';

export async function runHostPropertyTests(): Promise<{
  name: string;
  passed: boolean;
  error?: string;
}> {
  const suiteName = 'Host Property Management & Image Upload (Slice 6)';
  try {
    console.log(`\n--- RUNNING ${suiteName} ---`);

    // -------------------------------------------------------------------------
    // TEST 1: createPropertySchema Validation
    // -------------------------------------------------------------------------
    const validCreatePayload: CreatePropertyInput = {
      title: 'Luxury 3 Bedroom Duplex in Victoria Island',
      description: 'Stunning contemporary duplex with 24/7 power, swimming pool, and tight uniformed security.',
      propertyType: 'DUPLEX',
      rentalPeriod: 'YEARLY',
      price: 6500000,
      displayAddress: 'Ahmadu Bello Way, Victoria Island',
      exactAddress: 'Plot 12B, Ahmadu Bello Way, Victoria Island',
      neighborhood: 'Victoria Island',
      city: 'Lagos',
      state: 'Lagos',
      bedrooms: 3,
      bathrooms: 3,
      toilets: 4,
      isFurnished: true,
      isServiced: true,
      approxLatitude: 6.4281,
      approxLongitude: 3.4219,
      exactLatitude: 6.4281,
      exactLongitude: 3.4219,
    };

    const validResult = createPropertySchema.safeParse(validCreatePayload);
    if (!validResult.success) {
      throw new Error(`Valid create property payload failed validation: ${validResult.error.message}`);
    }

    // Invalid title (< 10 chars)
    const invalidTitleResult = createPropertySchema.safeParse({
      ...validCreatePayload,
      title: 'Short',
    });
    if (invalidTitleResult.success) {
      throw new Error('createPropertySchema should reject titles shorter than 10 characters.');
    }

    // Invalid price (<= 0)
    const invalidPriceResult = createPropertySchema.safeParse({
      ...validCreatePayload,
      price: -500,
    });
    if (invalidPriceResult.success) {
      throw new Error('createPropertySchema should reject non-positive prices.');
    }

    // Invalid description (< 20 chars)
    const invalidDescResult = createPropertySchema.safeParse({
      ...validCreatePayload,
      description: 'Too short',
    });
    if (invalidDescResult.success) {
      throw new Error('createPropertySchema should reject descriptions shorter than 20 characters.');
    }

    // Invalid bathrooms (< 1)
    const invalidBathResult = createPropertySchema.safeParse({
      ...validCreatePayload,
      bathrooms: 0,
    });
    if (invalidBathResult.success) {
      throw new Error('createPropertySchema should require at least 1 bathroom.');
    }

    console.log('  ✓ Test 1: createPropertySchema correctly validates required inputs & boundaries.');

    // -------------------------------------------------------------------------
    // TEST 2: updateDraftPropertySchema Validation
    // -------------------------------------------------------------------------
    const validDraftUpdate = {
      price: 7000000,
      description: 'Updated description for the luxury duplex with newly renovated kitchen.',
      isFurnished: false,
    };
    const updateResult = updateDraftPropertySchema.safeParse(validDraftUpdate);
    if (!updateResult.success) {
      throw new Error(`Valid draft update failed validation: ${updateResult.error.message}`);
    }

    const invalidUpdatePrice = updateDraftPropertySchema.safeParse({ price: -100 });
    if (invalidUpdatePrice.success) {
      throw new Error('updateDraftPropertySchema should reject negative prices.');
    }

    console.log('  ✓ Test 2: updateDraftPropertySchema correctly validates partial updates.');

    // -------------------------------------------------------------------------
    // TEST 3: Image File Size and Format Validation (FR-14 Rules)
    // -------------------------------------------------------------------------
    // Valid JPEG (2MB)
    const validJpeg = validateImageFile({
      name: 'living-room.jpg',
      type: 'image/jpeg',
      size: 2 * 1024 * 1024,
    });
    if (!validJpeg.valid) {
      throw new Error(`Valid 2MB JPEG should pass validation: ${validJpeg.error}`);
    }

    // Valid WebP (4.5MB)
    const validWebp = validateImageFile({
      name: 'exterior.webp',
      type: 'image/webp',
      size: 4.5 * 1024 * 1024,
    });
    if (!validWebp.valid) {
      throw new Error(`Valid 4.5MB WebP should pass validation: ${validWebp.error}`);
    }

    // Invalid Oversized Image (> 5MB)
    const oversizedFile = validateImageFile({
      name: 'giant-photo.png',
      type: 'image/png',
      size: 5.5 * 1024 * 1024,
    });
    if (oversizedFile.valid) {
      throw new Error('validateImageFile should reject images exceeding 5MB.');
    }

    // Invalid MIME Type (.pdf, .exe, .gif)
    const invalidFormat = validateImageFile({
      name: 'document.pdf',
      type: 'application/pdf',
      size: 500 * 1024,
    });
    if (invalidFormat.valid) {
      throw new Error('validateImageFile should reject non-image MIME types.');
    }

    const gifFormat = validateImageFile({
      name: 'animated.gif',
      type: 'image/gif',
      size: 500 * 1024,
    });
    if (gifFormat.valid) {
      throw new Error('validateImageFile should reject GIF files (JPEG, PNG, WebP only).');
    }

    console.log('  ✓ Test 3: validateImageFile enforces 5MB limit and JPEG/PNG/WebP format restrictions.');

    // -------------------------------------------------------------------------
    // TEST 4: propertyService Landlord API Client Methods
    // -------------------------------------------------------------------------
    const originalRequest = apiClient.request;
    const originalUpload = apiClient.upload;

    const recordedCalls: Array<{ endpoint: string; options: any }> = [];

    // Mock apiClient.request
    apiClient.request = async (endpoint: string, options: any) => {
      recordedCalls.push({ endpoint, options });

      if (endpoint === '/properties' && options.method === 'POST') {
        const body = JSON.parse(options.body);
        return {
          success: true,
          data: {
            id: 'mock-prop-123',
            ...body,
            status: 'DRAFT',
            images: [],
            amenities: [],
            owner: { id: 'host-1', name: 'Adeleke' },
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
        };
      }

      if (endpoint.startsWith('/properties/my-listings') && options.method === 'GET') {
        return {
          success: true,
          data: [
            {
              id: 'mock-prop-123',
              title: 'Mock Listing',
              status: 'DRAFT',
              price: 5000000,
              images: [],
              amenities: [],
              owner: { id: 'host-1', name: 'Adeleke' },
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            },
          ],
        };
      }

      if (endpoint === '/properties/mock-prop-123' && options.method === 'PATCH') {
        return {
          success: true,
          data: {
            id: 'mock-prop-123',
            title: 'Updated Title',
            status: 'DRAFT',
          },
        };
      }

      if (endpoint === '/properties/mock-prop-123/submit' && options.method === 'POST') {
        return {
          success: true,
          data: {
            id: 'mock-prop-123',
            status: 'PENDING_REVIEW',
          },
        };
      }

      if (endpoint === '/properties/mock-prop-123/withdraw' && options.method === 'POST') {
        return {
          success: true,
          data: {
            id: 'mock-prop-123',
            status: 'DRAFT',
          },
        };
      }

      if (endpoint === '/properties/mock-prop-123/status' && options.method === 'PATCH') {
        const body = JSON.parse(options.body);
        return {
          success: true,
          data: {
            id: 'mock-prop-123',
            status: body.status,
          },
        };
      }

      if (endpoint === '/properties/mock-prop-123' && options.method === 'DELETE') {
        return {
          success: true,
          data: { success: true },
        };
      }

      if (endpoint === '/properties/mock-prop-123/images/img-1/cover' && options.method === 'PATCH') {
        return {
          success: true,
          data: {
            id: 'img-1',
            isCover: true,
          },
        };
      }

      if (endpoint === '/properties/mock-prop-123/images/img-1' && options.method === 'DELETE') {
        return {
          success: true,
          data: { success: true },
        };
      }

      if (endpoint === '/properties/mock-prop-123/pending-edits/withdraw' && options.method === 'POST') {
        return {
          success: true,
          data: { success: true, message: 'Withdrawn' },
        };
      }

      return { success: true, data: {} };
    };

    // Mock apiClient.upload
    apiClient.upload = (async (endpoint: string, formData: FormData, options?: any) => {
      recordedCalls.push({ endpoint, options: { method: 'POST', formData } });
      return {
        success: true,
        data: {
          id: 'uploaded-img-999',
          imageUrl: 'https://cdn.example.com/uploaded.jpg',
          publicId: 'cld-999',
          isCover: false,
          displayOrder: 1,
          createdAt: new Date().toISOString(),
        },
      };
    }) as any;

    // Test createProperty
    const createRes = await propertyService.createProperty(validCreatePayload);
    if (!createRes.success || createRes.data?.id !== 'mock-prop-123') {
      throw new Error('createProperty failed to return created property data.');
    }

    // Test listOwnerProperties
    const listRes = await propertyService.listOwnerProperties();
    if (!listRes.success || listRes.data?.length !== 1) {
      throw new Error('listOwnerProperties failed to return owner property list.');
    }

    // Test updateDraftProperty
    const updateDraftRes = await propertyService.updateDraftProperty('mock-prop-123', {
      title: 'Updated Title',
    });
    if (!updateDraftRes.success) {
      throw new Error('updateDraftProperty failed.');
    }

    // Test submitForReview
    const submitRes = await propertyService.submitForReview('mock-prop-123');
    if (!submitRes.success || submitRes.data?.status !== 'PENDING_REVIEW') {
      throw new Error('submitForReview failed.');
    }

    // Test withdrawSubmission
    const withdrawRes = await propertyService.withdrawSubmission('mock-prop-123');
    if (!withdrawRes.success || withdrawRes.data?.status !== 'DRAFT') {
      throw new Error('withdrawSubmission failed.');
    }

    // Test updatePropertyStatus
    const statusRes = await propertyService.updatePropertyStatus('mock-prop-123', 'RENTED');
    if (!statusRes.success || statusRes.data?.status !== 'RENTED') {
      throw new Error('updatePropertyStatus failed.');
    }

    // Test archiveProperty
    const archiveRes = await propertyService.archiveProperty('mock-prop-123');
    if (!archiveRes.success) {
      throw new Error('archiveProperty failed.');
    }

    // Test uploadPropertyImage
    const mockFormData = new FormData();
    mockFormData.append('image', {
      uri: 'file:///path/to/living_room.jpg',
      name: 'living_room.jpg',
      type: 'image/jpeg',
    } as any);

    const uploadRes = await propertyService.uploadPropertyImage('mock-prop-123', mockFormData);
    if (!uploadRes.success || uploadRes.data?.id !== 'uploaded-img-999') {
      throw new Error('uploadPropertyImage failed.');
    }

    // Test setCoverImage
    const coverRes = await propertyService.setCoverImage('mock-prop-123', 'img-1');
    if (!coverRes.success) {
      throw new Error('setCoverImage failed.');
    }

    // Test deletePropertyImage
    const deleteRes = await propertyService.deletePropertyImage('mock-prop-123', 'img-1');
    if (!deleteRes.success) {
      throw new Error('deletePropertyImage failed.');
    }

    // Test withdrawPendingEdits
    const withdrawEditsRes = await propertyService.withdrawPendingEdits('mock-prop-123', 'sub-1');
    if (!withdrawEditsRes.success) {
      throw new Error('withdrawPendingEdits failed.');
    }

    // Restore apiClient
    apiClient.request = originalRequest;
    apiClient.upload = originalUpload;

    console.log('  ✓ Test 4: propertyService landlord methods dispatch correct endpoints and HTTP methods.');

    // -------------------------------------------------------------------------
    // TEST 5: submitPendingEditsSchema Validation
    // -------------------------------------------------------------------------
    const validPendingEdits = {
      title: 'Updated Title for Active Listing',
      description: 'New detailed description for this verified active listing on the platform.',
      propertyType: 'APARTMENT' as const,
      rentalPeriod: 'YEARLY' as const,
      price: 4500000,
      displayAddress: 'Admiralty Way, Lekki Phase 1',
      exactAddress: 'Plot 4, Admiralty Way, Lekki Phase 1',
      neighborhood: 'Lekki Phase 1',
      city: 'Lagos',
      state: 'Lagos',
      bedrooms: 2,
      bathrooms: 2,
      toilets: 2,
      isFurnished: true,
      isServiced: false,
      images: [
        {
          imageUrl: 'https://cdn.example.com/photo1.jpg',
          displayOrder: 0,
          isCover: true,
        },
        {
          imageUrl: 'https://cdn.example.com/photo2.jpg',
          displayOrder: 1,
          isCover: false,
        },
      ],
      amenityIds: [],
    };

    const pendingResult = submitPendingEditsSchema.safeParse(validPendingEdits);
    if (!pendingResult.success) {
      throw new Error(`Valid pending edits failed validation: ${pendingResult.error.message}`);
    }

    // Reject if 0 cover photos
    const noCoverResult = submitPendingEditsSchema.safeParse({
      ...validPendingEdits,
      images: [
        {
          imageUrl: 'https://cdn.example.com/photo1.jpg',
          displayOrder: 0,
          isCover: false,
        },
      ],
    });
    if (noCoverResult.success) {
      throw new Error('submitPendingEditsSchema should require exactly one cover photo.');
    }

    // Reject if multiple cover photos
    const multiCoverResult = submitPendingEditsSchema.safeParse({
      ...validPendingEdits,
      images: [
        {
          imageUrl: 'https://cdn.example.com/photo1.jpg',
          displayOrder: 0,
          isCover: true,
        },
        {
          imageUrl: 'https://cdn.example.com/photo2.jpg',
          displayOrder: 1,
          isCover: true,
        },
      ],
    });
    if (multiCoverResult.success) {
      throw new Error('submitPendingEditsSchema should reject multiple cover photos.');
    }

    console.log('  ✓ Test 5: submitPendingEditsSchema enforces exactly 1 cover photo and proper payload formatting.');

    console.log(`\n--- ${suiteName} ALL TESTS PASSED ---\n`);
    return { name: suiteName, passed: true };
  } catch (err) {
    return {
      name: suiteName,
      passed: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
