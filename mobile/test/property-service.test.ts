import { buildPropertyQueryString, propertyService } from '../src/services/api/propertyService';
import { apiClient } from '../src/services/api/apiClient';
import { PropertyFilterParams } from '../src/types/property.types';

export async function runPropertyServiceTests(): Promise<{ name: string; passed: boolean; error?: string }> {
  try {
    // Test 1: Query String Serialization with Empty/Default Params
    const emptyQs = buildPropertyQueryString({});
    if (emptyQs !== '') {
      throw new Error(`Expected empty query string for empty params, got "${emptyQs}"`);
    }

    // Test 2: Query String Serialization with Comprehensive Filters
    const fullParams: PropertyFilterParams = {
      page: 2,
      limit: 15,
      q: 'Lekki Phase 1',
      city: 'Lagos',
      neighborhood: 'Lekki',
      state: 'Lagos State',
      propertyType: 'APARTMENT',
      rentalPeriod: 'YEARLY',
      minPrice: 1500000,
      maxPrice: 5000000,
      bedrooms: 3,
      bathrooms: 2,
      isFurnished: true,
      isServiced: false,
      amenityIds: 'amenity-uuid-1,amenity-uuid-2',
      sortBy: 'price',
      sortOrder: 'asc',
    };

    const qs = buildPropertyQueryString(fullParams);
    if (!qs.startsWith('?')) {
      throw new Error(`Query string must start with '?', got: ${qs}`);
    }

    const expectedParts = [
      'page=2',
      'limit=15',
      'q=Lekki%20Phase%201',
      'city=Lagos',
      'neighborhood=Lekki',
      'state=Lagos%20State',
      'propertyType=APARTMENT',
      'rentalPeriod=YEARLY',
      'minPrice=1500000',
      'maxPrice=5000000',
      'bedrooms=3',
      'bathrooms=2',
      'isFurnished=true',
      'isServiced=false',
      'amenityIds=amenity-uuid-1%2Camenity-uuid-2',
      'sortBy=price',
      'sortOrder=asc',
    ];

    for (const part of expectedParts) {
      if (!qs.includes(part)) {
        throw new Error(`Query string missing expected segment "${part}": ${qs}`);
      }
    }

    // Test 3: Trimming of search queries
    const untrimmed = buildPropertyQueryString({ q: '  Abuja Maitama   ' });
    if (!untrimmed.includes('q=Abuja%20Maitama')) {
      throw new Error(`Search query was not trimmed, got: ${untrimmed}`);
    }

    // Test 4: Mocked listPublicProperties API Dispatch
    const originalRequest = apiClient.request.bind(apiClient);
    const capturedEndpoints: string[] = [];
    let capturedOptions: unknown = null;

    apiClient.request = async <T>(endpoint: string, options: unknown) => {
      capturedEndpoints.push(endpoint);
      capturedOptions = options;
      return {
        success: true,
        data: [
          {
            id: 'prop-1',
            ownerId: 'owner-1',
            title: 'Modern 3-Bedroom Flat',
            description: 'Spacious serviced apartment in Lekki',
            propertyType: 'APARTMENT',
            rentalPeriod: 'YEARLY',
            price: 3500000,
            displayAddress: 'Admiralty Way, Lekki Phase 1',
            neighborhood: 'Lekki Phase 1',
            city: 'Lagos',
            state: 'Lagos',
            approxLatitude: 6.45,
            approxLongitude: 3.52,
            bedrooms: 3,
            bathrooms: 3,
            toilets: 4,
            isFurnished: true,
            isServiced: true,
            status: 'PUBLISHED',
            featured: true,
            verified: true,
            images: [],
            amenities: [],
            owner: { id: 'owner-1', name: 'John Doe', avatarUrl: null },
            createdAt: '2026-01-01T00:00:00.000Z',
            updatedAt: '2026-01-01T00:00:00.000Z',
          },
        ] as unknown as T,
        meta: {
          page: 1,
          limit: 20,
          total: 1,
          totalPages: 1,
          hasNextPage: false,
          hasPrevPage: false,
        },
      };
    };

    const listRes = await propertyService.listPublicProperties({ city: 'Lagos', page: 1 });
    if (!listRes.success || !listRes.data || listRes.data.length !== 1) {
      throw new Error('listPublicProperties failed to return valid response');
    }
    if (!capturedEndpoints[0]?.startsWith('/properties?')) {
      throw new Error(`Expected endpoint starting with /properties?, got: ${capturedEndpoints[0]}`);
    }
    if ((capturedOptions as { requiresAuth?: boolean }).requiresAuth !== false) {
      throw new Error('Public property listing request must set requiresAuth: false');
    }

    // Test 5: Mocked getPropertyById Single Retrieval
    await propertyService.getPropertyById('prop-uuid-999');
    if (capturedEndpoints[1] !== '/properties/prop-uuid-999') {
      throw new Error(`Expected endpoint /properties/prop-uuid-999, got: ${capturedEndpoints[1]}`);
    }

    // Test 6: Mocked listAmenities
    await propertyService.listAmenities();
    if (capturedEndpoints[2] !== '/properties/amenities') {
      throw new Error(`Expected endpoint /properties/amenities, got: ${capturedEndpoints[2]}`);
    }

    // Restore original apiClient.request
    apiClient.request = originalRequest;

    return { name: 'Property API Service & Query Serialization', passed: true };
  } catch (err) {
    return {
      name: 'Property API Service & Query Serialization',
      passed: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
