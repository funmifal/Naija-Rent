import { Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../../utils/app-error';
import { AuthUserContext } from '../auth/auth.types';
import { isDemoUser } from '../../utils/demo-guard';
import {
  CreateViewingRequestInput,
  RespondViewingRequestInput,
  ViewingRequestQueryParams,
  ViewingRequestResponse,
  ViewingRequestStatus,
} from './viewing-request.types';

interface RawViewingRequestWithRelations {
  id: string;
  propertyId: string;
  tenantId: string;
  requestedAt: Date;
  message: string | null;
  status: string;
  hostNotes: string | null;
  createdAt: Date;
  updatedAt: Date;
  property?: {
    id: string;
    title: string;
    price: number;
    rentalPeriod: string;
    propertyType: string;
    displayAddress: string;
    exactAddress: string;
    neighborhood: string;
    city: string;
    state: string;
    approxLatitude: number | null;
    approxLongitude: number | null;
    exactLatitude: number | null;
    exactLongitude: number | null;
    status: string;
    ownerId: string;
    images?: Array<{ imageUrl: string; isCover: boolean }>;
    owner?: {
      id: string;
      name: string;
      avatarUrl: string | null;
      phone: string | null;
      email: string | null;
    };
  };
  tenant?: {
    id: string;
    name: string;
    avatarUrl: string | null;
    phone: string | null;
    email: string | null;
  };
}

export function serializeViewingRequest(
  vr: RawViewingRequestWithRelations,
  authUser: AuthUserContext
): ViewingRequestResponse {
  let propertyDto = undefined;

  if (vr.property) {
    const isOwner = authUser.id === vr.property.ownerId;
    const isAdmin = authUser.role === 'ADMIN';
    const isTenantWithAcceptedRequest =
      authUser.role === 'TENANT' &&
      vr.tenantId === authUser.id &&
      vr.status === 'ACCEPTED';

    const canSeeExactAddress = isAdmin || isOwner || isTenantWithAcceptedRequest;

    const coverImg =
      vr.property.images && vr.property.images.length > 0
        ? vr.property.images.find((i) => i.isCover)?.imageUrl || vr.property.images[0].imageUrl
        : null;

    propertyDto = {
      id: vr.property.id,
      title: vr.property.title,
      price: vr.property.price,
      rentalPeriod: vr.property.rentalPeriod,
      propertyType: vr.property.propertyType,
      displayAddress: vr.property.displayAddress,
      neighborhood: vr.property.neighborhood,
      city: vr.property.city,
      state: vr.property.state,
      approxLatitude: vr.property.approxLatitude,
      approxLongitude: vr.property.approxLongitude,
      status: vr.property.status,
      coverImage: coverImg,
      ...(canSeeExactAddress
        ? {
            exactAddress: vr.property.exactAddress,
            exactLatitude: vr.property.exactLatitude,
            exactLongitude: vr.property.exactLongitude,
          }
        : {}),
      owner: vr.property.owner
        ? {
            id: vr.property.owner.id,
            name: vr.property.owner.name,
            avatarUrl: vr.property.owner.avatarUrl,
            phone: canSeeExactAddress ? vr.property.owner.phone : null,
            email: canSeeExactAddress ? vr.property.owner.email : null,
          }
        : undefined,
    };
  }

  const tenantDto = vr.tenant
    ? {
        id: vr.tenant.id,
        name: vr.tenant.name,
        avatarUrl: vr.tenant.avatarUrl,
        phone: vr.tenant.phone,
        email: vr.tenant.email,
      }
    : undefined;

  return {
    id: vr.id,
    propertyId: vr.propertyId,
    tenantId: vr.tenantId,
    requestedAt: vr.requestedAt.toISOString(),
    message: vr.message,
    status: vr.status as ViewingRequestStatus,
    hostNotes: vr.hostNotes,
    createdAt: vr.createdAt.toISOString(),
    updatedAt: vr.updatedAt.toISOString(),
    property: propertyDto,
    tenant: tenantDto,
  };
}

export class ViewingRequestService {
  /**
   * 1. Create Viewing Request
   * Restricted strictly to TENANT users.
   * Property must be published and discoverable.
   * Enforces at most one active viewing request (PENDING or ACCEPTED) via service & DB partial unique index.
   */
  static async createRequest(
    authUser: AuthUserContext,
    input: CreateViewingRequestInput
  ): Promise<ViewingRequestResponse> {
    if (authUser.role !== 'TENANT') {
      throw new ForbiddenError('Only tenants can create viewing requests');
    }

    // Verify property existence and availability
    const property = await prisma.property.findUnique({
      where: { id: input.propertyId },
      select: {
        id: true,
        ownerId: true,
        title: true,
        status: true,
        deletedAt: true,
      },
    });

    if (!property || property.deletedAt !== null) {
      throw new NotFoundError('Property', input.propertyId);
    }

    if (property.status === 'ARCHIVED') {
      throw new BadRequestError('Cannot request viewings for an archived property.');
    }

    if (property.status !== 'PUBLISHED') {
      throw new BadRequestError('Property is not currently available for viewings.');
    }

    if (property.ownerId === authUser.id) {
      throw new BadRequestError('You cannot request a viewing for your own property.');
    }

    const owner = await prisma.user.findUnique({ where: { id: property.ownerId }, select: { id: true, isDemo: true } });
    const isDemoListing = (owner as unknown as { isDemo?: boolean } | null)?.isDemo === true;
    if (isDemoUser(authUser) && !isDemoListing) {
      throw new ForbiddenError('Demo accounts can only request viewings for demo properties.');
    }
    if (!isDemoUser(authUser) && isDemoListing) {
      throw new ForbiddenError('Sample/demo listings are not available for real viewing requests.');
    }

    // Verify date is in the future
    const requestedDate = new Date(input.requestedAt);
    if (isNaN(requestedDate.getTime()) || requestedDate.getTime() <= Date.now()) {
      throw new BadRequestError('Viewing request date must be strictly in the future.');
    }

    // Preliminary application-level duplicate check
    const existingActive = await prisma.viewingRequest.findFirst({
      where: {
        propertyId: input.propertyId,
        tenantId: authUser.id,
        status: { in: ['PENDING', 'ACCEPTED'] },
      },
      select: { id: true, status: true },
    });

    if (existingActive) {
      throw new ConflictError(
        `You already have an active viewing request (${existingActive.status}) for this property.`
      );
    }

    try {
      const created = await prisma.$transaction(async (tx) => {
        // Create viewing request record
        const vr = await tx.viewingRequest.create({
          data: {
            propertyId: input.propertyId,
            tenantId: authUser.id,
            requestedAt: requestedDate,
            message: input.message?.trim() || null,
            status: 'PENDING',
          },
          include: {
            property: {
              include: {
                images: { where: { isCover: true }, take: 1 },
                owner: {
                  select: {
                    id: true,
                    name: true,
                    avatarUrl: true,
                    phone: true,
                    email: true,
                  },
                },
              },
            },
          },
        });

        // Dispatch notification record to property owner
        await tx.notification.create({
          data: {
            userId: property.ownerId,
            type: 'VIEWING_REQUESTED',
            title: 'New Viewing Request',
            message: `You have received a new viewing request for "${property.title}".`,
            data: JSON.stringify({
              propertyId: property.id,
              requestId: vr.id,
              requestedAt: requestedDate.toISOString(),
            }),
          },
        });

        return vr;
      });

      return serializeViewingRequest(created, authUser);
    } catch (error) {
      // Catch SQLite partial unique index constraint violation (P2002)
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictError(
          'You already have an active viewing request (PENDING or ACCEPTED) for this property.'
        );
      }
      throw error;
    }
  }

  /**
   * 2. Get Tenant's Own Viewing Requests
   * Scoped strictly to req.user.id.
   * Strips exact address unless request is ACCEPTED.
   */
  static async getTenantRequests(
    authUser: AuthUserContext,
    params: ViewingRequestQueryParams
  ) {
    if (authUser.role !== 'TENANT' && authUser.role !== 'ADMIN') {
      throw new ForbiddenError('Only tenants can access tenant viewing history');
    }

    const page = params.page || 1;
    const limit = Math.min(params.limit || 20, 50);
    const skip = (page - 1) * limit;

    const where: Record<string, unknown> = {
      tenantId: authUser.id,
    };

    if (params.status) {
      where.status = params.status;
    }

    const [total, requests] = await prisma.$transaction([
      prisma.viewingRequest.count({ where }),
      prisma.viewingRequest.findMany({
        where,
        skip,
        take: limit,
        orderBy: { requestedAt: 'desc' },
        include: {
          property: {
            include: {
              images: { where: { isCover: true }, take: 1 },
              owner: {
                select: {
                  id: true,
                  name: true,
                  avatarUrl: true,
                  phone: true,
                  email: true,
                },
              },
            },
          },
        },
      }),
    ]);

    const totalPages = Math.ceil(total / limit) || 1;

    return {
      data: requests.map((vr) => serializeViewingRequest(vr, authUser)),
      meta: {
        page,
        limit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1,
      },
    };
  }

  /**
   * 3. Get Landlord / Agent Inbound Requests
   * Scoped through property ownership: property.ownerId === req.user.id.
   */
  static async getInboundRequests(
    authUser: AuthUserContext,
    params: ViewingRequestQueryParams
  ) {
    if (!['LANDLORD', 'AGENT', 'ADMIN'].includes(authUser.role)) {
      throw new ForbiddenError('Only landlords and agents can view inbound viewing requests');
    }

    const page = params.page || 1;
    const limit = Math.min(params.limit || 20, 50);
    const skip = (page - 1) * limit;

    const where: Record<string, unknown> = {
      property: {
        ownerId: authUser.id,
      },
    };

    if (params.status) {
      where.status = params.status;
    }

    if (params.propertyId) {
      where.propertyId = params.propertyId;
    }

    const [total, requests] = await prisma.$transaction([
      prisma.viewingRequest.count({ where }),
      prisma.viewingRequest.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          tenant: {
            select: {
              id: true,
              name: true,
              avatarUrl: true,
              phone: true,
              email: true,
            },
          },
          property: {
            include: {
              images: { where: { isCover: true }, take: 1 },
              owner: {
                select: {
                  id: true,
                  name: true,
                  avatarUrl: true,
                  phone: true,
                  email: true,
                },
              },
            },
          },
        },
      }),
    ]);

    const totalPages = Math.ceil(total / limit) || 1;

    return {
      data: requests.map((vr) => serializeViewingRequest(vr, authUser)),
      meta: {
        page,
        limit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1,
      },
    };
  }

  /**
   * 4. Get Single Viewing Request by ID
   * Enforces data isolation:
   * - Tenant can only retrieve their own request (otherwise 404).
   * - Landlord/Agent can only retrieve requests on their own property (otherwise 404).
   */
  static async getRequestById(
    requestId: string,
    authUser: AuthUserContext
  ): Promise<ViewingRequestResponse> {
    const vr = await prisma.viewingRequest.findUnique({
      where: { id: requestId },
      include: {
        tenant: {
          select: {
            id: true,
            name: true,
            avatarUrl: true,
            phone: true,
            email: true,
          },
        },
        property: {
          include: {
            images: { where: { isCover: true }, take: 1 },
            owner: {
              select: {
                id: true,
                name: true,
                avatarUrl: true,
                phone: true,
                email: true,
              },
            },
          },
        },
      },
    });

    if (!vr || !vr.property) {
      throw new NotFoundError('ViewingRequest', requestId);
    }

    const isTenantOwner = authUser.role === 'TENANT' && vr.tenantId === authUser.id;
    const isPropertyOwner =
      ['LANDLORD', 'AGENT'].includes(authUser.role) &&
      vr.property.ownerId === authUser.id;
    const isAdmin = authUser.role === 'ADMIN';

    if (!isTenantOwner && !isPropertyOwner && !isAdmin) {
      // Uniform 404 Not Found to prevent ID enumeration
      throw new NotFoundError('ViewingRequest', requestId);
    }

    return serializeViewingRequest(vr, authUser);
  }

  /**
   * 5. Accept Viewing Request (Owner action)
   * Transition: PENDING -> ACCEPTED
   * Atomic CAS guard prevents race conditions. Dispatches notification to tenant.
   */
  static async acceptRequest(
    requestId: string,
    authUser: AuthUserContext,
    input: RespondViewingRequestInput
  ) {
    if (!['LANDLORD', 'AGENT', 'ADMIN'].includes(authUser.role)) {
      throw new ForbiddenError('Only landlords and agents can accept viewing requests');
    }

    return await prisma.$transaction(async (tx) => {
      const vr = await tx.viewingRequest.findUnique({
        where: { id: requestId },
        include: { property: { select: { id: true, ownerId: true, title: true } } },
      });

      if (!vr || !vr.property) {
        throw new NotFoundError('ViewingRequest', requestId);
      }

      if (vr.property.ownerId !== authUser.id && authUser.role !== 'ADMIN') {
        throw new ForbiddenError('You do not own the property for this viewing request.');
      }

      if (vr.status !== 'PENDING') {
        throw new ConflictError(
          `Cannot accept viewing request in '${vr.status}' status. Only PENDING requests can be accepted.`
        );
      }

      // Atomic CAS Guard: only update if still PENDING
      const updatedResult = await tx.viewingRequest.updateMany({
        where: {
          id: requestId,
          status: 'PENDING',
        },
        data: {
          status: 'ACCEPTED',
          hostNotes: input.hostNotes?.trim() || null,
        },
      });

      if (updatedResult.count === 0) {
        throw new ConflictError(
          'Concurrency conflict: The viewing request was already modified or cancelled by the tenant.'
        );
      }

      // Dispatch notification to tenant
      await tx.notification.create({
        data: {
          userId: vr.tenantId,
          type: 'VIEWING_ACCEPTED',
          title: 'Viewing Request Accepted',
          message: `Your viewing request for "${vr.property.title}" has been accepted by the host.`,
          data: JSON.stringify({
            propertyId: vr.property.id,
            requestId: vr.id,
            hostNotes: input.hostNotes?.trim() || null,
          }),
        },
      });

      return {
        success: true,
        status: 'ACCEPTED',
        message: 'Viewing request accepted.',
      };
    });
  }

  /**
   * 6. Reject Viewing Request (Owner action)
   * Transition: PENDING -> REJECTED
   * Inactive terminal state. Frees tenant to re-request.
   */
  static async rejectRequest(
    requestId: string,
    authUser: AuthUserContext,
    input: RespondViewingRequestInput
  ) {
    if (!['LANDLORD', 'AGENT', 'ADMIN'].includes(authUser.role)) {
      throw new ForbiddenError('Only landlords and agents can reject viewing requests');
    }

    return await prisma.$transaction(async (tx) => {
      const vr = await tx.viewingRequest.findUnique({
        where: { id: requestId },
        include: { property: { select: { id: true, ownerId: true, title: true } } },
      });

      if (!vr || !vr.property) {
        throw new NotFoundError('ViewingRequest', requestId);
      }

      if (vr.property.ownerId !== authUser.id && authUser.role !== 'ADMIN') {
        throw new ForbiddenError('You do not own the property for this viewing request.');
      }

      if (vr.status !== 'PENDING') {
        throw new ConflictError(
          `Cannot reject viewing request in '${vr.status}' status. Only PENDING requests can be rejected.`
        );
      }

      // Atomic CAS Guard: only update if still PENDING
      const updatedResult = await tx.viewingRequest.updateMany({
        where: {
          id: requestId,
          status: 'PENDING',
        },
        data: {
          status: 'REJECTED',
          hostNotes: input.hostNotes?.trim() || null,
        },
      });

      if (updatedResult.count === 0) {
        throw new ConflictError(
          'Concurrency conflict: The viewing request was already modified or cancelled.'
        );
      }

      // Dispatch notification to tenant
      await tx.notification.create({
        data: {
          userId: vr.tenantId,
          type: 'VIEWING_REJECTED',
          title: 'Viewing Request Declined',
          message: input.hostNotes
            ? `Your viewing request for "${vr.property.title}" was declined: ${input.hostNotes.trim()}`
            : `Your viewing request for "${vr.property.title}" was declined by the host.`,
          data: JSON.stringify({
            propertyId: vr.property.id,
            requestId: vr.id,
            hostNotes: input.hostNotes?.trim() || null,
          }),
        },
      });

      return {
        success: true,
        status: 'REJECTED',
        message: 'Viewing request declined.',
      };
    });
  }

  /**
   * 7. Cancel Viewing Request (Tenant action)
   * Transitions:
   * - PENDING -> CANCELLED
   * - ACCEPTED -> CANCELLED (Prior to tour)
   */
  static async cancelRequest(
    requestId: string,
    authUser: AuthUserContext
  ) {
    if (authUser.role !== 'TENANT' && authUser.role !== 'ADMIN') {
      throw new ForbiddenError('Only tenants can cancel their viewing requests');
    }

    return await prisma.$transaction(async (tx) => {
      const vr = await tx.viewingRequest.findUnique({
        where: { id: requestId },
        include: { property: { select: { id: true, ownerId: true, title: true } } },
      });

      if (!vr || !vr.property) {
        throw new NotFoundError('ViewingRequest', requestId);
      }

      if (vr.tenantId !== authUser.id && authUser.role !== 'ADMIN') {
        throw new ForbiddenError('You can only cancel your own viewing requests.');
      }

      if (!['PENDING', 'ACCEPTED'].includes(vr.status)) {
        throw new ConflictError(
          `Cannot cancel viewing request in '${vr.status}' status. Only PENDING or ACCEPTED requests may be cancelled.`
        );
      }

      // Atomic CAS Guard: only update if still PENDING or ACCEPTED
      const updatedResult = await tx.viewingRequest.updateMany({
        where: {
          id: requestId,
          tenantId: authUser.id,
          status: { in: ['PENDING', 'ACCEPTED'] },
        },
        data: {
          status: 'CANCELLED',
        },
      });

      if (updatedResult.count === 0) {
        throw new ConflictError(
          'Concurrency conflict: The viewing request was already modified or concluded.'
        );
      }

      // Dispatch cancellation alert to property owner
      await tx.notification.create({
        data: {
          userId: vr.property.ownerId,
          type: 'VIEWING_CANCELLED',
          title: 'Viewing Request Cancelled',
          message: `The viewing request for "${vr.property.title}" was cancelled by the tenant.`,
          data: JSON.stringify({
            propertyId: vr.property.id,
            requestId: vr.id,
          }),
        },
      });

      return {
        success: true,
        status: 'CANCELLED',
        message: 'Viewing request cancelled.',
      };
    });
  }

  /**
   * 8. Mark Viewing Request as Completed (Owner action)
   * Transition: ACCEPTED -> COMPLETED
   * Inspection completed. Inactive terminal state.
   */
  static async completeRequest(
    requestId: string,
    authUser: AuthUserContext,
    input?: RespondViewingRequestInput
  ) {
    if (!['LANDLORD', 'AGENT', 'ADMIN'].includes(authUser.role)) {
      throw new ForbiddenError('Only landlords and agents can complete viewing appointments');
    }

    return await prisma.$transaction(async (tx) => {
      const vr = await tx.viewingRequest.findUnique({
        where: { id: requestId },
        include: { property: { select: { id: true, ownerId: true, title: true } } },
      });

      if (!vr || !vr.property) {
        throw new NotFoundError('ViewingRequest', requestId);
      }

      if (vr.property.ownerId !== authUser.id && authUser.role !== 'ADMIN') {
        throw new ForbiddenError('You do not own the property for this viewing request.');
      }

      if (vr.status !== 'ACCEPTED') {
        throw new ConflictError(
          `Cannot mark viewing request completed from '${vr.status}' status. Only ACCEPTED requests can be marked completed.`
        );
      }

      const updatedResult = await tx.viewingRequest.updateMany({
        where: {
          id: requestId,
          status: 'ACCEPTED',
        },
        data: {
          status: 'COMPLETED',
          hostNotes: input?.hostNotes?.trim() || undefined,
        },
      });

      if (updatedResult.count === 0) {
        throw new ConflictError(
          'Concurrency conflict: The viewing request status changed concurrently.'
        );
      }

      return {
        success: true,
        status: 'COMPLETED',
        message: 'Viewing appointment marked as completed.',
      };
    });
  }
}
