import {
  isGifFile,
  isSvgFile,
  MAX_GIF_DRIVE_BYTES,
  normalizeVideoDataUrl,
  sanitizeMediaUrl,
  validateMediaFile
} from './mediaUtils';

function readBlobAsDataUrl(file: File | Blob, errorLabel = 'שגיאה בקריאת הקובץ'): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(errorLabel));
    reader.onload = () => resolve(String(reader.result || ''));
    reader.readAsDataURL(file);
  });
}

/**
 * דחיסה חכמה של צילום מסך תוך שמירה על חדות טקסטים קטנים (למשל צילומי מסך ממובייל)
 * כדי להבטיח סנכרון מיידי ומהיר בענן.
 * קבצי GIF מונפשים אינם עוברים דרך <canvas> כדי לא להקפיא את האנימציה.
 */
export async function processScreenshotFile(file: File | Blob): Promise<string> {
  if (isSvgFile(file)) {
    throw new Error('קבצי SVG חסומים מטעמי אבטחה');
  }

  // Preserve animated GIFs without canvas re-encoding (which would freeze animation to frame 1)
  if (isGifFile(file)) {
    if (typeof file.size === 'number' && file.size > MAX_GIF_DRIVE_BYTES) {
      throw new Error('קובץ ה-GIF גדול מדי (המגבלה המרבית היא 10MB)');
    }
    return readBlobAsDataUrl(file, 'שגיאה בקריאת קובץ ה-GIF');
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('שגיאה בקריאת קובץ התמונה'));
    reader.onload = () => {
      const dataUrl = reader.result as string;
      const img = new Image();
      img.onerror = () => resolve(dataUrl);
      img.onload = () => {
        const MAX_DIM = 1280;
        let { width, height } = img;

        if (width > MAX_DIM || height > MAX_DIM) {
          if (width > height) {
            height = Math.round((height * MAX_DIM) / width);
            width = MAX_DIM;
          } else {
            width = Math.round((width * MAX_DIM) / height);
            height = MAX_DIM;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }

        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, width, height);

        // Attempt webp first for optimal size/clarity balance
        let compressed = canvas.toDataURL('image/webp', 0.82);

        // If browser does not support webp export (falls back to uncompressed png) or size > 200KB:
        if (compressed.startsWith('data:image/png') || compressed.length > 200_000) {
          compressed = canvas.toDataURL('image/jpeg', 0.8);
        }
        if (compressed.length > 220_000) {
          compressed = canvas.toDataURL('image/jpeg', 0.68);
        }
        resolve(compressed);
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

/**
 * עיבוד מאובטח לקובץ מדיה (תמונה רגילה, GIF מונפש, או סרטון קצר MP4/WebM/MOV)
 * כולל אכיפת מגבלות משקל לפי חיבור אחסון הענן ושמירת אנימציית GIF ללא הורדת איכות לווידאו.
 */
export async function processMediaFile(
  file: File | Blob,
  options: { hasGoogleDrive: boolean }
): Promise<{ dataUrl: string; kind: 'image' | 'gif' | 'video' }> {
  const validation = validateMediaFile(file, options);
  if (!validation.ok) {
    throw new Error(validation.error);
  }

  if (validation.kind === 'video') {
    const rawDataUrl = await readBlobAsDataUrl(file, 'שגיאה בקריאת קובץ הווידאו');
    return {
      dataUrl: normalizeVideoDataUrl(rawDataUrl),
      kind: 'video'
    };
  }

  if (validation.kind === 'gif') {
    const gifDataUrl = await readBlobAsDataUrl(file, 'שגיאה בקריאת קובץ ה-GIF');
    return {
      dataUrl: gifDataUrl,
      kind: 'gif'
    };
  }

  const processedImage = await processScreenshotFile(file);
  return {
    dataUrl: processedImage,
    kind: 'image'
  };
}

/**
 * חילוץ סינכרוני של קובצי תמונה מתוך אירוע הדבקה (Ctrl + V) לפני כל await,
 * כדי ש-preventDefault יעבוד תמיד והדפדפן לא יאבד את הנתונים מה-ClipboardData
 */
export function getRawImageFilesFromClipboardEvent(
  e: ClipboardEvent | React.ClipboardEvent
): File[] {
  const dt = e.clipboardData;
  if (!dt) return [];

  const imageFiles: File[] = [];

  // 1. Check clipboardData.items
  if (dt.items && dt.items.length > 0) {
    for (let i = 0; i < dt.items.length; i++) {
      const item = dt.items[i];
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) {
          imageFiles.push(file);
        }
      }
    }
  }

  // 2. Fallback: check clipboardData.files (e.g. copied image file from Explorer/Finder)
  if (imageFiles.length === 0 && dt.files && dt.files.length > 0) {
    for (let i = 0; i < dt.files.length; i++) {
      const f = dt.files[i];
      if (f.type.startsWith('image/') || /\.(png|jpe?g|gif|webp|bmp)$/i.test(f.name)) {
        imageFiles.push(f);
      }
    }
  }

  return imageFiles;
}

/**
 * חילוץ תמונות מאירוע הדבקה (Ctrl + V או תפריט הדבק בנייד) מהלוח (Clipboard)
 */
export async function extractImagesFromClipboardEvent(
  e: ClipboardEvent | React.ClipboardEvent
): Promise<string[]> {
  const imageFiles = getRawImageFilesFromClipboardEvent(e);
  if (imageFiles.length > 0) {
    e.preventDefault();
    e.stopPropagation();

    const results: string[] = [];
    for (const file of imageFiles) {
      const processed = await processScreenshotFile(file);
      results.push(processed);
    }
    return results;
  }

  // Fallback: check for HTML data with embedded base64 or text containing data URL
  const dt = 'clipboardData' in e ? e.clipboardData : null;
  if (dt) {
    const html = dt.getData('text/html');
    if (html) {
      const match = html.match(/src=["'](data:image\/[a-zA-Z0-9+.-]+;base64,[^"']+)["']/i);
      const safe = match && match[1] ? sanitizeMediaUrl(match[1]) : null;
      if (safe) {
        e.preventDefault();
        e.stopPropagation();
        return [safe];
      }
    }

    const text = dt.getData('text/plain');
    if (text && text.trim().startsWith('data:image/')) {
      const safe = sanitizeMediaUrl(text.trim());
      if (safe) {
        e.preventDefault();
        e.stopPropagation();
        return [safe];
      }
    }
  }

  return [];
}

/**
 * קריאה יזומה של תמונה מהלוח בלחיצת כפתור (תמיכה מלאה במחשב ובמכשירים ניידים)
 */
export async function readImagesFromSystemClipboard(): Promise<string[]> {
  const results: string[] = [];

  if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.read) {
    try {
      const clipboardItems = await navigator.clipboard.read();
      for (const item of clipboardItems) {
        const imageType = item.types.find(
          (t) => t.startsWith('image/') && t.toLowerCase() !== 'image/svg+xml'
        );
        if (imageType) {
          const blob = await item.getType(imageType);
          const processed = await processScreenshotFile(blob);
          results.push(processed);
        } else if (item.types.includes('text/html')) {
          try {
            const htmlBlob = await item.getType('text/html');
            const htmlText = await htmlBlob.text();
            const match = htmlText.match(/src=["'](data:image\/[a-zA-Z0-9+.-]+;base64,[^"']+)["']/i);
            const safe = match && match[1] ? sanitizeMediaUrl(match[1]) : null;
            if (safe) {
              results.push(safe);
            }
          } catch {
            // ignore html read error
          }
        }
      }
    } catch {
      // Permission restricted or gesture required
    }
  }

  // Fallback: check clipboard text if it contains a data URL
  if (results.length === 0 && typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.readText) {
    try {
      const text = await navigator.clipboard.readText();
      const safe = text && text.trim().startsWith('data:image/') ? sanitizeMediaUrl(text.trim()) : null;
      if (safe) {
        results.push(safe);
      }
    } catch {
      // ignore text read error
    }
  }

  if (results.length > 0) {
    return results;
  }

  throw new Error('לא זוהתה תמונה ישירה בלוח');
}
