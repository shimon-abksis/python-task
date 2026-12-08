import type { StdComment, StdIssue, TeamRole } from '../types/std';
import type { TeamMember } from './teamMembers';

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
 * בודק האם הודעת הערה שייכת למשתמש המחובר כעת
 * (תואם גם לשם נקי וגם לשם עם סיומת תפקיד כגון "דנה לוי רש״צ בודקי תוכנה").
 */
export function isCommentFromCurrentUser(
  commentAuthor: string,
  currentUserName: string
): boolean {
  const author = (commentAuthor || '').trim().toLowerCase();
  const self = (currentUserName || '').trim().toLowerCase();
  if (!author || !self) return false;
  return author === self || author.startsWith(`${self} `) || author.startsWith(`${self}(`);
}

/**
 * בודק האם לתקלה יש הערות חדשות שלא נקראו ע״י המשתמש הנוכחי.
 */
export function hasUnreadIssueComments(
  issue: Pick<StdIssue, 'id' | 'comments'>,
  readCounts: Record<string, number>,
  currentUserName: string
): boolean {
  const comments = Array.isArray(issue.comments) ? issue.comments : [];
  if (comments.length === 0) return false;
  const seenCount = readCounts[issue.id] ?? 0;
  if (comments.length <= seenCount) return false;
  const lastComment = comments[comments.length - 1];
  if (!lastComment) return false;
  return !isCommentFromCurrentUser(lastComment.author, currentUserName);
}

/**
 * מחזיר מפת מוני קריאה מעודכנת לאחר פתיחת הערות או שליחת הערה לתקלה.
 */
export function markIssueReadInMap(
  prev: Record<string, number>,
  issueId: string,
  count: number
): Record<string, number> {
  const safeCount = Math.max(0, count);
  if (prev[issueId] === safeCount) return prev;
  return { ...prev, [issueId]: safeCount };
}

/**
 * מפיק ראשי תיבות קצרים (עד 2 אותיות) לאווטאר קטן בבועת צ׳אט.
 */
export function getAuthorInitials(name: string): string {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'צמ';
  if (parts.length === 1) return parts[0].slice(0, 2);
  return `${parts[0][0] || ''}${parts[1][0] || ''}`;
}

/**
 * מפענח שם תצוגה נקי, ראשי תיבות, תפקיד ודגל ראש צוות עבור מחבר הערה או רשומת היסטוריה.
 */
export function resolveCommentAuthorMeta(
  rawAuthor: string,
  options?: {
    commentRole?: TeamRole;
    commentIsTeamLead?: boolean;
    teamMembers?: readonly TeamMember[];
  }
): {
  displayName: string;
  initials: string;
  role: TeamRole;
  isTeamLead: boolean;
} {
  const trimmed = (rawAuthor || '').trim();
  const fallbackRole: TeamRole = options?.commentRole || 'qa';
  const fallbackLead = fallbackRole !== 'admin' && Boolean(options?.commentIsTeamLead);

  if (!trimmed) {
    return {
      displayName: 'חבר צוות',
      initials: 'חצ',
      role: fallbackRole,
      isTeamLead: fallbackLead
    };
  }

  const lower = trimmed.toLowerCase();
  const members = [...(options?.teamMembers || [])].sort(
    (a, b) => (b.fullName?.trim().length || 0) - (a.fullName?.trim().length || 0)
  );

  for (const m of members) {
    const mName = (m.fullName || '').trim();
    if (!mName) continue;
    const mLower = mName.toLowerCase();
    if (lower === mLower || lower.startsWith(`${mLower} `) || lower.startsWith(`${mLower}(`)) {
      const role = m.role;
      return {
        displayName: mName,
        initials: getAuthorInitials(mName),
        role,
        isTeamLead: role !== 'admin' && Boolean(m.isTeamLead || options?.commentIsTeamLead)
      };
    }
  }

  for (const entry of KNOWN_ROLE_SUFFIXES) {
    if (trimmed.endsWith(` ${entry.suffix}`)) {
      const baseName = trimmed.slice(0, -(entry.suffix.length + 1)).trim();
      if (baseName) {
        const role = options?.commentRole || entry.role;
        const isTeamLead =
          role === 'admin' ? false : Boolean(options?.commentIsTeamLead ?? entry.isTeamLead);
        return {
          displayName: baseName,
          initials: getAuthorInitials(baseName),
          role,
          isTeamLead
        };
      }
    }
  }

  const inferredAdmin = fallbackRole === 'admin' || trimmed.includes('מנהל');
  const inferredDev = !inferredAdmin && (fallbackRole === 'dev' || trimmed.includes('מפתח'));
  const resolvedRole: TeamRole = inferredAdmin ? 'admin' : inferredDev ? 'dev' : 'qa';

  return {
    displayName: trimmed,
    initials: getAuthorInitials(trimmed),
    role: resolvedRole,
    isTeamLead: resolvedRole !== 'admin' && fallbackLead
  };
}

export interface IssueTimelineItem {
  id: string;
  actor: string;
  action: string;
  timestamp: number;
  isCreation?: boolean;
}

/**
 * מרכיב את ציר הזמן של תקלה בודדת (מהחדש לישן) בלי כפילות לרשומת פתיחת התקלה.
 */
export function buildIssueTimelineEntries(issue: StdIssue): IssueTimelineItem[] {
  const auditEntries = Array.isArray(issue.auditLog) ? issue.auditLog : [];
  const hasExplicitCreation = auditEntries.some((a) =>
    (a?.action || '').includes('פתח תקלה חדשה')
  );

  const items: IssueTimelineItem[] = auditEntries
    .filter((entry) => Boolean(entry && entry.action))
    .map((entry, idx) => ({
      id: entry.id || `aud-${idx}-${entry.timestamp}`,
      actor: entry.actor || issue.createdBy || 'חבר צוות',
      action: entry.action,
      timestamp: Number(entry.timestamp) || issue.updatedAt || issue.createdAt || 0,
      isCreation: entry.action.includes('פתח תקלה חדשה')
    }));

  if (!hasExplicitCreation && issue.createdAt) {
    items.push({
      id: `created-${issue.id}`,
      actor: issue.createdBy || 'חבר צוות',
      action: 'פתח תקלה במערכת',
      timestamp: Number(issue.createdAt) || 0,
      isCreation: true
    });
  }

  return items.sort((a, b) => b.timestamp - a.timestamp);
}

/**
 * מחלץ מחבר ותוכן מהערה לשימוש פנימי או בדיקות.
 */
export function getCommentPreviewText(comment: StdComment): string {
  const text = (comment.text || '').trim();
  if (text) return text;
  if (comment.screenshot) return 'צילום מסך מצורף';
  return '';
}
