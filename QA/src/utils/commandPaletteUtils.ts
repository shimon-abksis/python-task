import type { StdIssue } from '../types/std';

export type CommandPaletteActionId =
  | 'home'
  | 'new-issue'
  | 'open-chat'
  | 'mcp'
  | 'notifications'
  | 'toggle-theme'
  | 'profile'
  | 'admin-tools'
  | 'admin-team'
  | 'admin-join-requests'
  | 'admin-report'
  | 'admin-archive'
  | 'admin-dev-vault';

export interface CommandPaletteAction {
  id: CommandPaletteActionId;
  title: string;
  subtitle: string;
  keywords: string;
  adminOnly?: boolean;
  requiresCreateOrEdit?: boolean;
}

export interface CommandPaletteScopeInput {
  systems: string[];
  archivedSystems: string[];
  issues: StdIssue[];
  isAdmin: boolean;
  /**
   * null / undefined => unrestricted user (all active systems)
   * string[] => explicitly restricted to ONLY these systems (fail-closed even when empty [])
   */
  userAllowedSystems: string[] | null | undefined;
}

export interface AuthorizedPaletteScope {
  authorizedSystems: string[];
  authorizedIssues: StdIssue[];
}

export type CommandPaletteFlatItem =
  | { type: 'system'; id: string; system: string }
  | { type: 'issue'; id: string; issue: StdIssue }
  | { type: 'action'; id: string; action: CommandPaletteAction };

export interface CommandPaletteSearchResult {
  systems: string[];
  issues: StdIssue[];
  actions: CommandPaletteAction[];
  flatItems: CommandPaletteFlatItem[];
}

/**
 * Defense-in-depth authorization scope for Global Command Palette (Ctrl+K).
 * Guarantees that restricted users NEVER receive unauthorized or archived systems/issues,
 * regardless of what raw arrays were passed into the search engine.
 */
export function computeAuthorizedPaletteScope({
  systems,
  archivedSystems,
  issues,
  isAdmin,
  userAllowedSystems
}: CommandPaletteScopeInput): AuthorizedPaletteScope {
  const archivedSet = new Set(archivedSystems || []);
  const activeSystems = (systems || []).filter((s) => Boolean(s) && !archivedSet.has(s));

  let authorizedSystems: string[];
  if (isAdmin || userAllowedSystems === null || userAllowedSystems === undefined) {
    authorizedSystems = activeSystems;
  } else {
    const allowedSet = new Set(userAllowedSystems);
    authorizedSystems = activeSystems.filter((s) => allowedSet.has(s));
  }

  const authorizedSet = new Set(authorizedSystems);
  const authorizedIssues = (issues || []).filter(
    (iss) => Boolean(iss?.system) && authorizedSet.has(iss.system)
  );

  return { authorizedSystems, authorizedIssues };
}

/**
 * Verifies a target system is explicitly present inside the user's authorized system list.
 */
export function isSystemAuthorizedForPalette(
  targetSystem: string,
  authorizedSystems: string[]
): boolean {
  if (!targetSystem) return false;
  return authorizedSystems.includes(targetSystem);
}

export function buildPaletteQuickActions(opts: {
  isAdmin: boolean;
  isTeamLead?: boolean;
  canCreateOrEdit: boolean;
  activeSystem: string;
  hasMcp: boolean;
  theme: 'light' | 'dark';
}): CommandPaletteAction[] {
  const { isAdmin, isTeamLead = false, canCreateOrEdit, activeSystem, hasMcp, theme } = opts;
  const actions: CommandPaletteAction[] = [];

  actions.push({
    id: 'home',
    title: 'מעבר לדף הבית',
    subtitle: 'צפייה בכל המערכות המורשות שלך',
    keywords: 'דף הבית בית ראשי home systems'
  });

  if (canCreateOrEdit) {
    actions.push({
      id: 'new-issue',
      title: 'דיווח תקלה חדשה',
      subtitle: 'פתיחת טופס יצירת תקלה או ייבוא CSV',
      keywords: 'תקלה חדשה דיווח הוסף פתח באג issue new create',
      requiresCreateOrEdit: true
    });
  }

  if (activeSystem && activeSystem !== 'HOME' && activeSystem !== 'ALL') {
    actions.push({
      id: 'open-chat',
      title: `פתיחת צ׳אט מערכת ${activeSystem}`,
      subtitle: 'דיון צוות בזמן אמת ותיוג תקלות',
      keywords: `צאט צ׳אט הודעות שיחה chat ${activeSystem}`
    });
  }

  if (hasMcp) {
    actions.push({
      id: 'mcp',
      title: 'סוכן AI (MCP)',
      subtitle: 'חיבור Antigravity או Claude לחשבון שלך',
      keywords: 'סוכן ai mcp קלוד antigravity בוט'
    });
  }

  actions.push({
    id: 'toggle-theme',
    title: theme === 'dark' ? 'מעבר למצב בהיר' : 'מעבר למצב כהה',
    subtitle: 'החלפת ערכת הצבעים של הממשק',
    keywords: 'מצב כהה בהיר לילה יום ערכת נושא theme dark light'
  });

  actions.push({
    id: 'notifications',
    title: 'הגדרות התראות וצלילים',
    subtitle: 'ניהול התראות דפדפן, השתקת צ׳אט והתקנת PWA',
    keywords: 'התראות פעמון צליל השתק pwa notifications'
  });

  actions.push({
    id: 'profile',
    title: 'הפרופיל האישי שלי',
    subtitle: 'פעילות אחרונה, הרשאות ופרטי חשבון',
    keywords: 'פרופיל משתמש חשבון profile'
  });

  if (isAdmin || isTeamLead) {
    actions.push({
      id: 'admin-report',
      title: 'דוח התקדמות',
      subtitle: 'סטטיסטיקות, מוכנות לשחרור ומצב מצגת למערכות המורשות',
      keywords: 'דוח התקדמות דוח מנהלים סטטיסטיקה סיכום מצגת report'
    });
  }

  if (isAdmin) {
    actions.push(
      {
        id: 'admin-tools',
        title: 'כלי מנהל',
        subtitle: 'מרכז הניהול והגדרות המערכת',
        keywords: 'כלי מנהל ניהול הגדרות admin tools',
        adminOnly: true
      },
      {
        id: 'admin-team',
        title: 'ניהול חברי צוות והרשאות',
        subtitle: 'שיוך מערכות, תפקידים והזמנות',
        keywords: 'חברי צוות משתמשים הרשאות team members',
        adminOnly: true
      },
      {
        id: 'admin-join-requests',
        title: 'בקשות הצטרפות',
        subtitle: 'אישור או דחיית משתמשים ממתינים',
        keywords: 'בקשות הצטרפות ממתינים אישור join requests',
        adminOnly: true
      },
      {
        id: 'admin-archive',
        title: 'ארכיון מערכות',
        subtitle: 'שחזור או ניהול מערכות מאורכבות',
        keywords: 'ארכיון מערכות archive',
        adminOnly: true
      },
      {
        id: 'admin-dev-vault',
        title: 'כספת מפתח',
        subtitle: 'גיבוי, אבטחה והגדרות מתקדמות למנהל',
        keywords: 'כספת מפתח אבטחה גיבוי dev vault',
        adminOnly: true
      }
    );
  }

  return actions;
}

export interface CommandPaletteSearchInput extends CommandPaletteScopeInput {
  query: string;
  isTeamLead?: boolean;
  canCreateOrEdit: boolean;
  activeSystem: string;
  hasMcp: boolean;
  theme: 'light' | 'dark';
  maxIssues?: number;
}

export function searchCommandPalette(input: CommandPaletteSearchInput): CommandPaletteSearchResult {
  const {
    query,
    isTeamLead = false,
    canCreateOrEdit,
    activeSystem,
    hasMcp,
    theme,
    isAdmin,
    maxIssues = 25
  } = input;

  const { authorizedSystems, authorizedIssues } = computeAuthorizedPaletteScope(input);
  const allActions = buildPaletteQuickActions({
    isAdmin,
    isTeamLead,
    canCreateOrEdit,
    activeSystem,
    hasMcp,
    theme
  });

  const q = (query || '').trim().toLowerCase();
  const qNoHash = q.startsWith('#') ? q.slice(1).trim() : q;

  let matchedSystems: string[];
  let matchedIssues: StdIssue[];
  let matchedActions: CommandPaletteAction[];

  if (!q) {
    matchedSystems = authorizedSystems.slice(0, 6);
    const sortedRecent = [...authorizedIssues].sort((a, b) => {
      const aActive = a.system === activeSystem ? 1 : 0;
      const bActive = b.system === activeSystem ? 1 : 0;
      if (aActive !== bActive) return bActive - aActive;
      return (b.updatedAt || 0) - (a.updatedAt || 0);
    });
    matchedIssues = sortedRecent.slice(0, 5);
    matchedActions = allActions.slice(0, 6);
  } else {
    matchedSystems = authorizedSystems.filter((s) => s.toLowerCase().includes(q));

    const scoredIssues: Array<{ issue: StdIssue; score: number }> = [];
    for (const iss of authorizedIssues) {
      const idStr = (iss.testCaseId || '').toLowerCase();
      const subj = (iss.subject || '').toLowerCase();
      const desc = (iss.description || '').toLowerCase();
      const author = (iss.createdBy || '').toLowerCase();
      const status = (iss.status || '').toLowerCase();
      const sev = (iss.severity || '').toLowerCase();
      const sys = (iss.system || '').toLowerCase();

      let score = 0;
      if (qNoHash && idStr === qNoHash) score = 100;
      else if (qNoHash && idStr.includes(qNoHash)) score = 80;
      else if (subj.includes(q)) score = 60;
      else if (sys.includes(q)) score = 45;
      else if (status.includes(q) || sev.includes(q)) score = 40;
      else if (author.includes(q)) score = 35;
      else if (desc.includes(q)) score = 25;

      if (score > 0) {
        scoredIssues.push({ issue: iss, score });
      }
    }

    scoredIssues.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return (b.issue.updatedAt || 0) - (a.issue.updatedAt || 0);
    });
    matchedIssues = scoredIssues.slice(0, maxIssues).map((x) => x.issue);

    matchedActions = allActions.filter(
      (a) =>
        a.title.toLowerCase().includes(q) ||
        a.subtitle.toLowerCase().includes(q) ||
        a.keywords.toLowerCase().includes(q)
    );
  }

  const flatItems: CommandPaletteFlatItem[] = [
    ...matchedSystems.map((system) => ({
      type: 'system' as const,
      id: `sys:${system}`,
      system
    })),
    ...matchedIssues.map((issue) => ({
      type: 'issue' as const,
      id: `iss:${issue.id}`,
      issue
    })),
    ...matchedActions.map((action) => ({
      type: 'action' as const,
      id: `act:${action.id}`,
      action
    }))
  ];

  return {
    systems: matchedSystems,
    issues: matchedIssues,
    actions: matchedActions,
    flatItems
  };
}

/**
 * Matches Ctrl+K / Cmd+K across both English and Hebrew keyboard layouts
 * (using KeyboardEvent.code === 'KeyK' so Ctrl+ל works seamlessly without switching language).
 */
export function isCommandPaletteShortcut(e: {
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  code?: string;
  key?: string;
}): boolean {
  if (!(e.ctrlKey || e.metaKey) || e.altKey) return false;
  if (e.code === 'KeyK') return true;
  const k = (e.key || '').toLowerCase();
  return k === 'k' || k === 'ל';
}
