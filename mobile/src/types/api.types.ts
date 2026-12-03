/**
 * House Rental — API Foundation Types
 */

import { PaginationMeta } from './property.types';

export interface ApiErrorDetail {
  code: string;
  message: string;
  details?: unknown;
  status?: number;
}

export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  meta?: PaginationMeta;
  error?: ApiErrorDetail;
}

export interface RequestOptions extends RequestInit {
  requiresAuth?: boolean;
  customHeaders?: Record<string, string>;
}
