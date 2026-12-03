/**
 * House Rental — Abuse Report Types & Contracts
 * Base Path: /api/v1/reports and /api/v1/admin/reports
 */

export const REPORT_REASONS = [
  'FRAUD',
  'SPAM',
  'HARASSMENT',
  'INAPPROPRIATE_CONTENT',
  'INACCURATE_INFORMATION',
  'UNAVAILABLE_LISTING',
  'IMPERSONATION',
  'OTHER',
] as const;

export type ReportReason = (typeof REPORT_REASONS)[number];

export type ReportStatus = 'PENDING' | 'UNDER_REVIEW' | 'RESOLVED' | 'DISMISSED';

export interface CreateReportInput {
  propertyId?: string;
  reportedUserId?: string;
  reason: ReportReason;
  description?: string;
}

export interface ReportResponse {
  id: string;
  reporterId: string;
  propertyId: string | null;
  reportedUserId: string | null;
  reason: ReportReason | string;
  description: string;
  status: ReportStatus;
  createdAt: string;
  updatedAt: string;
}

export interface AdminReportListItem {
  id: string;
  reason: ReportReason | string;
  description: string;
  status: ReportStatus;
  createdAt: string;
  updatedAt: string;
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
  reason: ReportReason | string;
  description: string;
  status: ReportStatus;
  createdAt: string;
  updatedAt: string;
  targetType: 'PROPERTY' | 'USER';
  reporter: {
    id: string;
    name: string;
    email: string;
    phone: string | null;
    role: string;
  };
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
    createdAt: string;
    updatedAt: string;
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
  reportedUser?: {
    id: string;
    name: string;
    email: string;
    phone: string | null;
    role: string;
    avatarUrl: string | null;
    isSuspended: boolean;
    createdAt: string;
    updatedAt: string;
  } | null;
}

export interface AdminReportQueryParams {
  page?: number;
  limit?: number;
  status?: ReportStatus;
  reason?: ReportReason;
  targetType?: 'PROPERTY' | 'USER';
  search?: string;
  sortBy?: 'createdAt' | 'updatedAt' | 'status';
  sortOrder?: 'asc' | 'desc';
}

export interface UpdateReportStatusInput {
  status: ReportStatus;
  resolutionNotes?: string;
}
