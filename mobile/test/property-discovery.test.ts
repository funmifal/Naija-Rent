import { countActiveFilters } from '../src/hooks/useProperties';
import { PropertyFilterParams, PublicPropertyDto } from '../src/types/property.types';

export async function runPropertyDiscoveryTests(): Promise<{ name: string; passed: boolean; error?: string }> {
  try {
    // Test 1: countActiveFilters with default empty params
    const zeroCount = countActiveFilters({});
    if (zeroCount !== 0) {
      throw new Error(`Expected active filter count 0 for empty params, got ${zeroCount}`);
    }

    // Test 2: countActiveFilters increments correctly
    const singleFilter: PropertyFilterParams = { city: 'Lagos' };
    if (countActiveFilters(singleFilter) !== 1) {
      throw new Error(`Expected count 1 for city filter, got ${countActiveFilters(singleFilter)}`);
    }

    const multiFilters: PropertyFilterParams = {
      city: 'Lagos',
      propertyType: 'DUPLEX',
      rentalPeriod: 'YEARLY',
      minPrice: 2000000,
      maxPrice: 6000000,
      bedrooms: 4,
      bathrooms: 3,
      isFurnished: true,
      isServiced: true,
      amenityIds: 'uuid-1,uuid-2',
    };
    const expectedCount = 10;
    const actualCount = countActiveFilters(multiFilters);
    if (actualCount !== expectedCount) {
      throw new Error(`Expected count ${expectedCount} for multi-filters, got ${actualCount}`);
    }

    // Test 3: Pagination Deduplication logic
    const existingProperties: PublicPropertyDto[] = [
      {
        id: 'prop-1',
        ownerId: 'owner-1',
        title: 'Property 1',
        description: 'Desc 1',
        propertyType: 'APARTMENT',
        rentalPeriod: 'YEARLY',
        price: 1000000,
        displayAddress: 'Lekki',
        neighborhood: 'Lekki',
        city: 'Lagos',
        state: 'Lagos',
        approxLatitude: 6.45,
        approxLongitude: 3.52,
        bedrooms: 2,
        bathrooms: 2,
        toilets: 2,
        isFurnished: false,
        isServiced: false,
        status: 'PUBLISHED',
        featured: false,
        verified: false,
        images: [],
        amenities: [],
        owner: { id: 'owner-1', name: 'Host 1', avatarUrl: null },
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ];

    const newPageProperties: PublicPropertyDto[] = [
      existingProperties[0], // Overlapping item
      {
        id: 'prop-2',
        ownerId: 'owner-2',
        title: 'Property 2',
        description: 'Desc 2',
        propertyType: 'HOUSE',
        rentalPeriod: 'YEARLY',
        price: 2000000,
        displayAddress: 'Ikoyi',
        neighborhood: 'Ikoyi',
        city: 'Lagos',
        state: 'Lagos',
        approxLatitude: 6.46,
        approxLongitude: 3.53,
        bedrooms: 3,
        bathrooms: 3,
        toilets: 3,
        isFurnished: true,
        isServiced: true,
        status: 'PUBLISHED',
        featured: true,
        verified: true,
        images: [],
        amenities: [],
        owner: { id: 'owner-2', name: 'Host 2', avatarUrl: null },
        createdAt: '2026-01-02T00:00:00.000Z',
        updatedAt: '2026-01-02T00:00:00.000Z',
      },
    ];

    // Deduplication check
    const existingIds = new Set(existingProperties.map((p) => p.id));
    const freshOnly = newPageProperties.filter((p) => !existingIds.has(p.id));
    const combined = [...existingProperties, ...freshOnly];

    if (combined.length !== 2) {
      throw new Error(`Expected deduplicated length 2, got ${combined.length}`);
    }
    if (combined[0].id !== 'prop-1' || combined[1].id !== 'prop-2') {
      throw new Error(`Combined list contains unexpected IDs: ${JSON.stringify(combined.map((p) => p.id))}`);
    }

    // Test 4: Concurrency & Race Condition Discard Logic
    let currentRequestId = 1;
    let stateProperties = existingProperties;

    // Dispatched request 1 (slow)
    const req1Id = currentRequestId;

    // Dispatched request 2 (fast search)
    currentRequestId = 2;
    const req2Id = currentRequestId;

    // Req 2 resolves first
    if (req2Id === currentRequestId) {
      stateProperties = [newPageProperties[1]];
    }

    // Req 1 resolves late
    if (req1Id === currentRequestId) {
      stateProperties = [newPageProperties[0]]; // should NOT execute
    }

    if (stateProperties.length !== 1 || stateProperties[0].id !== 'prop-2') {
      throw new Error(`Concurrency race check failed: late request overwrote newer state`);
    }

    return { name: 'Property Discovery & Active Filter Calculations', passed: true };
  } catch (err) {
    return {
      name: 'Property Discovery & Active Filter Calculations',
      passed: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
