import { SafeUser } from '../auth/auth.types';

export interface AdminUserListItem extends SafeUser {
  propertiesCount: number;
}

export interface AdminPropertyStatusCounts {
  DRAFT: number;
  PENDING_REVIEW: number;
  PUBLISHED: number;
  UNAVAILABLE: number;
  RENTED: number;
  REJECTED: number;
  ARCHIVED: number;
}

export interface AdminPropertySummary {
  total: number;
  statusCounts: AdminPropertyStatusCounts;
}

export interface AdminPropertyInventoryItem {
  id: string;
  title: string;
  propertyType: string;
  rentalPeriod: string;
  price: number;
  displayAddress: string;
  neighborhood: string;
  city: string;
  state: string;
  bedrooms: number;
  bathrooms: number;
  toilets: number;
  status: string;
  featured: boolean;
  verified: boolean;
  createdAt: Date;
  updatedAt: Date;
  images: Array<{
    id: string;
    imageUrl: string;
    displayOrder: number;
    isCover: boolean;
  }>;
}

export interface AdminUserDetailsResponse {
  user: SafeUser;
  propertySummary: AdminPropertySummary;
  properties: AdminPropertyInventoryItem[];
}

export interface SuspendUserResult {
  user: SafeUser;
  revokedTokensCount: number;
  message: string;
}

export interface UnsuspendUserResult {
  user: SafeUser;
  message: string;
}
