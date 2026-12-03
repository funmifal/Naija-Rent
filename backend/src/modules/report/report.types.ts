import { SafeUser } from '../auth/auth.types';

export type ReportStatus = 'PENDING' | 'UNDER_REVIEW' | 'RESOLVED' | 'DISMISSED';

export type ReportReason =
  | 'FRAUD'
  | 'SPAM'
  | 'HARASSMENT'
  | 'INAPPROPRIATE_CONTENT'
  | 'INACCURATE_INFORMATION'
  | 'UNAVAILABLE_LISTING'
  | 'IMPERSONATION'
  | 'OTHER';

export interface ReportResponse {
  id: string;
  reporterId: string;
  propertyId: string | null;
  reportedUserId: string | null;
  reason: string;
  description: string;
  status: ReportStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface AdminReportListItem {
  id: string;
  reason: string;
  description: string;
  status: ReportStatus;
  createdAt: Date;
  updatedAt: Date;
  targetType: 'PROPERTY' | 'USER';
  reporter: {
    id: string;
    name: string;
    email: string;
    role: string;
  };
  property?: {
    id: string;
    title: string;
    propertyType: string;
    price: number;
    displayAddress: string;
    city: string;
    state: string;
    status: string;
  } | null;
  reportedUser?: {
    id: string;
    name: string;
    email: string;
    role: string;
    isSuspended: boolean;
  } | null;
}

export interface AdminReportDetailsResponse {
  id: string;
  reason: string;
  description: string;
  status: ReportStatus;
  createdAt: Date;
  updatedAt: Date;
  targetType: 'PROPERTY' | 'USER';
  reporter: SafeUser;
  property?: {
    id: string;
    title: string;
    description: string;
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
    owner: {
      id: string;
      name: string;
      email: string;
      phone: string | null;
      role: string;
    };
    images: Array<{
      id: string;
      imageUrl: string;
      displayOrder: number;
      isCover: boolean;
    }>;
  } | null;
  reportedUser?: SafeUser | null;
}
