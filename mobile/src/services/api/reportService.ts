import { apiClient } from './apiClient';
import { ApiResponse } from '../../types/api.types';
import {
  CreateReportInput,
  ReportResponse,
  AdminReportListItem,
  AdminReportDetailsResponse,
  AdminReportQueryParams,
  UpdateReportStatusInput,
} from '../../types/report.types';

/**
 * House Rental — Abuse Report API Service
 * Integrates directly with:
 * - POST /api/v1/reports
 * - GET /api/v1/admin/reports
 * - GET /api/v1/admin/reports/:id
 * - PATCH /api/v1/admin/reports/:id
 */
export const reportService = {
  /**
   * 1. POST /api/v1/reports
   * Authenticated user creates an abuse report against a property or user
   */
  async createReport(data: CreateReportInput): Promise<ApiResponse<ReportResponse>> {
    return apiClient.request<ReportResponse>('/reports', {
      method: 'POST',
      body: JSON.stringify(data),
      requiresAuth: true,
    });
  },

  /**
   * 2. GET /api/v1/admin/reports
   * Administrator lists abuse reports queue with filtering & pagination
   */
  async listAdminReports(
    params?: AdminReportQueryParams
  ): Promise<ApiResponse<AdminReportListItem[]>> {
    const query = new URLSearchParams();
    if (params?.page) query.append('page', String(params.page));
    if (params?.limit) query.append('limit', String(params.limit));
    if (params?.status) query.append('status', params.status);
    if (params?.reason) query.append('reason', params.reason);
    if (params?.targetType) query.append('targetType', params.targetType);
    if (params?.search) query.append('search', params.search);
    if (params?.sortBy) query.append('sortBy', params.sortBy);
    if (params?.sortOrder) query.append('sortOrder', params.sortOrder);

    const queryString = query.toString();
    const endpoint = `/admin/reports${queryString ? `?${queryString}` : ''}`;

    return apiClient.request<AdminReportListItem[]>(endpoint, {
      method: 'GET',
      requiresAuth: true,
    });
  },

  /**
   * 3. GET /api/v1/admin/reports/:id
   * Administrator views full report details & target context
   */
  async getAdminReportDetails(id: string): Promise<ApiResponse<AdminReportDetailsResponse>> {
    return apiClient.request<AdminReportDetailsResponse>(`/admin/reports/${id}`, {
      method: 'GET',
      requiresAuth: true,
    });
  },

  /**
   * 4. PATCH /api/v1/admin/reports/:id
   * Administrator updates report moderation status (UNDER_REVIEW, RESOLVED, DISMISSED)
   */
  async updateAdminReportStatus(
    id: string,
    data: UpdateReportStatusInput
  ): Promise<ApiResponse<ReportResponse>> {
    return apiClient.request<ReportResponse>(`/admin/reports/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
      requiresAuth: true,
    });
  },
};
