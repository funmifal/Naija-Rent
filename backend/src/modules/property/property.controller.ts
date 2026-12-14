import { Request, Response, NextFunction } from 'express';
import { PropertyService } from './property.service';
import { AuthUserContext } from './property.types';

export class PropertyController {
  /**
   * POST /api/v1/properties
   */
  static async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const authUser = req.user as AuthUserContext;
      const property = await PropertyService.createProperty(authUser, req.body);
      res.status(201).json({
        success: true,
        data: property,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/properties
   */
  static async listPublic(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await PropertyService.getPublicProperties(req.query as unknown as Record<string, string>, req.user);
      res.status(200).json({
        success: true,
        data: result.data,
        meta: result.meta,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/properties/my-listings
   */
  static async listOwner(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const authUser = req.user as AuthUserContext;
      const result = await PropertyService.getOwnerProperties(authUser, req.query);
      res.status(200).json({
        success: true,
        data: result.data,
        meta: result.meta,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/properties/moderation-queue
   */
  static async listModerationQueue(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const authUser = req.user as AuthUserContext;
      const result = await PropertyService.getAdminModerationQueue(authUser, req.query);
      res.status(200).json({
        success: true,
        data: result.data,
        meta: result.meta,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/properties/amenities
   */
  static async listAmenities(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const amenities = await PropertyService.getAllAmenities();
      res.status(200).json({
        success: true,
        data: amenities,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/properties/:id/contact (FR-11)
   */
  static async getContactInfo(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const authUser = req.user as AuthUserContext;
      const contactInfo = await PropertyService.getPropertyContactInfo(req.params.id, authUser);
      res.status(200).json({
        success: true,
        data: contactInfo,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/v1/properties/:id/contact (FR-11)
   */
  static async contactHost(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const authUser = req.user as AuthUserContext;
      const result = await PropertyService.contactHost(req.params.id, authUser, req.body);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/properties/:id
   */
  static async getById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const authUser = req.user as AuthUserContext | undefined;
      const property = await PropertyService.getPropertyById(req.params.id, authUser);
      res.status(200).json({
        success: true,
        data: property,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * PATCH /api/v1/properties/:id
   */
  static async updateDraft(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const authUser = req.user as AuthUserContext;
      const property = await PropertyService.updateDraftProperty(
        req.params.id,
        authUser,
        req.body
      );
      res.status(200).json({
        success: true,
        data: property,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/v1/properties/:id/submit
   */
  static async submitForReview(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const authUser = req.user as AuthUserContext;
      const result = await PropertyService.submitListingForReview(req.params.id, authUser);
      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/v1/properties/:id/withdraw
   */
  static async withdrawSubmission(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const authUser = req.user as AuthUserContext;
      const result = await PropertyService.withdrawListingSubmission(req.params.id, authUser);
      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/v1/properties/:id/moderate
   */
  static async moderateListing(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const authUser = req.user as AuthUserContext;
      const result = await PropertyService.moderateListing(req.params.id, authUser, req.body);
      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * PATCH /api/v1/properties/:id/status
   */
  static async updateStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const authUser = req.user as AuthUserContext;
      const result = await PropertyService.changePropertyStatus(
        req.params.id,
        authUser,
        req.body.status
      );
      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * DELETE /api/v1/properties/:id
   */
  static async archive(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const authUser = req.user as AuthUserContext;
      const result = await PropertyService.archiveProperty(req.params.id, authUser);
      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/v1/properties/:id/pending-edits
   */
  static async submitPendingEdits(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const authUser = req.user as AuthUserContext;
      const result = await PropertyService.submitPendingPropertyEdits(
        req.params.id,
        authUser,
        req.body
      );
      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/v1/properties/:id/pending-edits/withdraw
   */
  static async withdrawPendingEdits(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const authUser = req.user as AuthUserContext;
      const result = await PropertyService.withdrawPendingEdits(
        req.params.id,
        authUser,
        req.body.expectedSubmissionId
      );
      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/v1/properties/:id/pending-edits/moderate
   */
  static async moderatePendingEdits(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const authUser = req.user as AuthUserContext;
      const { decision, expectedSubmissionId, rejectionReason } = req.body;
      if (decision === 'APPROVE') {
        const result = await PropertyService.approvePropertyEdits(
          req.params.id,
          authUser,
          expectedSubmissionId
        );
        res.status(200).json({
          success: true,
          data: result,
        });
      } else {
        const result = await PropertyService.rejectPropertyEdits(
          req.params.id,
          authUser,
          expectedSubmissionId,
          rejectionReason || ''
        );
        res.status(200).json({
          success: true,
          data: result,
        });
      }
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/v1/properties/:id/images
   */
  static async addImage(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const authUser = req.user as AuthUserContext;
      const propertyId = req.params.id;

      const file =
        req.file || (req.files && Array.isArray(req.files) ? req.files[0] : undefined);

      if (!file) {
        res.status(422).json({
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message:
              'An image file must be uploaded as multipart/form-data. External image URLs are not accepted.',
          },
        });
        return;
      }

      let isCover: boolean | undefined = undefined;
      if (req.body?.isCover !== undefined) {
        isCover = req.body.isCover === true || req.body.isCover === 'true';
      }

      let displayOrder: number | undefined = undefined;
      if (req.body?.displayOrder !== undefined) {
        const parsedOrder = parseInt(String(req.body.displayOrder), 10);
        if (!isNaN(parsedOrder) && parsedOrder >= 0) {
          displayOrder = parsedOrder;
        }
      }

      const image = await PropertyService.addPropertyImage(propertyId, authUser, {
        file: {
          buffer: file.buffer,
          mimetype: file.mimetype,
          originalname: file.originalname,
        },
        displayOrder,
        isCover,
      });

      res.status(201).json({
        success: true,
        data: image,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/v1/properties/:id/images/stage
   * Stages an image upload to Cloudinary without modifying the live public gallery.
   */
  static async stageImage(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const authUser = req.user as AuthUserContext;
      const propertyId = req.params.id;

      const file =
        req.file || (req.files && Array.isArray(req.files) ? req.files[0] : undefined);

      if (!file) {
        res.status(422).json({
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: 'An image file must be uploaded as multipart/form-data.',
          },
        });
        return;
      }

      const staged = await PropertyService.stagePropertyImage(propertyId, authUser, {
        buffer: file.buffer,
        mimetype: file.mimetype,
        originalname: file.originalname,
      });

      res.status(201).json({
        success: true,
        data: staged,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * DELETE /api/v1/properties/:id/images/:imageId
   */
  static async deleteImage(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const authUser = req.user as AuthUserContext;
      const result = await PropertyService.deletePropertyImage(
        req.params.id,
        req.params.imageId,
        authUser
      );
      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * PATCH /api/v1/properties/:id/images/:imageId/cover
   */
  static async setCoverImage(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const authUser = req.user as AuthUserContext;
      const result = await PropertyService.setCoverImage(
        req.params.id,
        req.params.imageId,
        authUser
      );
      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }
}
