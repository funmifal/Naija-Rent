import multer from 'multer';
import { Request, Response, NextFunction } from 'express';
import { env } from '../config/env';
import { ValidationError } from '../utils/app-error';

/**
 * Detect image format by examining file header magic numbers.
 * Supports JPEG (FF D8 FF), PNG (89 50 4E 47 0D 0A 1A 0A), and WebP (RIFF....WEBP).
 */
export function detectImageFormat(buffer: Buffer): 'jpeg' | 'png' | 'webp' | null {
  if (!buffer || buffer.length < 12) {
    return null;
  }

  // 1. JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'jpeg';
  }

  // 2. PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'png';
  }

  // 3. WebP: RIFF (bytes 0-3) and WEBP (bytes 8-11)
  if (
    buffer[0] === 0x52 && // 'R'
    buffer[1] === 0x49 && // 'I'
    buffer[2] === 0x46 && // 'F'
    buffer[3] === 0x46 && // 'F'
    buffer[8] === 0x57 && // 'W'
    buffer[9] === 0x45 && // 'E'
    buffer[10] === 0x42 && // 'B'
    buffer[11] === 0x50 // 'P'
  ) {
    return 'webp';
  }

  return null;
}

// In-memory buffer storage to eliminate risk of temporary file execution or disk traversal
const memoryStorage = multer.memoryStorage();

const multerUpload = multer({
  storage: memoryStorage,
  limits: {
    fileSize: env.MAX_IMAGE_FILE_SIZE_BYTES,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const allowedMimes = ['image/jpeg', 'image/png', 'image/webp', 'image/jpg'];
    if (allowedMimes.includes(file.mimetype.toLowerCase())) {
      cb(null, true);
    } else {
      cb(
        new ValidationError(
          `Unsupported file MIME type '${file.mimetype}'. Only JPEG, PNG, and WebP images are allowed.`
        )
      );
    }
  },
});

export const propertyImageUploadMiddleware = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  const contentType = req.headers['content-type'] || '';
  if (contentType.includes('multipart/form-data')) {
    multerUpload.any()(req, res, (err) => {
      if (err) {
        if (err instanceof multer.MulterError) {
          if (err.code === 'LIMIT_FILE_SIZE') {
            const limitMb = Math.round(env.MAX_IMAGE_FILE_SIZE_BYTES / (1024 * 1024));
            return next(
              new ValidationError(`File size exceeds maximum permitted limit of ${limitMb}MB.`)
            );
          }
          if (err.code === 'LIMIT_FILE_COUNT') {
            return next(new ValidationError('Maximum 1 file per upload request.'));
          }
          return next(new ValidationError(err.message));
        }
        return next(err);
      }

      // If a file was uploaded, validate its content signature (magic numbers) immediately
      const file = req.file || (req.files && Array.isArray(req.files) ? req.files[0] : undefined);
      if (file) {
        const detected = detectImageFormat(file.buffer);
        if (!detected) {
          return next(
            new ValidationError(
              'File content validation failed. The uploaded file is not a valid JPEG, PNG, or WebP image.'
            )
          );
        }
      }

      next();
    });
  } else {
    // Non-multipart request (e.g. application/json), proceed without multer
    next();
  }
};
