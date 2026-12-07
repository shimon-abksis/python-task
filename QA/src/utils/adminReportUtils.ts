import type { StdIssue, StdPlatform, StdSeverity, StdStatus } from '../types/std';
import { getMediaInfo } from './mediaUtils.ts';

export type ReportTimeRange = 'ALL' | '7D' | '30D';
export type ReleaseReadinessStatus = 'ready' | 'monitoring' | 'blocked';

export const TV_SYSTEMS_PER_SLIDE = 6;
export const TV_AUTOPLAY_INTERVAL_MS = 12_000;
export const TV_CONTROLS_IDLE_HIDE_MS = 3_000;
export const RELEASE_READY_MIN_PASSED_PCT = 85;

export const REPORT_TIME_RANGE_OPTIONS: { id: ReportTimeRange; label: string; shortLabel: string }[] = [
  { id: 'ALL', label: 'הכל', shortLabel: 'כל הזמנים' },
  { id: '7D', label: '7 ימים אחרונים', shortLabel: '7 ימים אחרונים' },
  { id: '30D', label: '30 יום', shortLabel: '30 הימים האחרונים' }
];

const SEVERITY_ORDER: StdSeverity[] = ['קריטית', 'גבוהה', 'בינונית', 'נמוכה'];
const PLATFORM_ORDER: StdPlatform[] = ['מחשב', 'IOS', 'אנדרואיד'];
const STATUS_PRIORITY: Record<StdStatus, number> = {
  פתוח: 0,
  בטיפול: 1,
  'ניתן לבדוק שוב': 2,
  'נבדק תקין': 3,
  'חסום לבדיקה': 4
};

/** תקלה פתוחה למפתח = לא 'נבדק תקין' ולא 'חסום לבדיקה' (תסריט חסום אינו באג פתוח). */
function isOpenDevStatus(status: StdStatus | string | undefined | null): boolean {
  return status !== 'נבדק תקין' && status !== 'חסום לבדיקה';
}

export interface ReleaseReadinessInfo {
  status: ReleaseReadinessStatus;
  label: string;
  shortLabel: string;
  reason: string;
  openCriticalCount: number;
  openHighCount: number;
  passedPct: number;
}

export interface SeverityStat {
  severity: StdSeverity;
  total: number;
  openCount: number;
  passedCount: number;
  pct: number;
}

export interface PlatformStat {
  platform: StdPlatform;
  count: number;
  pct: number;
}

export interface SystemReportStat {
  system: string;
  total: number;
  open: number;
  inProgress: number;
  readyToRetest: number;
  passed: number;
  blocked: number;
  openPct: number;
  inProgressPct: number;
  readyToRetestPct: number;
  passedPct: number;
  blockedPct: number;
  openCriticalCount: number;
  openHighCount: number;
  readiness: ReleaseReadinessStatus;
}

export interface ReportMediaSample {
  issueId: string;
  testCaseId: string;
  system: string;
  subject: string;
  status: StdStatus;
  severity: StdSeverity;
  platform: StdPlatform;
  mediaUrl: string;
  isVideo: boolean;
  allMedia: string[];
}

export interface ReportStatusStats {
  total: number;
  open: number;
  inProgress: number;
  readyToRetest: number;
  passed: number;
  openPct: number;
  inProgressPct: number;
  readyToRetestPct: number;
  passedPct: number;
  blocked: number;
  blockedPct: number;
  handlingOrRetest: number;
  handlingOrRetestPct: number;
}

export type TvSlide =
  | {
      id: 'overview';
      kind: 'overview';
      title: string;
    }
  | {
      id: string;
      kind: 'systems';
      title: string;
      pageIndex: number;
      totalPages: number;
      systems: SystemReportStat[];
    }
  | {
      id: 'focus';
      kind: 'focus';
      title: string;
    }
  | {
      id: 'media';
      kind: 'media';
      title: string;
    };

export interface ExecutiveReportData {
  timeFilteredIssues: StdIssue[];
  scopedIssues: StdIssue[];
  stats: ReportStatusStats;
  readiness: ReleaseReadinessInfo;
  severityStats: SeverityStat[];
  platformStats: PlatformStat[];
  perSystemStats: SystemReportStat[];
  openHighPriorityIssues: StdIssue[];
  mediaSamples: ReportMediaSample[];
  dateRangeLabel: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;

export function getTimeRangeLabel(range: ReportTimeRange): string {
  return REPORT_TIME_RANGE_OPTIONS.find((opt) => opt.id === range)?.shortLabel || 'כל הזמנים';
}

/**
 * מסנן תקלות לפי טווח זמן מהיר ('ALL' | '7D' | '30D') על בסיס תאריך העדכון או היצירה האחרון.
 */
export function filterIssuesByTimeRange(
  issues: StdIssue[],
  timeRange: ReportTimeRange,
  now: number = Date.now()
): StdIssue[] {
  if (!Array.isArray(issues) || issues.length === 0) return [];
  if (timeRange === 'ALL') return issues;

  const days = timeRange === '7D' ? 7 : 30;
  const cutoff = now - days * DAY_MS;

  return issues.filter((issue) => {
    const activityTs = Math.max(Number(issue.updatedAt) || 0, Number(issue.createdAt) || 0);
    return activityTs >= cutoff;
  });
}

/**
 * מחשב סטטוס "מוכנות לשחרור":
 * - חסום (אדום): קיימת לפחות תקלה קריטית פתוחה אחת (שאינה 'נבדק תקין')
 * - מוכן לשחרור (ירוק): אין תקלות קריטיות פתוחות ו-85%+ מהתסריטים תקינים (עם לפחות תסריט אחד)
 * - במעקב (צהוב): שאר המקרים (אין קריטיות, אך מתחת ל-85% תקין או ללא נתונים)
 */
export function computeReleaseReadiness(
  scopedIssues: StdIssue[],
  passedPct: number
): ReleaseReadinessInfo {
  const total = scopedIssues.length;
  const openCriticalCount = scopedIssues.filter(
    (i) => (i.severity || 'בינונית') === 'קריטית' && isOpenDevStatus(i.status)
  ).length;
  const openHighCount = scopedIssues.filter(
    (i) => (i.severity || 'בינונית') === 'גבוהה' && isOpenDevStatus(i.status)
  ).length;

  if (openCriticalCount > 0) {
    return {
      status: 'blocked',
      label: 'חסום לשחרור',
      shortLabel: 'חסום',
      reason:
        openCriticalCount === 1
          ? 'קיימת תקלה קריטית פתוחה אחת החוסמת שחרור'
          : `קיימות ${openCriticalCount} תקלות קריטיות פתוחות החוסמות שחרור`,
      openCriticalCount,
      openHighCount,
      passedPct
    };
  }

  if (total > 0 && passedPct >= RELEASE_READY_MIN_PASSED_PCT) {
    return {
      status: 'ready',
      label: 'מוכן לשחרור',
      shortLabel: 'מוכן לשחרור',
      reason: `ללא תקלות קריטיות פתוחות • ${passedPct}% מהבדיקות הושלמו תקין`,
      openCriticalCount: 0,
      openHighCount,
      passedPct
    };
  }

  return {
    status: 'monitoring',
    label: 'במעקב',
    shortLabel: 'במעקב',
    reason:
      total === 0
        ? 'אין בדיקות מתועדות בטווח הזמן שנבחר'
        : `ללא קריטיות פתוחות • ${passedPct}% תקין (יעד שחרור: ${RELEASE_READY_MIN_PASSED_PCT}%+)`,
    openCriticalCount: 0,
    openHighCount,
    passedPct
  };
}

export function formatReportDateRange(scopedIssues: StdIssue[], now: number = Date.now()): string {
  const fmt = (ts: number) =>
    new Intl.DateTimeFormat('he-IL', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    }).format(new Date(ts));

  if (scopedIssues.length === 0) {
    return fmt(now);
  }
  const minDate = scopedIssues.reduce((min, i) => {
    const ts = i.createdAt || now;
    return ts < min ? ts : min;
  }, scopedIssues[0].createdAt || now);

  const maxDate = scopedIssues.reduce((max, i) => {
    const ts = i.updatedAt || i.createdAt || now;
    return ts > max ? ts : max;
  }, scopedIssues[0].updatedAt || scopedIssues[0].createdAt || now);

  return `${fmt(minDate)} - ${fmt(maxDate)}`;
}

/**
 * מרכז את כלל חישובי דוח המנהלים (סטטוסים, דחיפויות, פלטפורמות, השוואת מערכות, מוכנות לשחרור ומדיה).
 */
export function computeExecutiveReportData(params: {
  systems: string[];
  issues: StdIssue[];
  selectedScope: string;
  timeRange: ReportTimeRange;
  now?: number;
}): ExecutiveReportData {
  const { systems, issues, selectedScope, timeRange, now = Date.now() } = params;
  const timeFilteredIssues = filterIssuesByTimeRange(issues, timeRange, now);
  const scopedIssues =
    selectedScope === 'ALL'
      ? timeFilteredIssues
      : timeFilteredIssues.filter((i) => i.system === selectedScope);

  const total = scopedIssues.length;
  const open = scopedIssues.filter((i) => i.status === 'פתוח').length;
  const inProgress = scopedIssues.filter((i) => i.status === 'בטיפול').length;
  const readyToRetest = scopedIssues.filter((i) => i.status === 'ניתן לבדוק שוב').length;
  const passed = scopedIssues.filter((i) => i.status === 'נבדק תקין').length;
  const blocked = scopedIssues.filter((i) => i.status === 'חסום לבדיקה').length;
  const pct = (val: number, base = total) => (base > 0 ? Math.round((val / base) * 100) : 0);

  const stats: ReportStatusStats = {
    total,
    open,
    inProgress,
    readyToRetest,
    passed,
    openPct: pct(open),
    inProgressPct: pct(inProgress),
    readyToRetestPct: pct(readyToRetest),
    passedPct: pct(passed),
    blocked,
    blockedPct: pct(blocked),
    handlingOrRetest: inProgress + readyToRetest,
    handlingOrRetestPct: pct(inProgress + readyToRetest)
  };

  const readiness = computeReleaseReadiness(scopedIssues, stats.passedPct);

  const severityStats: SeverityStat[] = SEVERITY_ORDER.map((sev) => {
    const matching = scopedIssues.filter((i) => (i.severity || 'בינונית') === sev);
    const openCount = matching.filter((i) => isOpenDevStatus(i.status)).length;
    const passedCount = matching.filter((i) => i.status === 'נבדק תקין').length;
    return {
      severity: sev,
      total: matching.length,
      openCount,
      passedCount,
      pct: pct(matching.length)
    };
  });

  const platformStats: PlatformStat[] = PLATFORM_ORDER.map((platform) => {
    const count = scopedIssues.filter((i) => i.platform === platform).length;
    return {
      platform,
      count,
      pct: pct(count)
    };
  });

  const perSystemStats: SystemReportStat[] = systems.map((sys) => {
    const sysIssues = timeFilteredIssues.filter((i) => i.system === sys);
    const sysTotal = sysIssues.length;
    const sysOpen = sysIssues.filter((i) => i.status === 'פתוח').length;
    const sysInProgress = sysIssues.filter((i) => i.status === 'בטיפול').length;
    const sysReady = sysIssues.filter((i) => i.status === 'ניתן לבדוק שוב').length;
    const sysPassed = sysIssues.filter((i) => i.status === 'נבדק תקין').length;
    const sysBlocked = sysIssues.filter((i) => i.status === 'חסום לבדיקה').length;
    const sysPassedPct = pct(sysPassed, sysTotal);
    const sysReadiness = computeReleaseReadiness(sysIssues, sysPassedPct);

    return {
      system: sys,
      total: sysTotal,
      open: sysOpen,
      inProgress: sysInProgress,
      readyToRetest: sysReady,
      passed: sysPassed,
      blocked: sysBlocked,
      openPct: pct(sysOpen, sysTotal),
      inProgressPct: pct(sysInProgress, sysTotal),
      readyToRetestPct: pct(sysReady, sysTotal),
      passedPct: sysPassedPct,
      blockedPct: pct(sysBlocked, sysTotal),
      openCriticalCount: sysReadiness.openCriticalCount,
      openHighCount: sysReadiness.openHighCount,
      readiness: sysReadiness.status
    };
  });

  const openHighPriorityIssues = scopedIssues
    .filter((i) => {
      const sev = i.severity || 'בינונית';
      return isOpenDevStatus(i.status) && (sev === 'קריטית' || sev === 'גבוהה');
    })
    .sort((a, b) => {
      const sevA = (a.severity || 'בינונית') === 'קריטית' ? 0 : 1;
      const sevB = (b.severity || 'בינונית') === 'קריטית' ? 0 : 1;
      if (sevA !== sevB) return sevA - sevB;
      const stA = STATUS_PRIORITY[a.status] ?? 9;
      const stB = STATUS_PRIORITY[b.status] ?? 9;
      if (stA !== stB) return stA - stB;
      return (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0);
    });

  // Extract visual samples (valid images/videos), prioritizing open high-priority items first
  const mediaCandidates = [...scopedIssues].sort((a, b) => {
    const openA = isOpenDevStatus(a.status) ? 0 : 1;
    const openB = isOpenDevStatus(b.status) ? 0 : 1;
    if (openA !== openB) return openA - openB;
    const sevRank = (s?: StdSeverity) =>
      s === 'קריטית' ? 0 : s === 'גבוהה' ? 1 : s === 'בינונית' ? 2 : 3;
    const diffSev = sevRank(a.severity) - sevRank(b.severity);
    if (diffSev !== 0) return diffSev;
    return (b.updatedAt || 0) - (a.updatedAt || 0);
  });

  const mediaSamples: ReportMediaSample[] = [];
  for (const iss of mediaCandidates) {
    const validMedia = (iss.screenshots || []).filter((raw) => Boolean(getMediaInfo(raw)));
    if (validMedia.length === 0) continue;
    const firstInfo = getMediaInfo(validMedia[0]);
    if (!firstInfo) continue;
    mediaSamples.push({
      issueId: iss.id,
      testCaseId: iss.testCaseId,
      system: iss.system,
      subject: iss.subject,
      status: iss.status,
      severity: iss.severity || 'בינונית',
      platform: iss.platform,
      mediaUrl: validMedia[0],
      isVideo: firstInfo.isVideo,
      allMedia: validMedia
    });
    if (mediaSamples.length >= 8) break;
  }

  return {
    timeFilteredIssues,
    scopedIssues,
    stats,
    readiness,
    severityStats,
    platformStats,
    perSystemStats,
    openHighPriorityIssues,
    mediaSamples,
    dateRangeLabel: formatReportDateRange(scopedIssues, now)
  };
}

/**
 * בונה את רצף השקופיות למצב מצגת לטלוויזיה (16:9 ללא גלילה):
 * 1. תמונת-על הנהלתית (תמיד)
 * 2. השוואת מערכות — רק כשנבחר 'ALL', עם חלוקה אוטומטית עד 6 מערכות בשקופית
 * 3. מוקד תשומת לב — קריטיות/גבוהות פתוחות + דחיפויות ופלטפורמות (תמיד)
 * 4. ממצאים ויזואליים — רק אם קיימים צילומי מסך או סרטונים
 */
export function buildTvSlideDeck(params: {
  selectedScope: string;
  perSystemStats: SystemReportStat[];
  hasMedia: boolean;
  systemsPerSlide?: number;
}): TvSlide[] {
  const {
    selectedScope,
    perSystemStats,
    hasMedia,
    systemsPerSlide = TV_SYSTEMS_PER_SLIDE
  } = params;

  const slides: TvSlide[] = [
    {
      id: 'overview',
      kind: 'overview',
      title: 'תמונת-על הנהלתית'
    }
  ];

  if (selectedScope === 'ALL' && perSystemStats.length > 0) {
    const chunkSize = Math.max(1, Math.floor(systemsPerSlide));
    const totalPages = Math.ceil(perSystemStats.length / chunkSize);
    for (let p = 0; p < totalPages; p++) {
      const slice = perSystemStats.slice(p * chunkSize, (p + 1) * chunkSize);
      slides.push({
        id: `systems-${p + 1}`,
        kind: 'systems',
        title:
          totalPages > 1
            ? `השוואת התקדמות מערכות (${p + 1}/${totalPages})`
            : 'השוואת התקדמות מערכות',
        pageIndex: p,
        totalPages,
        systems: slice
      });
    }
  }

  slides.push({
    id: 'focus',
    kind: 'focus',
    title: 'מוקד תשומת לב ודחיפויות'
  });

  if (hasMedia) {
    slides.push({
      id: 'media',
      kind: 'media',
      title: 'ממצאים ויזואליים בולטים'
    });
  }

  return slides;
}

/**
 * בונה תקציר טקסטואלי להעתקה (וואטסאפ / מייל) הכולל מוכנות לשחרור, סטטוסים ודחיפויות.
 */
export function buildExecutiveSummaryText(params: {
  selectedScope: string;
  timeRange: ReportTimeRange;
  data: ExecutiveReportData;
}): string {
  const { selectedScope, timeRange, data } = params;
  const { stats, readiness, severityStats, perSystemStats, dateRangeLabel } = data;

  const title =
    selectedScope === 'ALL'
      ? '📊 דוח התקדמות בדיקות QA - צב מן (כלל המערכות)'
      : `📊 דוח התקדמות בדיקות QA - מערכת ${selectedScope}`;

  const readinessEmoji =
    readiness.status === 'ready' ? '🟢' : readiness.status === 'blocked' ? '🔴' : '🟡';

  const lines = [
    title,
    `📅 תקופת בדיקות: ${dateRangeLabel} (${getTimeRangeLabel(timeRange)})`,
    `${readinessEmoji} מוכנות לשחרור: ${readiness.label} — ${readiness.reason}`,
    `────────────────────`,
    `סה"כ תסריטים / דיווחים: ${stats.total}`,
    `🟢 נבדק תקין: ${stats.passed} (${stats.passedPct}%)`,
    `🔵 ניתן לבדוק שוב: ${stats.readyToRetest} (${stats.readyToRetestPct}%)`,
    `🟣 חסום לבדיקה: ${stats.blocked} (${stats.blockedPct}%)`,
    `🟡 בטיפול פיתוח: ${stats.inProgress} (${stats.inProgressPct}%)`,
    `🔴 תקלות פתוחות: ${stats.open} (${stats.openPct}%)`,
    `────────────────────`,
    `פילוח לפי דחיפות:`
  ];

  const sevIcons: Record<StdSeverity, string> = {
    קריטית: '🔥',
    גבוהה: '🟠',
    בינונית: '🟡',
    נמוכה: '🟢'
  };
  for (const s of severityStats) {
    lines.push(
      `${sevIcons[s.severity]} ${s.severity}: ${s.total} (${s.pct}%${s.openCount > 0 ? ` • ${s.openCount} פתוחות` : ''})`
    );
  }

  if (selectedScope === 'ALL' && perSystemStats.length > 0) {
    lines.push(`────────────────────`, 'פילוח לפי מערכות:');
    perSystemStats.forEach((s) => {
      const critNote = s.openCriticalCount > 0 ? ` | 🔥 קריטיות פתוחות: ${s.openCriticalCount}` : '';
      lines.push(
        `• ${s.system}: סה"כ ${s.total} | תקין: ${s.passed} (${s.passedPct}%) | לבדיקה חוזרת: ${s.readyToRetest} | בטיפול: ${s.inProgress} | חסום לבדיקה: ${s.blocked} | פתוח: ${s.open}${critNote}`
      );
    });
  }

  return lines.join('\n');
}
