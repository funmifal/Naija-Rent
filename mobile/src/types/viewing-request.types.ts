import { PaginationMeta } from './property.types';

/**
 * House Rental — Viewing Request Domain Types
 * Matches backend contracts in backend/src/modules/viewing-request/viewing-request.types.ts
 */

export type ViewingRequestStatus =
  | 'PENDING'
  | 'ACCEPTED'
  | 'REJECTED'
  | 'CANCELLED'
  | 'COMPLETED';

export const ACTIVE_VIEWING_STATUSES: ViewingRequestStatus[] = ['PENDING', 'ACCEPTED'];
export const INACTIVE_VIEWING_STATUSES: ViewingRequestStatus[] = [
  'REJECTED',
  'CANCELLED',
  'COMPLETED',
];

export interface ViewingRequestTenantDto {
  id: string;
  name: string;
  avatarUrl: string | null;
  phone?: string | null;
  email?: string | null;
}

export interface ViewingRequestPropertyDto {
  id: string;
  title: string;
  price: number;
  rentalPeriod: string;
  propertyType: string;
  displayAddress: string;
  neighborhood: string;
  city: string;
  state: string;
  approxLatitude: number | null;
  approxLongitude: number | null;
  exactAddress?: string;
  exactLatitude?: number | null;
  exactLongitude?: number | null;
  status: string;
  coverImage?: string | null;
  images?: Array<{ imageUrl: string; isCover?: boolean }>;
  owner?: {
    id: string;
    name: string;
    avatarUrl: string | null;
    phone?: string | null;
    email?: string | null;
  };
}

export interface ViewingRequestResponse {
  id: string;
  propertyId: string;
  tenantId: string;
  requestedAt: string;
  message: string | null;
  status: ViewingRequestStatus;
  hostNotes: string | null;
  createdAt: string;
  updatedAt: string;
  property?: ViewingRequestPropertyDto;
  tenant?: ViewingRequestTenantDto;
}

export interface CreateViewingRequestInput {
  propertyId: string;
  requestedAt: string; // ISO 8601 UTC string
  message?: string;
}

export interface RespondViewingRequestInput {
  hostNotes?: string;
}

export interface UpdateViewingRequestStatusInput {
  status: 'ACCEPTED' | 'REJECTED' | 'CANCELLED' | 'COMPLETED';
  hostNotes?: string;
}

export interface ViewingRequestQueryParams {
  page?: number;
  limit?: number;
  status?: ViewingRequestStatus;
  propertyId?: string;
}

export interface ViewingRequestListResponse {
  data: ViewingRequestResponse[];
  meta: PaginationMeta;
}
