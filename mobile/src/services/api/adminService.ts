import { apiClient } from './apiClient';
import { ApiResponse } from '../../types/api.types';
import {
  AdminUserListItem,
  AdminUserDetailsResponse,
  AdminUserQueryParams,
  SuspendUserInput,
  SuspendUserResult,
  UnsuspendUserResult,
} from '../../types/admin.types';

/**
 * House Rental — Administrator Console API Service
 * Integrates directly with:
 * - GET /api/v1/admin/users
 * - GET /api/v1/admin/users/:id
 * - POST /api/v1/admin/users/:id/suspend
 * - POST /api/v1/admin/users/:id/unsuspend
 */
export const adminService = {
  /**
   * 1. GET /api/v1/admin/users
   * Lists registered users with searching, role & suspension filtering, and pagination
   */
  async listUsers(params?: AdminUserQueryParams): Promise<ApiResponse<AdminUserListItem[]>> {
    const query = new URLSearchParams();
    if (params?.page) query.append('page', String(params.page));
    if (params?.limit) query.append('limit', String(params.limit));
    if (params?.search) query.append('search', params.search);
    if (params?.role) query.append('role', params.role);
    if (params?.isSuspended !== undefined) query.append('isSuspended', String(params.isSuspended));
    if (params?.sortBy) query.append('sortBy', params.sortBy);
    if (params?.sortOrder) query.append('sortOrder', params.sortOrder);

    const queryString = query.toString();
    const endpoint = `/admin/users${queryString ? `?${queryString}` : ''}`;

    return apiClient.request<AdminUserListItem[]>(endpoint, {
      method: 'GET',
      requiresAuth: true,
    });
  },

  /**
   * 2. GET /api/v1/admin/users/:id
   * Retrieves single user details including property catalog & status breakdown
   */
  async getUserDetails(id: string): Promise<ApiResponse<AdminUserDetailsResponse>> {
    return apiClient.request<AdminUserDetailsResponse>(`/admin/users/${id}`, {
      method: 'GET',
      requiresAuth: true,
    });
  },

  /**
   * 3. POST /api/v1/admin/users/:id/suspend
   * Suspends a user account and revokes active tokens
   */
  async suspendUser(
    id: string,
    data?: SuspendUserInput
  ): Promise<ApiResponse<SuspendUserResult>> {
    return apiClient.request<SuspendUserResult>(`/admin/users/${id}/suspend`, {
      method: 'POST',
      body: JSON.stringify(data || {}),
      requiresAuth: true,
    });
  },

  /**
   * 4. POST /api/v1/admin/users/:id/unsuspend
   * Restores an active user account from suspension
   */
  async unsuspendUser(id: string): Promise<ApiResponse<UnsuspendUserResult>> {
    return apiClient.request<UnsuspendUserResult>(`/admin/users/${id}/unsuspend`, {
      method: 'POST',
      body: JSON.stringify({}),
      requiresAuth: true,
    });
  },
};
