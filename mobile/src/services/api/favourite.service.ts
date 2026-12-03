import { apiClient } from './apiClient';
import { ApiResponse } from '../../types/api.types';
import { FavouriteItem } from '../../types/favourite.types';

/**
 * House Rental — Tenant Favourites API Service
 * Integrates directly with backend favourite routes at /api/v1/favourites
 * Strictly requires TENANT authentication
 */
export const favouriteService = {
  /**
   * Fetches paginated list of saved properties for the authenticated tenant.
   * GET /api/v1/favourites?page=X&limit=Y
   */
  async getFavourites(page = 1, limit = 20): Promise<ApiResponse<FavouriteItem[]>> {
    const queryParts: string[] = [];
    if (page > 0) queryParts.push(`page=${encodeURIComponent(page.toString())}`);
    if (limit > 0) queryParts.push(`limit=${encodeURIComponent(limit.toString())}`);
    const query = queryParts.length > 0 ? `?${queryParts.join('&')}` : '';

    return apiClient.get<FavouriteItem[]>(`/favourites${query}`, {
      requiresAuth: true,
    });
  },

  /**
   * Saves a property to the tenant's favourites.
   * POST /api/v1/favourites
   * Body: { propertyId: string }
   */
  async addFavourite(propertyId: string): Promise<ApiResponse<FavouriteItem>> {
    return apiClient.post<FavouriteItem>(
      '/favourites',
      { propertyId },
      { requiresAuth: true }
    );
  },

  /**
   * Removes a property from the tenant's favourites by property ID.
   * DELETE /api/v1/favourites/:propertyId
   */
  async removeFavourite(
    propertyId: string
  ): Promise<ApiResponse<{ success: boolean; message: string }>> {
    return apiClient.delete<{ success: boolean; message: string }>(
      `/favourites/${encodeURIComponent(propertyId)}`,
      { requiresAuth: true }
    );
  },
};
