/**
 * תשתית מדיה מאובטחת עבור תמונות, GIF מונפש, סרטונים קצרים והקלטות מסך.
 * שומרת על תאימות מלאה אחורה עם issue.screenshots: string[] וחוסמת SVG / javascript: / דומיינים לא מורשים.
 */

export const MAX_VIDEO_DRIVE_BYTES = 150 * 1024 * 1024; // 150MB להעלאה באיכות מקורית לענן (Resumable Upload)
export const LEGACY_BASE64_UPLOAD_MAX_BYTES = 15 * 1024 * 1024; // 15MB מגבלת fallback להעלאת Base64 יחידה
export const SINGLE_SHOT_GET_MEDIA_MAX_BYTES = 15 * 1024 * 1024; // 15MB לשליפה ישירה בקריאה אחת (GET_MEDIA)
export const RESUMABLE_UPLOAD_CHUNK_BYTES = 24 * 256 * 1024; // 6MB בדיוק (כפולה של 256KB לפי דרישת Resumable Upload)
export const MEDIA_DOWNLOAD_CHUNK_BYTES = 6 * 1024 * 1024; // 6MB לכל חתיכת הורדה ב-GET_MEDIA_CHUNK
export const MAX_GIF_DRIVE_BYTES = 10 * 1024 * 1024; // 10MB ל-GIF בענן
export const MAX_INLINE_MEDIA_BYTES = 2 * 1024 * 1024; // 2MB fallback מקומי
export const MAX_SCREEN_RECORDING_SECONDS = 30;
export const QA_VIDEO_PLAYBACK_RATES = [0.5, 1, 1.5, 2] as const;
export const VIDEO_CONTROLS_AUTO_HIDE_MS = 2500;

export const ALLOWED_RESUMABLE_UPLOAD_ORIGINS = [
  'https://tzavman-qa.web.app',
  'https://tzavman-qa-staging.web.app'
] as const;

export interface ByteChunkRange {
  start: number;
  end: number;
  size: number;
}

/**
 * מאמת כתובת Origin מול allowlist קשיח בלבד (Prod, Pre-Prod ו-localhost לפיתוח).
 */
export function isAllowedResumableOrigin(origin: unknown): boolean {
  if (typeof origin !== 'string') return false;
  const clean = origin.trim();
  if (!clean) return false;
  if ((ALLOWED_RESUMABLE_UPLOAD_ORIGINS as readonly string[]).includes(clean)) {
    return true;
  }
  const localMatch = clean.match(/^http:\/\/(localhost|127\.0\.0\.1)(?::([0-9]{1,5}))?$/);
  if (!localMatch) return false;
  if (!localMatch[2]) return true;
  const port = Number(localMatch[2]);
  return Number.isInteger(port) && port >= 1 && port <= 65535;
}

/**
 * מחשב חלוקת טווחי בתים (כולל start ו-end) עבור העלאה/הורדה בחתיכות ללא חריגה.
 */
export function computeByteChunkRanges(
  totalBytes: number,
  chunkSizeBytes: number
): ByteChunkRange[] {
  const total = Math.floor(Number(totalBytes) || 0);
  const step = Math.floor(Number(chunkSizeBytes) || 0);
  if (total <= 0 || step <= 0) return [];
  const ranges: ByteChunkRange[] = [];
  for (let start = 0; start < total; start += step) {
    const end = Math.min(start + step - 1, total - 1);
    ranges.push({ start, end, size: end - start + 1 });
  }
  return ranges;
}

export function getNextPlaybackRate(current: number): number {
  const idx = QA_VIDEO_PLAYBACK_RATES.findIndex((r) => Math.abs(r - current) < 0.05);
  if (idx === -1) return 1;
  return QA_VIDEO_PLAYBACK_RATES[(idx + 1) % QA_VIDEO_PLAYBACK_RATES.length];
}

export function formatVideoDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const totalSec = Math.floor(seconds);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export const MEDIA_FILE_ACCEPT =
  'image/png,image/jpeg,image/webp,image/gif,image/bmp,video/mp4,video/webm,video/quicktime';

export const ALLOWED_MEDIA_HOST_SUFFIXES = [
  'drive.google.com',
  'drive.usercontent.google.com',
  'googleusercontent.com',
  'firebasestorage.googleapis.com'
] as const;

const SAFE_DATA_IMAGE_RE =
  /^data:image\/(png|jpe?g|webp|gif|bmp);base64,[A-Za-z0-9+/=\s]+$/i;

const SAFE_DATA_VIDEO_RE =
  /^data:video\/(mp4|webm|quicktime)(?:;codecs=[A-Za-z0-9.,_-]+)?;base64,[A-Za-z0-9+/=\s]+$/i;

const SAFE_DRIVE_FILE_ID_RE = /^[A-Za-z0-9_-]{10,120}$/;

const SUPPORTED_VIDEO_MIME_PREFIXES = ['video/mp4', 'video/webm', 'video/quicktime'];
const SUPPORTED_VIDEO_EXT_RE = /\.(mp4|webm|mov)$/i;
const SUPPORTED_IMAGE_EXT_RE = /\.(png|jpe?g|webp|gif|bmp)$/i;
const SVG_EXT_RE = /\.svg$/i;

export type MediaKind = 'image' | 'gif' | 'drive-video' | 'direct-video';

export interface MediaInfo {
  kind: MediaKind;
  isVideo: boolean;
  isGif: boolean;
  isImage: boolean;
  safeUrl: string;
  thumbnailUrl?: string;
  directStreamUrls?: string[];
  externalDriveUrl?: string;
  driveFileId?: string;
}

export type MediaValidationResult =
  | { ok: true; kind: 'image' | 'gif' | 'video' }
  | { ok: false; error: string };

export function isAllowedMediaHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (typeof window !== 'undefined' && window.location?.hostname?.toLowerCase() === lower) {
    return true;
  }
  return ALLOWED_MEDIA_HOST_SUFFIXES.some(
    (suffix) => lower === suffix || lower.endsWith(`.${suffix}`)
  );
}

export function isValidDriveFileId(fileId: unknown): fileId is string {
  return typeof fileId === 'string' && SAFE_DRIVE_FILE_ID_RE.test(fileId.trim());
}

/**
 * מחלץ מזהה קובץ (fileId) תקני מתוך קישור Google Drive (preview / view / thumbnail / uc / lh3).
 */
export function extractGoogleDriveFileId(rawUrl: string): string | null {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase();

    if (host === 'drive.google.com' || host === 'drive.usercontent.google.com') {
      // /file/d/<fileId>/preview | /view | /edit
      const fileMatch = parsed.pathname.match(/^\/file\/d\/([A-Za-z0-9_-]{10,120})(?:\/|$)/);
      if (fileMatch && isValidDriveFileId(fileMatch[1])) {
        return fileMatch[1];
      }
      // /thumbnail?id=<fileId> | /uc?id=<fileId> | /download?id=<fileId> | /open?id=<fileId>
      const idParam = parsed.searchParams.get('id');
      if (idParam && isValidDriveFileId(idParam)) {
        return idParam.trim();
      }
    }

    if (host === 'lh3.googleusercontent.com' || host.endsWith('.googleusercontent.com')) {
      const lhMatch = parsed.pathname.match(/^\/d\/([A-Za-z0-9_-]{10,120})(?:[=/]|$)/);
      if (lhMatch && isValidDriveFileId(lhMatch[1])) {
        return lhMatch[1];
      }
    }
  } catch {
    return null;
  }

  return null;
}

export function buildDriveVideoPreviewUrl(fileId: string): string | null {
  const clean = typeof fileId === 'string' ? fileId.trim() : '';
  if (!isValidDriveFileId(clean)) return null;
  return `https://drive.google.com/file/d/${clean}/preview`;
}

export function buildDriveExternalViewUrl(fileId: string): string | null {
  const clean = typeof fileId === 'string' ? fileId.trim() : '';
  if (!isValidDriveFileId(clean)) return null;
  return `https://drive.google.com/file/d/${clean}/view`;
}

export function buildDriveThumbnailUrl(fileId: string, width = 800): string | null {
  const clean = typeof fileId === 'string' ? fileId.trim() : '';
  if (!isValidDriveFileId(clean)) return null;
  const safeWidth = Math.max(120, Math.min(2000, Math.round(Number(width) || 800)));
  return `https://drive.google.com/thumbnail?id=${clean}&sz=w${safeWidth}`;
}

export function buildDriveGifUrl(fileId: string): string | null {
  const clean = typeof fileId === 'string' ? fileId.trim() : '';
  if (!isValidDriveFileId(clean)) return null;
  return `https://lh3.googleusercontent.com/d/${clean}#gif`;
}

/**
 * בונה כתובות הזרמה ישירה של קובץ הווידאו המקורי (איכות מלאה 100% ללא המרת 360p)
 * לשימוש בנגן <video> המובנה של המערכת, עם fallback אוטומטי ל-iframe במקרה שגיאה.
 */
export function buildDriveDirectVideoStreamUrls(fileId: string): string[] {
  const clean = typeof fileId === 'string' ? fileId.trim() : '';
  if (!isValidDriveFileId(clean)) return [];
  const candidates = [
    `https://drive.usercontent.google.com/download?id=${clean}&export=download`,
    `https://drive.google.com/uc?export=download&id=${clean}`
  ];
  return candidates.filter((u) => Boolean(sanitizeMediaUrl(u)));
}

/**
 * מנרמל Data URL של וידאו כדי להסיר פרמטר `;codecs=...` (למשל מ-MediaRecorder)
 * כך שגם Google Apps Script קיים וגם דפדפנים שונים יזהו את ה-MIME Type בצורה אחידה.
 */
export function normalizeVideoDataUrl(dataUrl: string): string {
  if (typeof dataUrl !== 'string') return '';
  const trimmed = dataUrl.trim();
  const match = trimmed.match(
    /^data:(video\/(?:mp4|webm|quicktime))(?:;codecs=[A-Za-z0-9.,_-]+)?;base64,([A-Za-z0-9+/=\s]+)$/i
  );
  if (!match) return trimmed;
  return `data:${match[1].toLowerCase()};base64,${match[2]}`;
}

export function isDataUrlImage(str: unknown): str is string {
  return typeof str === 'string' && SAFE_DATA_IMAGE_RE.test(str.trim());
}

export function isDataUrlGif(str: unknown): str is string {
  return typeof str === 'string' && /^data:image\/gif;base64,[A-Za-z0-9+/=\s]+$/i.test(str.trim());
}

export function isDataUrlVideo(str: unknown): str is string {
  return typeof str === 'string' && SAFE_DATA_VIDEO_RE.test(str.trim());
}

export function isInlineDataUrlMedia(str: unknown): str is string {
  return isDataUrlImage(str) || isDataUrlVideo(str);
}

/**
 * סינון ואימות מאובטח לכל כתובת מדיה (תמונה, GIF, וידאו מ-Google Drive, ו-data:video קטן כ-fallback).
 * חוסם באופן מוחלט SVG, javascript:, data:text/html, פרוטוקול http ודומיינים לא מורשים.
 */
export function sanitizeMediaUrl(rawUrl: unknown): string | null {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  // 1. Safe inline raster/GIF images (SVG explicitly excluded)
  if (SAFE_DATA_IMAGE_RE.test(trimmed)) {
    return trimmed;
  }

  // 2. Safe inline short videos (mp4 / webm / quicktime fallback only)
  if (SAFE_DATA_VIDEO_RE.test(trimmed)) {
    return normalizeVideoDataUrl(trimmed);
  }

  // 3. Trusted HTTPS media URLs only (Drive / GoogleUserContent / Firebase Storage / same-origin)
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    if (!isAllowedMediaHost(parsed.hostname)) return null;

    // Never allow SVG paths even on allowed origins
    if (SVG_EXT_RE.test(parsed.pathname)) return null;

    // Normalize Google Drive /file/d/<id>/preview (or /file/d/<id>/view) into canonical preview URL
    if (parsed.hostname.toLowerCase() === 'drive.google.com') {
      const driveFileMatch = parsed.pathname.match(
        /^\/file\/d\/([A-Za-z0-9_-]{10,120})(?:\/(preview|view))?\/?$/i
      );
      if (driveFileMatch) {
        const canonical = buildDriveVideoPreviewUrl(driveFileMatch[1]);
        return canonical;
      }
    }

    return trimmed;
  } catch {
    return null;
  }
}

/**
 * מסווג כתובת מדיה מסוננת ומחזיר מטא-דאטה לתצוגה מקדימה ולניגון ב-Lightbox.
 */
export function getMediaInfo(rawUrl: unknown): MediaInfo | null {
  const safeUrl = sanitizeMediaUrl(rawUrl);
  if (!safeUrl) return null;

  // Inline video data URL
  if (isDataUrlVideo(safeUrl)) {
    return {
      kind: 'direct-video',
      isVideo: true,
      isGif: false,
      isImage: false,
      safeUrl
    };
  }

  // Inline GIF data URL
  if (isDataUrlGif(safeUrl)) {
    return {
      kind: 'gif',
      isVideo: false,
      isGif: true,
      isImage: true,
      safeUrl,
      thumbnailUrl: safeUrl
    };
  }

  // Inline raster image
  if (isDataUrlImage(safeUrl)) {
    return {
      kind: 'image',
      isVideo: false,
      isGif: false,
      isImage: true,
      safeUrl,
      thumbnailUrl: safeUrl
    };
  }

  // HTTPS trusted URL
  try {
    const parsed = new URL(safeUrl);
    const host = parsed.hostname.toLowerCase();
    const pathLower = parsed.pathname.toLowerCase();

    // Google Drive video preview URL: https://drive.google.com/file/d/<fileId>/preview
    if (host === 'drive.google.com') {
      const previewMatch = parsed.pathname.match(
        /^\/file\/d\/([A-Za-z0-9_-]{10,120})\/preview\/?$/i
      );
      if (previewMatch && isValidDriveFileId(previewMatch[1])) {
        const fileId = previewMatch[1];
        return {
          kind: 'drive-video',
          isVideo: true,
          isGif: false,
          isImage: false,
          safeUrl: buildDriveVideoPreviewUrl(fileId) || safeUrl,
          thumbnailUrl: buildDriveThumbnailUrl(fileId, 800) || undefined,
          directStreamUrls: buildDriveDirectVideoStreamUrls(fileId),
          externalDriveUrl: buildDriveExternalViewUrl(fileId) || undefined,
          driveFileId: fileId
        };
      }
    }

    // Direct video URL on trusted host (.mp4 / .webm / .mov)
    if (SUPPORTED_VIDEO_EXT_RE.test(pathLower)) {
      return {
        kind: 'direct-video',
        isVideo: true,
        isGif: false,
        isImage: false,
        safeUrl
      };
    }

    // Animated GIF URL (explicit .gif extension or #gif marker from Drive upload)
    if (
      /\.gif$/i.test(pathLower) ||
      parsed.hash.toLowerCase() === '#gif' ||
      parsed.searchParams.get('format')?.toLowerCase() === 'gif'
    ) {
      return {
        kind: 'gif',
        isVideo: false,
        isGif: true,
        isImage: true,
        safeUrl,
        thumbnailUrl: safeUrl,
        driveFileId: extractGoogleDriveFileId(safeUrl) || undefined
      };
    }

    return {
      kind: 'image',
      isVideo: false,
      isGif: false,
      isImage: true,
      safeUrl,
      thumbnailUrl: safeUrl,
      driveFileId: extractGoogleDriveFileId(safeUrl) || undefined
    };
  } catch {
    return null;
  }
}

export function isVideoUrl(rawUrl: unknown): boolean {
  return Boolean(getMediaInfo(rawUrl)?.isVideo);
}

export function isGifUrl(rawUrl: unknown): boolean {
  return Boolean(getMediaInfo(rawUrl)?.isGif);
}

export function getNormalizedFileMime(file: File | Blob): string {
  const rawType = (file.type || '').trim().toLowerCase();
  const baseType = rawType.split(';')[0].trim();
  if (baseType) return baseType;

  const fileName = 'name' in file && typeof file.name === 'string' ? file.name.trim() : '';
  if (/\.gif$/i.test(fileName)) return 'image/gif';
  if (/\.png$/i.test(fileName)) return 'image/png';
  if (/\.jpe?g$/i.test(fileName)) return 'image/jpeg';
  if (/\.webp$/i.test(fileName)) return 'image/webp';
  if (/\.bmp$/i.test(fileName)) return 'image/bmp';
  if (/\.svg$/i.test(fileName)) return 'image/svg+xml';
  if (/\.mp4$/i.test(fileName)) return 'video/mp4';
  if (/\.webm$/i.test(fileName)) return 'video/webm';
  if (/\.mov$/i.test(fileName)) return 'video/quicktime';
  return '';
}

export function isSvgFile(file: File | Blob): boolean {
  const mime = getNormalizedFileMime(file);
  const fileName = 'name' in file && typeof file.name === 'string' ? file.name.trim() : '';
  return mime === 'image/svg+xml' || SVG_EXT_RE.test(fileName);
}

export function isGifFile(file: File | Blob): boolean {
  const mime = getNormalizedFileMime(file);
  const fileName = 'name' in file && typeof file.name === 'string' ? file.name.trim() : '';
  return mime === 'image/gif' || /\.gif$/i.test(fileName);
}

export function isVideoFile(file: File | Blob): boolean {
  const mime = getNormalizedFileMime(file);
  const fileName = 'name' in file && typeof file.name === 'string' ? file.name.trim() : '';
  return (
    SUPPORTED_VIDEO_MIME_PREFIXES.includes(mime) ||
    (!mime && SUPPORTED_VIDEO_EXT_RE.test(fileName))
  );
}

export function isSupportedMediaFile(file: File | Blob): boolean {
  if (isSvgFile(file)) return false;
  if (isVideoFile(file) || isGifFile(file)) return true;
  const mime = getNormalizedFileMime(file);
  const fileName = 'name' in file && typeof file.name === 'string' ? file.name.trim() : '';
  return (
    ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/bmp'].includes(mime) ||
    (!mime && SUPPORTED_IMAGE_EXT_RE.test(fileName))
  );
}

export function formatFileSizeMb(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  return mb >= 10 ? mb.toFixed(0) : mb.toFixed(1);
}

/**
 * מאמת סוג קובץ ומגבלת משקל לפני עיבוד/העלאה ומחזיר הודעת שגיאה ידידותית בעברית במידת הצורך.
 */
export function validateMediaFile(
  file: File | Blob,
  options: { hasGoogleDrive: boolean }
): MediaValidationResult {
  if (isSvgFile(file)) {
    return {
      ok: false,
      error: 'קבצי SVG חסומים מטעמי אבטחה. ניתן לצרף תמונות (PNG/JPG/WebP), GIF או וידאו (MP4/WebM/MOV).'
    };
  }

  const size = typeof file.size === 'number' ? file.size : 0;
  if (size <= 0) {
    return {
      ok: false,
      error: 'הקובץ שנבחר ריק ולא ניתן לצרף אותו.'
    };
  }

  if (isVideoFile(file)) {
    if (options.hasGoogleDrive) {
      if (size > MAX_VIDEO_DRIVE_BYTES) {
        return {
          ok: false,
          error: `קובץ הווידאו גדול מדי (${formatFileSizeMb(size)}MB). המגבלה המרבית להעלאת סרטון היא 150MB.`
        };
      }
      return { ok: true, kind: 'video' };
    }

    if (size > MAX_INLINE_MEDIA_BYTES) {
      return {
        ok: false,
        error: `קובץ הווידאו (${formatFileSizeMb(size)}MB) חורג ממגבלת 2MB הזמינה כרגע. יש לפנות למנהל המערכת לחיבור אחסון הענן להעלאת סרטונים עד 150MB.`
      };
    }
    return { ok: true, kind: 'video' };
  }

  if (isGifFile(file)) {
    if (options.hasGoogleDrive) {
      if (size > MAX_GIF_DRIVE_BYTES) {
        return {
          ok: false,
          error: `קובץ ה-GIF גדול מדי (${formatFileSizeMb(size)}MB). המגבלה המרבית ל-GIF היא 10MB.`
        };
      }
      return { ok: true, kind: 'gif' };
    }

    if (size > MAX_INLINE_MEDIA_BYTES) {
      return {
        ok: false,
        error: `קובץ ה-GIF (${formatFileSizeMb(size)}MB) חורג ממגבלת 2MB הזמינה כרגע. יש לפנות למנהל המערכת לחיבור אחסון הענן להעלאת קבצים גדולים יותר.`
      };
    }
    return { ok: true, kind: 'gif' };
  }

  if (isSupportedMediaFile(file)) {
    return { ok: true, kind: 'image' };
  }

  return {
    ok: false,
    error: 'סוג קובץ לא נתמך. ניתן לצרף תמונות (PNG, JPG, WebP), GIF מונפש או סרטונים (MP4, WebM, MOV).'
  };
}
