import { prisma } from '../../lib/prisma';
import { ForbiddenError } from '../../utils/app-error';
import { AuthUserContext } from '../auth/auth.types';
import { DashboardQueryParams, DashboardSummaryResponse } from './dashboard.types';

export class DashboardService {
  /**
   * Generates dashboard summary for Landlord, Agent, or Admin accounts (FR-13).
   * Landlords & Agents see strictly their own properties and requests.
   * Admins see platform-wide totals.
   */
  static async getSummary(
    authUser: AuthUserContext,
    params: DashboardQueryParams
  ): Promise<DashboardSummaryResponse> {
    if (!['LANDLORD', 'AGENT', 'ADMIN'].includes(authUser.role)) {
      throw new ForbiddenError('Dashboard access is restricted to landlords and agents');
    }

    const isAdmin = authUser.role === 'ADMIN';
    const recentLimit = params.recentLimit || 10;

    // 1. Property counts
    const propertyWhere = isAdmin
      ? { deletedAt: null }
      : { ownerId: authUser.id, deletedAt: null };

    const [
      activeCount,
      totalCount,
      draftCount,
      pendingReviewCount,
      rentedCount,
      unavailableCount,
      rejectedCount,
    ] = await Promise.all([
      prisma.property.count({
        where: { ...propertyWhere, status: 'PUBLISHED' },
      }),
      prisma.property.count({
        where: propertyWhere,
      }),
      prisma.property.count({
        where: { ...propertyWhere, status: 'DRAFT' },
      }),
      prisma.property.count({
        where: { ...propertyWhere, status: 'PENDING_REVIEW' },
      }),
      prisma.property.count({
        where: { ...propertyWhere, status: 'RENTED' },
      }),
      prisma.property.count({
        where: { ...propertyWhere, status: 'UNAVAILABLE' },
      }),
      prisma.property.count({
        where: { ...propertyWhere, status: 'REJECTED' },
      }),
    ]);

    // 2. Viewing request counts
    const viewingRequestWhere = isAdmin
      ? {}
      : { property: { ownerId: authUser.id } };

    const [
      totalVR,
      pendingVR,
      acceptedVR,
      rejectedVR,
      cancelledVR,
      completedVR,
    ] = await Promise.all([
      prisma.viewingRequest.count({ where: viewingRequestWhere }),
      prisma.viewingRequest.count({ where: { ...viewingRequestWhere, status: 'PENDING' } }),
      prisma.viewingRequest.count({ where: { ...viewingRequestWhere, status: 'ACCEPTED' } }),
      prisma.viewingRequest.count({ where: { ...viewingRequestWhere, status: 'REJECTED' } }),
      prisma.viewingRequest.count({ where: { ...viewingRequestWhere, status: 'CANCELLED' } }),
      prisma.viewingRequest.count({ where: { ...viewingRequestWhere, status: 'COMPLETED' } }),
    ]);

    // 3. Recent activity
    // Sourced strictly from the authenticated user's notification records (including for ADMIN).
    // An administrator's recent activity reflects notifications dispatched directly to their admin account.
    // Private notifications belonging to other tenants and landlords are never exposed.
    const notifications = await prisma.notification.findMany({
      where: { userId: authUser.id },
      take: recentLimit,
      orderBy: { createdAt: 'desc' },
    });

    const recentActivity = notifications.map((n) => {
      let parsedData: Record<string, unknown> | null = null;
      if (n.data) {
        try {
          parsedData = JSON.parse(n.data);
        } catch {
          parsedData = { raw: n.data };
        }
      }
      return {
        id: n.id,
        type: n.type,
        title: n.title,
        message: n.message,
        data: parsedData,
        createdAt: n.createdAt.toISOString(),
      };
    });

    return {
      properties: {
        active: activeCount,
        total: totalCount,
        byStatus: {
          published: activeCount,
          draft: draftCount,
          pendingReview: pendingReviewCount,
          rented: rentedCount,
          unavailable: unavailableCount,
          rejected: rejectedCount,
        },
      },
      viewingRequests: {
        total: totalVR,
        active: pendingVR + acceptedVR,
        pending: pendingVR,
        accepted: acceptedVR,
        rejected: rejectedVR,
        cancelled: cancelledVR,
        completed: completedVR,
      },
      recentActivity,
    };
  }
}
