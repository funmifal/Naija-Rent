/**
 * House Rental — Dashboard Domain Types & Interfaces
 */

export interface DashboardSummaryResponse {
  properties: {
    active: number;
    total: number;
    byStatus: {
      published: number;
      draft: number;
      pendingReview: number;
      rented: number;
      unavailable: number;
      rejected: number;
    };
  };
  viewingRequests: {
    total: number;
    active: number;
    pending: number;
    accepted: number;
    rejected: number;
    cancelled: number;
    completed: number;
  };
  recentActivity: Array<{
    id: string;
    type: string;
    title: string;
    message: string;
    data: Record<string, unknown> | null;
    createdAt: string;
  }>;
}

export interface DashboardQueryParams {
  recentLimit?: number;
}
