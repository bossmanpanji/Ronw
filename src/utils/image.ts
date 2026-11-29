export const MAX_IMAGE_UPLOAD_BYTES = 5 * 1024 * 1024;
const TARGET_SIZE_PX = 256;
const SAFE_DATA_IMAGE_REGEX = /^data:image\/(?:png|jpe?g|webp|gif);base64,[a-z0-9+/=]+$/i;

export interface ProcessedUploadImage {
  blob: Blob;
  contentType: string;
  extension: string;
}

export function isSafeDisplayImageUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (SAFE_DATA_IMAGE_REGEX.test(trimmed)) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function validateImageUploadFile(file: File): { title: string; message: string } | null {
  if (!file.type.startsWith('image/') || file.type === 'image/svg+xml') {
    return {
      title: 'Format file tidak didukung',
      message: 'Pilih file gambar raster seperti PNG, JPG, atau WebP.',
    };
  }

  if (file.size > MAX_IMAGE_UPLOAD_BYTES) {
    return {
      title: 'Ukuran gambar terlalu besar',
      message: 'Ukuran file maksimal 5 MB.',
    };
  }

  return null;
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality?: number,
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

export async function rasterizeImageForUpload(file: File): Promise<ProcessedUploadImage> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error('File gambar tidak dapat dibaca atau rusak.'));
      element.src = objectUrl;
    });

    const width = img.naturalWidth || TARGET_SIZE_PX;
    const height = img.naturalHeight || TARGET_SIZE_PX;
    const scale = Math.min(1, TARGET_SIZE_PX / Math.max(width, height));
    const targetWidth = Math.max(1, Math.round(width * scale));
    const targetHeight = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Gagal memproses gambar.');
    }

    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

    const webpBlob = await canvasToBlob(canvas, 'image/webp', 0.85);
    if (webpBlob && webpBlob.type === 'image/webp' && webpBlob.size < 180_000) {
      return {
        blob: webpBlob,
        contentType: 'image/webp',
        extension: 'webp',
      };
    }

    const pngBlob = await canvasToBlob(canvas, 'image/png');
    if (pngBlob && pngBlob.type === 'image/png' && pngBlob.size < 220_000) {
      return {
        blob: pngBlob,
        contentType: 'image/png',
        extension: 'png',
      };
    }

    const jpegBlob = await canvasToBlob(canvas, 'image/jpeg', 0.85);
    if (jpegBlob) {
      return {
        blob: jpegBlob,
        contentType: 'image/jpeg',
        extension: 'jpg',
      };
    }

    throw new Error('Gagal mengolah file gambar.');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
