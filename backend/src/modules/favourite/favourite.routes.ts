import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth';
import { validateRequest } from '../../middleware/validate';
import { FavouriteController } from './favourite.controller';
import {
  addFavouriteSchema,
  favouriteParamSchema,
  favouriteQuerySchema,
} from './favourite.schemas';

export const favouriteRouter = Router();

// Favourites are strictly reserved for TENANT accounts (RBAC invariant)
favouriteRouter.use(requireAuth, requireRole('TENANT'));

// 1. Save property to favourites
favouriteRouter.post(
  '/',
  validateRequest({ body: addFavouriteSchema }),
  FavouriteController.add
);

// 2. List saved favourites for authenticated tenant
favouriteRouter.get(
  '/',
  validateRequest({ query: favouriteQuerySchema }),
  FavouriteController.list
);

// 3. Remove property from favourites
favouriteRouter.delete(
  '/:propertyId',
  validateRequest({ params: favouriteParamSchema }),
  FavouriteController.remove
);
