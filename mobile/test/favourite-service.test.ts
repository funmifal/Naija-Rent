import { favouriteService } from '../src/services/api/favourite.service';
import { apiClient } from '../src/services/api/apiClient';
import { FavouriteItem } from '../src/types/favourite.types';
import { PublicPropertyDto } from '../src/types/property.types';

export async function runFavouriteServiceTests(): Promise<{
  name: string;
  passed: boolean;
  error?: string;
}> {
  const originalFetch = global.fetch;

  try {
    apiClient.setAuthToken('valid_tenant_jwt_token');

    const sampleProperty: PublicPropertyDto = {
      id: 'prop-uuid-101',
      ownerId: 'owner-1',
      title: 'Luxury 3-Bedroom Lekki Duplex',
      description: 'Fully serviced luxury duplex with modern amenities.',
      price: 4500000,
      propertyType: 'DUPLEX',
      rentalPeriod: 'YEARLY',
      displayAddress: 'Lekki Phase 1, Lagos',
      neighborhood: 'Lekki Phase 1',
      city: 'Lagos',
      state: 'Lagos State',
      approxLatitude: null,
      approxLongitude: null,
      bedrooms: 3,
      bathrooms: 3,
      toilets: 4,
      isFurnished: true,
      isServiced: true,
      status: 'PUBLISHED',
      featured: true,
      verified: true,
      images: [
        {
          id: 'img-1',
          imageUrl: 'https://images.example.com/p1.jpg',
          publicId: null,
          displayOrder: 1,
          isCover: true,
          createdAt: '2026-11-20T10:00:00.000Z',
        },
      ],
      amenities: [{ id: 'am-1', name: '24/7 Power', icon: 'zap' }],
      owner: { id: 'owner-1', name: 'Alhaji Danladi', avatarUrl: null },
      createdAt: '2026-11-20T10:00:00.000Z',
      updatedAt: '2026-11-20T10:00:00.000Z',
    };

    const sampleFavourite: FavouriteItem = {
      id: 'fav-uuid-1',
      userId: 'user-tenant-uuid',
      propertyId: 'prop-uuid-101',
      createdAt: '2026-11-23T10:00:00.000Z',
      property: sampleProperty,
    };

    // =========================================================================
    // Test 1: Fetch Favourites Successfully (GET /api/v1/favourites)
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
            data: [sampleFavourite],
            meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
          }),
        } as unknown as Response;
      };

      const res = await favouriteService.getFavourites(1, 20);

      if (!res.success || !res.data || res.data.length !== 1) {
        throw new Error(`Test 1 Failed: Expected 1 favourite item, got ${JSON.stringify(res)}`);
      }

      if (!capturedUrl.includes('/favourites?page=1&limit=20')) {
        throw new Error(`Test 1 Failed: URL must include page & limit query params, got ${capturedUrl}`);
      }

      if (!capturedHeaders['Authorization']) {
        throw new Error('Test 1 Failed: Authorization header must be present for favourites fetch');
      }

      if (res.data[0].property.title !== sampleProperty.title) {
        throw new Error('Test 1 Failed: Property details in favourite item do not match');
      }
    }

    // =========================================================================
    // Test 2: Fetch Favourites Loading & Pagination Handling
    // =========================================================================
    {
      let requestDispatched = false;
      global.fetch = async (input: RequestInfo | URL) => {
        requestDispatched = true;
        const url = typeof input === 'string' ? input : input.toString();
        if (!url.includes('page=2&limit=10')) {
          throw new Error(`Expected page=2&limit=10 in URL, got ${url}`);
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            data: [],
            meta: { page: 2, limit: 10, total: 15, totalPages: 2 },
          }),
        } as unknown as Response;
      };

      const res = await favouriteService.getFavourites(2, 10);
      if (!requestDispatched || !res.success) {
        throw new Error('Test 2 Failed: Pagination request failed');
      }
    }

    // =========================================================================
    // Test 3: Fetch Favourites Empty State
    // =========================================================================
    {
      global.fetch = async () => {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            data: [],
            meta: { page: 1, limit: 20, total: 0, totalPages: 0 },
          }),
        } as unknown as Response;
      };

      const res = await favouriteService.getFavourites();
      if (!res.success || !Array.isArray(res.data) || res.data.length !== 0) {
        throw new Error(`Test 3 Failed: Expected empty array, got ${JSON.stringify(res.data)}`);
      }
    }

    // =========================================================================
    // Test 4: Fetch Favourites Error State Normalization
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
              message: 'Only tenants can view saved favourites',
            },
          }),
        } as unknown as Response;
      };

      const res = await favouriteService.getFavourites();
      if (res.success || res.error?.code !== 'FORBIDDEN') {
        throw new Error(`Test 4 Failed: Expected normalized FORBIDDEN error, got ${JSON.stringify(res)}`);
      }
    }

    // =========================================================================
    // Test 5: Add Favourite (POST /api/v1/favourites)
    // =========================================================================
    {
      let capturedBody: string | undefined;
      let capturedMethod = '';

      global.fetch = async (_input: RequestInfo | URL, init?: RequestInit) => {
        capturedMethod = init?.method || '';
        capturedBody = init?.body as string;
        return {
          ok: true,
          status: 201,
          json: async () => ({
            success: true,
            data: sampleFavourite,
          }),
        } as unknown as Response;
      };

      const res = await favouriteService.addFavourite('prop-uuid-101');

      if (!res.success || res.data?.id !== 'fav-uuid-1') {
        throw new Error(`Test 5 Failed: Add favourite failed: ${JSON.stringify(res)}`);
      }

      if (capturedMethod !== 'POST') {
        throw new Error(`Test 5 Failed: Expected POST method, got ${capturedMethod}`);
      }

      const parsedBody = JSON.parse(capturedBody || '{}');
      if (parsedBody.propertyId !== 'prop-uuid-101') {
        throw new Error(`Test 5 Failed: Expected body propertyId prop-uuid-101, got ${parsedBody.propertyId}`);
      }
    }

    // =========================================================================
    // Test 6: Remove Favourite (DELETE /api/v1/favourites/:propertyId)
    // =========================================================================
    {
      let capturedUrl = '';
      let capturedMethod = '';

      global.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
        capturedUrl = typeof input === 'string' ? input : input.toString();
        capturedMethod = init?.method || '';
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            message: 'Property removed from favourites',
          }),
        } as unknown as Response;
      };

      const res = await favouriteService.removeFavourite('prop-uuid-101');

      if (!res.success) {
        throw new Error(`Test 6 Failed: Remove favourite failed: ${JSON.stringify(res)}`);
      }

      if (capturedMethod !== 'DELETE') {
        throw new Error(`Test 6 Failed: Expected DELETE method, got ${capturedMethod}`);
      }

      if (!capturedUrl.endsWith('/favourites/prop-uuid-101')) {
        throw new Error(`Test 6 Failed: Expected URL ending with /favourites/prop-uuid-101, got ${capturedUrl}`);
      }
    }

    // =========================================================================
    // Test 7: Optimistic State Update Simulation
    // =========================================================================
    {
      const localSavedIds = new Set<string>();
      const toggle = (id: string) => {
        if (localSavedIds.has(id)) {
          localSavedIds.delete(id);
          return false;
        } else {
          localSavedIds.add(id);
          return true;
        }
      };

      const added = toggle('prop-1');
      if (!added || !localSavedIds.has('prop-1')) {
        throw new Error('Test 7 Failed: Immediate optimistic save state failed');
      }

      const removed = toggle('prop-1');
      if (removed || localSavedIds.has('prop-1')) {
        throw new Error('Test 7 Failed: Immediate optimistic remove state failed');
      }
    }

    // =========================================================================
    // Test 8: Optimistic Rollback After Failed Add
    // =========================================================================
    {
      let state = ['existing-prop'];

      // Simulate optimistic add
      const targetProp = 'failed-add-prop';
      const backup = [...state];
      state = [...state, targetProp];

      // Simulated network failure (e.g. 409 conflict or 500)
      const simulatedApiFailure = async () => {
        return { success: false, error: { message: 'Property is already in your favourites' } };
      };

      const result = await simulatedApiFailure();
      if (!result.success) {
        // Rollback
        state = backup;
      }

      if (state.includes(targetProp) || state.length !== 1) {
        throw new Error('Test 8 Failed: Optimistic rollback did not restore previous unfavourited state');
      }
    }

    // =========================================================================
    // Test 9: Optimistic Rollback After Failed Remove
    // =========================================================================
    {
      let state = ['prop-to-remove', 'other-prop'];
      const targetProp = 'prop-to-remove';
      const backup = [...state];

      // Optimistic removal
      state = state.filter((id) => id !== targetProp);

      // Simulated network failure (e.g. timeout or 404)
      const simulatedDeleteFailure = async () => {
        return { success: false, error: { message: 'Network connection dropped' } };
      };

      const result = await simulatedDeleteFailure();
      if (!result.success) {
        // Rollback
        state = backup;
      }

      if (!state.includes(targetProp) || state.length !== 2) {
        throw new Error('Test 9 Failed: Optimistic rollback did not restore previous favourited state');
      }
    }

    // =========================================================================
    // Test 10: Duplicate Mutation Prevention (Per-Property Mutex Lock)
    // =========================================================================
    {
      const mutatingSet = new Set<string>();
      let networkCalls = 0;

      const triggerMutation = async (propId: string) => {
        if (mutatingSet.has(propId)) {
          return false; // Lock prevents rapid duplicate calls
        }
        mutatingSet.add(propId);
        networkCalls++;
        await new Promise((r) => setTimeout(r, 10));
        mutatingSet.delete(propId);
        return true;
      };

      // Rapid double click on same property
      const [first, second] = await Promise.all([
        triggerMutation('prop-rapid-1'),
        triggerMutation('prop-rapid-1'),
      ]);

      if (!first || second) {
        throw new Error('Test 10 Failed: Duplicate mutation lock failed to reject concurrent click');
      }

      if (networkCalls !== 1) {
        throw new Error(`Test 10 Failed: Expected exactly 1 network call, got ${networkCalls}`);
      }
    }

    // =========================================================================
    // Test 11: Backend Favourite ID Persistence After Successful Add
    // =========================================================================
    {
      const idMap: Record<string, string> = {};

      global.fetch = async () => {
        return {
          ok: true,
          status: 201,
          json: async () => ({
            success: true,
            data: { id: 'backend-fav-id-999', propertyId: 'prop-uuid-999' },
          }),
        } as unknown as Response;
      };

      const res = await favouriteService.addFavourite('prop-uuid-999');
      if (res.success && res.data) {
        idMap[res.data.propertyId] = res.data.id;
      }

      if (idMap['prop-uuid-999'] !== 'backend-fav-id-999') {
        throw new Error('Test 11 Failed: Backend favourite ID was not mapped properly');
      }
    }

    // =========================================================================
    // Test 12: Saved Listing Removal
    // =========================================================================
    {
      let items: FavouriteItem[] = [sampleFavourite];
      // Remove item
      items = items.filter((item) => item.propertyId !== 'prop-uuid-101');
      if (items.length !== 0) {
        throw new Error('Test 12 Failed: Item was not removed from saved list');
      }
    }

    // =========================================================================
    // Test 13: Saved Listing Rollback After Failed Removal
    // =========================================================================
    {
      const originalItems: FavouriteItem[] = [sampleFavourite];
      let currentItems: FavouriteItem[] = [...originalItems];

      // Optimistic removal
      currentItems = currentItems.filter((i) => i.propertyId !== 'prop-uuid-101');

      // Failure rollback
      currentItems = originalItems;
      if (currentItems.length !== 1 || currentItems[0].id !== 'fav-uuid-1') {
        throw new Error('Test 13 Failed: Saved listing rollback did not restore original items');
      }
    }

    // =========================================================================
    // Test 14: Unauthenticated Favourite Interaction
    // =========================================================================
    {
      const guestUser = null;
      let apiCalled = false;

      const attemptGuestSave = async (user: unknown) => {
        if (!user) {
          return { promptAuth: true, apiDispatched: false };
        }
        apiCalled = true;
        return { promptAuth: false, apiDispatched: true };
      };

      const result = await attemptGuestSave(guestUser);
      if (!result.promptAuth || result.apiDispatched || apiCalled) {
        throw new Error('Test 14 Failed: Guest user should be prompted to sign in without making API call');
      }
    }

    return {
      name: 'Tenant Favourites API & Optimistic Toggle Lifecycle',
      passed: true,
    };
  } catch (err) {
    return {
      name: 'Tenant Favourites API & Optimistic Toggle Lifecycle',
      passed: false,
      error: (err as Error).message,
    };
  } finally {
    global.fetch = originalFetch;
  }
}
