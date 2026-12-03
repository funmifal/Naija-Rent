import { Request, Response, NextFunction } from 'express';
import { FavouriteService } from './favourite.service';
import { AuthUserContext } from '../auth/auth.types';

export class FavouriteController {
  /**
   * POST /api/v1/favourites
   */
  static async add(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const authUser = req.user as AuthUserContext;
      const result = await FavouriteService.addFavourite(authUser, req.body.propertyId);
      res.status(201).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * DELETE /api/v1/favourites/:propertyId
   */
  static async remove(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const authUser = req.user as AuthUserContext;
      const result = await FavouriteService.removeFavourite(authUser, req.params.propertyId);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/favourites
   */
  static async list(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const authUser = req.user as AuthUserContext;
      const result = await FavouriteService.getUserFavourites(authUser, req.query);
      res.status(200).json({
        success: true,
        data: result.data,
        meta: result.meta,
      });
    } catch (error) {
      next(error);
    }
  }
}
