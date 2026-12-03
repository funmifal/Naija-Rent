import { Request, Response, NextFunction } from 'express';
import { ViewingRequestService } from './viewing-request.service';
import { AuthUserContext } from '../auth/auth.types';
import { BadRequestError } from '../../utils/app-error';

export class ViewingRequestController {
  /**
   * POST /api/v1/viewing-requests
   */
  static async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const authUser = req.user as AuthUserContext;
      const viewingRequest = await ViewingRequestService.createRequest(authUser, req.body);
      res.status(201).json({
        success: true,
        data: viewingRequest,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/viewing-requests/my-requests
   */
  static async listTenantRequests(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const authUser = req.user as AuthUserContext;
      const result = await ViewingRequestService.getTenantRequests(authUser, req.query);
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
   * GET /api/v1/viewing-requests/inbound
   */
  static async listInboundRequests(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const authUser = req.user as AuthUserContext;
      const result = await ViewingRequestService.getInboundRequests(authUser, req.query);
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
   * GET /api/v1/viewing-requests/:id
   */
  static async getById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const authUser = req.user as AuthUserContext;
      const viewingRequest = await ViewingRequestService.getRequestById(req.params.id, authUser);
      res.status(200).json({
        success: true,
        data: viewingRequest,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/v1/viewing-requests/:id/accept
   */
  static async accept(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const authUser = req.user as AuthUserContext;
      const result = await ViewingRequestService.acceptRequest(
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
   * POST /api/v1/viewing-requests/:id/reject
   */
  static async reject(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const authUser = req.user as AuthUserContext;
      const result = await ViewingRequestService.rejectRequest(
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
   * POST /api/v1/viewing-requests/:id/cancel
   */
  static async cancel(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const authUser = req.user as AuthUserContext;
      const result = await ViewingRequestService.cancelRequest(req.params.id, authUser);
      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/v1/viewing-requests/:id/complete
   */
  static async complete(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const authUser = req.user as AuthUserContext;
      const result = await ViewingRequestService.completeRequest(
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
   * PATCH /api/v1/viewing-requests/:id/status
   */
  static async updateStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const authUser = req.user as AuthUserContext;
      const { status, hostNotes } = req.body;

      if (status === 'ACCEPTED') {
        const result = await ViewingRequestService.acceptRequest(req.params.id, authUser, { hostNotes });
        res.status(200).json({ success: true, data: result });
      } else if (status === 'REJECTED') {
        const result = await ViewingRequestService.rejectRequest(req.params.id, authUser, { hostNotes });
        res.status(200).json({ success: true, data: result });
      } else if (status === 'CANCELLED') {
        const result = await ViewingRequestService.cancelRequest(req.params.id, authUser);
        res.status(200).json({ success: true, data: result });
      } else if (status === 'COMPLETED') {
        const result = await ViewingRequestService.completeRequest(req.params.id, authUser, { hostNotes });
        res.status(200).json({ success: true, data: result });
      } else {
        throw new BadRequestError(`Invalid status '${status}' for status transition.`);
      }
    } catch (error) {
      next(error);
    }
  }
}
