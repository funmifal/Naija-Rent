import { randomUUID } from 'crypto';
import { isDemoUser } from '../../utils/demo-guard';
import { prisma } from '../../lib/prisma';
import { env } from '../../config/env';
import { storageService } from '../../lib/storage';
import { logger } from '../../lib/logger';
import { detectImageFormat } from '../../middleware/upload';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../utils/app-error';
import {
  AuthUserContext,
  CreatePropertyInput,
  ModerateListingInput,
  PendingListingEditPayload,
  PrivatePropertyResponse,
  PropertyImageDto,
  PropertyQueryParams,
  PropertyStatus,
  PropertyType,
  PublicPropertyResponse,
  RentalPeriod,
  SubmitPendingEditsInput,
  UpdateDraftPropertyInput,
} from './property.types';
import { pendingListingEditPayloadSchema } from './property.schemas';

// Keyed in-process mutex to serialize concurrent uploads per property (SEC-04)
class KeyedAsyncMutex {
  private locks = new Map<string, Promise<void>>();

  async runExclusive<T>(key: string, fn: () => Promise<T>): Promise<T> {
    while (this.locks.has(key)) {
      await this.locks.get(key);
    }
    let release: () => void;
    const lockPromise = new Promise<void>((resolve) => {
      release = resolve;
    });
    this.locks.set(key, lockPromise);
    try {
      return await fn();
    } finally {
      this.locks.delete(key);
      release!();
    }
  }
}

const propertyUploadMutex = new KeyedAsyncMutex();

// ==============================================================================
// Serialization & Privacy Helper (Dual-Tier Address & Coordinate Protection)
// ==============================================================================

interface RawPropertyWithRelations {
  id: string;
  ownerId: string;
  title: string;
  description: string;
  propertyType: string;
  rentalPeriod: string;
  price: number;
  displayAddress: string;
  exactAddress: string;
  neighborhood: string;
  city: string;
  state: string;
  approxLatitude: number | null;
  approxLongitude: number | null;
  exactLatitude: number | null;
  exactLongitude: number | null;
  bedrooms: number;
  bathrooms: number;
  toilets: number;
  isFurnished: boolean;
  isServiced: boolean;
  status: string;
  featured: boolean;
  verified: boolean;
  reviewedById: string | null;
  reviewedAt: Date | null;
  rejectionReason: string | null;
  pendingChanges: string | null;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
  images?: Array<{
    id: string;
    imageUrl: string;
    publicId?: string | null;
    displayOrder: number;
    isCover: boolean;
    createdAt: Date;
  }>;
  amenities?: Array<{
    amenity: {
      id: string;
      name: string;
      icon: string | null;
    };
  }>;
  owner?: {
    id: string;
    name: string;
    avatarUrl: string | null;
    phone?: string | null;
    email?: string | null;
    isDemo?: boolean;
  };
}

export function serializeProperty(
  property: RawPropertyWithRelations,
  authUser?: AuthUserContext,
  hasAcceptedViewing: boolean = false
): PublicPropertyResponse | PrivatePropertyResponse {
  const isOwner = Boolean(authUser && authUser.id === property.ownerId);
  const isAdmin = Boolean(authUser && authUser.role === 'ADMIN');
  const canAccessPrivateDetails = Boolean(isAdmin || isOwner || hasAcceptedViewing);

  const images: PropertyImageDto[] = (property.images || []).map((img) => ({
    id: img.id,
    imageUrl: img.imageUrl,
    publicId: img.publicId ?? null,
    displayOrder: img.displayOrder,
    isCover: img.isCover,
    createdAt: img.createdAt.toISOString(),
  }));

  const amenities = (property.amenities || []).map((a) => ({
    id: a.amenity.id,
    name: a.amenity.name,
    icon: a.amenity.icon,
  }));

  const baseResponse: PublicPropertyResponse = {
    id: property.id,
    ownerId: property.ownerId,
    title: property.title,
    description: property.description,
    propertyType: property.propertyType as PropertyType,
    rentalPeriod: property.rentalPeriod as RentalPeriod,
    price: property.price,
    displayAddress: property.displayAddress,
    neighborhood: property.neighborhood,
    city: property.city,
    state: property.state,
    approxLatitude: property.approxLatitude,
    approxLongitude: property.approxLongitude,
    bedrooms: property.bedrooms,
    bathrooms: property.bathrooms,
    toilets: property.toilets,
    isFurnished: property.isFurnished,
    isServiced: property.isServiced,
    status: property.status as PropertyStatus,
    featured: property.featured,
    verified: property.verified,
    isSampleListing: property.owner?.isDemo === true,
    images,
    amenities,
    owner: {
      id: property.owner?.id || property.ownerId,
      name: property.owner?.name || 'Property Host',
      avatarUrl: property.owner?.avatarUrl || null,
    },
    createdAt: property.createdAt.toISOString(),
    updatedAt: property.updatedAt.toISOString(),
  };

  if (canAccessPrivateDetails) {
    let parsedPendingChanges: PendingListingEditPayload | null = null;
    if (property.pendingChanges) {
      try {
        parsedPendingChanges = JSON.parse(property.pendingChanges);
      } catch {
        parsedPendingChanges = null;
      }
    }

    const privateResponse: PrivatePropertyResponse = {
      ...baseResponse,
      exactAddress: property.exactAddress,
      exactLatitude: property.exactLatitude,
      exactLongitude: property.exactLongitude,
      owner: {
        id: property.owner?.id || property.ownerId,
        name: property.owner?.name || 'Property Host',
        avatarUrl: property.owner?.avatarUrl || null,
        phone: property.owner?.phone || null,
        email: property.owner?.email || null,
      },
      ...(isOwner || isAdmin
        ? {
            pendingChanges: parsedPendingChanges,
            reviewedById: property.reviewedById,
            reviewedAt: property.reviewedAt ? property.reviewedAt.toISOString() : null,
            rejectionReason: property.rejectionReason,
            deletedAt: property.deletedAt ? property.deletedAt.toISOString() : null,
          }
        : {}),
    };

    return privateResponse;
  }

  return baseResponse;
}

// ==============================================================================
// Property Service Operations
// ==============================================================================

export class PropertyService {
  /**
   * 1. Create Property Listing
   * Landlords and Agents create listings that start in DRAFT status.
   * Admins can create listings directly in PUBLISHED status.
   */
  static async createProperty(
    authUser: AuthUserContext,
    input: CreatePropertyInput
  ): Promise<PrivatePropertyResponse> {
    if (!['LANDLORD', 'AGENT', 'ADMIN'].includes(authUser.role)) {
      throw new ForbiddenError('Only landlords and agents can create property listings');
    }

    const isAdmin = authUser.role === 'ADMIN';
    const initialStatus: PropertyStatus = isAdmin ? 'PUBLISHED' : 'DRAFT';

    const created = await prisma.$transaction(async (tx) => {
      // 1. Verify amenity IDs exist if provided
      if (input.amenityIds && input.amenityIds.length > 0) {
        const foundAmenities = await tx.amenity.findMany({
          where: { id: { in: input.amenityIds } },
          select: { id: true },
        });
        if (foundAmenities.length !== input.amenityIds.length) {
          throw new BadRequestError('One or more specified amenity IDs do not exist');
        }
      }

      // 2. Create the Property record
      const property = await tx.property.create({
        data: {
          ownerId: authUser.id,
          title: input.title,
          description: input.description,
          propertyType: input.propertyType,
          rentalPeriod: input.rentalPeriod || 'YEARLY',
          price: input.price,
          displayAddress: input.displayAddress,
          exactAddress: input.exactAddress,
          neighborhood: input.neighborhood,
          city: input.city,
          state: input.state,
          approxLatitude: input.approxLatitude ?? null,
          approxLongitude: input.approxLongitude ?? null,
          exactLatitude: input.exactLatitude ?? null,
          exactLongitude: input.exactLongitude ?? null,
          bedrooms: input.bedrooms,
          bathrooms: input.bathrooms,
          toilets: input.toilets ?? 1,
          isFurnished: input.isFurnished ?? false,
          isServiced: input.isServiced ?? false,
          status: initialStatus,
          reviewedById: isAdmin ? authUser.id : null,
          reviewedAt: isAdmin ? new Date() : null,
          deletedAt: null,
        },
      });

      // 3. Insert initial images if provided
      if (input.images && input.images.length > 0) {
        for (let index = 0; index < input.images.length; index++) {
          const img = input.images[index];
          await tx.propertyImage.create({
            data: {
              propertyId: property.id,
              imageUrl: img.imageUrl,
              displayOrder: img.displayOrder ?? index,
              isCover: img.isCover ?? false,
            },
          });
        }
      }

      // 4. Insert amenity joins if provided
      if (input.amenityIds && input.amenityIds.length > 0) {
        for (const amenityId of input.amenityIds) {
          await tx.propertyAmenity.create({
            data: {
              propertyId: property.id,
              amenityId,
            },
          });
        }
      }

      // 5. Fetch full property with relations
      const full = await tx.property.findUniqueOrThrow({
        where: { id: property.id },
        include: {
          images: { orderBy: { displayOrder: 'asc' } },
          amenities: { include: { amenity: true } },
          owner: {
            select: {
              id: true,
              name: true,
              avatarUrl: true,
              phone: true,
              email: true,
              isDemo: true,
            },
          },
        },
      });

      return full;
    });

    return serializeProperty(created, authUser, false) as PrivatePropertyResponse;
  }

  /**
   * 2. Public Search & Property Browsing
   * Exposes only PUBLISHED properties where deletedAt is null.
   * Strips exact addresses and private coordinates.
   */
  static async getPublicProperties(params: PropertyQueryParams, authUser?: AuthUserContext) {
    const page = params.page || 1;
    const limit = Math.min(params.limit || 20, 50);
    const skip = (page - 1) * limit;

    const where: Record<string, unknown> = {
      status: 'PUBLISHED',
      deletedAt: null,
    };

    // Public discovery: published sample/demo listings are visible to anonymous and authenticated users.
    // Demo users are restricted to demo-owned listings only to prevent cross-contamination.
    if (isDemoUser(authUser)) {
      (where as Record<string, unknown>).owner = { isDemo: true };
    }

    const searchTerm = (params.search || params.location || params.q)?.trim();
    if (searchTerm) {
      where.OR = [
        { title: { contains: searchTerm } },
        { description: { contains: searchTerm } },
        { city: { contains: searchTerm } },
        { neighborhood: { contains: searchTerm } },
        { state: { contains: searchTerm } },
        { displayAddress: { contains: searchTerm } },
      ];
    }

    if (params.city) {
      where.city = { contains: params.city };
    }
    if (params.neighborhood) {
      where.neighborhood = { contains: params.neighborhood };
    }
    if (params.state) {
      where.state = { contains: params.state };
    }
    if (params.propertyType) {
      where.propertyType = params.propertyType;
    }
    if (params.rentalPeriod) {
      where.rentalPeriod = params.rentalPeriod;
    }
    if (params.bedrooms !== undefined) {
      where.bedrooms = { gte: params.bedrooms };
    }
    if (params.bathrooms !== undefined) {
      where.bathrooms = { gte: params.bathrooms };
    }
    if (params.isFurnished !== undefined) {
      where.isFurnished = params.isFurnished;
    }
    if (params.isServiced !== undefined) {
      where.isServiced = params.isServiced;
    }
    if (params.minPrice !== undefined || params.maxPrice !== undefined) {
      const priceFilter: Record<string, number> = {};
      if (params.minPrice !== undefined) priceFilter.gte = params.minPrice;
      if (params.maxPrice !== undefined) priceFilter.lte = params.maxPrice;
      where.price = priceFilter;
    }

    const rawAmenities = params.amenities || params.amenityIds;
    if (rawAmenities) {
      const amenityList = (Array.isArray(rawAmenities) ? rawAmenities : rawAmenities.split(','))
        .map((a: string) => a.trim())
        .filter((a: string) => a.length > 0);

      if (amenityList.length > 0) {
        const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
        const amenityConditions = amenityList.map((item) => {
          if (uuidRegex.test(item)) {
            return { amenities: { some: { amenityId: item } } };
          }
          return { amenities: { some: { amenity: { name: { contains: item } } } } };
        });
        where.AND = [
          ...(Array.isArray(where.AND) ? (where.AND as unknown[]) : []),
          ...amenityConditions,
        ];
      }
    }

    const orderByField = params.sortBy || 'createdAt';
    const orderDirection = params.sortOrder || 'desc';

    const [total, properties] = await prisma.$transaction([
      prisma.property.count({ where }),
      prisma.property.findMany({
        where,
        skip,
        take: limit,
        orderBy: { [orderByField]: orderDirection },
        include: {
          images: { orderBy: { displayOrder: 'asc' } },
          amenities: { include: { amenity: true } },
          owner: {
            select: {
              id: true,
              name: true,
              avatarUrl: true,
              isDemo: true,
            },
          },
        },
      }),
    ]);

    const totalPages = Math.ceil(total / limit) || 1;

    return {
      data: properties.map((p) => serializeProperty(p, authUser, false)),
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
   * 3. Landlord / Agent Listings
   * Retrieves all listings owned by the authenticated landlord/agent.
   */
  static async getOwnerProperties(
    authUser: AuthUserContext,
    params: PropertyQueryParams
  ) {
    if (!['LANDLORD', 'AGENT', 'ADMIN'].includes(authUser.role)) {
      throw new ForbiddenError('Only landlords and agents can view their listing catalog');
    }

    const page = params.page || 1;
    const limit = Math.min(params.limit || 20, 50);
    const skip = (page - 1) * limit;

    const where: Record<string, unknown> = {
      ownerId: authUser.id,
      deletedAt: null, // Exclude archived properties from active portfolio
    };

    if (params.status) {
      where.status = params.status;
    }

    const [total, properties] = await prisma.$transaction([
      prisma.property.count({ where }),
      prisma.property.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          images: { orderBy: { displayOrder: 'asc' } },
          amenities: { include: { amenity: true } },
          owner: {
            select: {
              id: true,
              name: true,
              avatarUrl: true,
              phone: true,
              email: true,
              isDemo: true,
            },
          },
        },
      }),
    ]);

    const totalPages = Math.ceil(total / limit) || 1;

    return {
      data: properties.map((p) => serializeProperty(p, authUser, false)),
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
   * 4. Admin Moderation Queue
   * Retrieves listings requiring administrator review (PENDING_REVIEW or pendingChanges != null).
   */
  static async getAdminModerationQueue(
    authUser: AuthUserContext,
    params: PropertyQueryParams
  ) {
    if (authUser.role !== 'ADMIN') {
      throw new ForbiddenError('Administrator access required to view the moderation queue');
    }

    const page = params.page || 1;
    const limit = Math.min(params.limit || 20, 50);
    const skip = (page - 1) * limit;

    const where: Record<string, unknown> = {
      deletedAt: null,
      OR: [{ status: 'PENDING_REVIEW' }, { pendingChanges: { not: null } }],
    };

    const [total, properties] = await prisma.$transaction([
      prisma.property.count({ where }),
      prisma.property.findMany({
        where,
        skip,
        take: limit,
        orderBy: { updatedAt: 'desc' },
        include: {
          images: { orderBy: { displayOrder: 'asc' } },
          amenities: { include: { amenity: true } },
          owner: {
            select: {
              id: true,
              name: true,
              avatarUrl: true,
              phone: true,
              email: true,
              isDemo: true,
            },
          },
        },
      }),
    ]);

    const totalPages = Math.ceil(total / limit) || 1;

    return {
      data: properties.map((p) => serializeProperty(p, authUser, false)),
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
   * 5. Single Property Retrieval by ID
   * Checks address privacy rules based on user role, ownership, and accepted viewing requests.
   */
  static async getPropertyById(
    propertyId: string,
    authUser?: AuthUserContext
  ): Promise<PublicPropertyResponse | PrivatePropertyResponse> {
    const property = await prisma.property.findUnique({
      where: { id: propertyId },
      include: {
        images: { orderBy: { displayOrder: 'asc' } },
        amenities: { include: { amenity: true } },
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
    });

    if (!property) {
      throw new NotFoundError('Property', propertyId);
    }

    // Demo isolation: demo users cannot access real listings by direct ID.
    if (isDemoUser(authUser)) {
      const owner = await prisma.user.findUnique({ where: { id: property.ownerId }, select: { id: true, isDemo: true } });
      if (!owner || !((owner as unknown as { isDemo?: boolean }).isDemo)) {
        throw new NotFoundError('Property', propertyId);
      }
    }

    const isOwner = Boolean(authUser && authUser.id === property.ownerId);
    const isAdmin = Boolean(authUser && authUser.role === 'ADMIN');

    // Soft-deleted compliance records are hidden from non-admins
    if (property.status === 'ARCHIVED' && !isAdmin) {
      throw new NotFoundError('Property', propertyId);
    }

    // Non-published listings are visible only to the listing owner or platform admin
    if (property.status !== 'PUBLISHED' && !isOwner && !isAdmin) {
      throw new NotFoundError('Property', propertyId);
    }

    // Check if requesting tenant holds an ACCEPTED viewing request
    let hasAcceptedViewing = false;
    let isFavourited = false;
    if (authUser && authUser.role === 'TENANT') {
      const [acceptedViewing, fav] = await Promise.all([
        prisma.viewingRequest.findFirst({
          where: {
            propertyId,
            tenantId: authUser.id,
            status: 'ACCEPTED',
          },
        }),
        prisma.favourite.findUnique({
          where: {
            userId_propertyId: {
              userId: authUser.id,
              propertyId,
            },
          },
        }),
      ]);
      hasAcceptedViewing = Boolean(acceptedViewing);
      isFavourited = Boolean(fav);
    }

    const serialized = serializeProperty(property, authUser, hasAcceptedViewing);
    return {
      ...serialized,
      isFavourited,
    };
  }

  /**
   * 6. Update Draft Property
   * Direct updates are permitted strictly for DRAFT and REJECTED listings.
   * Direct modifications to live (PUBLISHED, RENTED, UNAVAILABLE) listings are rejected,
   * enforcing the staged moderation architecture.
   */
  static async updateDraftProperty(
    propertyId: string,
    authUser: AuthUserContext,
    input: UpdateDraftPropertyInput
  ): Promise<PrivatePropertyResponse> {
    const property = await prisma.property.findUnique({
      where: { id: propertyId },
    });

    if (!property) {
      throw new NotFoundError('Property', propertyId);
    }

    if (property.ownerId !== authUser.id && authUser.role !== 'ADMIN') {
      throw new ForbiddenError('You are not authorized to modify this property listing');
    }

    if (property.status === 'ARCHIVED') {
      throw new ConflictError('Archived listings cannot be modified.');
    }

    if (['PUBLISHED', 'RENTED', 'UNAVAILABLE'].includes(property.status)) {
      throw new ConflictError(
        'Direct edits are not permitted on live or occupied listings. Please submit your changes for administrative review via POST /api/v1/properties/:id/pending-edits'
      );
    }

    const updated = await prisma.$transaction(async (tx) => {
      // 1. Verify amenity IDs if provided
      if (input.amenityIds) {
        if (input.amenityIds.length > 0) {
          const found = await tx.amenity.findMany({
            where: { id: { in: input.amenityIds } },
            select: { id: true },
          });
          if (found.length !== input.amenityIds.length) {
            throw new BadRequestError('One or more specified amenity IDs do not exist');
          }
        }

        await tx.propertyAmenity.deleteMany({ where: { propertyId } });
        if (input.amenityIds.length > 0) {
          for (const amenityId of input.amenityIds) {
            await tx.propertyAmenity.create({
              data: { propertyId, amenityId },
            });
          }
        }
      }

      // 2. Update listing fields
      const p = await tx.property.update({
        where: { id: propertyId },
        data: {
          title: input.title,
          description: input.description,
          propertyType: input.propertyType,
          rentalPeriod: input.rentalPeriod,
          price: input.price,
          displayAddress: input.displayAddress,
          exactAddress: input.exactAddress,
          neighborhood: input.neighborhood,
          city: input.city,
          state: input.state,
          approxLatitude: input.approxLatitude !== undefined ? input.approxLatitude : undefined,
          approxLongitude: input.approxLongitude !== undefined ? input.approxLongitude : undefined,
          exactLatitude: input.exactLatitude !== undefined ? input.exactLatitude : undefined,
          exactLongitude: input.exactLongitude !== undefined ? input.exactLongitude : undefined,
          bedrooms: input.bedrooms,
          bathrooms: input.bathrooms,
          toilets: input.toilets,
          isFurnished: input.isFurnished,
          isServiced: input.isServiced,
        },
        include: {
          images: { orderBy: { displayOrder: 'asc' } },
          amenities: { include: { amenity: true } },
          owner: {
            select: {
              id: true,
              name: true,
              avatarUrl: true,
              phone: true,
              email: true,
              isDemo: true,
            },
          },
        },
      });

      return p;
    });

    return serializeProperty(updated, authUser, false) as PrivatePropertyResponse;
  }

  /**
   * 7. Submit Listing for Review
   * Transitions:
   * - Transition 1: DRAFT -> PENDING_REVIEW
   * - Transition 16: REJECTED -> PENDING_REVIEW
   */
  static async submitListingForReview(
    propertyId: string,
    authUser: AuthUserContext
  ) {
    const property = await prisma.property.findUnique({
      where: { id: propertyId },
      include: { images: true },
    });

    if (!property) {
      throw new NotFoundError('Property', propertyId);
    }

    if (property.ownerId !== authUser.id && authUser.role !== 'ADMIN') {
      throw new ForbiddenError('You do not own this property listing');
    }

    if (!['DRAFT', 'REJECTED'].includes(property.status)) {
      throw new ConflictError(
        `Cannot submit listing for review from '${property.status}' status. Listing must be in DRAFT or REJECTED status.`
      );
    }

    // Ensure listing completeness
    if (!property.images || property.images.length === 0) {
      throw new BadRequestError('Listing must include at least one photo before submitting for review.');
    }

    const updated = await prisma.property.update({
      where: { id: propertyId },
      data: {
        status: 'PENDING_REVIEW',
      },
    });

    return {
      success: true,
      status: updated.status,
      message: 'Listing has been submitted for administrator review.',
    };
  }

  /**
   * 8. Owner Withdraws Listing from Review Queue
   * Transition 5: PENDING_REVIEW -> DRAFT
   */
  static async withdrawListingSubmission(
    propertyId: string,
    authUser: AuthUserContext
  ) {
    const property = await prisma.property.findUnique({
      where: { id: propertyId },
    });

    if (!property) {
      throw new NotFoundError('Property', propertyId);
    }

    if (property.ownerId !== authUser.id && authUser.role !== 'ADMIN') {
      throw new ForbiddenError('You do not own this property listing');
    }

    if (property.status !== 'PENDING_REVIEW') {
      throw new ConflictError(
        `Cannot withdraw listing from '${property.status}' status. Only PENDING_REVIEW listings may be withdrawn.`
      );
    }

    const updated = await prisma.property.update({
      where: { id: propertyId },
      data: {
        status: 'DRAFT',
      },
    });

    return {
      success: true,
      status: updated.status,
      message: 'Listing submission withdrawn back to DRAFT.',
    };
  }

  /**
   * 9. Administrator Listing Moderation (Approve or Reject)
   * Transitions:
   * - Transition 3: PENDING_REVIEW -> PUBLISHED (Approve)
   * - Transition 4: PENDING_REVIEW -> REJECTED (Reject with reason)
   * - Transition 9: PUBLISHED -> REJECTED (Post-publication revocation)
   */
  static async moderateListing(
    propertyId: string,
    authUser: AuthUserContext,
    input: ModerateListingInput
  ) {
    if (authUser.role !== 'ADMIN') {
      throw new ForbiddenError('Administrator authorization required for listing moderation');
    }

    return await prisma.$transaction(async (tx) => {
      const property = await tx.property.findUnique({
        where: { id: propertyId },
      });

      if (!property) {
        throw new NotFoundError('Property', propertyId);
      }

      if (input.decision === 'APPROVE') {
        if (property.status !== 'PENDING_REVIEW') {
          throw new ConflictError(
            `Cannot approve listing from '${property.status}' status. Only PENDING_REVIEW listings can be approved.`
          );
        }

        const updated = await tx.property.update({
          where: { id: propertyId },
          data: {
            status: 'PUBLISHED',
            reviewedById: authUser.id,
            reviewedAt: new Date(),
            rejectionReason: null,
          },
        });

        // Dispatch approval notification to owner
        await tx.notification.create({
          data: {
            userId: property.ownerId,
            type: 'LISTING_APPROVED',
            title: 'Listing Approved',
            message: `Your listing "${property.title}" has been approved and is now live on the marketplace.`,
            data: JSON.stringify({ propertyId }),
          },
        });

        return {
          success: true,
          status: updated.status,
          message: 'Listing has been approved and published.',
        };
      } else {
        // REJECT decision
        if (!['PENDING_REVIEW', 'PUBLISHED'].includes(property.status)) {
          throw new ConflictError(
            `Cannot reject listing from '${property.status}' status. Only PENDING_REVIEW or live PUBLISHED listings can be rejected.`
          );
        }

        const reason = (input.rejectionReason || '').trim();
        if (reason.length < 5) {
          throw new BadRequestError('A valid rejection reason (minimum 5 characters) is required.');
        }

        // If revoking from PUBLISHED (Transition 9), also clear pendingChanges
        const updated = await tx.property.update({
          where: { id: propertyId },
          data: {
            status: 'REJECTED',
            reviewedById: authUser.id,
            reviewedAt: new Date(),
            rejectionReason: reason,
            pendingChanges: null,
          },
        });

        // Dispatch rejection notification with feedback to owner
        await tx.notification.create({
          data: {
            userId: property.ownerId,
            type: 'LISTING_REJECTED',
            title: 'Listing Rejected',
            message: `Your listing "${property.title}" was rejected: ${reason}`,
            data: JSON.stringify({ propertyId, rejectionReason: reason }),
          },
        });

        return {
          success: true,
          status: updated.status,
          message: 'Listing has been rejected.',
        };
      }
    });
  }

  /**
   * 10. Operational Status Transitions (Section 7.2)
   * Permitted owner operational transitions:
   * - Transition 7: PUBLISHED -> RENTED
   * - Transition 8: PUBLISHED -> UNAVAILABLE
   * - Transition 11: RENTED -> PUBLISHED (enforces pendingChanges IS NULL)
   * - Transition 12: RENTED -> UNAVAILABLE
   * - Transition 14: UNAVAILABLE -> PUBLISHED (enforces pendingChanges IS NULL)
   * - Transition 5: PENDING_REVIEW -> DRAFT
   */
  static async changePropertyStatus(
    propertyId: string,
    authUser: AuthUserContext,
    targetStatus: PropertyStatus
  ) {
    const property = await prisma.property.findUnique({
      where: { id: propertyId },
    });

    if (!property) {
      throw new NotFoundError('Property', propertyId);
    }

    if (property.ownerId !== authUser.id && authUser.role !== 'ADMIN') {
      throw new ForbiddenError('You are not authorized to update this listing status');
    }

    if (property.status === 'ARCHIVED') {
      throw new ConflictError('Archived listing is in a terminal state and cannot transition out.');
    }

    const currentStatus = property.status as PropertyStatus;

    // Validate permitted transitions
    let isAllowed = false;

    if (currentStatus === 'PUBLISHED' && (targetStatus === 'RENTED' || targetStatus === 'UNAVAILABLE')) {
      isAllowed = true;
    } else if (currentStatus === 'RENTED' && targetStatus === 'UNAVAILABLE') {
      isAllowed = true;
    } else if (currentStatus === 'RENTED' && targetStatus === 'PUBLISHED') {
      // Transition 11: RENTED -> PUBLISHED (Permitted only when pendingChanges IS NULL)
      if (property.pendingChanges !== null) {
        throw new ConflictError(
          'Cannot re-list property while unapproved edits are pending administrator review. Withdraw or wait for moderation.'
        );
      }
      isAllowed = true;
    } else if (currentStatus === 'UNAVAILABLE' && targetStatus === 'PUBLISHED') {
      // Transition 14: UNAVAILABLE -> PUBLISHED (Permitted only when pendingChanges IS NULL)
      if (property.pendingChanges !== null) {
        throw new ConflictError(
          'Cannot re-list property while unapproved edits are pending administrator review. Withdraw or wait for moderation.'
        );
      }
      isAllowed = true;
    } else if (currentStatus === 'PENDING_REVIEW' && targetStatus === 'DRAFT') {
      // Transition 5: PENDING_REVIEW -> DRAFT
      isAllowed = true;
    }

    if (!isAllowed) {
      throw new BadRequestError(
        `Invalid operational status transition from '${currentStatus}' to '${targetStatus}'.`
      );
    }

    const updated = await prisma.property.update({
      where: { id: propertyId },
      data: { status: targetStatus },
    });

    return {
      success: true,
      status: updated.status,
      message: `Property status updated to ${updated.status}.`,
    };
  }

  /**
   * 11. Archive Property (Soft-Delete Invariant)
   * Transitions 2, 6, 10, 13, 15, 17:
   * Sets status = 'ARCHIVED', deletedAt = now(), pendingChanges = null.
   * Terminal state: cannot be restored or modified.
   */
  static async archiveProperty(
    propertyId: string,
    authUser: AuthUserContext
  ) {
    const property = await prisma.property.findUnique({
      where: { id: propertyId },
    });

    if (!property) {
      throw new NotFoundError('Property', propertyId);
    }

    if (property.ownerId !== authUser.id && authUser.role !== 'ADMIN') {
      throw new ForbiddenError('You are not authorized to archive this property listing');
    }

    if (property.status === 'ARCHIVED') {
      throw new ConflictError('Property is already archived in terminal compliance state.');
    }

    await prisma.property.update({
      where: { id: propertyId },
      data: {
        status: 'ARCHIVED',
        deletedAt: new Date(),
        pendingChanges: null,
      },
    });

    return {
      success: true,
      message: 'Property listing has been permanently archived.',
    };
  }

  // ============================================================================
  // Staged Listing Edits Decision Lifecycle (Section 7.4)
  // ============================================================================

  /**
   * Operation 1: Owner Submits Pending Edits (submitPendingPropertyEdits)
   * Definitive Engine-Level Concurrency Guard via Atomic CAS update.
   */
  static async submitPendingPropertyEdits(
    propertyId: string,
    authUser: AuthUserContext,
    rawProposedData: SubmitPendingEditsInput
  ) {
    if (!['LANDLORD', 'AGENT'].includes(authUser.role)) {
      throw new ForbiddenError('Only landlords and agents can submit edits for listings.');
    }

    const candidatePayload = {
      schemaVersion: 1 as const,
      submissionId: randomUUID(),
      submittedAt: new Date().toISOString(),
      data: rawProposedData,
    };

    const validatedPayload = pendingListingEditPayloadSchema.parse(candidatePayload);

    // Finding A: Protect submission against concurrent cleanup under per-property mutex and transaction
    return await propertyUploadMutex.runExclusive(propertyId, async () => {
      return await prisma.$transaction(async (tx) => {
        // SEC-01 & SEC-02: Staged Asset Identity & Ownership Validation inside transaction
        for (const img of validatedPayload.data.images) {
          const isExistingLive = await tx.propertyImage.findFirst({
            where: { propertyId, imageUrl: img.imageUrl },
          });
          const isAuthorizedStaged = await tx.stagedPropertyImage.findFirst({
            where: { propertyId, ownerId: authUser.id, imageUrl: img.imageUrl },
          });

          if (!isExistingLive && !isAuthorizedStaged) {
            throw new ValidationError(
              `Image URL '${img.imageUrl}' is not recognized as an existing gallery photo or an authorized staged upload for this property.`
            );
          }
        }

        const serializedJson = JSON.stringify(validatedPayload);

        // Atomic CAS Update: succeeds only if pendingChanges IS NULL and status is eligible
        const result = await tx.property.updateMany({
          where: {
            id: propertyId,
            ownerId: authUser.id,
            status: { in: ['PUBLISHED', 'RENTED', 'UNAVAILABLE'] },
            pendingChanges: null,
          },
          data: {
            pendingChanges: serializedJson,
          },
        });

        if (result.count === 0) {
          throw new ConflictError(
            'Cannot submit edits: another edit submission is already pending administrator review, you do not own this listing, or the property status is not eligible for edits.'
          );
        }

        return {
          success: true,
          submissionId: validatedPayload.submissionId,
          submittedAt: validatedPayload.submittedAt,
        };
      });
    });
  }

  /**
   * Operation A: Owner Withdraws Pending Edits (withdrawPendingEdits)
   */
  static async withdrawPendingEdits(
    propertyId: string,
    authUser: AuthUserContext,
    expectedSubmissionId: string
  ) {
    if (!['LANDLORD', 'AGENT'].includes(authUser.role)) {
      throw new ForbiddenError('Only landlords and agents can withdraw listing edits.');
    }

    const result = await prisma.$transaction(async (tx) => {
      const property = await tx.property.findUnique({
        where: { id: propertyId },
        select: { id: true, ownerId: true, status: true, pendingChanges: true },
      });

      if (!property || property.ownerId !== authUser.id) {
        throw new ForbiddenError('You do not own this property listing.');
      }

      if (!property.pendingChanges) {
        throw new ConflictError('No pending edit submission found to withdraw.');
      }

      const rawJson = property.pendingChanges;
      let parsedPayload: PendingListingEditPayload;
      try {
        parsedPayload = pendingListingEditPayloadSchema.parse(JSON.parse(rawJson));
      } catch {
        throw new BadRequestError('Corrupted or invalid pending changes payload.');
      }

      if (parsedPayload.submissionId !== expectedSubmissionId) {
        throw new ConflictError(
          'The pending edit submission has already been updated, replaced, or withdrawn.'
        );
      }

      const updateResult = await tx.property.updateMany({
        where: {
          id: propertyId,
          ownerId: authUser.id,
          status: { in: ['PUBLISHED', 'RENTED', 'UNAVAILABLE'] },
          pendingChanges: rawJson,
        },
        data: {
          pendingChanges: null,
        },
      });

      if (updateResult.count === 0) {
        throw new ConflictError(
          'Concurrency conflict: The pending edit was concurrently modified, approved, or withdrawn.'
        );
      }

      // SEC-01 & SEC-03: Cleanup abandoned staged images upon withdrawal
      const stagedImages = await tx.stagedPropertyImage.findMany({
        where: { propertyId },
      });
      for (const staged of stagedImages) {
        await tx.storageDeletionOutbox.create({
          data: { publicId: staged.publicId, status: 'PENDING' },
        });
      }
      await tx.stagedPropertyImage.deleteMany({ where: { propertyId } });

      await tx.notification.create({
        data: {
          userId: authUser.id,
          type: 'SYSTEM',
          title: 'Edit Submission Withdrawn',
          message: 'Your pending listing edit submission has been successfully withdrawn.',
          data: JSON.stringify({ propertyId, submissionId: expectedSubmissionId }),
        },
      });

      return { success: true };
    });

    storageService.triggerOutboxDrain();
    return result;
  }

  /**
   * Operation B: Administrator Approves Pending Edits (approvePropertyEdits)
   */
  static async approvePropertyEdits(
    propertyId: string,
    authUser: AuthUserContext,
    expectedSubmissionId: string
  ) {
    if (authUser.role !== 'ADMIN') {
      throw new ForbiddenError('Administrator authorization required to approve listing edits.');
    }

    const result = await prisma.$transaction(async (tx) => {
      const property = await tx.property.findUnique({
        where: { id: propertyId },
        select: { id: true, ownerId: true, status: true, pendingChanges: true },
      });

      if (!property || !property.pendingChanges) {
        throw new ConflictError('No pending edit submission found for this property.');
      }

      if (!['PUBLISHED', 'RENTED', 'UNAVAILABLE'].includes(property.status)) {
        throw new ConflictError(`Cannot approve edits while listing is in ${property.status} status.`);
      }

      const rawJson = property.pendingChanges;
      let parsedPayload: PendingListingEditPayload;
      try {
        parsedPayload = pendingListingEditPayloadSchema.parse(JSON.parse(rawJson));
      } catch {
        throw new BadRequestError('Corrupted or invalid pending changes payload.');
      }

      if (parsedPayload.submissionId !== expectedSubmissionId) {
        throw new ConflictError('The pending edit submission has been replaced, updated, or withdrawn.');
      }

      const { data } = parsedPayload;

      // Atomic CAS update covering all 21 protected attributes
      const updateResult = await tx.property.updateMany({
        where: {
          id: propertyId,
          status: { in: ['PUBLISHED', 'RENTED', 'UNAVAILABLE'] },
          pendingChanges: rawJson,
        },
        data: {
          title: data.title,
          description: data.description,
          price: data.price,
          rentalPeriod: data.rentalPeriod,
          propertyType: data.propertyType,
          displayAddress: data.displayAddress,
          exactAddress: data.exactAddress,
          neighborhood: data.neighborhood,
          city: data.city,
          state: data.state,
          approxLatitude: data.approxLatitude ?? null,
          approxLongitude: data.approxLongitude ?? null,
          exactLatitude: data.exactLatitude ?? null,
          exactLongitude: data.exactLongitude ?? null,
          bedrooms: data.bedrooms,
          bathrooms: data.bathrooms,
          toilets: data.toilets,
          isFurnished: data.isFurnished,
          isServiced: data.isServiced,
          reviewedById: authUser.id,
          reviewedAt: new Date(),
          rejectionReason: null,
          pendingChanges: null,
        },
      });

      if (updateResult.count === 0) {
        throw new ConflictError(
          'Concurrency conflict: The pending edit was withdrawn, modified, or property status changed during review.'
        );
      }

      // Synchronize images with durable outbox recording for removed live images (SEC-01, SEC-03, Finding C)
      const currentLive = await tx.propertyImage.findMany({ where: { propertyId } });
      const stagedImages = await tx.stagedPropertyImage.findMany({ where: { propertyId } });

      const newUrls = new Set(data.images.map((img) => img.imageUrl));
      const removedLive = currentLive.filter((img) => !newUrls.has(img.imageUrl));

      for (const removed of removedLive) {
        if (removed.publicId) {
          await tx.storageDeletionOutbox.create({
            data: { publicId: removed.publicId, status: 'PENDING' },
          });
        } else {
          logger.warn(
            'Legacy PropertyImage has no verified publicId. Cloudinary deletion skipped for manual reconciliation',
            {
              category: 'STORAGE_AUDIT_MISSING_PUBLIC_ID',
              imageId: removed.id,
              propertyId,
            }
          );
        }
      }

      // Finding C: Preserve exact publicId from currentLive or stagedImages (never parse URLs)
      const publicIdMap = new Map<string, string | null>();
      for (const live of currentLive) {
        if (live.publicId) {
          publicIdMap.set(live.imageUrl, live.publicId);
        }
      }
      for (const staged of stagedImages) {
        if (staged.publicId) {
          publicIdMap.set(staged.imageUrl, staged.publicId);
        }
      }

      await tx.propertyImage.deleteMany({ where: { propertyId } });
      for (const img of data.images) {
        const resolvedPublicId = publicIdMap.get(img.imageUrl) || null;
        await tx.propertyImage.create({
          data: {
            propertyId,
            imageUrl: img.imageUrl,
            publicId: resolvedPublicId,
            displayOrder: img.displayOrder,
            isCover: img.isCover,
          },
        });
      }

      // Clear staged images for this property as they are now approved and live
      await tx.stagedPropertyImage.deleteMany({ where: { propertyId } });

      // Synchronize amenities
      await tx.propertyAmenity.deleteMany({ where: { propertyId } });
      if (data.amenityIds.length > 0) {
        for (const amenityId of data.amenityIds) {
          await tx.propertyAmenity.create({
            data: { propertyId, amenityId },
          });
        }
      }

      // Dispatch approval notification
      await tx.notification.create({
        data: {
          userId: property.ownerId,
          type: 'LISTING_APPROVED',
          title: 'Listing Edits Approved',
          message: 'Your proposed changes have been reviewed, approved, and updated on your listing.',
          data: JSON.stringify({ propertyId }),
        },
      });

      return { success: true };
    });

    storageService.triggerOutboxDrain();
    return result;
  }

  /**
   * Operation C: Administrator Rejects Pending Edits (rejectPropertyEdits)
   */
  static async rejectPropertyEdits(
    propertyId: string,
    authUser: AuthUserContext,
    expectedSubmissionId: string,
    rejectionReason: string
  ) {
    if (authUser.role !== 'ADMIN') {
      throw new ForbiddenError('Administrator authorization required to reject listing edits.');
    }

    if (!rejectionReason || rejectionReason.trim().length < 5) {
      throw new BadRequestError('A valid rejection reason must be provided (minimum 5 characters).');
    }

    const result = await prisma.$transaction(async (tx) => {
      const property = await tx.property.findUnique({
        where: { id: propertyId },
        select: { id: true, ownerId: true, status: true, pendingChanges: true },
      });

      if (!property || !property.pendingChanges) {
        throw new ConflictError('No pending edit submission found for this property.');
      }

      const rawJson = property.pendingChanges;
      let parsedPayload: PendingListingEditPayload;
      try {
        parsedPayload = pendingListingEditPayloadSchema.parse(JSON.parse(rawJson));
      } catch {
        throw new BadRequestError('Corrupted or invalid pending changes payload.');
      }

      if (parsedPayload.submissionId !== expectedSubmissionId) {
        throw new ConflictError('The pending edit submission has been updated, replaced, or withdrawn.');
      }

      const updateResult = await tx.property.updateMany({
        where: {
          id: propertyId,
          status: { in: ['PUBLISHED', 'RENTED', 'UNAVAILABLE'] },
          pendingChanges: rawJson,
        },
        data: {
          pendingChanges: null,
          reviewedById: authUser.id,
          reviewedAt: new Date(),
          rejectionReason: rejectionReason.trim(),
        },
      });

      if (updateResult.count === 0) {
        throw new ConflictError(
          'Concurrency conflict: The pending edit was concurrently modified, approved, or withdrawn.'
        );
      }

      // SEC-01 & SEC-03: Clean up abandoned staged images upon rejection
      const stagedImages = await tx.stagedPropertyImage.findMany({
        where: { propertyId },
      });
      for (const staged of stagedImages) {
        await tx.storageDeletionOutbox.create({
          data: { publicId: staged.publicId, status: 'PENDING' },
        });
      }
      await tx.stagedPropertyImage.deleteMany({ where: { propertyId } });

      await tx.notification.create({
        data: {
          userId: property.ownerId,
          type: 'LISTING_REJECTED',
          title: 'Listing Edits Rejected',
          message: `Your proposed edits were not approved. Reason: ${rejectionReason.trim()}`,
          data: JSON.stringify({ propertyId, rejectionReason: rejectionReason.trim() }),
        },
      });

      return { success: true };
    });

    storageService.triggerOutboxDrain();
    return result;
  }

  // ============================================================================
  // Gallery Image Operations (Single Cover Constraint Enforcement)
  // ============================================================================

  static async addPropertyImage(
    propertyId: string,
    authUser: AuthUserContext,
    input: {
      file?: { buffer: Buffer; mimetype: string; originalname?: string };
      displayOrder?: number;
      isCover?: boolean;
    }
  ) {
    const property = await prisma.property.findUnique({
      where: { id: propertyId },
    });

    if (!property) {
      throw new NotFoundError('Property', propertyId);
    }

    if (property.ownerId !== authUser.id && authUser.role !== 'ADMIN') {
      throw new ForbiddenError('You are not authorized to add photos to this property');
    }

    if (property.status === 'ARCHIVED') {
      throw new ConflictError('Cannot add images to an archived property.');
    }

    // SEC-01: Direct gallery modifications locked on active/rented/unavailable listings for non-admins
    if (
      ['PUBLISHED', 'RENTED', 'UNAVAILABLE'].includes(property.status) &&
      authUser.role !== 'ADMIN'
    ) {
      throw new ConflictError(
        'Direct gallery modifications are locked on active or rented listings. Please use the staged edits workflow (POST /properties/:id/images/stage).'
      );
    }

    // SEC-02: Binary file upload required (legacy JSON imageUrl rejected)
    if (!input.file) {
      throw new ValidationError(
        'An image file must be uploaded as multipart/form-data. External image URLs are not accepted.'
      );
    }

    // SEC-04: Concurrency serialization per property
    return await propertyUploadMutex.runExclusive(propertyId, async () => {
      // 1. Validate magic numbers (JPEG, PNG, WebP)
      const format = detectImageFormat(input.file!.buffer);
      if (!format) {
        throw new ValidationError(
          'File content validation failed. The uploaded file is not a valid JPEG, PNG, or WebP image.'
        );
      }

      // 2. Validate file size
      if (input.file!.buffer.length > env.MAX_IMAGE_FILE_SIZE_BYTES) {
        const limitMb = Math.round(env.MAX_IMAGE_FILE_SIZE_BYTES / (1024 * 1024));
        throw new ValidationError(`File size exceeds maximum permitted limit of ${limitMb}MB.`);
      }

      // Pre-check count before calling Cloudinary (fast path)
      const existingCount = await prisma.propertyImage.count({
        where: { propertyId },
      });
      if (existingCount >= 25) {
        throw new BadRequestError('Maximum photo limit reached (maximum 25 photos per property).');
      }

      // 3. Upload to cloud object storage using UUID storage key (never client-supplied filename)
      const fileId = randomUUID();
      const uploadResult = await storageService.uploadImage(input.file!.buffer, {
        folder: `properties/${propertyId}`,
        publicId: fileId,
      });

      const finalImageUrl = uploadResult.url;
      const uploadedPublicId = uploadResult.publicId;

      try {
        const image = await prisma.$transaction(async (tx) => {
          // Re-check count strictly inside transaction (SEC-04)
          const countInsideTx = await tx.propertyImage.count({
            where: { propertyId },
          });
          if (countInsideTx >= 25) {
            throw new BadRequestError('Maximum photo limit reached (maximum 25 photos per property).');
          }

          const shouldBeCover = input.isCover || countInsideTx === 0;

          if (shouldBeCover) {
            await tx.propertyImage.updateMany({
              where: { propertyId, isCover: true },
              data: { isCover: false },
            });
          }

          const displayOrder = input.displayOrder !== undefined ? input.displayOrder : countInsideTx;

          return await tx.propertyImage.create({
            data: {
              propertyId,
              imageUrl: finalImageUrl,
              publicId: uploadedPublicId,
              displayOrder,
              isCover: shouldBeCover,
            },
          });
        });

        return image;
      } catch (dbError) {
        // SEC-03 / SEC-04: Orphan cleanup handling
        if (uploadedPublicId) {
          try {
            await storageService.deleteImage(uploadedPublicId);
          } catch (cleanupErr) {
            logger.error('Failed immediate cleanup of orphaned storage asset', {
              category: 'STORAGE_ORPHAN_CLEANUP_FAILED',
              publicId: uploadedPublicId,
              error: cleanupErr instanceof Error ? cleanupErr.message : String(cleanupErr),
            });
            try {
              await prisma.storageDeletionOutbox.create({
                data: { publicId: uploadedPublicId, status: 'PENDING' },
              });
              storageService.triggerOutboxDrain();
            } catch (outboxErr) {
              logger.error('Failed to enqueue orphaned asset to deletion outbox', {
                category: 'STORAGE_OUTBOX_ENQUEUE_FAILED',
                publicId: uploadedPublicId,
                error: outboxErr instanceof Error ? outboxErr.message : String(outboxErr),
              });
            }
          }
        }
        throw dbError;
      }
    });
  }

  /**
   * Staged Property Image Upload (SEC-01)
   * Uploads an image to Cloudinary and saves it to StagedPropertyImage.
   * Does NOT modify the live PropertyImage gallery.
   */
  static async stagePropertyImage(
    propertyId: string,
    authUser: AuthUserContext,
    file: { buffer: Buffer; mimetype: string; originalname?: string }
  ) {
    const property = await prisma.property.findUnique({
      where: { id: propertyId },
    });

    if (!property || property.deletedAt !== null) {
      throw new NotFoundError('Property', propertyId);
    }

    if (property.ownerId !== authUser.id && authUser.role !== 'ADMIN') {
      throw new ForbiddenError('You are not authorized to stage photos for this property');
    }

    if (!['PUBLISHED', 'RENTED', 'UNAVAILABLE'].includes(property.status)) {
      throw new ConflictError(
        'Staged image uploads are only available for published, rented, or unavailable listings undergoing change proposals. For draft listings, use direct image upload.'
      );
    }

    // Magic bytes detection
    const format = detectImageFormat(file.buffer);
    if (!format) {
      throw new ValidationError(
        'File content validation failed. The uploaded file is not a valid JPEG, PNG, or WebP image.'
      );
    }

    // Size limit
    if (file.buffer.length > env.MAX_IMAGE_FILE_SIZE_BYTES) {
      const limitMb = Math.round(env.MAX_IMAGE_FILE_SIZE_BYTES / (1024 * 1024));
      throw new ValidationError(`File size exceeds maximum permitted limit of ${limitMb}MB.`);
    }

    // Enforce limit on total staged images (25 staged images max)
    const stagedCount = await prisma.stagedPropertyImage.count({
      where: { propertyId },
    });
    if (stagedCount >= 25) {
      throw new BadRequestError('Maximum staged photo limit reached (maximum 25 staged photos per property).');
    }

    const fileId = randomUUID();
    const uploadResult = await storageService.uploadImage(file.buffer, {
      folder: `properties/${propertyId}/staged`,
      publicId: fileId,
    });

    try {
      const staged = await prisma.stagedPropertyImage.create({
        data: {
          propertyId,
          ownerId: authUser.id,
          imageUrl: uploadResult.url,
          publicId: uploadResult.publicId,
        },
      });

      return {
        id: staged.id,
        imageUrl: staged.imageUrl,
        publicId: staged.publicId,
        createdAt: staged.createdAt,
      };
    } catch (dbError) {
      if (uploadResult.publicId) {
        try {
          await storageService.deleteImage(uploadResult.publicId);
        } catch {
          await prisma.storageDeletionOutbox.create({
            data: { publicId: uploadResult.publicId, status: 'PENDING' },
          });
          storageService.triggerOutboxDrain();
        }
      }
      throw dbError;
    }
  }

  /**
   * Abandoned Staged Images Expiry & Cleanup (Finding A)
   * Safely expires staged images older than the cutoff that are NOT referenced
   * by an active pending edit proposal. Enqueues their publicId to StorageDeletionOutbox
   * and deletes staged database records transactionally.
   */
  static async cleanupAbandonedStagedImages(options?: {
    olderThanMs?: number;
    batchSize?: number;
  }): Promise<{ inspected: number; cleaned: number; preserved: number }> {
    const expiryMs = options?.olderThanMs ?? 24 * 60 * 60 * 1000; // 24 hours default
    const batchSize = options?.batchSize ?? 100;
    const cutoffDate = new Date(Date.now() - expiryMs);

    const candidates = await prisma.stagedPropertyImage.findMany({
      where: {
        createdAt: { lte: cutoffDate },
      },
      include: {
        property: {
          select: {
            id: true,
            pendingChanges: true,
          },
        },
      },
      take: batchSize,
      orderBy: { createdAt: 'asc' },
    });

    let cleaned = 0;
    let preserved = 0;

    for (const candidate of candidates) {
      // Finding A: Protect reference check and deletion under per-property mutex and transaction
      const outcome = await propertyUploadMutex.runExclusive(
        candidate.propertyId,
        async () => {
          return await prisma.$transaction(async (tx) => {
            // 1. Re-check if candidate staged record still exists inside the transaction
            const stagedRecord = await tx.stagedPropertyImage.findUnique({
              where: { id: candidate.id },
            });
            if (!stagedRecord) return 'already_handled';

            // 2. Re-fetch current property state inside the transaction
            const property = await tx.property.findUnique({
              where: { id: candidate.propertyId },
              select: { id: true, pendingChanges: true },
            });

            // 3. Invariant: An image referenced by an active pending edit MUST NOT be deleted
            if (property?.pendingChanges) {
              try {
                const parsed = JSON.parse(property.pendingChanges);
                const images: Array<{ imageUrl?: string }> = parsed.data?.images || [];
                const isReferenced = images.some(
                  (img) => img.imageUrl === stagedRecord.imageUrl
                );
                if (isReferenced) {
                  return 'preserved'; // Staged image belongs to an active pending edit!
                }
              } catch {
                return 'preserved'; // Fail-safe on corrupted JSON
              }
            }

            // 4. Invariant: Verify the image is not actively in the live property gallery
            const isLive = await tx.propertyImage.findFirst({
              where: { propertyId: candidate.propertyId, imageUrl: stagedRecord.imageUrl },
            });
            if (isLive) {
              await tx.stagedPropertyImage.delete({
                where: { id: candidate.id },
              });
              return 'cleaned';
            }

            // 5. Enqueue verified publicId to StorageDeletionOutbox and delete staged record
            await tx.storageDeletionOutbox.create({
              data: {
                publicId: stagedRecord.publicId,
                status: 'PENDING',
              },
            });

            await tx.stagedPropertyImage.delete({
              where: { id: candidate.id },
            });

            return 'cleaned';
          });
        }
      );

      if (outcome === 'preserved') {
        preserved++;
      } else if (outcome === 'cleaned') {
        cleaned++;
      }
    }

    if (cleaned > 0) {
      storageService.triggerOutboxDrain();
    }

    return { inspected: candidates.length, cleaned, preserved };
  }

  static async deletePropertyImage(
    propertyId: string,
    imageId: string,
    authUser: AuthUserContext
  ) {
    const property = await prisma.property.findUnique({
      where: { id: propertyId },
    });

    if (!property) {
      throw new NotFoundError('Property', propertyId);
    }

    if (property.ownerId !== authUser.id && authUser.role !== 'ADMIN') {
      throw new ForbiddenError('You are not authorized to delete photos from this property');
    }

    if (property.status === 'ARCHIVED') {
      throw new ConflictError('Cannot delete images from an archived property.');
    }

    // SEC-01: Direct gallery modifications locked on active/rented/unavailable listings for non-admins
    if (
      ['PUBLISHED', 'RENTED', 'UNAVAILABLE'].includes(property.status) &&
      authUser.role !== 'ADMIN'
    ) {
      throw new ConflictError(
        'Direct gallery deletions are locked on active or rented listings. Please use the staged edits workflow.'
      );
    }

    // PRD line 413: Published properties must have at least 1 photo
    if (property.status === 'PUBLISHED') {
      const totalImages = await prisma.propertyImage.count({ where: { propertyId } });
      if (totalImages <= 1) {
        throw new BadRequestError('Published properties must have at least one photo.');
      }
    }

    const image = await prisma.propertyImage.findFirst({
      where: { id: imageId, propertyId },
    });

    if (!image) {
      throw new NotFoundError('PropertyImage', imageId);
    }

    // Finding C: Never guess or reconstruct Cloudinary publicId from image URLs.
    // For legacy PropertyImage records with null publicId, Cloudinary deletion is skipped for manual audit.
    const publicId = image.publicId;
    if (!publicId) {
      logger.warn(
        'Legacy PropertyImage on property has no verified publicId. Cloudinary deletion skipped for manual reconciliation',
        {
          category: 'STORAGE_AUDIT_MISSING_PUBLIC_ID',
          imageId,
          propertyId,
        }
      );
    }

    // SEC-03: Delete record and persist deletion outbox entry in the same transaction
    await prisma.$transaction(async (tx) => {
      // Re-verify published count invariant inside transaction if PUBLISHED
      if (property.status === 'PUBLISHED') {
        const txCount = await tx.propertyImage.count({ where: { propertyId } });
        if (txCount <= 1) {
          throw new BadRequestError('Published properties must have at least one photo.');
        }
      }

      await tx.propertyImage.delete({
        where: { id: imageId },
      });

      // If the deleted image was the cover photo, promote next remaining image to cover
      if (image.isCover) {
        const nextImage = await tx.propertyImage.findFirst({
          where: { propertyId },
          orderBy: [{ displayOrder: 'asc' }, { createdAt: 'asc' }],
        });

        if (nextImage) {
          await tx.propertyImage.update({
            where: { id: nextImage.id },
            data: { isCover: true },
          });
        }
      }

      // Enqueue to durable storage deletion outbox inside tx only if verified publicId exists
      if (publicId) {
        await tx.storageDeletionOutbox.create({
          data: {
            publicId,
            status: 'PENDING',
          },
        });
      }
    });

    // Post-commit trigger outbox drain
    if (publicId) {
      storageService.triggerOutboxDrain();
    }

    return { success: true };
  }

  static async setCoverImage(
    propertyId: string,
    imageId: string,
    authUser: AuthUserContext
  ) {
    const property = await prisma.property.findUnique({
      where: { id: propertyId },
    });

    if (!property) {
      throw new NotFoundError('Property', propertyId);
    }

    if (property.ownerId !== authUser.id && authUser.role !== 'ADMIN') {
      throw new ForbiddenError('You are not authorized to update photos on this property');
    }

    if (property.status === 'ARCHIVED') {
      throw new ConflictError('Cannot update photos on an archived property.');
    }

    // SEC-01: Direct gallery modifications locked on active/rented/unavailable listings for non-admins
    if (
      ['PUBLISHED', 'RENTED', 'UNAVAILABLE'].includes(property.status) &&
      authUser.role !== 'ADMIN'
    ) {
      throw new ConflictError(
        'Direct cover photo modification is locked on active or rented listings. Please use the staged edits workflow.'
      );
    }

    return await prisma.$transaction(async (tx) => {
      const targetImage = await tx.propertyImage.findFirst({
        where: { id: imageId, propertyId },
      });

      if (!targetImage) {
        throw new NotFoundError('PropertyImage', imageId);
      }

      // Unset previous cover
      await tx.propertyImage.updateMany({
        where: { propertyId, isCover: true },
        data: { isCover: false },
      });

      // Set new cover
      const updated = await tx.propertyImage.update({
        where: { id: imageId },
        data: { isCover: true },
      });

      return updated;
    });
  }

  // ============================================================================
  // Master Catalog Utilities (Amenities)
  // ============================================================================

  static async getAllAmenities() {
    return await prisma.amenity.findMany({
      orderBy: { name: 'asc' },
    });
  }

  // ============================================================================
  // Contact & In-App Inquiry Operations (FR-11)
  // ============================================================================

  /**
   * 12. Property Contact Information (FR-11)
   * Discloses permitted host contact info for published properties only.
   * Address privacy is strictly enforced (displayAddress only; exactAddress & coordinates hidden).
   */
  static async getPropertyContactInfo(
    propertyId: string,
    _authUser: AuthUserContext
  ) {
    if (!['TENANT', 'ADMIN'].includes(_authUser.role)) {
      throw new ForbiddenError('Only tenants can access host contact information.');
    }

    const property = await prisma.property.findUnique({
      where: { id: propertyId },
      include: {
        owner: {
          select: {
            id: true,
            name: true,
            avatarUrl: true,
            phone: true,
            email: true,
            role: true,
          },
        },
      },
    });

    if (!property || property.deletedAt !== null) {
      throw new NotFoundError('Property', propertyId);
    }

    if (property.status !== 'PUBLISHED') {
      throw new BadRequestError('Contact information is only available for active published properties.');
    }

    return {
      propertyId: property.id,
      propertyTitle: property.title,
      displayAddress: property.displayAddress,
      price: property.price,
      rentalPeriod: property.rentalPeriod as RentalPeriod,
      host: {
        id: property.owner.id,
        name: property.owner.name,
        role: property.owner.role,
        avatarUrl: property.owner.avatarUrl,
        phone: property.owner.phone,
        email: property.owner.email,
      },
      contactChannels: {
        phone: property.owner.phone,
        email: property.owner.email,
        hasPhone: Boolean(property.owner.phone),
        hasEmail: Boolean(property.owner.email),
        inAppActionAvailable: true,
      },
    };
  }

  /**
   * 13. Contact Host In-App Action (FR-11)
   * Dispatches an in-app inquiry notification to the property owner.
   */
  static async contactHost(
    propertyId: string,
    authUser: AuthUserContext,
    input: { message: string; phone?: string }
  ) {
    if (!['TENANT', 'ADMIN'].includes(authUser.role)) {
      throw new ForbiddenError('Only tenants can submit property inquiries.');
    }

    const property = await prisma.property.findUnique({
      where: { id: propertyId },
      select: {
        id: true,
        ownerId: true,
        title: true,
        status: true,
        deletedAt: true,
      },
    });

    if (!property || property.deletedAt !== null) {
      throw new NotFoundError('Property', propertyId);
    }

    if (property.status !== 'PUBLISHED') {
      throw new BadRequestError('Inquiries can only be submitted for active published properties.');
    }

    if (property.ownerId === authUser.id) {
      throw new BadRequestError('You cannot send an inquiry for your own property.');
    }

    const tenantUser = await prisma.user.findUnique({
      where: { id: authUser.id },
      select: { name: true, email: true, phone: true },
    });

    const tenantName = tenantUser?.name || 'A prospective tenant';

    await prisma.notification.create({
      data: {
        userId: property.ownerId,
        type: 'SYSTEM',
        title: 'New Property Inquiry',
        message: `${tenantName} sent an inquiry regarding "${property.title}": ${input.message.trim()}`,
        data: JSON.stringify({
          propertyId: property.id,
          tenantId: authUser.id,
          tenantName,
          tenantEmail: tenantUser?.email || authUser.email,
          tenantPhone: input.phone || tenantUser?.phone || null,
          message: input.message.trim(),
        }),
      },
    });

    return {
      success: true,
      message: 'Your inquiry has been sent to the property host.',
    };
  }
}
