import type { StdIssue, TeamRole } from '../types/std';

export type TeamRoleSelectionKey = 'qa' | 'qa_lead' | 'dev' | 'dev_lead' | 'admin';
export type JoinApprovalRoleKey = 'qa' | 'qa_lead' | 'dev' | 'dev_lead';

export interface TeamRoleOption {
  key: TeamRoleSelectionKey;
  role: TeamRole;
  isTeamLead: boolean;
  label: string;
  shortLabel: string;
}

export const TEAM_ROLE_OPTIONS: readonly TeamRoleOption[] = [
  { key: 'qa', role: 'qa', isTeamLead: false, label: 'בודק תוכנה (QA)', shortLabel: 'בודק תוכנה' },
  { key: 'qa_lead', role: 'qa', isTeamLead: true, label: 'רש״צ בודקי תוכנה', shortLabel: 'רש״צ בודקי תוכנה' },
  { key: 'dev', role: 'dev', isTeamLead: false, label: 'מפתח (Dev)', shortLabel: 'מפתח' },
  { key: 'dev_lead', role: 'dev', isTeamLead: true, label: 'רש״צ מפתחים', shortLabel: 'רש״צ מפתחים' },
  { key: 'admin', role: 'admin', isTeamLead: false, label: 'מנהל מערכת', shortLabel: 'מנהל מערכת' }
];

export const JOIN_APPROVAL_ROLE_OPTIONS: readonly TeamRoleOption[] = TEAM_ROLE_OPTIONS.filter(
  (opt) => opt.key !== 'admin'
);

/**
 * ממיר (role, isTeamLead) למפתח בחירה מבין 5 אפשרויות בממשק,
 * תוך שמירה ש-role בבסיס הנתונים יישאר תמיד 'qa' | 'dev' | 'admin'.
 */
export function getTeamRoleKey(
  role: TeamRole | string | undefined,
  isTeamLead?: boolean
): TeamRoleSelectionKey {
  if (role === 'admin') return 'admin';
  if (role === 'dev') return isTeamLead ? 'dev_lead' : 'dev';
  return isTeamLead ? 'qa_lead' : 'qa';
}

/**
 * מפענח מפתח בחירה בממשק ל-role תקני לשרת ('qa' | 'dev' | 'admin') + דגל isTeamLead.
 */
export function parseTeamRoleKey(key: TeamRoleSelectionKey | string): {
  role: TeamRole;
  isTeamLead: boolean;
} {
  switch (key) {
    case 'admin':
      return { role: 'admin', isTeamLead: false };
    case 'qa_lead':
      return { role: 'qa', isTeamLead: true };
    case 'dev':
      return { role: 'dev', isTeamLead: false };
    case 'dev_lead':
      return { role: 'dev', isTeamLead: true };
    case 'qa':
    default:
      return { role: 'qa', isTeamLead: false };
  }
}

/**
 * מחזיר את תווית התפקיד האחידה והרשמית בכל רחבי המערכת.
 */
export function getRoleDisplayLabel(
  role: TeamRole | string | undefined,
  isTeamLead?: boolean,
  isSuperAdmin?: boolean
): string {
  if (isSuperAdmin || role === 'admin') return 'מנהל מערכת';
  if (role === 'dev') return isTeamLead ? 'רש״צ מפתחים' : 'מפתח';
  return isTeamLead ? 'רש״צ בודקי תוכנה' : 'בודק תוכנה';
}

export interface RoleBadgeStyle {
  badge: string;
  dot: string;
  text: string;
  avatarBg: string;
}

/**
 * מחזיר סגנון תג מובחן ומכובד (יום ולילה) לכל אחד מ-5 התפקידים כולל ראשי הצוותים.
 */
export function getRoleBadgeStyle(
  role: TeamRole | string | undefined,
  isTeamLead?: boolean
): RoleBadgeStyle {
  if (role === 'admin') {
    return {
      badge:
        'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800',
      dot: 'bg-amber-500 dark:bg-amber-400',
      text: 'text-amber-700 dark:text-amber-300',
      avatarBg: 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
    };
  }
  if (role === 'dev') {
    if (isTeamLead) {
      return {
        badge:
          'bg-teal-50 dark:bg-teal-950/65 text-teal-800 dark:text-teal-200 border-teal-300 dark:border-teal-700/80',
        dot: 'bg-teal-500 dark:bg-teal-400',
        text: 'text-teal-700 dark:text-teal-300',
        avatarBg: 'bg-teal-500/20 text-teal-700 dark:text-teal-300'
      };
    }
    return {
      badge:
        'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
      dot: 'bg-emerald-500 dark:bg-emerald-400',
      text: 'text-emerald-700 dark:text-emerald-300',
      avatarBg: 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
    };
  }
  if (isTeamLead) {
    return {
      badge:
        'bg-violet-50 dark:bg-violet-950/65 text-violet-800 dark:text-violet-200 border-violet-300 dark:border-violet-700/80',
      dot: 'bg-violet-500 dark:bg-violet-400',
      text: 'text-violet-700 dark:text-violet-300',
      avatarBg: 'bg-violet-500/20 text-violet-700 dark:text-violet-300'
    };
  }
  return {
    badge:
      'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-sky-300 border-blue-200 dark:border-blue-800',
    dot: 'bg-blue-500 dark:bg-sky-400',
    text: 'text-blue-700 dark:text-sky-300',
    avatarBg: 'bg-blue-500/20 text-blue-700 dark:text-sky-300'
  };
}

/**
 * הרשאת צפייה ב-"דוח התקדמות": מנהלי מערכת וראשי צוותים (רש״צ בודקי תוכנה / רש״צ מפתחים).
 */
export function canAccessProgressReport(
  role: TeamRole | string | undefined,
  isTeamLead?: boolean,
  isAdmin?: boolean
): boolean {
  return Boolean(isAdmin || role === 'admin' || isTeamLead);
}

/**
 * בידוד והגנה-בעומק עבור "דוח התקדמות":
 * מסנן בקשיחות את רשימת המערכות והתקלות אך ורק למערכות הפעילות המורשות למשתמש (וללא מערכות בארכיון!),
 * כדי שראש צוות לעולם לא יראה מערכות או תקלות שלא אושר להן.
 */
export function computeScopedReportData(params: {
  allSystems: readonly string[];
  archivedSystems: readonly string[];
  allIssues: readonly StdIssue[];
  isAdmin: boolean;
  userAllowedSystems: readonly string[] | null | undefined;
}): { systems: string[]; issues: StdIssue[] } {
  const archivedSet = new Set(params.archivedSystems || []);
  const activeSystems = (params.allSystems || []).filter((s) => Boolean(s) && !archivedSet.has(s));

  let allowedSystems: string[];
  if (params.isAdmin || params.userAllowedSystems === null || params.userAllowedSystems === undefined) {
    allowedSystems = activeSystems;
  } else {
    const allowedSet = new Set(params.userAllowedSystems);
    allowedSystems = activeSystems.filter((s) => allowedSet.has(s));
  }

  const allowedSystemSet = new Set(allowedSystems);
  const scopedIssues = (params.allIssues || []).filter(
    (issue) => Boolean(issue?.system) && allowedSystemSet.has(issue.system)
  );

  return {
    systems: allowedSystems,
    issues: scopedIssues
  };
}
