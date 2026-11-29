export const MAX_IMAGE_UPLOAD_BYTES = 5 * 1024 * 1024;
const TARGET_SIZE_PX = 256;

export function validateImageUploadFile(file: File): { title: string; message: string } | null {
  if (!file.type.startsWith('image/')) {
    return {
      title: 'Format file tidak didukung',
      message: 'Pilih file gambar seperti PNG, JPG, atau WebP.',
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

export function rasterizeImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      try {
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
          reject(new Error('Gagal memproses gambar.'));
          return;
        }

        ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

        const webpDataUrl = canvas.toDataURL('image/webp', 0.9);
        if (webpDataUrl.startsWith('data:image/webp') && webpDataUrl.length < 180_000) {
          resolve(webpDataUrl);
          return;
        }

        const pngDataUrl = canvas.toDataURL('image/png');
        if (pngDataUrl.length < 220_000) {
          resolve(pngDataUrl);
          return;
        }

        resolve(canvas.toDataURL('image/jpeg', 0.85));
      } catch {
        reject(new Error('Gagal mengolah file gambar.'));
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('File gambar tidak dapat dibaca atau rusak.'));
    };

    img.src = objectUrl;
  });
}
