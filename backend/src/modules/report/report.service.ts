import { prisma } from '../../lib/prisma';
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
} from '../../utils/app-error';
import { AuthUserContext, toSafeUser } from '../auth/auth.types';
import { assertNotDemoUser } from '../../utils/demo-guard';
import {
  AdminReportQueryParams,
  CreateReportInput,
  UpdateReportStatusInput,
} from './report.schemas';
import {
  AdminReportDetailsResponse,
  AdminReportListItem,
  ReportResponse,
  ReportStatus,
} from './report.types';

export class ReportService {
  /**
   * Submits a new report against either a property or a user.
   * Validates target existence, prevents self-reporting, and rejects duplicate active reports.
   */
  async createReport(
    authUser: AuthUserContext,
    input: CreateReportInput
  ): Promise<ReportResponse> {
    assertNotDemoUser(authUser, 'Demo accounts cannot submit reports.');
    const { propertyId, reportedUserId, reason, description } = input;

    // 1. Target Validation
    if (propertyId) {
      const property = await prisma.property.findUnique({
        where: { id: propertyId },
        select: { id: true, ownerId: true, status: true, deletedAt: true },
      });

      if (!property) {
        throw new NotFoundError('Property', propertyId);
      }

      if (property.status === 'ARCHIVED' || property.deletedAt !== null) {
        throw new BadRequestError('Archived or deleted properties cannot be reported.');
      }

      if (property.ownerId === authUser.id) {
        throw new BadRequestError('You cannot report your own property.');
      }
    } else if (reportedUserId) {
      if (reportedUserId === authUser.id) {
        throw new BadRequestError('You cannot report your own account.');
      }

      const targetUser = await prisma.user.findUnique({
        where: { id: reportedUserId },
        select: { id: true },
      });

      if (!targetUser) {
        throw new NotFoundError('User', reportedUserId);
      }
    }

    // 2. Duplicate / Spam Prevention
    // Check if the user already has an active (PENDING or UNDER_REVIEW) report for this target and reason
    const existingActiveReport = await prisma.report.findFirst({
      where: {
        reporterId: authUser.id,
        ...(propertyId ? { propertyId } : { reportedUserId }),
        reason,
        status: { in: ['PENDING', 'UNDER_REVIEW'] },
      },
    });

    if (existingActiveReport) {
      throw new ConflictError(
        `You already have an active report (${existingActiveReport.status.toLowerCase()}) for this target with reason '${reason}'.`
      );
    }

    // 3. Create Report with server-controlled metadata
    const report = await prisma.report.create({
      data: {
        reporterId: authUser.id,
        propertyId: propertyId || null,
        reportedUserId: reportedUserId || null,
        reason,
        description: description || '',
        status: 'PENDING',
      },
      select: {
        id: true,
        reporterId: true,
        propertyId: true,
        reportedUserId: true,
        reason: true,
        description: true,
        status: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return {
      id: report.id,
      reporterId: report.reporterId,
      propertyId: report.propertyId,
      reportedUserId: report.reportedUserId,
      reason: report.reason,
      description: report.description,
      status: report.status as ReportStatus,
      createdAt: report.createdAt,
      updatedAt: report.updatedAt,
    };
  }

  /**
   * Lists submitted reports for administrators with pagination, filtering, searching, and sorting.
   */
  async listAdminReports(
    params: AdminReportQueryParams
  ): Promise<{ reports: AdminReportListItem[]; total: number }> {
    const { page, limit, status, reason, targetType, search, sortBy, sortOrder } = params;
    const skip = (page - 1) * limit;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const where: any = {};

    if (status) {
      where.status = status;
    }

    if (reason) {
      where.reason = reason;
    }

    if (targetType === 'PROPERTY') {
      where.propertyId = { not: null };
    } else if (targetType === 'USER') {
      where.reportedUserId = { not: null };
    }

    if (search) {
      where.OR = [
        { id: { contains: search } },
        { reporter: { email: { contains: search } } },
        { reporter: { name: { contains: search } } },
        { reportedUser: { email: { contains: search } } },
        { reportedUser: { name: { contains: search } } },
        { property: { title: { contains: search } } },
      ];
    }

    const [rawReports, total] = await Promise.all([
      prisma.report.findMany({
        where,
        skip,
        take: limit,
        orderBy: { [sortBy]: sortOrder },
        select: {
          id: true,
          reason: true,
          description: true,
          status: true,
          propertyId: true,
          reportedUserId: true,
          createdAt: true,
          updatedAt: true,
          reporter: {
            select: {
              id: true,
              name: true,
              email: true,
              role: true,
            },
          },
          property: {
            select: {
              id: true,
              title: true,
              propertyType: true,
              price: true,
              displayAddress: true,
              city: true,
              state: true,
              status: true,
            },
          },
          reportedUser: {
            select: {
              id: true,
              name: true,
              email: true,
              role: true,
              isSuspended: true,
            },
          },
        },
      }),
      prisma.report.count({ where }),
    ]);

    const reports: AdminReportListItem[] = rawReports.map((r) => ({
      id: r.id,
      reason: r.reason,
      description: r.description,
      status: r.status as ReportStatus,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
      targetType: r.propertyId ? 'PROPERTY' : 'USER',
      reporter: r.reporter,
      property: r.property,
      reportedUser: r.reportedUser,
    }));

    return { reports, total };
  }

  /**
   * Retrieves full details of a single report for administrators.
   * Strips all authentication secrets and preserves property address privacy.
   */
  async getAdminReportDetails(reportId: string): Promise<AdminReportDetailsResponse> {
    const report = await prisma.report.findUnique({
      where: { id: reportId },
      select: {
        id: true,
        reason: true,
        description: true,
        status: true,
        propertyId: true,
        reportedUserId: true,
        createdAt: true,
        updatedAt: true,
        reporter: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            role: true,
            avatarUrl: true,
            isSuspended: true,
            isEmailVerified: true,
            planTier: true,
            createdAt: true,
            updatedAt: true,
          },
        },
        property: {
          select: {
            id: true,
            title: true,
            description: true,
            propertyType: true,
            rentalPeriod: true,
            price: true,
            displayAddress: true,
            neighborhood: true,
            city: true,
            state: true,
            bedrooms: true,
            bathrooms: true,
            toilets: true,
            status: true,
            featured: true,
            verified: true,
            createdAt: true,
            updatedAt: true,
            owner: {
              select: {
                id: true,
                name: true,
                email: true,
                phone: true,
                role: true,
              },
            },
            images: {
              select: {
                id: true,
                imageUrl: true,
                displayOrder: true,
                isCover: true,
              },
              orderBy: { displayOrder: 'asc' },
            },
          },
        },
        reportedUser: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            role: true,
            avatarUrl: true,
            isSuspended: true,
            isEmailVerified: true,
            planTier: true,
            createdAt: true,
            updatedAt: true,
          },
        },
      },
    });

    if (!report) {
      throw new NotFoundError('Report', reportId);
    }

    return {
      id: report.id,
      reason: report.reason,
      description: report.description,
      status: report.status as ReportStatus,
      createdAt: report.createdAt,
      updatedAt: report.updatedAt,
      targetType: report.propertyId ? 'PROPERTY' : 'USER',
      reporter: toSafeUser(report.reporter as unknown as import('@prisma/client').User),
      property: report.property,
      reportedUser: report.reportedUser ? toSafeUser(report.reportedUser as unknown as import('@prisma/client').User) : null,
    };
  }

  /**
   * Updates report status with lifecycle transition validation and transactional reporter notification.
   */
  async updateAdminReportStatus(
    authUser: AuthUserContext,
    reportId: string,
    input: UpdateReportStatusInput
  ): Promise<ReportResponse> {
    const report = await prisma.report.findUnique({
      where: { id: reportId },
      include: {
        property: { select: { title: true } },
        reportedUser: { select: { name: true } },
      },
    });

    if (!report) {
      throw new NotFoundError('Report', reportId);
    }

    const validTransitions: Record<string, string[]> = {
      PENDING: ['UNDER_REVIEW', 'RESOLVED', 'DISMISSED'],
      UNDER_REVIEW: ['RESOLVED', 'DISMISSED'],
      RESOLVED: [],
      DISMISSED: [],
    };

    if (report.status === input.status) {
      throw new BadRequestError(`Report is already in status '${input.status}'.`);
    }

    const allowed = validTransitions[report.status] || [];
    if (!allowed.includes(input.status)) {
      throw new BadRequestError(
        `Cannot transition report from status '${report.status}' to '${input.status}'. Terminal states cannot be changed.`
      );
    }

    const updated = await prisma.$transaction(async (tx) => {
      const updatedReport = await tx.report.update({
        where: { id: reportId },
        data: {
          status: input.status,
        },
        select: {
          id: true,
          reporterId: true,
          propertyId: true,
          reportedUserId: true,
          reason: true,
          description: true,
          status: true,
          createdAt: true,
          updatedAt: true,
        },
      });

      // Emit notification to reporter when report reaches a terminal state
      if (input.status === 'RESOLVED' || input.status === 'DISMISSED') {
        const targetLabel = report.property?.title
          ? `property "${report.property.title}"`
          : report.reportedUser?.name
          ? `user "${report.reportedUser.name}"`
          : 'the reported target';

        const isResolved = input.status === 'RESOLVED';
        const type = isResolved ? 'REPORT_RESOLVED' : 'REPORT_DISMISSED';
        const title = isResolved ? 'Report Resolved' : 'Report Dismissed';
        const message = isResolved
          ? `Your report regarding ${targetLabel} has been reviewed and resolved by our moderation team. Thank you for helping keep our community safe.`
          : `Your report regarding ${targetLabel} has been reviewed and dismissed by our moderation team.`;

        await tx.notification.create({
          data: {
            userId: report.reporterId,
            type,
            title,
            message,
            data: JSON.stringify({
              reportId: report.id,
              status: input.status,
              reason: report.reason,
              resolutionNotes: input.resolutionNotes || null,
              resolvedBy: authUser.id,
              resolvedAt: new Date().toISOString(),
            }),
          },
        });
      }

      return {
        id: updatedReport.id,
        reporterId: updatedReport.reporterId,
        propertyId: updatedReport.propertyId,
        reportedUserId: updatedReport.reportedUserId,
        reason: updatedReport.reason,
        description: updatedReport.description,
        status: updatedReport.status as ReportStatus,
        createdAt: updatedReport.createdAt,
        updatedAt: updatedReport.updatedAt,
      };
    });

    return updated;
  }
}

export const reportService = new ReportService();
