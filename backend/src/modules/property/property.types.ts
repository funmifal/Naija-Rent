/**
 * House Rental — Property Domain Types & Interfaces
 */

export type PropertyStatus =
  | 'DRAFT'
  | 'PENDING_REVIEW'
  | 'PUBLISHED'
  | 'UNAVAILABLE'
  | 'RENTED'
  | 'REJECTED'
  | 'ARCHIVED';

export type PropertyType =
  | 'APARTMENT'
  | 'HOUSE'
  | 'DUPLEX'
  | 'TERRACE'
  | 'STUDIO'
  | 'PENTHOUSE'
  | 'COMMERCIAL';

export type RentalPeriod = 'YEARLY' | 'MONTHLY';

export interface PropertyImageDto {
  id: string;
  imageUrl: string;
  publicId?: string | null;
  displayOrder: number;
  isCover: boolean;
  createdAt: string;
}

export interface PropertyAmenityDto {
  id: string;
  name: string;
  icon?: string | null;
}

export interface PropertyOwnerDto {
  id: string;
  name: string;
  avatarUrl?: string | null;
  phone?: string | null;
  email?: string | null;
}

/**
 * Public Property Representation:
 * Strips exactAddress, exactLatitude, exactLongitude, pendingChanges,
 * reviewedById, reviewedAt, rejectionReason, deletedAt.
 */
export interface PublicPropertyResponse {
  id: string;
  ownerId: string;
  title: string;
  description: string;
  propertyType: PropertyType;
  rentalPeriod: RentalPeriod;
  price: number;
  displayAddress: string;
  neighborhood: string;
  city: string;
  state: string;
  approxLatitude: number | null;
  approxLongitude: number | null;
  bedrooms: number;
  bathrooms: number;
  toilets: number;
  isFurnished: boolean;
  isServiced: boolean;
  status: PropertyStatus;
  featured: boolean;
  verified: boolean;
  isFavourited?: boolean;
  isSampleListing?: boolean;
  images: PropertyImageDto[];
  amenities: PropertyAmenityDto[];
  owner: {
    id: string;
    name: string;
    avatarUrl?: string | null;
  };
  createdAt: string;
  updatedAt: string;
}

/**
 * Private / Authorized Property Representation:
 * Disclosed to Listing Owner, Admin, or Tenant with an ACCEPTED viewing request.
 */
export interface PrivatePropertyResponse extends PublicPropertyResponse {
  exactAddress: string;
  exactLatitude: number | null;
  exactLongitude: number | null;
  owner: PropertyOwnerDto;
  pendingChanges?: PendingListingEditPayload | null;
  reviewedById?: string | null;
  reviewedAt?: string | null;
  rejectionReason?: string | null;
  deletedAt?: string | null;
}

/**
 * Versioned Staged Listing Edit Payload (Section 7.3)
 */
export interface PendingListingEditPayload {
  schemaVersion: 1;
  submissionId: string;
  submittedAt: string;
  data: {
    title: string;
    description: string;
    propertyType: PropertyType;
    rentalPeriod: RentalPeriod;
    price: number;
    displayAddress: string;
    exactAddress: string;
    neighborhood: string;
    city: string;
    state: string;
    approxLatitude?: number | null;
    approxLongitude?: number | null;
    exactLatitude?: number | null;
    exactLongitude?: number | null;
    bedrooms: number;
    bathrooms: number;
    toilets: number;
    isFurnished: boolean;
    isServiced: boolean;
    images: Array<{
      imageUrl: string;
      displayOrder: number;
      isCover: boolean;
    }>;
    amenityIds: string[];
  };
}

export interface CreatePropertyInput {
  title: string;
  description: string;
  propertyType: PropertyType;
  rentalPeriod?: RentalPeriod;
  price: number;
  displayAddress: string;
  exactAddress: string;
  neighborhood: string;
  city: string;
  state: string;
  approxLatitude?: number | null;
  approxLongitude?: number | null;
  exactLatitude?: number | null;
  exactLongitude?: number | null;
  bedrooms: number;
  bathrooms: number;
  toilets?: number;
  isFurnished?: boolean;
  isServiced?: boolean;
  amenityIds?: string[];
  images?: Array<{
    imageUrl: string;
    displayOrder?: number;
    isCover?: boolean;
  }>;
}

export type UpdateDraftPropertyInput = Partial<CreatePropertyInput>;

export interface SubmitPendingEditsInput {
  title: string;
  description: string;
  propertyType: PropertyType;
  rentalPeriod: RentalPeriod;
  price: number;
  displayAddress: string;
  exactAddress: string;
  neighborhood: string;
  city: string;
  state: string;
  approxLatitude?: number | null;
  approxLongitude?: number | null;
  exactLatitude?: number | null;
  exactLongitude?: number | null;
  bedrooms: number;
  bathrooms: number;
  toilets: number;
  isFurnished: boolean;
  isServiced: boolean;
  images: Array<{
    imageUrl: string;
    displayOrder: number;
    isCover: boolean;
  }>;
  amenityIds: string[];
}

export interface ModerateListingInput {
  decision: 'APPROVE' | 'REJECT';
  rejectionReason?: string;
}

export interface ModeratePendingEditsInput {
  decision: 'APPROVE' | 'REJECT';
  expectedSubmissionId: string;
  rejectionReason?: string;
}

export interface WithdrawPendingEditsInput {
  expectedSubmissionId: string;
}

export interface UpdateStatusInput {
  status: PropertyStatus;
}

export interface AddImageInput {
  imageUrl: string;
  displayOrder?: number;
  isCover?: boolean;
}

export interface PropertyQueryParams {
  page?: number;
  limit?: number;
  q?: string;
  search?: string;
  location?: string;
  city?: string;
  neighborhood?: string;
  state?: string;
  propertyType?: PropertyType;
  rentalPeriod?: RentalPeriod;
  minPrice?: number;
  maxPrice?: number;
  bedrooms?: number;
  bathrooms?: number;
  status?: PropertyStatus;
  isFurnished?: boolean;
  isServiced?: boolean;
  amenities?: string;
  amenityIds?: string;
  sortBy?: 'createdAt' | 'price' | 'bedrooms';
  sortOrder?: 'asc' | 'desc';
}

export interface PropertyContactResponse {
  propertyId: string;
  propertyTitle: string;
  displayAddress: string;
  price: number;
  rentalPeriod: RentalPeriod;
  host: {
    id: string;
    name: string;
    role: string;
    avatarUrl: string | null;
    phone: string | null;
    email: string;
  };
  contactChannels: {
    phone: string | null;
    email: string;
    hasPhone: boolean;
    hasEmail: boolean;
    inAppActionAvailable: boolean;
  };
}

export interface ContactHostInput {
  message: string;
  phone?: string;
}

import { AuthUserContext } from '../auth/auth.types';
export { AuthUserContext };
