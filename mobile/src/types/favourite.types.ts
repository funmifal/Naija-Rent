import { PublicPropertyDto, PaginationMeta } from './property.types';

/**
 * House Rental — Favourite Domain Types
 * Matches backend contracts in backend/src/modules/favourite/favourite.types.ts
 */

export interface FavouriteItem {
  id: string;
  userId: string;
  propertyId: string;
  createdAt: string;
  property: PublicPropertyDto;
}

export interface AddFavouriteRequest {
  propertyId: string;
}

export interface FavouriteListResponse {
  data: FavouriteItem[];
  meta: PaginationMeta;
}
