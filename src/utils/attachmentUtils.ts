import { DealAttachment, Lang } from '../types/escrow';

export const ALLOWED_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);

export const ALLOWED_DOC_MIMES = new Set(['application/pdf', 'text/plain']);

export const MAX_IMAGE_RAW_BYTES = 5 * 1024 * 1024;
export const MAX_DOC_RAW_BYTES = 250 * 1024;
export const MAX_DATA_URL_LENGTH = 360_000;

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('read_failed'));
    reader.readAsDataURL(file);
  });
}

function compressImageToDataUrl(file: File): Promise<{ dataUrl: string; mimeType: string; size: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      try {
        const maxDim = 1024;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, width);
        canvas.height = Math.max(1, height);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          reject(new Error('canvas_unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const qualities = [0.74, 0.58, 0.42];
        let bestDataUrl = '';
        for (const q of qualities) {
          const candidate = canvas.toDataURL('image/jpeg', q);
          bestDataUrl = candidate;
          if (candidate.length <= MAX_DATA_URL_LENGTH) break;
        }
        URL.revokeObjectURL(objectUrl);
        const approxBytes = Math.round((bestDataUrl.length * 3) / 4);
        resolve({
          dataUrl: bestDataUrl,
          mimeType: 'image/jpeg',
          size: approxBytes,
        });
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('image_decode_failed'));
    };
    img.src = objectUrl;
  });
}

export function isImageAttachment(mimeType: string): boolean {
  return ALLOWED_IMAGE_MIMES.has(mimeType);
}

export function isSafeAttachmentDataUrl(dataUrl: string, mimeType: string): boolean {
  if (!ALLOWED_IMAGE_MIMES.has(mimeType) && !ALLOWED_DOC_MIMES.has(mimeType)) {
    return false;
  }
  const prefix = `data:${mimeType};base64,`;
  if (!dataUrl.startsWith(prefix) || dataUrl.length > MAX_DATA_URL_LENGTH + 20_000) {
    return false;
  }
  return /^[A-Za-z0-9+/=]+$/.test(dataUrl.slice(prefix.length));
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 1024) return `${Math.max(0, Math.round(bytes))} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export async function prepareChatAttachment(
  file: File,
  lang: Lang,
): Promise<{ ok: true; attachment: DealAttachment } | { ok: false; error: string }> {
  const mime = file.type || '';
  const isImage = ALLOWED_IMAGE_MIMES.has(mime);
  const isDoc = ALLOWED_DOC_MIMES.has(mime);

  if (!isImage && !isDoc) {
    return {
      ok: false,
      error:
        lang === 'ar'
          ? 'نوع الملف غير مدعوم. يُسمح بالصور (JPG/PNG/WEBP/GIF) أو ملفات PDF وTXT فقط.'
          : 'Unsupported file type. Allowed: JPG, PNG, WEBP, GIF, PDF, or TXT.',
    };
  }

  if (isImage) {
    if (file.size > MAX_IMAGE_RAW_BYTES) {
      return {
        ok: false,
        error:
          lang === 'ar'
            ? 'حجم الصورة كبير جداً (الحد الأقصى 5 ميجابايت).'
            : 'Image is too large (max 5 MB).',
      };
    }
    try {
      const { dataUrl, mimeType, size } = await compressImageToDataUrl(file);
      if (dataUrl.length > MAX_DATA_URL_LENGTH) {
        return {
          ok: false,
          error:
            lang === 'ar'
              ? 'تعذر ضغط الصورة بالحجم المطلوب، جرّب صورة أصغر.'
              : 'Could not compress image small enough. Please choose a smaller image.',
        };
      }
      const safeName = file.name.trim().slice(0, 120) || 'image.jpg';
      return {
        ok: true,
        attachment: { name: safeName, mimeType, size, dataUrl },
      };
    } catch {
      return {
        ok: false,
        error:
          lang === 'ar'
            ? 'تعذرت قراءة الصورة المختارة.'
            : 'Could not read the selected image.',
      };
    }
  }

  if (file.size > MAX_DOC_RAW_BYTES) {
    return {
      ok: false,
      error:
        lang === 'ar'
          ? 'حجم الملف يتجاوز الحد المسموح (250 كيلوبايت لملفات PDF وTXT).'
          : 'Document exceeds the 250 KB limit for PDF/TXT files.',
    };
  }

  try {
    const dataUrl = await readFileAsDataUrl(file);
    if (dataUrl.length > MAX_DATA_URL_LENGTH) {
      return {
        ok: false,
        error:
          lang === 'ar'
            ? 'حجم الملف يتجاوز الحد المسموح للإرسال.'
            : 'Document size exceeds the sending limit.',
      };
    }
    const safeName = file.name.trim().slice(0, 120) || 'document';
    return {
      ok: true,
      attachment: { name: safeName, mimeType: mime, size: file.size, dataUrl },
    };
  } catch {
    return {
      ok: false,
      error:
        lang === 'ar'
          ? 'تعذرت قراءة الملف المختار.'
          : 'Could not read the selected file.',
    };
  }
}
