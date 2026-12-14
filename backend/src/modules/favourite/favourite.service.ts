import { prisma } from '../../lib/prisma';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../../utils/app-error';
import { isDemoUser } from '../../utils/demo-guard';
import { AuthUserContext } from '../auth/auth.types';
import { serializeProperty } from '../property/property.service';
import { FavouriteQueryParams, FavouriteResponse } from './favourite.types';

export class FavouriteService {
  /**
   * 1. Add Property to Favourites (FR-08)
   * Strictly restricted to TENANT accounts.
   * Target property must exist, not archived, and must be in PUBLISHED status.
   * Duplicate saves are rejected with HTTP 409 Conflict.
   */
  static async addFavourite(
    authUser: AuthUserContext,
    propertyId: string
  ): Promise<FavouriteResponse> {
    if (authUser.role !== 'TENANT') {
      throw new ForbiddenError('Only tenants can save properties to favourites');
    }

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

    if (!property || property.deletedAt !== null) {
      throw new NotFoundError('Property', propertyId);
    }

    const owner = await prisma.user.findUnique({ where: { id: property.ownerId }, select: { id: true, isDemo: true } });
    const isDemoListing = (owner as unknown as { isDemo?: boolean } | null)?.isDemo === true;
    if (isDemoUser(authUser) && !isDemoListing) {
      throw new ForbiddenError('Demo accounts can only save demo properties.');
    }
    if (!isDemoUser(authUser) && isDemoListing) {
      throw new ForbiddenError('Sample/demo listings cannot be saved to a real account.');
    }

    if (property.status !== 'PUBLISHED') {
      throw new BadRequestError('Only published properties can be added to favourites');
    }

    // Check duplicate
    const existing = await prisma.favourite.findUnique({
      where: {
        userId_propertyId: {
          userId: authUser.id,
          propertyId,
        },
      },
    });

    if (existing) {
      throw new ConflictError('Property is already in your favourites');
    }

    try {
      const created = await prisma.favourite.create({
        data: {
          userId: authUser.id,
          propertyId,
        },
      });

      return {
        id: created.id,
        userId: created.userId,
        propertyId: created.propertyId,
        createdAt: created.createdAt.toISOString(),
        property: serializeProperty(property, authUser, false),
      };
    } catch (error: unknown) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        (error as { code: unknown }).code === 'P2002'
      ) {
        throw new ConflictError('Property is already in your favourites');
      }
      throw error;
    }
  }

  /**
   * 2. Remove Property from Favourites (FR-08)
   * Strictly restricted to TENANT accounts.
   * Scoped to authenticated tenant's saved listing.
   */
  static async removeFavourite(
    authUser: AuthUserContext,
    propertyId: string
  ): Promise<{ success: boolean; message: string }> {
    if (authUser.role !== 'TENANT') {
      throw new ForbiddenError('Only tenants can manage favourites');
    }

    const existing = await prisma.favourite.findUnique({
      where: {
        userId_propertyId: {
          userId: authUser.id,
          propertyId,
        },
      },
    });

    if (!existing) {
      throw new NotFoundError('Favourite');
    }

    await prisma.favourite.delete({
      where: {
        userId_propertyId: {
          userId: authUser.id,
          propertyId,
        },
      },
    });

    return {
      success: true,
      message: 'Property removed from favourites',
    };
  }

  /**
   * 3. List Saved Properties (FR-08)
   * Strictly restricted to TENANT accounts.
   * Multi-tenant isolated: strictly filters where userId === authUser.id.
   * Applies dual-tier address privacy to property details.
   */
  static async getUserFavourites(
    authUser: AuthUserContext,
    params: FavouriteQueryParams
  ) {
    if (authUser.role !== 'TENANT') {
      throw new ForbiddenError('Only tenants can view saved favourites');
    }

    const page = params.page || 1;
    const limit = Math.min(params.limit || 20, 50);
    const skip = (page - 1) * limit;

    const where = {
      userId: authUser.id,
      property: {
        deletedAt: null,
      },
    };

    const [total, favourites] = await prisma.$transaction([
      prisma.favourite.count({ where }),
      prisma.favourite.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          property: {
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
          },
        },
      }),
    ]);

    const propertyIds = favourites.map((f) => f.propertyId);
    const acceptedViewings = await prisma.viewingRequest.findMany({
      where: {
        tenantId: authUser.id,
        propertyId: { in: propertyIds },
        status: 'ACCEPTED',
      },
      select: { propertyId: true },
    });
    const acceptedSet = new Set(acceptedViewings.map((v) => v.propertyId));

    const totalPages = Math.ceil(total / limit) || 1;

    return {
      data: favourites.map((f) => ({
        id: f.id,
        userId: f.userId,
        propertyId: f.propertyId,
        createdAt: f.createdAt.toISOString(),
        property: serializeProperty(f.property, authUser, acceptedSet.has(f.propertyId)),
      })),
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
}
