/**
 * House Rental — Standard Response & Shared Types
 */

export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  meta?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPrevPage: boolean;
  };
  error?: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export * from '../utils/app-error';
export * from '../config/env';
export * from '../modules/auth/auth.types';
export * from '../modules/property/property.types';
export * from '../modules/viewing-request/viewing-request.types';
export * from '../modules/notification/notification.types';
export * from '../modules/favourite/favourite.types';
export * from '../modules/dashboard/dashboard.types';
export * from '../modules/admin/admin.types';
export * from '../modules/report/report.types';
