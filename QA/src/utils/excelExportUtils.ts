import type { StdIssue, StdSeverity, StdStatus } from '../types/std';
import { getMediaInfo } from './mediaUtils.ts';
import { fetchMediaBlobFromCloud } from '../services/googleDriveService.ts';

export type ExportFormat = 'xlsx' | 'csv';
export type ExportScope = 'all_system' | 'current_filtered';

export const EXPORT_STATUS_ORDER: readonly StdStatus[] = [
  'פתוח',
  'בטיפול',
  'חסום לבדיקה',
  'ניתן לבדוק שוב',
  'נבדק תקין'
];

export const ACTIVE_EXPORT_STATUSES: readonly StdStatus[] = [
  'פתוח',
  'בטיפול',
  'חסום לבדיקה',
  'ניתן לבדוק שוב'
];

export const MAX_EMBEDDED_IMAGES_PER_ISSUE = 2;
export const EXCEL_IMAGE_MAX_DIM_PX = 320;
const EXCEL_THUMB_MAX_WIDTH_PX = 132;
const EXCEL_THUMB_MAX_HEIGHT_PX = 92;

export interface ExcelExportProgress {
  phase: 'preparing' | 'images' | 'building' | 'done';
  currentImage: number;
  totalImages: number;
  percent: number;
  message: string;
}

export interface PreparedExcelImage {
  base64: string;
  extension: 'jpeg' | 'png';
  width: number;
  height: number;
}

export interface ExportMediaTarget {
  safeUrl: string;
  driveFileId?: string;
}

export interface ClassifiedIssueMedia {
  embeddableImages: ExportMediaTarget[];
  embeddedTargets: ExportMediaTarget[];
  extraImageCount: number;
  videoCount: number;
}

export interface ExcelExportOptions {
  systemLabel: string;
  includeSystemColumn?: boolean;
  includeImages?: boolean;
  onProgress?: (progress: ExcelExportProgress) => void;
  imageLoader?: (target: ExportMediaTarget) => Promise<PreparedExcelImage | null>;
}

/**
 * מגן מפני Excel / CSV Formula Injection (DDE / נוסחאות זדוניות המתחילות ב- =, +, -, @
 * גם אם מופיעים לפניהן תווי Tab / CR / LF).
 */
export function sanitizeSpreadsheetFormulaValue(rawVal: unknown): string {
  const str = String(rawVal ?? '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  if (!str) return '';
  if (/^[\t\n ]*[=+\-@]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

export function sanitizeCsvCell(rawVal: unknown): string {
  const safe = sanitizeSpreadsheetFormulaValue(rawVal);
  return `"${safe.replace(/"/g, '""')}"`;
}

/**
 * מסנן תקלות לפי בחירת סטטוסים מרובה (כולל הסטטוס החמישי "חסום לבדיקה").
 */
export function filterIssuesForExport(
  issues: readonly StdIssue[],
  selectedStatuses: readonly StdStatus[]
): StdIssue[] {
  if (!Array.isArray(issues) || issues.length === 0) return [];
  if (!Array.isArray(selectedStatuses) || selectedStatuses.length === 0) return [];
  const allowed = new Set<StdStatus>(selectedStatuses);
  return issues.filter((issue) => allowed.has(issue.status));
}

/**
 * סופר תקלות לפי כל 5 הסטטוסים (לתצוגה חיה במודאל הייצוא).
 */
export function countIssuesByStatus(issues: readonly StdIssue[]): Record<StdStatus, number> {
  const counts: Record<StdStatus, number> = {
    'פתוח': 0,
    'בטיפול': 0,
    'חסום לבדיקה': 0,
    'ניתן לבדוק שוב': 0,
    'נבדק תקין': 0
  };
  for (const issue of issues || []) {
    if (issue.status in counts) {
      counts[issue.status] += 1;
    }
  }
  return counts;
}

/**
 * מסווג קובצי מדיה של תקלה לצורך ייצוא לאקסל:
 * - תמונות רגילות / GIF -> עד 2 תמונות ראשונות מוטמעות בתא, והשאר כ-"+N נוספות"
 * - סרטוני וידאו -> מדולגים מהטמעה ומצוינים בטקסט "סרטון מצורף"
 */
export function classifyIssueMediaForExport(
  screenshots: readonly string[] | undefined
): ClassifiedIssueMedia {
  const embeddableImages: ExportMediaTarget[] = [];
  let videoCount = 0;

  for (const raw of screenshots || []) {
    const info = getMediaInfo(raw);
    if (!info) continue;
    if (info.isVideo) {
      videoCount += 1;
    } else if (info.isImage) {
      embeddableImages.push({
        safeUrl: info.safeUrl,
        driveFileId: info.driveFileId
      });
    }
  }

  return {
    embeddableImages,
    embeddedTargets: embeddableImages.slice(0, MAX_EMBEDDED_IMAGES_PER_ISSUE),
    extraImageCount: Math.max(0, embeddableImages.length - MAX_EMBEDDED_IMAGES_PER_ISSUE),
    videoCount
  };
}

export function countEmbeddableImagesForIssues(issues: readonly StdIssue[]): {
  totalEmbeddedSlots: number;
  totalVideos: number;
} {
  let totalEmbeddedSlots = 0;
  let totalVideos = 0;
  for (const issue of issues || []) {
    const classified = classifyIssueMediaForExport(issue.screenshots);
    totalEmbeddedSlots += classified.embeddedTargets.length;
    totalVideos += classified.videoCount;
  }
  return { totalEmbeddedSlots, totalVideos };
}

export function formatHebrewExportDateTime(ts: number | undefined): string {
  if (!ts || !Number.isFinite(ts)) return '';
  try {
    return new Intl.DateTimeFormat('he-IL', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    }).format(new Date(ts));
  } catch {
    return '';
  }
}

export function buildExportFileName(systemLabel: string, ext: ExportFormat): string {
  const cleanSystem = String(systemLabel || 'כלל-המערכות')
    .replace(/[\\/:*?"<>|]/g, '_')
    .trim() || 'כלל-המערכות';
  const dateStr = new Date().toISOString().slice(0, 10);
  return `STD-${cleanSystem}-${dateStr}.${ext}`;
}

export function sanitizeExcelSheetName(rawName: string): string {
  const cleaned = String(rawName || 'תקלות QA')
    .replace(/[\\/*?:[\]]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const sliced = cleaned.slice(0, 31).trim();
  return sliced || 'תקלות QA';
}

export function fitThumbnailDimensions(
  naturalWidth: number,
  naturalHeight: number,
  maxWidth = EXCEL_THUMB_MAX_WIDTH_PX,
  maxHeight = EXCEL_THUMB_MAX_HEIGHT_PX
): { width: number; height: number } {
  const w = Math.max(1, Number(naturalWidth) || 160);
  const h = Math.max(1, Number(naturalHeight) || 100);
  const scale = Math.min(maxWidth / w, maxHeight / h, 1);
  return {
    width: Math.max(24, Math.round(w * scale)),
    height: Math.max(24, Math.round(h * scale))
  };
}

/**
 * בונה מחרוזת CSV תקינה עם UTF-8 BOM והגנת Formula Injection.
 */
export function buildCsvContent(
  issues: readonly StdIssue[],
  options: { includeSystemColumn?: boolean } = {}
): string {
  const includeSystem = options.includeSystemColumn ?? true;
  const headers = [
    'מזהה תסריט',
    ...(includeSystem ? ['מערכת'] : []),
    'נושא התקלה',
    'מהות השגיאה',
    'דחיפות',
    'סטטוס',
    'פלטפורמה',
    'מדווח',
    'עדכון אחרון',
    'מספר הערות',
    'הערה אחרונה',
    'מדיה מצורפת'
  ];

  const rows = issues.map((issue) => {
    const comments = Array.isArray(issue.comments) ? issue.comments : [];
    const lastComment =
      comments.length > 0
        ? `${comments[comments.length - 1].author}: ${comments[comments.length - 1].text}`
        : '';
    const media = classifyIssueMediaForExport(issue.screenshots);
    const mediaParts: string[] = [];
    if (media.embeddableImages.length === 1) mediaParts.push('תמונה מצורפת');
    else if (media.embeddableImages.length > 1) {
      mediaParts.push(`${media.embeddableImages.length} תמונות מצורפות`);
    }
    if (media.videoCount === 1) mediaParts.push('סרטון מצורף');
    else if (media.videoCount > 1) mediaParts.push(`${media.videoCount} סרטונים מצורפים`);

    return [
      issue.testCaseId,
      ...(includeSystem ? [issue.system] : []),
      issue.subject,
      issue.description,
      issue.severity || 'בינונית',
      issue.status,
      issue.platform,
      issue.createdBy,
      formatHebrewExportDateTime(issue.updatedAt || issue.createdAt),
      String(comments.length),
      lastComment,
      mediaParts.join(' • ')
    ].map(sanitizeCsvCell);
  });

  return '\uFEFF' + [headers.map(sanitizeCsvCell).join(','), ...rows.map((r) => r.join(','))].join('\n');
}

function triggerBrowserBlobDownload(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  } finally {
    setTimeout(() => {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // ignore
      }
    }, 1500);
  }
}

export function exportIssuesToCsv(
  issues: readonly StdIssue[],
  options: { systemLabel: string; includeSystemColumn?: boolean }
): { fileName: string; exportedCount: number } {
  const csvContent = buildCsvContent(issues, {
    includeSystemColumn: options.includeSystemColumn
  });
  const fileName = buildExportFileName(options.systemLabel, 'csv');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  triggerBrowserBlobDownload(blob, fileName);
  return { fileName, exportedCount: issues.length };
}

/**
 * דוחס ומקטין תמונת Blob / Data URL בדפדפן ל-JPEG חד וקל (~320px) להטמעה מהירה באקסל.
 */
async function compressImageSourceForExcel(
  source: Blob | string
): Promise<PreparedExcelImage | null> {
  if (typeof document === 'undefined') return null;

  let objectUrl: string | null = null;
  try {
    const imgSrc =
      typeof source === 'string'
        ? source
        : ((objectUrl = URL.createObjectURL(source)), objectUrl);

    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.crossOrigin = 'anonymous';
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image load failed'));
      el.src = imgSrc;
    });

    const natW = img.naturalWidth || img.width || 320;
    const natH = img.naturalHeight || img.height || 200;
    const scale = Math.min(EXCEL_IMAGE_MAX_DIM_PX / natW, EXCEL_IMAGE_MAX_DIM_PX / natH, 1);
    const targetW = Math.max(16, Math.round(natW * scale));
    const targetH = Math.max(16, Math.round(natH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    // White background so transparent PNGs stay clean in JPEG output
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const jpegDataUrl = canvas.toDataURL('image/jpeg', 0.82);
    const commaIdx = jpegDataUrl.indexOf(',');
    if (commaIdx === -1) return null;

    const thumbDims = fitThumbnailDimensions(natW, natH);
    return {
      base64: jpegDataUrl.slice(commaIdx + 1),
      extension: 'jpeg',
      width: thumbDims.width,
      height: thumbDims.height
    };
  } catch {
    return null;
  } finally {
    if (objectUrl) {
      try {
        URL.revokeObjectURL(objectUrl);
      } catch {
        // ignore
      }
    }
  }
}

/**
 * טוען תמונה לייצוא אקסל:
 * - data:image/* -> דחיסה ישירה ב-canvas
 * - תמונת ענן עם fileId -> שליפה מקאש IndexedDB או GET_MEDIA (עוקף CORS בצורה בטוחה!)
 * - fallback -> fetch ישיר במידת האפשר; בכישלון מחזיר null בלי להפיל את הייצוא
 */
export async function loadAndCompressImageForExcel(
  target: ExportMediaTarget
): Promise<PreparedExcelImage | null> {
  try {
    if (target.safeUrl.startsWith('data:image/')) {
      return await compressImageSourceForExcel(target.safeUrl);
    }

    if (target.driveFileId) {
      const cloudRes = await fetchMediaBlobFromCloud(target.driveFileId);
      if (cloudRes.ok && cloudRes.blob && cloudRes.blob.size > 0) {
        const compressed = await compressImageSourceForExcel(cloudRes.blob);
        if (compressed) return compressed;
      }
    }

    // Best-effort direct CORS fetch fallback
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId = controller ? setTimeout(() => controller.abort(), 6000) : null;
    try {
      const res = await fetch(target.safeUrl, {
        mode: 'cors',
        credentials: 'omit',
        ...(controller ? { signal: controller.signal } : {})
      });
      if (res.ok) {
        const blob = await res.blob();
        if (blob && blob.size > 0) {
          return await compressImageSourceForExcel(blob);
        }
      }
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
    }
  } catch {
    // Graceful failure per image — never abort the Excel export
  }
  return null;
}

const STATUS_EXCEL_STYLES: Record<StdStatus, { fill: string; font: string }> = {
  'פתוח': { fill: 'FFFEE2E2', font: 'FFB91C1C' },
  'בטיפול': { fill: 'FFFEF3C7', font: 'FF92400E' },
  'חסום לבדיקה': { fill: 'FFEDE9FE', font: 'FF5B21B6' },
  'ניתן לבדוק שוב': { fill: 'FFDBEAFE', font: 'FF1D4ED8' },
  'נבדק תקין': { fill: 'FFDCFCE7', font: 'FF166534' }
};

const SEVERITY_EXCEL_STYLES: Record<StdSeverity, { fill: string; font: string }> = {
  'קריטית': { fill: 'FFFFE4E6', font: 'FF9F1239' },
  'גבוהה': { fill: 'FFFEE2E2', font: 'FFB91C1C' },
  'בינונית': { fill: 'FFFEF3C7', font: 'FF92400E' },
  'נמוכה': { fill: 'FFDCFCE7', font: 'FF166534' }
};

async function loadExcelJsModule(): Promise<typeof import('exceljs')> {
  const mod = (await import('exceljs')) as any;
  const resolved = mod?.Workbook
    ? mod
    : mod?.default?.Workbook
    ? mod.default
    : (globalThis as any)?.ExcelJS;
  if (!resolved?.Workbook) {
    throw new Error('לא ניתן לטעון את מנוע ייצוא ה-Excel');
  }
  return resolved;
}

/**
 * בונה קובץ Excel אמיתי (.xlsx) מעוצב ב-RTL עם כותרת מקובעת, צבעי סטטוס/דחיפות,
 * הגנת Formula Injection והטמעת צילומי מסך אמיתיים בתוך התאים (lazy-load של exceljs!).
 */
export async function buildExcelWorkbookBuffer(
  issues: readonly StdIssue[],
  options: ExcelExportOptions
): Promise<{
  buffer: ArrayBuffer;
  embeddedImagesCount: number;
  failedImagesCount: number;
}> {
  const includeImages = options.includeImages ?? true;
  const includeSystem = options.includeSystemColumn ?? false;
  const imageLoader = options.imageLoader || loadAndCompressImageForExcel;

  // Classify media up front to compute exact image count for live progress bar
  const classifiedPerIssue = issues.map((issue) => classifyIssueMediaForExport(issue.screenshots));
  const totalImages = includeImages
    ? classifiedPerIssue.reduce((sum, m) => sum + m.embeddedTargets.length, 0)
    : 0;

  options.onProgress?.({
    phase: 'preparing',
    currentImage: 0,
    totalImages,
    percent: 5,
    message: totalImages > 0 ? `מכין אקסל (${totalImages} תמונות להטמעה)...` : 'מכין גיליון Excel...'
  });

  // Lazy-load exceljs ONLY at export time so main app bundle stays light
  const ExcelJS = await loadExcelJsModule();

  // Pre-fetch & compress images with live progress feedback
  const loadedImagesPerIssue: Array<Array<PreparedExcelImage | null>> = issues.map(() => []);
  let processedImages = 0;
  let embeddedImagesCount = 0;
  let failedImagesCount = 0;

  if (includeImages && totalImages > 0) {
    for (let i = 0; i < issues.length; i++) {
      const targets = classifiedPerIssue[i].embeddedTargets;
      if (targets.length === 0) continue;

      for (const target of targets) {
        processedImages += 1;
        const pct = Math.min(86, Math.max(8, Math.round(8 + (processedImages / totalImages) * 78)));
        options.onProgress?.({
          phase: 'images',
          currentImage: processedImages,
          totalImages,
          percent: pct,
          message: `מכין אקסל... תמונה ${processedImages} מתוך ${totalImages}`
        });

        const prepared = await imageLoader(target);
        loadedImagesPerIssue[i].push(prepared);
        if (prepared) embeddedImagesCount += 1;
        else failedImagesCount += 1;
      }
    }
  }

  options.onProgress?.({
    phase: 'building',
    currentImage: totalImages,
    totalImages,
    percent: 92,
    message: 'בונה ומעצב את קובץ ה-Excel...'
  });

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'צב מן QA';
  workbook.created = new Date();
  workbook.modified = new Date();

  const sheet = workbook.addWorksheet(sanitizeExcelSheetName(options.systemLabel), {
    views: [{ rightToLeft: true, state: 'frozen', ySplit: 1 }],
    properties: { defaultRowHeight: 24 }
  });

  const columns: Array<{ header: string; key: string; width: number }> = [
    { header: 'מזהה תסריט', key: 'testCaseId', width: 13 },
    ...(includeSystem ? [{ header: 'מערכת', key: 'system', width: 18 }] : []),
    { header: 'נושא התקלה', key: 'subject', width: 34 },
    { header: 'מהות השגיאה', key: 'description', width: 46 },
    { header: 'דחיפות', key: 'severity', width: 13 },
    { header: 'סטטוס', key: 'status', width: 17 },
    { header: 'פלטפורמה', key: 'platform', width: 13 },
    { header: 'מדווח', key: 'createdBy', width: 20 },
    { header: 'עדכון אחרון', key: 'updatedAt', width: 18 },
    { header: 'מספר הערות', key: 'commentsCount', width: 12 },
    { header: 'הערה אחרונה', key: 'lastComment', width: 36 },
    { header: 'צילומי מסך', key: 'screenshots', width: includeImages ? 44 : 22 }
  ];

  sheet.columns = columns;

  // Enable AutoFilter across the header row
  const lastColLetter = sheet.getColumn(columns.length).letter;
  sheet.autoFilter = `A1:${lastColLetter}1`;

  // Style frozen header row
  const headerRow = sheet.getRow(1);
  headerRow.height = 28;
  headerRow.eachCell((cell) => {
    cell.font = { name: 'Arial', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF1E3A8A' }
    };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF1E3A8A' } },
      bottom: { style: 'medium', color: { argb: 'FF0F172A' } },
      left: { style: 'thin', color: { argb: 'FF3B82F6' } },
      right: { style: 'thin', color: { argb: 'FF3B82F6' } }
    };
  });

  const screenshotsColZeroBased = columns.length - 1;

  for (let i = 0; i < issues.length; i++) {
    const issue = issues[i];
    const media = classifiedPerIssue[i];
    const loadedImgs = loadedImagesPerIssue[i].filter(
      (img): img is PreparedExcelImage => Boolean(img)
    );
    const failedForRow = loadedImagesPerIssue[i].length - loadedImgs.length;

    const comments = Array.isArray(issue.comments) ? issue.comments : [];
    const lastCommentRaw =
      comments.length > 0
        ? `${comments[comments.length - 1].author}: ${comments[comments.length - 1].text}`
        : '';

    // Build clean Hebrew caption for the screenshots cell
    const mediaNotes: string[] = [];
    if (!includeImages && media.embeddableImages.length > 0) {
      mediaNotes.push(
        media.embeddableImages.length === 1
          ? 'תמונה מצורפת'
          : `${media.embeddableImages.length} תמונות מצורפות`
      );
    }
    if (includeImages && failedForRow > 0) {
      mediaNotes.push(
        failedForRow === 1 ? 'תמונה מצורפת (לא נטענה)' : `${failedForRow} תמונות לא נטענו`
      );
    }
    if (includeImages && media.extraImageCount > 0) {
      mediaNotes.push(`+${media.extraImageCount} נוספות`);
    }
    if (media.videoCount === 1) {
      mediaNotes.push('סרטון מצורף');
    } else if (media.videoCount > 1) {
      mediaNotes.push(`${media.videoCount} סרטונים מצורפים`);
    }
    const screenshotsCellText = mediaNotes.join(' • ');

    const rowNumber = i + 2; // 1-based (row 1 is header)
    const rowData: Record<string, string | number> = {
      testCaseId: sanitizeSpreadsheetFormulaValue(`#${issue.testCaseId}`),
      ...(includeSystem ? { system: sanitizeSpreadsheetFormulaValue(issue.system) } : {}),
      subject: sanitizeSpreadsheetFormulaValue(issue.subject),
      description: sanitizeSpreadsheetFormulaValue(issue.description),
      severity: sanitizeSpreadsheetFormulaValue(issue.severity || 'בינונית'),
      status: sanitizeSpreadsheetFormulaValue(issue.status),
      platform: sanitizeSpreadsheetFormulaValue(issue.platform),
      createdBy: sanitizeSpreadsheetFormulaValue(issue.createdBy),
      updatedAt: formatHebrewExportDateTime(issue.updatedAt || issue.createdAt),
      commentsCount: comments.length,
      lastComment: sanitizeSpreadsheetFormulaValue(lastCommentRaw),
      screenshots: sanitizeSpreadsheetFormulaValue(screenshotsCellText)
    };

    const row = sheet.addRow(rowData);
    const isEvenRow = i % 2 === 1;
    const baseFillArgb = isEvenRow ? 'FFF8FAFC' : 'FFFFFFFF';

    row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      const colKey = columns[colNumber - 1]?.key;
      const isCentered =
        colKey === 'testCaseId' ||
        colKey === 'severity' ||
        colKey === 'status' ||
        colKey === 'platform' ||
        colKey === 'updatedAt' ||
        colKey === 'commentsCount';

      cell.font = {
        name: 'Arial',
        size: 10,
        bold: colKey === 'testCaseId' || colKey === 'subject',
        color: { argb: 'FF0F172A' }
      };
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: baseFillArgb }
      };
      cell.alignment = {
        horizontal: isCentered ? 'center' : 'right',
        vertical: colKey === 'screenshots' && loadedImgs.length > 0 ? 'bottom' : 'middle',
        wrapText: true
      };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } }
      };

      if (colKey === 'status') {
        const stStyle = STATUS_EXCEL_STYLES[issue.status];
        if (stStyle) {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: stStyle.fill } };
          cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: stStyle.font } };
        }
      } else if (colKey === 'severity') {
        const sev = (issue.severity || 'בינונית') as StdSeverity;
        const sevStyle = SEVERITY_EXCEL_STYLES[sev];
        if (sevStyle) {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: sevStyle.fill } };
          cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: sevStyle.font } };
        }
      } else if (colKey === 'screenshots' && screenshotsCellText) {
        cell.font = { name: 'Arial', size: 9, italic: true, color: { argb: 'FF475569' } };
      }
    });

    // Estimate text height so multiline descriptions never get clipped
    const descLines = Math.max(
      1,
      Math.ceil((issue.description || '').length / 42),
      (issue.description || '').split('\n').length
    );
    const subjLines = Math.max(1, Math.ceil((issue.subject || '').length / 30));
    const textHeightPt = Math.min(140, Math.max(24, Math.max(descLines, subjLines) * 15 + 10));

    if (loadedImgs.length > 0) {
      const rowZeroBased = rowNumber - 1;
      const maxImgHeightPx = Math.max(...loadedImgs.map((img) => img.height));
      const captionExtraPt = screenshotsCellText ? 18 : 6;
      // 1 point ≈ 1.333px -> leave generous top/bottom margin so images sit neatly inside the cell
      const imageRowHeightPt = Math.ceil(maxImgHeightPx * 0.78) + 14 + captionExtraPt;
      row.height = Math.max(textHeightPt, imageRowHeightPt);

      loadedImgs.forEach((img, imgIdx) => {
        const imageId = workbook.addImage({
          base64: img.base64,
          extension: img.extension
        });
        const colOffset = loadedImgs.length === 1 ? 0.06 : imgIdx === 0 ? 0.04 : 0.52;
        sheet.addImage(imageId, {
          tl: {
            col: screenshotsColZeroBased + colOffset,
            row: rowZeroBased + 0.08
          },
          ext: {
            width: img.width,
            height: img.height
          },
          editAs: 'oneCell'
        });
      });
    } else {
      row.height = textHeightPt;
    }
  }

  const rawBuffer = await workbook.xlsx.writeBuffer();
  const arrayBuffer =
    rawBuffer instanceof ArrayBuffer
      ? rawBuffer
      : (rawBuffer as Uint8Array).buffer.slice(
          (rawBuffer as Uint8Array).byteOffset,
          (rawBuffer as Uint8Array).byteOffset + (rawBuffer as Uint8Array).byteLength
        );

  options.onProgress?.({
    phase: 'done',
    currentImage: totalImages,
    totalImages,
    percent: 100,
    message: 'קובץ ה-Excel מוכן להורדה!'
  });

  return {
    buffer: arrayBuffer as ArrayBuffer,
    embeddedImagesCount,
    failedImagesCount
  };
}

/**
 * מייצא תקלות לקובץ Excel אמיתי (.xlsx) ומפעיל הורדה מיידית בדפדפן.
 */
export async function exportIssuesToExcel(
  issues: readonly StdIssue[],
  options: ExcelExportOptions
): Promise<{
  fileName: string;
  exportedCount: number;
  embeddedImagesCount: number;
  failedImagesCount: number;
}> {
  const { buffer, embeddedImagesCount, failedImagesCount } = await buildExcelWorkbookBuffer(
    issues,
    options
  );
  const fileName = buildExportFileName(options.systemLabel, 'xlsx');
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  });
  triggerBrowserBlobDownload(blob, fileName);
  return {
    fileName,
    exportedCount: issues.length,
    embeddedImagesCount,
    failedImagesCount
  };
}
