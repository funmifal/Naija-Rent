/**
 * House Rental — Property Domain Types & DTOs
 * Strictly aligned with Backend Property Module contracts
 */

export type BackendPropertyType =
  | 'APARTMENT'
  | 'HOUSE'
  | 'DUPLEX'
  | 'TERRACE'
  | 'STUDIO'
  | 'PENTHOUSE'
  | 'COMMERCIAL';

export type BackendRentalPeriod = 'YEARLY' | 'MONTHLY';

export type BackendPropertyStatus =
  | 'DRAFT'
  | 'PENDING_REVIEW'
  | 'PUBLISHED'
  | 'UNAVAILABLE'
  | 'RENTED'
  | 'REJECTED'
  | 'ARCHIVED';

export interface PropertyImageDto {
  id: string;
  imageUrl: string;
  publicId: string | null;
  displayOrder: number;
  isCover: boolean;
  createdAt: string;
}

export interface PropertyAmenityDto {
  id: string;
  name: string;
  icon: string | null;
}

export interface PropertyOwnerDto {
  id: string;
  name: string;
  avatarUrl: string | null;
}

/**
 * Public Property Response DTO
 * Strictly strips exactAddress, exactLatitude, exactLongitude, owner phone & email
 */
export interface PublicPropertyDto {
  id: string;
  ownerId: string;
  title: string;
  description: string;
  propertyType: BackendPropertyType;
  rentalPeriod: BackendRentalPeriod;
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
  status: BackendPropertyStatus;
  featured: boolean;
  verified: boolean;
  isFavourited?: boolean;
  isSampleListing?: boolean;
  images: PropertyImageDto[];
  amenities: PropertyAmenityDto[];
  owner: PropertyOwnerDto;
  createdAt: string;
  updatedAt: string;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

export interface PropertyFilterParams {
  page?: number;
  limit?: number;
  q?: string;
  search?: string;
  location?: string;
  city?: string;
  neighborhood?: string;
  state?: string;
  propertyType?: BackendPropertyType;
  rentalPeriod?: BackendRentalPeriod;
  minPrice?: number;
  maxPrice?: number;
  bedrooms?: number;
  bathrooms?: number;
  isFurnished?: boolean;
  isServiced?: boolean;
  amenities?: string;
  amenityIds?: string;
  sortBy?: 'createdAt' | 'price' | 'bedrooms';
  sortOrder?: 'asc' | 'desc';
}

export interface PaginatedPropertiesResult {
  properties: PublicPropertyDto[];
  meta: PaginationMeta;
}

export interface PendingListingEditPayload {
  schemaVersion: 1;
  submissionId: string;
  submittedAt: string;
  data: {
    title: string;
    description: string;
    propertyType: BackendPropertyType;
    rentalPeriod: BackendRentalPeriod;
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

export interface StagedPropertyImageDto {
  id: string;
  propertyId: string;
  imageUrl: string;
  publicId: string;
  createdAt: string;
}

/**
 * Private Property Response DTO
 * Includes exact address, owner contact, and pending administrative review changes
 */
export interface PrivatePropertyDto extends PublicPropertyDto {
  exactAddress?: string;
  exactLatitude?: number | null;
  exactLongitude?: number | null;
  pendingChanges?: PendingListingEditPayload | null;
  reviewedById?: string | null;
  reviewedAt?: string | null;
  rejectionReason?: string | null;
  deletedAt?: string | null;
}

export interface CreatePropertyInput {
  title: string;
  description: string;
  propertyType: BackendPropertyType;
  rentalPeriod?: BackendRentalPeriod;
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

export interface UpdateDraftPropertyInput {
  title?: string;
  description?: string;
  propertyType?: BackendPropertyType;
  rentalPeriod?: BackendRentalPeriod;
  price?: number;
  displayAddress?: string;
  exactAddress?: string;
  neighborhood?: string;
  city?: string;
  state?: string;
  approxLatitude?: number | null;
  approxLongitude?: number | null;
  exactLatitude?: number | null;
  exactLongitude?: number | null;
  bedrooms?: number;
  bathrooms?: number;
  toilets?: number;
  isFurnished?: boolean;
  isServiced?: boolean;
  amenityIds?: string[];
}

export interface SubmitPendingEditsInput {
  title: string;
  description: string;
  propertyType: BackendPropertyType;
  rentalPeriod: BackendRentalPeriod;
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
