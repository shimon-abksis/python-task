import type { StdIssue, StdStatus, TeamRole } from '../types/std';
import type { TeamMember } from './teamMembers';

export type ActivityKind = 'status' | 'edit' | 'comment';
export type ActivityCategory = 'all' | ActivityKind;

export interface SystemActivityItem {
  id: string;
  kind: ActivityKind;
  issueId: string;
  system: string;
  testCaseId: string;
  issueSubject: string;
  issueStatus: StdStatus;
  actor: string;
  actorRole?: TeamRole;
  actorIsTeamLead?: boolean;
  actionText: string;
  hasAttachment?: boolean;
  timestamp: number;
}

const KNOWN_ROLE_SUFFIXES: ReadonlyArray<{
  suffix: string;
  role: TeamRole;
  isTeamLead: boolean;
}> = [
  { suffix: 'רש״צ בודקי תוכנה', role: 'qa', isTeamLead: true },
  { suffix: 'רש"צ בודקי תוכנה', role: 'qa', isTeamLead: true },
  { suffix: 'רש״צ מפתחים', role: 'dev', isTeamLead: true },
  { suffix: 'רש"צ מפתחים', role: 'dev', isTeamLead: true },
  { suffix: 'מנהל מערכת', role: 'admin', isTeamLead: false },
  { suffix: 'צוות פיתוח', role: 'dev', isTeamLead: false },
  { suffix: 'צוות בדיקות', role: 'qa', isTeamLead: false },
  { suffix: 'בודק תוכנה', role: 'qa', isTeamLead: false },
  { suffix: 'מפתח', role: 'dev', isTeamLead: false }
];

/**
 * מסווג רשומת auditLog ל-"שינויי סטטוס" ('status') או "דחיפות ועריכות" ('edit').
 */
export function classifyAuditAction(actionText: string): 'status' | 'edit' {
  const normalized = (actionText || '').trim();
  if (!normalized) return 'edit';
  if (normalized.includes('פתח תקלה חדשה')) return 'edit';
  if (
    normalized.includes('שינה סטטוס') ||
    normalized.includes('והעביר סטטוס') ||
    normalized.includes('עודכן סטטוס') ||
    normalized.includes('הועבר לסטטוס') ||
    normalized.includes('סטטוס מ-')
  ) {
    return 'status';
  }
  return 'edit';
}

function resolveActorIdentity(
  rawActor: string,
  sortedMembers: readonly TeamMember[],
  fallbackRole?: TeamRole,
  fallbackIsTeamLead?: boolean
): { displayName: string; role?: TeamRole; isTeamLead?: boolean } {
  const trimmed = (rawActor || '').trim();
  if (!trimmed) {
    return {
      displayName: 'חבר צוות',
      role: fallbackRole,
      isTeamLead: fallbackRole === 'admin' ? false : fallbackIsTeamLead
    };
  }

  const lower = trimmed.toLowerCase();

  // 1. Try matching against known teamMembers (exact or prefix match for formattedUserDisplay like "דנה לוי צוות בדיקות")
  for (const m of sortedMembers) {
    const memberName = (m.fullName || '').trim();
    if (!memberName) continue;
    const memberLower = memberName.toLowerCase();
    if (lower === memberLower || lower.startsWith(`${memberLower} `) || lower.startsWith(`${memberLower}(`)) {
      const role = m.role;
      const isTeamLead = role !== 'admin' && Boolean(m.isTeamLead);
      return {
        displayName: memberName,
        role,
        isTeamLead
      };
    }
  }

  // 2. Fallback: strip known role suffix if embedded in formattedUserDisplay so UI stays crisp
  for (const entry of KNOWN_ROLE_SUFFIXES) {
    if (trimmed.endsWith(` ${entry.suffix}`)) {
      const baseName = trimmed.slice(0, -(entry.suffix.length + 1)).trim();
      if (baseName) {
        const resolvedRole = fallbackRole || entry.role;
        const resolvedLead =
          resolvedRole === 'admin' ? false : Boolean(fallbackIsTeamLead ?? entry.isTeamLead);
        return {
          displayName: baseName,
          role: resolvedRole,
          isTeamLead: resolvedLead
        };
      }
    }
  }

  return {
    displayName: trimmed,
    role: fallbackRole,
    isTeamLead: fallbackRole === 'admin' ? false : fallbackIsTeamLead
  };
}

/**
 * מאחד וממיין מהחדש לישן את כל רשומות ה-auditLog והתגובות (comments)
 * מתוך תקלות המערכת הפעילה בלבד — ללא חשיפת מידע ממערכות אחרות.
 */
export function buildSystemActivityFeed(
  systemIssues: readonly StdIssue[],
  teamMembers: readonly TeamMember[] = []
): SystemActivityItem[] {
  // Sort longest member names first so "דן כהן לוי" matches before "דן כהן"
  const sortedMembers = [...teamMembers].sort(
    (a, b) => (b.fullName?.trim().length || 0) - (a.fullName?.trim().length || 0)
  );

  const items: SystemActivityItem[] = [];

  for (const issue of systemIssues || []) {
    if (!issue || !issue.id) continue;
    const auditEntries = Array.isArray(issue.auditLog) ? issue.auditLog : [];

    if (auditEntries.length > 0) {
      for (const entry of auditEntries) {
        if (!entry || !entry.action) continue;
        const resolved = resolveActorIdentity(entry.actor, sortedMembers);
        items.push({
          id: `audit:${issue.id}:${entry.id || entry.timestamp}`,
          kind: classifyAuditAction(entry.action),
          issueId: issue.id,
          system: issue.system,
          testCaseId: issue.testCaseId,
          issueSubject: issue.subject,
          issueStatus: issue.status,
          actor: resolved.displayName,
          actorRole: resolved.role,
          actorIsTeamLead: resolved.isTeamLead,
          actionText: entry.action.trim(),
          timestamp: Number(entry.timestamp) || issue.updatedAt || issue.createdAt || 0
        });
      }
    } else if (issue.createdAt) {
      // Legacy fallback for older issues imported before auditLog tracking
      const resolved = resolveActorIdentity(issue.createdBy, sortedMembers);
      items.push({
        id: `created:${issue.id}`,
        kind: 'edit',
        issueId: issue.id,
        system: issue.system,
        testCaseId: issue.testCaseId,
        issueSubject: issue.subject,
        issueStatus: issue.status,
        actor: resolved.displayName,
        actorRole: resolved.role,
        actorIsTeamLead: resolved.isTeamLead,
        actionText: `תקלה נוצרה במערכת (סטטוס: "${issue.status}")`,
        timestamp: Number(issue.createdAt) || 0
      });
    }

    const comments = Array.isArray(issue.comments) ? issue.comments : [];
    for (const c of comments) {
      if (!c) continue;
      const text = (c.text || '').trim();
      const hasAttachment = Boolean(c.screenshot);
      if (!text && !hasAttachment) continue;
      const resolved = resolveActorIdentity(c.author, sortedMembers, c.role, c.isTeamLead);
      items.push({
        id: `comment:${issue.id}:${c.id || c.createdAt}`,
        kind: 'comment',
        issueId: issue.id,
        system: issue.system,
        testCaseId: issue.testCaseId,
        issueSubject: issue.subject,
        issueStatus: issue.status,
        actor: resolved.displayName,
        actorRole: resolved.role,
        actorIsTeamLead: resolved.isTeamLead,
        actionText: text || 'צירף קובץ מדיה בתגובה',
        hasAttachment,
        timestamp: Number(c.createdAt) || issue.updatedAt || 0
      });
    }
  }

  return items.sort((a, b) => b.timestamp - a.timestamp);
}

/**
 * מסנן את רשימת השינויים לפי קטגוריה (הכל / שינויי סטטוס / דחיפות ועריכות / הערות)
 * ולפי חיפוש חופשי (שם משתמש, #מזהה תקלה, נושא תקלה או תיאור השינוי).
 */
export function filterActivityFeed(
  items: readonly SystemActivityItem[],
  options: { category: ActivityCategory; query: string }
): SystemActivityItem[] {
  const { category, query } = options;
  const normalizedQuery = (query || '').trim().toLowerCase();
  const bareQuery = normalizedQuery.startsWith('#') ? normalizedQuery.slice(1) : normalizedQuery;

  return items.filter((item) => {
    if (category !== 'all' && item.kind !== category) {
      return false;
    }
    if (!normalizedQuery) return true;
    const idStr = `#${item.testCaseId}`.toLowerCase();
    return (
      item.actor.toLowerCase().includes(normalizedQuery) ||
      item.actionText.toLowerCase().includes(normalizedQuery) ||
      item.issueSubject.toLowerCase().includes(normalizedQuery) ||
      idStr.includes(normalizedQuery) ||
      (bareQuery.length > 0 && item.testCaseId.toLowerCase().includes(bareQuery))
    );
  });
}

export function countActivityByCategory(
  items: readonly SystemActivityItem[]
): Record<ActivityCategory, number> {
  const counts: Record<ActivityCategory, number> = {
    all: items.length,
    status: 0,
    edit: 0,
    comment: 0
  };
  for (const item of items) {
    counts[item.kind] += 1;
  }
  return counts;
}
