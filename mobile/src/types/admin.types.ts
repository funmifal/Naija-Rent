import { UserRole } from './auth.types';

export interface AdminUserListItem {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: UserRole;
  avatarUrl: string | null;
  isSuspended: boolean;
  createdAt: string;
  updatedAt: string;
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
  createdAt: string;
  updatedAt: string;
  images: Array<{
    id: string;
    imageUrl: string;
    displayOrder: number;
    isCover: boolean;
  }>;
}

export interface AdminUserDetailsResponse {
  user: {
    id: string;
    name: string;
    email: string;
    phone: string | null;
    role: UserRole;
    avatarUrl: string | null;
    isSuspended: boolean;
    createdAt: string;
    updatedAt: string;
  };
  propertySummary: AdminPropertySummary;
  properties: AdminPropertyInventoryItem[];
}

export interface AdminUserQueryParams {
  page?: number;
  limit?: number;
  search?: string;
  role?: UserRole;
  isSuspended?: boolean;
  sortBy?: 'createdAt' | 'name' | 'email' | 'role';
  sortOrder?: 'asc' | 'desc';
}

export interface SuspendUserInput {
  reason?: string;
}

export interface SuspendUserResult {
  user: {
    id: string;
    name: string;
    email: string;
    role: UserRole;
    isSuspended: boolean;
  };
  revokedTokensCount: number;
  message: string;
}

export interface UnsuspendUserResult {
  user: {
    id: string;
    name: string;
    email: string;
    role: UserRole;
    isSuspended: boolean;
  };
  message: string;
}
