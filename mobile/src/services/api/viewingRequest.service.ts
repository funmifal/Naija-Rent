import { apiClient } from './apiClient';
import { ApiResponse } from '../../types/api.types';
import {
  ViewingRequestResponse,
  CreateViewingRequestInput,
  RespondViewingRequestInput,
  UpdateViewingRequestStatusInput,
  ViewingRequestQueryParams,
} from '../../types/viewing-request.types';

/**
 * House Rental — Viewing Requests API Service
 * Integrates directly with all 9 backend viewing-request endpoints at /api/v1/viewing-requests
 */
export const viewingRequestService = {
  /**
   * 1. POST /api/v1/viewing-requests
   * Tenant creates a viewing request for an active published property
   */
  async createViewingRequest(
    data: CreateViewingRequestInput
  ): Promise<ApiResponse<ViewingRequestResponse>> {
    return apiClient.request<ViewingRequestResponse>('/viewing-requests', {
      method: 'POST',
      body: JSON.stringify(data),
      requiresAuth: true,
    });
  },

  /**
   * 2. GET /api/v1/viewing-requests/my-requests
   * Tenant retrieves personal viewing request history with status filtering & pagination
   */
  async getTenantRequests(
    params?: ViewingRequestQueryParams
  ): Promise<ApiResponse<ViewingRequestResponse[]>> {
    const queryParts: string[] = [];
    if (params?.page) queryParts.push(`page=${encodeURIComponent(params.page.toString())}`);
    if (params?.limit) queryParts.push(`limit=${encodeURIComponent(params.limit.toString())}`);
    if (params?.status) queryParts.push(`status=${encodeURIComponent(params.status)}`);
    if (params?.propertyId) queryParts.push(`propertyId=${encodeURIComponent(params.propertyId)}`);

    const query = queryParts.length > 0 ? `?${queryParts.join('&')}` : '';
    return apiClient.request<ViewingRequestResponse[]>(`/viewing-requests/my-requests${query}`, {
      method: 'GET',
      requiresAuth: true,
    });
  },

  /**
   * 3. GET /api/v1/viewing-requests/inbound
   * Landlord/Agent retrieves inbound viewing requests for authorized properties
   */
  async getInboundRequests(
    params?: ViewingRequestQueryParams
  ): Promise<ApiResponse<ViewingRequestResponse[]>> {
    const queryParts: string[] = [];
    if (params?.page) queryParts.push(`page=${encodeURIComponent(params.page.toString())}`);
    if (params?.limit) queryParts.push(`limit=${encodeURIComponent(params.limit.toString())}`);
    if (params?.status) queryParts.push(`status=${encodeURIComponent(params.status)}`);
    if (params?.propertyId) queryParts.push(`propertyId=${encodeURIComponent(params.propertyId)}`);

    const query = queryParts.length > 0 ? `?${queryParts.join('&')}` : '';
    return apiClient.request<ViewingRequestResponse[]>(`/viewing-requests/inbound${query}`, {
      method: 'GET',
      requiresAuth: true,
    });
  },

  /**
   * 4. GET /api/v1/viewing-requests/:id
   * Retrieves single viewing request by ID (enforcing address privacy and data isolation)
   */
  async getRequestById(id: string): Promise<ApiResponse<ViewingRequestResponse>> {
    const cleanId = id.trim();
    return apiClient.request<ViewingRequestResponse>(
      `/viewing-requests/${encodeURIComponent(cleanId)}`,
      {
        method: 'GET',
        requiresAuth: true,
      }
    );
  },

  /**
   * 5. POST /api/v1/viewing-requests/:id/accept
   * Landlord/Agent accepts a PENDING viewing request
   */
  async acceptRequest(
    id: string,
    data?: RespondViewingRequestInput
  ): Promise<ApiResponse<{ success: boolean; status: string; message: string }>> {
    const cleanId = id.trim();
    return apiClient.request<{ success: boolean; status: string; message: string }>(
      `/viewing-requests/${encodeURIComponent(cleanId)}/accept`,
      {
        method: 'POST',
        body: JSON.stringify(data || {}),
        requiresAuth: true,
      }
    );
  },

  /**
   * 6. POST /api/v1/viewing-requests/:id/reject
   * Landlord/Agent rejects a PENDING viewing request
   */
  async rejectRequest(
    id: string,
    data?: RespondViewingRequestInput
  ): Promise<ApiResponse<{ success: boolean; status: string; message: string }>> {
    const cleanId = id.trim();
    return apiClient.request<{ success: boolean; status: string; message: string }>(
      `/viewing-requests/${encodeURIComponent(cleanId)}/reject`,
      {
        method: 'POST',
        body: JSON.stringify(data || {}),
        requiresAuth: true,
      }
    );
  },

  /**
   * 7. POST /api/v1/viewing-requests/:id/cancel
   * Tenant cancels a PENDING or ACCEPTED viewing request
   */
  async cancelRequest(
    id: string
  ): Promise<ApiResponse<{ success: boolean; status: string; message: string }>> {
    const cleanId = id.trim();
    return apiClient.request<{ success: boolean; status: string; message: string }>(
      `/viewing-requests/${encodeURIComponent(cleanId)}/cancel`,
      {
        method: 'POST',
        requiresAuth: true,
      }
    );
  },

  /**
   * 8. POST /api/v1/viewing-requests/:id/complete
   * Landlord/Agent marks an ACCEPTED viewing request as COMPLETED
   */
  async completeRequest(
    id: string,
    data?: RespondViewingRequestInput
  ): Promise<ApiResponse<{ success: boolean; status: string; message: string }>> {
    const cleanId = id.trim();
    return apiClient.request<{ success: boolean; status: string; message: string }>(
      `/viewing-requests/${encodeURIComponent(cleanId)}/complete`,
      {
        method: 'POST',
        body: JSON.stringify(data || {}),
        requiresAuth: true,
      }
    );
  },

  /**
   * 9. PATCH /api/v1/viewing-requests/:id/status
   * Generalized status update endpoint delegating to appropriate lifecycle transition
   */
  async updateStatus(
    id: string,
    data: UpdateViewingRequestStatusInput
  ): Promise<ApiResponse<{ success: boolean; status: string; message: string }>> {
    const cleanId = id.trim();
    return apiClient.request<{ success: boolean; status: string; message: string }>(
      `/viewing-requests/${encodeURIComponent(cleanId)}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify(data),
        requiresAuth: true,
      }
    );
  },
};
