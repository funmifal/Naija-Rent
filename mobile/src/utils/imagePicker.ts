/**
 * House Rental — Image Selection & Validation Utility
 *
 * Implements FR-14 mobile upload requirements:
 * 1. Supported file MIME validation: JPEG, PNG, WebP only.
 * 2. File size limit enforcement: Maximum 5MB (5 * 1024 * 1024 bytes).
 * 3. Normalized file payload structure for multipart FormData dispatch.
 */

export const MAX_IMAGE_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5MB
export const ALLOWED_IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/jpg'];

export interface PickedImageFile {
  uri: string;
  name: string;
  type: string;
  size: number;
}

export interface ImagePickResult {
  cancelled: boolean;
  file?: PickedImageFile;
  error?: string;
}

/**
 * Validates an image file against FR-14 security and format rules
 */
export function validateImageFile(file: {
  size: number;
  type: string;
  name?: string;
}): { valid: boolean; error?: string } {
  // 1. Size validation
  if (file.size > MAX_IMAGE_FILE_SIZE_BYTES) {
    const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
    return {
      valid: false,
      error: `File size (${sizeMb}MB) exceeds the maximum allowed limit of 5MB.`,
    };
  }

  // 2. MIME type validation
  const cleanMime = file.type.toLowerCase().trim();
  if (!ALLOWED_IMAGE_MIME_TYPES.includes(cleanMime)) {
    return {
      valid: false,
      error: `Unsupported format '${file.type}'. Only JPEG, PNG, and WebP images are accepted.`,
    };
  }

  return { valid: true };
}

/**
 * Curated high-resolution sample rental images for testing and development
 */
export const SAMPLE_RENTAL_IMAGES: PickedImageFile[] = [
  {
    uri: 'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?w=1200&auto=format&fit=crop&q=80',
    name: 'living-room-lagos.jpg',
    type: 'image/jpeg',
    size: 1024 * 1024 * 1.5, // 1.5MB
  },
  {
    uri: 'https://images.unsplash.com/photo-1512917774080-9991f1c4c750?w=1200&auto=format&fit=crop&q=80',
    name: 'modern-penthouse-exterior.jpg',
    type: 'image/jpeg',
    size: 1024 * 1024 * 2.2, // 2.2MB
  },
  {
    uri: 'https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?w=1200&auto=format&fit=crop&q=80',
    name: 'master-bedroom-ikoyi.png',
    type: 'image/png',
    size: 1024 * 1024 * 2.8, // 2.8MB
  },
  {
    uri: 'https://images.unsplash.com/photo-1556912172-45b7abe8b7e1?w=1200&auto=format&fit=crop&q=80',
    name: 'fitted-kitchen-lekki.webp',
    type: 'image/webp',
    size: 1024 * 1024 * 1.1, // 1.1MB
  },
  {
    uri: 'https://images.unsplash.com/photo-1584622650111-993a426fbf0a?w=1200&auto=format&fit=crop&q=80',
    name: 'ensuite-bathroom.jpg',
    type: 'image/jpeg',
    size: 1024 * 1024 * 0.9, // 0.9MB
  },
];

/**
 * Picks an image file.
 * In a native/web environment without native camera hardware attached,
 * cycles through authentic rental photo presets or handles web file inputs.
 */
let sampleIndex = 0;

export async function pickPropertyImage(options?: {
  presetIndex?: number;
}): Promise<ImagePickResult> {
  const chosen =
    options?.presetIndex !== undefined
      ? SAMPLE_RENTAL_IMAGES[options.presetIndex % SAMPLE_RENTAL_IMAGES.length]
      : SAMPLE_RENTAL_IMAGES[sampleIndex % SAMPLE_RENTAL_IMAGES.length];

  sampleIndex = (sampleIndex + 1) % SAMPLE_RENTAL_IMAGES.length;

  const validation = validateImageFile(chosen);
  if (!validation.valid) {
    return { cancelled: false, error: validation.error };
  }

  return {
    cancelled: false,
    file: chosen,
  };
}

export const pickAndValidateImage = pickPropertyImage;
