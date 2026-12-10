import { Platform } from 'react-native';

/**
 * House Rental — Image Selection & Validation Utility
 *
 * FR-14 / security:
 * - JPEG, PNG, WebP only (MIME/type validation)
 * - Max 5MB
 * - Normalized payload for multipart FormData upload
 * - Native keeps curated sample picker flow (no native picker dependency in project).
 * - Web uses browser file input (real upload selection) while enforcing same validation.
 */

export const MAX_IMAGE_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5MB
export const ALLOWED_IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/jpg'];

export interface PickedImageFile {
  uri: string;
  name: string;
  type: string;
  size: number;
  // Web-only: original File/Blob for FormData upload
  webFile?: Blob;
}

export interface ImagePickResult {
  cancelled: boolean;
  file?: PickedImageFile;
  error?: string;
}

export function validateImageFile(file: {
  size: number;
  type: string;
  name?: string;
}): { valid: boolean; error?: string } {
  if (file.size > MAX_IMAGE_FILE_SIZE_BYTES) {
    const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
    return {
      valid: false,
      error: `File size (${sizeMb}MB) exceeds the maximum allowed limit of 5MB.`,
    };
  }

  const cleanMime = (file.type || '').toLowerCase().trim();
  // Some browsers may omit type; fall back to extension check.
  if (cleanMime) {
    if (!ALLOWED_IMAGE_MIME_TYPES.includes(cleanMime)) {
      return {
        valid: false,
        error: `Unsupported format '${file.type}'. Only JPEG, PNG, and WebP images are accepted.`,
      };
    }
  } else {
    const name = (file.name || '').toLowerCase();
    const ok = ['.jpg', '.jpeg', '.png', '.webp'].some((ext) => name.endsWith(ext));
    if (!ok) {
      return {
        valid: false,
        error: 'Unsupported or unknown file format. Only JPEG, PNG, and WebP images are accepted.',
      };
    }
  }

  return { valid: true };
}

export const SAMPLE_RENTAL_IMAGES: PickedImageFile[] = [
  {
    uri: 'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?w=1200&auto=format&fit=crop&q=80',
    name: 'living-room-lagos.jpg',
    type: 'image/jpeg',
    size: 1024 * 1024 * 1.5,
  },
  {
    uri: 'https://images.unsplash.com/photo-1512917774080-9991f1c4c750?w=1200&auto=format&fit=crop&q=80',
    name: 'modern-penthouse-exterior.jpg',
    type: 'image/jpeg',
    size: 1024 * 1024 * 2.2,
  },
  {
    uri: 'https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?w=1200&auto=format&fit=crop&q=80',
    name: 'master-bedroom-ikoyi.png',
    type: 'image/png',
    size: 1024 * 1024 * 2.8,
  },
  {
    uri: 'https://images.unsplash.com/photo-1556912172-45b7abe8b7e1?w=1200&auto=format&fit=crop&q=80',
    name: 'fitted-kitchen-lekki.webp',
    type: 'image/webp',
    size: 1024 * 1024 * 1.1,
  },
  {
    uri: 'https://images.unsplash.com/photo-1584622650111-993a426fbf0a?w=1200&auto=format&fit=crop&q=80',
    name: 'ensuite-bathroom.jpg',
    type: 'image/jpeg',
    size: 1024 * 1024 * 0.9,
  },
];

let sampleIndex = 0;

function inferMimeType(name: string, type: string): string {
  if (type) return type;
  const lower = name.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  return 'image/jpeg';
}

async function pickImageFromWebInput(): Promise<ImagePickResult> {
  if (typeof document === 'undefined') {
    return { cancelled: true, error: 'Web file picker unavailable.' };
  }

  return await new Promise<ImagePickResult>((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/jpeg,image/png,image/webp';
    input.style.display = 'none';

    const cleanup = () => {
      input.remove();
    };

    input.onchange = () => {
      const file = input.files && input.files[0];
      cleanup();
      if (!file) {
        resolve({ cancelled: true });
        return;
      }
      const type = inferMimeType(file.name || 'upload.jpg', file.type || '');
      const picked: PickedImageFile = {
        uri: URL.createObjectURL(file),
        name: file.name || `upload-${Date.now()}.jpg`,
        type,
        size: file.size,
        webFile: file,
      };
      const validation = validateImageFile(picked);
      if (!validation.valid) {
        try { URL.revokeObjectURL(picked.uri); } catch { /* ignore */ }
        resolve({ cancelled: false, error: validation.error });
        return;
      }
      resolve({ cancelled: false, file: picked });
    };

    // Some browsers don't fire onchange on cancel; best-effort timeout-less cancel not reliable.
    document.body.appendChild(input);
    input.click();
  });
}

export async function pickPropertyImage(options?: {
  presetIndex?: number;
}): Promise<ImagePickResult> {
  if (Platform.OS === 'web') {
    return pickImageFromWebInput();
  }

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
