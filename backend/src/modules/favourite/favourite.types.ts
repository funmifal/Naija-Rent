/**
 * House Rental — Favourite Domain Types & Interfaces
 */

import { PublicPropertyResponse, PrivatePropertyResponse } from '../property/property.types';

export interface FavouriteResponse {
  id: string;
  userId: string;
  propertyId: string;
  createdAt: string;
  property: PublicPropertyResponse | PrivatePropertyResponse;
}

export interface FavouriteQueryParams {
  page?: number;
  limit?: number;
}
