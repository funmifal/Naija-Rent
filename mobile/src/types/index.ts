/**
 * House Rental — Mobile Shared Types
 */

export * from './api.types';
export * from './auth.types';
export * from './property.types';
export * from './favourite.types';
export * from './contact.types';
export * from './viewing-request.types';

export type PropertyType =
  | 'apartment'
  | 'house'
  | 'duplex'
  | 'studio'
  | 'terrace'
  | 'penthouse'
  | 'commercial';

export type BillingPeriod = 'YEARLY' | 'MONTHLY';

export interface LandlordSummary {
  id: string;
  name: string;
  phone: string;
  email: string;
  avatarUrl?: string;
  isAgent: boolean;
  verified: boolean;
  propertiesCount: number;
}

export interface Property {
  id: string;
  title: string;
  description: string;
  price: number;
  period: BillingPeriod;
  currency: string;
  propertyType: PropertyType;
  address: string;
  neighborhood: string;
  city: string;
  state: string;
  bedrooms: number;
  bathrooms: number;
  toilets: number;
  isFurnished: boolean;
  isServiced: boolean;
  images: string[];
  featured?: boolean;
  isNew?: boolean;
  verified?: boolean;
  amenities: string[];
  landlord: LandlordSummary;
  availableDate?: string;
  createdAt: string;
}

// Legacy mock ViewingRequest retained for backwards compatibility with any remaining static mock fixtures
export interface LegacyViewingRequest {
  id: string;
  propertyId: string;
  propertyTitle: string;
  propertyAddress: string;
  propertyImage: string;
  price: number;
  period: BillingPeriod;
  requestedDate: string;
  requestedTime: string;
  status: string;
  landlordName: string;
  landlordPhone: string;
  notes?: string;
  createdAt: string;
}

export type ViewingRequest = LegacyViewingRequest;

export interface PropertyFilterState {
  searchQuery: string;
  selectedLocation: string;
  propertyType?: PropertyType | 'all';
  minPrice?: number;
  maxPrice?: number;
  bedrooms?: number | 'any';
  isFurnished?: boolean;
  isServiced?: boolean;
}

export interface UserSummary {
  id: string;
  email: string;
  fullName: string;
  role: 'TENANT' | 'LANDLORD' | 'AGENT' | 'ADMIN';
  phone?: string;
  avatarUrl?: string;
  verified?: boolean;
  savedCount?: number;
  requestsCount?: number;
}

export * from './auth.types';
export * from './api.types';

export type AsyncStatus = 'idle' | 'loading' | 'success' | 'error';
