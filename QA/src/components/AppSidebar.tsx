import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  Archive,
  BarChart3,
  BellOff,
  BellRing,
  Bot,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronsLeft,
  ChevronsRight,
  Download,
  FolderPlus,
  Home,
  Layers,
  LogOut,
  Moon,
  RefreshCw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  Terminal,
  UserPlus,
  Users,
  X
} from 'lucide-react';
import { StdIssue, SyncStatusInfo, TeamRole } from '../types/std';
import { useModalUx } from '../utils/modalViewportAndBack';

export interface AppSidebarProps {
  isDesktopOpen: boolean;
  onToggleDesktop: () => void;
  onExpandDesktop: () => void;
  isMobileOpen: boolean;
  onCloseMobile: () => void;
  systems: string[];
  archivedSystems: string[];
  activeSystem: string;
  issues: StdIssue[];
  unreadChatBySystem: Record<string, number>;
  onSelectSystem: (sys: string) => void;
  onAddSystem: (newSys: string) => void;
  onManageSystem?: (sys: string) => void;
  onOpenCommandPalette?: () => void;
  onOpenMcpModal?: () => void;
  notificationsEnabled: boolean;
  onInstallAndNotify: () => void;
  canInstallApp: boolean;
  onInstallAppClick: () => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  isAdmin: boolean;
  pendingJoinRequestsCount: number;
  onOpenAdminToolsModal: () => void;
  onOpenTeamModal: () => void;
  onOpenJoinRequestsModal: () => void;
  onOpenAdminReport: () => void;
  onOpenArchiveModal: () => void;
  onOpenDevVaultModal: () => void;
  currentUserName: string;
  currentUserRole: TeamRole;
  syncStatus: SyncStatusInfo;
  onManualSync: () => void;
  onOpenProfileModal: () => void;
  onLogoutUser: () => void;
}

/**
 * סמל מוקטן עגול ואלגנטי עבור ראש חלון הצד הצף
 */
const SidebarBrandIcon: React.FC = () => {
  const uniqueId = useId().replace(/:/g, '');
  const shieldGradId = `tzvSideShieldGrad-${uniqueId}`;

  return (
    <span className="relative w-9 h-9 rounded-full bg-gradient-to-br from-blue-600 via-indigo-600 to-sky-500 p-[2px] shadow-[0_6px_16px_-4px_rgba(37,99,235,0.45)] flex items-center justify-center shrink-0">
      <span className="w-full h-full rounded-full bg-slate-950/95 flex items-center justify-center">
        <svg
          viewBox="0 0 64 64"
          className="w-5 h-5"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={shieldGradId} x1="8" y1="6" x2="56" y2="58" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#3B82F6" />
              <stop offset="55%" stopColor="#6366F1" />
              <stop offset="100%" stopColor="#38BDF8" />
            </linearGradient>
          </defs>
          <path
            d="M32 5L10 14V30.5C10 45.2 19.3 56 32 60C44.7 56 54 45.2 54 30.5V14L32 5Z"
            fill={`url(#${shieldGradId})`}
            fillOpacity="0.28"
            stroke={`url(#${shieldGradId})`}
            strokeWidth="3.2"
          />
          <path
            d="M21.5 32L28.5 39L43.5 23"
            stroke="#E0F2FE"
            strokeWidth="5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
    </span>
  );
};

export const AppSidebar: React.FC<AppSidebarProps> = ({
  isDesktopOpen,
  onToggleDesktop,
  onExpandDesktop,
  isMobileOpen,
  onCloseMobile,
  systems,
  archivedSystems,
  activeSystem,
  issues,
  unreadChatBySystem,
  onSelectSystem,
  onAddSystem,
  onManageSystem,
  onOpenCommandPalette,
  onOpenMcpModal,
  notificationsEnabled,
  onInstallAndNotify,
  canInstallApp,
  onInstallAppClick,
  theme,
  onToggleTheme,
  isAdmin,
  pendingJoinRequestsCount,
  onOpenAdminToolsModal,
  onOpenTeamModal,
  onOpenJoinRequestsModal,
  onOpenAdminReport,
  onOpenArchiveModal,
  onOpenDevVaultModal,
  currentUserName,
  currentUserRole,
  syncStatus,
  onManualSync,
  onOpenProfileModal,
  onLogoutUser
}) => {
  const [isAddingSystem, setIsAddingSystem] = useState(false);
  const [newSystemName, setNewSystemName] = useState('');
  const [isSyncSpinning, setIsSyncSpinning] = useState(false);
  // Collapsible systems accordion: starts collapsed on HOME (cards already visible), open inside a system
  const [isSystemsOpen, setIsSystemsOpen] = useState<boolean>(() =>
    Boolean(activeSystem && activeSystem !== 'HOME')
  );
  const [isAdminSectionOpen, setIsAdminSectionOpen] = useState<boolean>(true);
  const [sidebarSearch, setSidebarSearch] = useState('');
  const desktopSearchInputRef = useRef<HTMLInputElement | null>(null);
  const desktopNewSystemInputRef = useRef<HTMLInputElement | null>(null);
  const mobileNewSystemInputRef = useRef<HTMLInputElement | null>(null);

  // Mobile drawer locks body scroll and closes cleanly on phone Back button / swipe-back
  useModalUx(isMobileOpen, onCloseMobile);

  const isInSystem = Boolean(activeSystem && activeSystem !== 'HOME');
  const normalizedQuery = sidebarSearch.trim().toLowerCase();
  const isSearching = normalizedQuery.length > 0;

  // Sync accordion default cleanly when transitioning between HOME and a system
  useEffect(() => {
    setIsSystemsOpen(isInSystem);
    if (!isInSystem) {
      setSidebarSearch('');
    }
  }, [isInSystem]);

  useEffect(() => {
    if (!isAddingSystem) return;
    const raf = requestAnimationFrame(() => {
      const mobileEl = mobileNewSystemInputRef.current;
      const desktopEl = desktopNewSystemInputRef.current;
      if (isMobileOpen && mobileEl && mobileEl.getClientRects().length > 0) {
        mobileEl.focus();
      } else if (desktopEl && desktopEl.getClientRects().length > 0) {
        desktopEl.focus();
      }
    });
    return () => cancelAnimationFrame(raf);
  }, [isAddingSystem, isMobileOpen]);

  useEffect(() => {
    if (!isMobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isAddingSystem) {
          setIsAddingSystem(false);
          setNewSystemName('');
          return;
        }
        onCloseMobile();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isMobileOpen, isAddingSystem, onCloseMobile]);

  const systemCounters = useMemo(() => {
    const openBySys: Record<string, number> = {};
    const criticalBySys: Record<string, number> = {};
    for (const iss of issues) {
      const sys = iss.system;
      if (iss.status !== 'נבדק תקין') {
        openBySys[sys] = (openBySys[sys] || 0) + 1;
        if (iss.severity === 'קריטית') {
          criticalBySys[sys] = (criticalBySys[sys] || 0) + 1;
        }
      }
    }
    return { openBySys, criticalBySys };
  }, [issues]);

  const totalUnreadChats = useMemo(
    () => Object.values(unreadChatBySystem).reduce((acc, n) => acc + (n || 0), 0),
    [unreadChatBySystem]
  );

  const filteredSystems = useMemo(() => {
    if (!normalizedQuery) return systems;
    return systems.filter((s) => s.toLowerCase().includes(normalizedQuery));
  }, [systems, normalizedQuery]);

  const matchesSearch = (keywords: string) =>
    !normalizedQuery || keywords.toLowerCase().includes(normalizedQuery);

  const isViewingArchivedSystem = isInSystem && archivedSystems.includes(activeSystem);

  const userInitials = useMemo(() => {
    const parts = (currentUserName || '').trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return 'צמ';
    if (parts.length === 1) return parts[0].slice(0, 2);
    return `${parts[0][0] || ''}${parts[1][0] || ''}`;
  }, [currentUserName]);

  const roleMeta = useMemo(() => {
    if (isAdmin) {
      return {
        label: 'מנהל מערכת',
        badge: 'bg-amber-100/90 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
      };
    }
    if (currentUserRole === 'dev') {
      return {
        label: 'צוות פיתוח',
        badge: 'bg-violet-100/90 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300'
      };
    }
    return {
      label: 'בודק QA',
      badge: 'bg-sky-100/90 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300'
    };
  }, [isAdmin, currentUserRole]);

  const handleCreateSystem = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newSystemName.trim();
    if (!cleaned) return;
    onAddSystem(cleaned);
    setNewSystemName('');
    setIsAddingSystem(false);
  };

  const runAction = (fn: () => void, closeOnMobile = true) => {
    if (closeOnMobile && isMobileOpen) {
      onCloseMobile();
    }
    fn();
  };

  const triggerManualSync = () => {
    setIsSyncSpinning(true);
    onManualSync();
    setTimeout(() => setIsSyncSpinning(false), 900);
  };

  const handleExpandAndFocusSearch = () => {
    onExpandDesktop();
    setTimeout(() => {
      desktopSearchInputRef.current?.focus();
    }, 120);
  };

  const handleExpandAndShowSystems = () => {
    setIsSystemsOpen(true);
    onExpandDesktop();
  };

  // Visibility checks for live search filtering across tools & admin shortcuts
  const showHomeItem = matchesSearch('דף הבית בית ראשי home');
  const showMcpItem = Boolean(onOpenMcpModal) && matchesSearch('סוכן ai mcp בוט אוטומציה קלוד antigravity');
  const showNotifItem = matchesSearch('התראות פעמון צליל השתק notifications');
  const showInstallItem = canInstallApp && matchesSearch('התקן כאפליקציה אפליקציה pwa הורדה');
  const showThemeItem = matchesSearch('מצב כהה בהיר לילה יום ערכת נושא theme dark light');
  const hasVisibleTools = showMcpItem || showNotifItem || showInstallItem || showThemeItem;

  const adminItemsVisibility = {
    tools: matchesSearch('כלי מנהל ניהול הגדרות admin'),
    team: matchesSearch('ניהול חברי צוות משתמשים הרשאות צוות'),
    join: matchesSearch('בקשות הצטרפות ממתינים אישור'),
    report: matchesSearch('דוח מנהלים סטטיסטיקה סיכום דוחות'),
    archive: matchesSearch('ארכיון מערכות ישנות'),
    vault: matchesSearch('כספת מפתח מפתח קוד dev vault')
  };
  const hasVisibleAdminItems =
    isAdmin && Object.values(adminItemsVisibility).some(Boolean);

  const effectiveSystemsOpen = isSystemsOpen || (isSearching && filteredSystems.length > 0);
  const effectiveAdminOpen = isAdminSectionOpen || (isSearching && hasVisibleAdminItems);
  const hasAdminAlert = isAdmin && pendingJoinRequestsCount > 0;

  /**
   * Expanded Sidebar Body (used for both Desktop Expanded Floating Card & Mobile Slide-Over Drawer)
   */
  const renderExpandedBody = (mode: 'desktop' | 'mobile') => (
    <div
      className="flex flex-col h-full text-slate-900 dark:text-slate-100 select-none"
      dir="rtl"
    >
      {/* Top Premium Brand Header */}
      <div
        className={`flex items-center justify-between gap-2.5 px-3.5 pt-3.5 pb-2.5 shrink-0 ${
          mode === 'mobile' ? 'safe-top' : ''
        }`}
      >
        <button
          type="button"
          onClick={() => runAction(() => onSelectSystem('HOME'))}
          className="flex items-center gap-2.5 min-w-0 text-right rounded-2xl p-0.5 -m-0.5 hover:opacity-90 transition-opacity cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          title="מעבר לדף הבית"
        >
          <SidebarBrandIcon />
          <div className="min-w-0">
            <div className="text-[15px] font-black tracking-tight text-slate-900 dark:text-white leading-tight truncate">
              צב מן
            </div>
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 leading-tight truncate mt-0.5">
              ברוך הבא
            </div>
          </div>
        </button>

        {mode === 'mobile' ? (
          <button
            type="button"
            onClick={onCloseMobile}
            className="w-8 h-8 rounded-full flex items-center justify-center bg-white/80 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/70 text-slate-500 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white shadow-2xs transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            aria-label="סגור תפריט"
            title="סגור תפריט"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        ) : (
          <button
            type="button"
            onClick={onToggleDesktop}
            className="w-7 h-7 rounded-full flex items-center justify-center bg-white/90 dark:bg-slate-800/90 border border-slate-200/90 dark:border-slate-700/80 text-slate-500 hover:text-blue-600 dark:text-slate-400 dark:hover:text-blue-400 hover:border-blue-300 dark:hover:border-blue-500/50 shadow-xs transition-all cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            aria-label="כווץ לסרגל אייקונים"
            title="כווץ לסרגל אייקונים"
          >
            <ChevronsRight className="w-4 h-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Live Search Pill Input (filters Systems + Tools + Admin shortcuts in real time) */}
      <div className="px-3.5 pb-2.5 shrink-0">
        <div className="relative">
          <Search
            className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            ref={mode === 'desktop' ? desktopSearchInputRef : undefined}
            type="text"
            value={sidebarSearch}
            onChange={(e) => setSidebarSearch(e.target.value)}
            placeholder="חיפוש מערכת או כלי..."
            aria-label="חיפוש מערכת או כלי"
            className="w-full pr-9 pl-14 py-2 text-xs rounded-2xl border border-slate-200/85 dark:border-slate-700/75 bg-white/85 dark:bg-slate-900/75 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 shadow-[0_1px_2px_rgba(15,23,42,0.03)] focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-400 dark:focus:border-blue-500 transition-all rtl-safe"
          />
          {sidebarSearch ? (
            <button
              type="button"
              onClick={() => setSidebarSearch('')}
              aria-label="נקה חיפוש"
              className="absolute left-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition-colors"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          ) : (
            onOpenCommandPalette && (
              <button
                type="button"
                onClick={() => runAction(onOpenCommandPalette)}
                title="פתח חיפוש גלובלי ופקודות (Ctrl+K)"
                aria-label="פתח חיפוש גלובלי (Ctrl+K)"
                dir="ltr"
                className="absolute left-2 top-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded-lg bg-slate-100/90 dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-500/20 text-[10px] font-mono font-extrabold text-slate-500 dark:text-slate-300 hover:text-blue-600 dark:hover:text-sky-300 border border-slate-200/80 dark:border-slate-700 transition-colors cursor-pointer"
              >
                Ctrl+K
              </button>
            )
          )}
        </div>
      </div>

      {/* Scrollable Categorized Menu */}
      <div className="flex-1 min-h-0 overflow-y-auto modal-scroll-area px-3 pb-3 space-y-3.5">
        {/* Primary Navigation Item: Home (Active Blue-Indigo Gradient Pill) */}
        {showHomeItem && (
          <nav aria-label="ניווט ראשי">
            <button
              type="button"
              onClick={() => runAction(() => onSelectSystem('HOME'))}
              className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
                !isInSystem
                  ? 'tzv-nav-active text-white'
                  : 'text-slate-700 dark:text-slate-200 hover:bg-white/80 dark:hover:bg-slate-800/75 border border-transparent hover:border-slate-200/70 dark:hover:border-slate-700/60'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Home
                  className={`w-4 h-4 shrink-0 ${
                    !isInSystem ? 'text-white' : 'text-blue-600 dark:text-sky-400'
                  }`}
                  aria-hidden="true"
                />
                <span className="truncate">דף הבית</span>
              </span>
              {!isInSystem && (
                <span className="w-1.5 h-1.5 rounded-full bg-white/90 shrink-0" aria-hidden="true" />
              )}
            </button>
          </nav>
        )}

        {/* PROJECTS-style Section: "המערכות שלי" (Matches Tools row typography + prominent circular chevron) */}
        <section aria-label="המערכות שלי" className="space-y-1.5">
          <button
            type="button"
            onClick={() => setIsSystemsOpen((prev) => !prev)}
            aria-expanded={effectiveSystemsOpen}
            className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-white/85 dark:hover:bg-slate-800/80 border border-transparent hover:border-slate-200/70 dark:hover:border-slate-700/60 transition-all cursor-pointer"
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <span className="w-7 h-7 rounded-lg bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                <Layers className="w-4 h-4" aria-hidden="true" />
              </span>
              <span className="truncate">המערכות שלי</span>
            </span>

            <span className="flex items-center gap-1.5 shrink-0">
              <span className="px-1.5 py-0.5 rounded-md bg-slate-100/90 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] font-mono font-bold tabular-nums">
                {systems.length}
              </span>
              <span className="w-6 h-6 rounded-full bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-sky-400 border border-blue-200/70 dark:border-blue-500/30 flex items-center justify-center shrink-0">
                <ChevronDown
                  className={`w-3.5 h-3.5 stroke-[2.5] transition-transform duration-200 ${
                    effectiveSystemsOpen ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </span>
            </span>
          </button>

          {effectiveSystemsOpen && (
            <div className="space-y-1.5">
              {/* Bounded Scrollable Systems Cards (max-h-[190px]) */}
              <div className="max-h-[190px] overflow-y-auto modal-scroll-area space-y-1.5 pl-0.5">
                {filteredSystems.length === 0 ? (
                  <div className="px-3 py-3 text-center text-[11px] text-slate-400 dark:text-slate-500 rounded-xl bg-white/60 dark:bg-slate-800/40 border border-dashed border-slate-200 dark:border-slate-700/70">
                    לא נמצאו מערכות תואמות
                  </div>
                ) : (
                  filteredSystems.map((sys) => {
                    const isSelected = activeSystem === sys;
                    const openCount = systemCounters.openBySys[sys] || 0;
                    const criticalCount = systemCounters.criticalBySys[sys] || 0;
                    const unreadChat = unreadChatBySystem[sys] || 0;

                    return (
                      <div key={sys} className="group flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => runAction(() => onSelectSystem(sys))}
                          className={`flex-1 min-w-0 flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer text-right ${
                            isSelected
                              ? 'tzv-nav-active text-white border border-transparent'
                              : 'bg-white/85 dark:bg-slate-800/75 hover:bg-white dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200/75 dark:border-slate-700/65 hover:border-blue-300/80 dark:hover:border-blue-500/40 shadow-[0_1px_2px_rgba(15,23,42,0.03)]'
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <span
                              className={`w-2 h-2 rounded-full shrink-0 ${
                                isSelected
                                  ? 'bg-white shadow-[0_0_0_3px_rgba(255,255,255,0.22)]'
                                  : criticalCount > 0
                                  ? 'bg-rose-500'
                                  : openCount > 0
                                  ? 'bg-amber-500'
                                  : 'bg-emerald-500'
                              }`}
                              aria-hidden="true"
                            />
                            <span className="truncate bidi-isolate">{sys}</span>
                          </span>

                          <span className="flex items-center gap-1 shrink-0 tabular-nums">
                            {unreadChat > 0 && (
                              <span
                                className={`w-2 h-2 rounded-full ${
                                  isSelected ? 'bg-amber-300' : 'bg-rose-500'
                                }`}
                                title={`${unreadChat} הודעות צ׳אט שלא נקראו`}
                              />
                            )}
                            <span
                              className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono font-bold ${
                                isSelected
                                  ? 'bg-white/20 text-white'
                                  : openCount > 0
                                  ? 'bg-slate-100 dark:bg-slate-700/80 text-slate-700 dark:text-slate-200'
                                  : 'text-slate-400 dark:text-slate-500'
                              }`}
                              title={`${openCount} תקלות פתוחות`}
                            >
                              {openCount}
                            </span>
                            <ChevronLeft
                              className={`w-3 h-3 shrink-0 transition-transform ${
                                isSelected
                                  ? 'text-white/85'
                                  : 'text-slate-300 dark:text-slate-600 group-hover:text-blue-500 group-hover:-translate-x-0.5'
                              }`}
                              aria-hidden="true"
                            />
                          </span>
                        </button>

                        {isAdmin && onManageSystem && (
                          <button
                            type="button"
                            onClick={() => runAction(() => onManageSystem(sys))}
                            className="p-1.5 rounded-xl text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-white dark:hover:bg-slate-800 border border-transparent hover:border-slate-200/80 dark:hover:border-slate-700 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-all cursor-pointer shrink-0"
                            title={`ניהול מערכת ${sys}`}
                            aria-label={`ניהול מערכת ${sys}`}
                          >
                            <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              {isAdmin && isViewingArchivedSystem && (
                <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-amber-50/90 dark:bg-amber-950/50 border border-amber-200/90 dark:border-amber-800/80 text-amber-800 dark:text-amber-200 text-xs font-bold">
                  <span className="flex items-center gap-1.5 truncate">
                    <Archive className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate bidi-isolate">{activeSystem} (ארכיון)</span>
                  </span>
                </div>
              )}

              {isAdmin && (
                <div className="pt-0.5">
                  {!isAddingSystem ? (
                    <button
                      type="button"
                      onClick={() => setIsAddingSystem(true)}
                      className="w-full flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl border border-dashed border-slate-300/90 dark:border-slate-700 hover:border-blue-400 dark:hover:border-blue-500 bg-white/50 dark:bg-slate-800/30 hover:bg-blue-50/60 dark:hover:bg-blue-950/30 text-slate-600 dark:text-slate-300 hover:text-blue-700 dark:hover:text-blue-300 text-xs font-bold transition-colors cursor-pointer"
                    >
                      <FolderPlus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>+ הוסף מערכת</span>
                    </button>
                  ) : (
                    <form onSubmit={handleCreateSystem} className="flex items-center gap-1 pt-0.5">
                      <input
                        ref={mode === 'mobile' ? mobileNewSystemInputRef : desktopNewSystemInputRef}
                        type="text"
                        value={newSystemName}
                        onChange={(e) => setNewSystemName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') {
                            e.preventDefault();
                            e.stopPropagation();
                            setIsAddingSystem(false);
                            setNewSystemName('');
                          }
                        }}
                        placeholder="שם מערכת חדשה…"
                        aria-label="שם מערכת חדשה"
                        className="flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded-xl border border-blue-400 dark:border-blue-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/30 rtl-safe"
                      />
                      <button
                        type="submit"
                        aria-label="אשר הוספת מערכת"
                        className="p-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white cursor-pointer shrink-0"
                      >
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setIsAddingSystem(false);
                          setNewSystemName('');
                        }}
                        aria-label="ביטול"
                        className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer shrink-0"
                      >
                        <X className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </form>
                  )}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Tools & Preferences (Visible to ALL logged-in users — outside isAdmin) */}
        {hasVisibleTools && (
          <section
            aria-label="כלים והעדפות"
            className="space-y-1 pt-2.5 border-t border-slate-200/70 dark:border-slate-800/80"
          >
            <div className="px-2 pb-1 text-[11px] font-extrabold text-slate-400 dark:text-slate-500">
              כלים והעדפות
            </div>

            {onOpenMcpModal && showMcpItem && (
              <button
                type="button"
                onClick={() => runAction(onOpenMcpModal)}
                className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-white/85 dark:hover:bg-slate-800/80 border border-transparent hover:border-slate-200/70 dark:hover:border-slate-700/60 transition-all cursor-pointer"
                title="חבר את Antigravity או Claude לחשבון שלך (MCP)"
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <span className="w-7 h-7 rounded-lg bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                    <Bot className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <span>סוכן AI</span>
                </span>
                <span className="px-1.5 py-0.5 rounded-md bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 text-[10px] font-mono font-bold">
                  MCP
                </span>
              </button>
            )}

            {showNotifItem && (
              <button
                type="button"
                onClick={() => runAction(onInstallAndNotify)}
                className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-white/85 dark:hover:bg-slate-800/80 border border-transparent hover:border-slate-200/70 dark:hover:border-slate-700/60 transition-all cursor-pointer"
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                      notificationsEnabled
                        ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                        : 'bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {notificationsEnabled ? (
                      <BellRing className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <BellOff className="w-4 h-4" aria-hidden="true" />
                    )}
                  </span>
                  <span>התראות</span>
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                    notificationsEnabled
                      ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300'
                  }`}
                >
                  {notificationsEnabled ? 'פעיל' : 'כבוי'}
                </span>
              </button>
            )}

            {showInstallItem && (
              <button
                type="button"
                onClick={() => runAction(onInstallAppClick)}
                className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs font-bold text-blue-700 dark:text-blue-300 bg-blue-50/75 dark:bg-blue-500/10 hover:bg-blue-100/80 dark:hover:bg-blue-500/20 border border-blue-200/70 dark:border-blue-500/25 transition-all cursor-pointer"
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <span className="w-7 h-7 rounded-lg bg-blue-100/80 dark:bg-blue-500/20 text-blue-700 dark:text-blue-300 flex items-center justify-center shrink-0">
                    <Download className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <span>התקן כאפליקציה</span>
                </span>
                <span className="text-[10px] font-mono opacity-80">PWA</span>
              </button>
            )}

            {showThemeItem && (
              <button
                type="button"
                onClick={onToggleTheme}
                className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-white/85 dark:hover:bg-slate-800/80 border border-transparent hover:border-slate-200/70 dark:hover:border-slate-700/60 transition-all cursor-pointer"
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                      theme === 'dark'
                        ? 'bg-amber-500/15 text-amber-400'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {theme === 'dark' ? (
                      <Sun className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Moon className="w-4 h-4" aria-hidden="true" />
                    )}
                  </span>
                  <span>{theme === 'dark' ? 'מצב בהיר' : 'מצב כהה'}</span>
                </span>
                <span className="px-2 py-0.5 rounded-full bg-slate-100/90 dark:bg-slate-800 text-[10px] font-bold text-slate-500 dark:text-slate-400">
                  {theme === 'dark' ? 'לילה' : 'יום'}
                </span>
              </button>
            )}
          </section>
        )}

        {/* Admin Shortcuts (Admins only — Collapsible Clean Group) */}
        {isAdmin && (
          hasVisibleAdminItems && (
          <section
            aria-label="ניהול"
            className="space-y-1 pt-2.5 border-t border-slate-200/70 dark:border-slate-800/80"
          >
            <button
              type="button"
              onClick={() => setIsAdminSectionOpen((prev) => !prev)}
              aria-expanded={effectiveAdminOpen}
              className="w-full flex items-center justify-between gap-2 px-2 py-1 rounded-lg text-[11px] font-extrabold text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-1.5">
                <span>ניהול</span>
                {pendingJoinRequestsCount > 0 && !effectiveAdminOpen && (
                  <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[9px] font-mono font-black tabular-nums animate-pulse">
                    {pendingJoinRequestsCount}
                  </span>
                )}
              </span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 ${
                  effectiveAdminOpen ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>

            {effectiveAdminOpen && (
              <div className="space-y-0.5">
                {adminItemsVisibility.tools && (
                  <button
                    type="button"
                    onClick={() => runAction(onOpenAdminToolsModal)}
                    className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-white/85 dark:hover:bg-slate-800/80 border border-transparent hover:border-slate-200/70 dark:hover:border-slate-700/60 transition-all cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5">
                      <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-sky-400 shrink-0" aria-hidden="true" />
                      <span>כלי מנהל</span>
                    </span>
                  </button>
                )}

                {adminItemsVisibility.team && (
                  <button
                    type="button"
                    onClick={() => runAction(onOpenTeamModal)}
                    className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-white/85 dark:hover:bg-slate-800/80 border border-transparent hover:border-slate-200/70 dark:hover:border-slate-700/60 transition-all cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5">
                      <Users className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" aria-hidden="true" />
                      <span>ניהול חברי צוות</span>
                    </span>
                  </button>
                )}

                {adminItemsVisibility.join && (
                  <button
                    type="button"
                    onClick={() => runAction(onOpenJoinRequestsModal)}
                    className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-white/85 dark:hover:bg-slate-800/80 border border-transparent hover:border-slate-200/70 dark:hover:border-slate-700/60 transition-all cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5">
                      <UserPlus
                        className={`w-4 h-4 shrink-0 ${
                          pendingJoinRequestsCount > 0
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                        aria-hidden="true"
                      />
                      <span>בקשות הצטרפות</span>
                    </span>
                    {pendingJoinRequestsCount > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-mono font-black tabular-nums animate-pulse">
                        {pendingJoinRequestsCount}
                      </span>
                    )}
                  </button>
                )}

                {adminItemsVisibility.report && (
                  <button
                    type="button"
                    onClick={() => runAction(onOpenAdminReport)}
                    className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-white/85 dark:hover:bg-slate-800/80 border border-transparent hover:border-slate-200/70 dark:hover:border-slate-700/60 transition-all cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5">
                      <BarChart3 className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" aria-hidden="true" />
                      <span>דוח מנהלים</span>
                    </span>
                  </button>
                )}

                {adminItemsVisibility.archive && (
                  <button
                    type="button"
                    onClick={() => runAction(onOpenArchiveModal)}
                    className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-white/85 dark:hover:bg-slate-800/80 border border-transparent hover:border-slate-200/70 dark:hover:border-slate-700/60 transition-all cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5">
                      <Archive className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" aria-hidden="true" />
                      <span>ארכיון</span>
                    </span>
                    {archivedSystems.length > 0 && (
                      <span className="px-1.5 py-0.5 rounded-md bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 text-[10px] font-mono font-bold tabular-nums">
                        {archivedSystems.length}
                      </span>
                    )}
                  </button>
                )}

                {adminItemsVisibility.vault && (
                  <button
                    type="button"
                    onClick={() => runAction(onOpenDevVaultModal)}
                    className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-white/85 dark:hover:bg-slate-800/80 border border-transparent hover:border-slate-200/70 dark:hover:border-slate-700/60 transition-all cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5">
                      <Terminal className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" aria-hidden="true" />
                      <span>כספת מפתח</span>
                    </span>
                  </button>
                )}
              </div>
            )}
          </section>
          )
        )}

        {/* Empty state when live search finds nothing across everything */}
        {isSearching &&
          !showHomeItem &&
          filteredSystems.length === 0 &&
          !hasVisibleTools &&
          !hasVisibleAdminItems && (
            <div className="px-3 py-5 text-center text-xs text-slate-400 dark:text-slate-500">
              לא נמצאו תוצאות עבור &quot;{sidebarSearch.trim()}&quot;
            </div>
          )}
      </div>

      {/* Anchored Premium Footer: Rounded Live Sync Card + User Profile & Logout */}
      <div
        className={`shrink-0 px-3 pt-2.5 pb-3 border-t border-slate-200/70 dark:border-slate-800/80 space-y-2.5 bg-white/45 dark:bg-slate-950/35 ${
          mode === 'mobile' ? 'safe-bottom' : ''
        }`}
      >
        {/* Rounded Live Sync Status Card */}
        <button
          type="button"
          onClick={triggerManualSync}
          className={`w-full flex items-center justify-between gap-2.5 p-2 rounded-2xl border transition-all cursor-pointer text-right shadow-[0_1px_3px_rgba(15,23,42,0.04)] ${
            syncStatus.connected
              ? 'bg-white/90 dark:bg-slate-800/80 hover:bg-emerald-50/70 dark:hover:bg-emerald-950/35 border-emerald-200/80 dark:border-emerald-500/25'
              : 'bg-amber-50/90 dark:bg-amber-950/40 border-amber-200/90 dark:border-amber-700/60'
          }`}
          title="לחץ לרענון סנכרון חי"
        >
          <span className="flex items-center gap-2.5 min-w-0">
            <span
              className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                syncStatus.connected
                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                  : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
              }`}
            >
              <span className="relative flex h-2.5 w-2.5">
                <span
                  className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                    syncStatus.connected ? 'bg-emerald-500' : 'bg-amber-500'
                  }`}
                />
                <span
                  className={`relative inline-flex rounded-full h-2.5 w-2.5 ${
                    syncStatus.connected ? 'bg-emerald-500' : 'bg-amber-500'
                  }`}
                />
              </span>
            </span>
            <span className="min-w-0">
              <span className="block text-xs font-extrabold text-slate-800 dark:text-slate-100 leading-tight truncate">
                {syncStatus.connected ? 'סנכרון חי' : 'מתחבר…'}
              </span>
              <span className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                <span dir="ltr">{syncStatus.onlineCount}</span> מחוברים כעת
              </span>
            </span>
          </span>

          <span className="w-7 h-7 rounded-full bg-slate-100/90 dark:bg-slate-700/70 text-slate-500 dark:text-slate-300 flex items-center justify-center shrink-0">
            <RefreshCw
              className={`w-3.5 h-3.5 ${isSyncSpinning ? 'animate-spin text-blue-600 dark:text-sky-400' : ''}`}
              aria-hidden="true"
            />
          </span>
        </button>

        {/* User Profile Row + Clean Logout Button */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => runAction(onOpenProfileModal)}
            className="flex-1 min-w-0 flex items-center gap-2.5 p-1.5 rounded-2xl hover:bg-white/85 dark:hover:bg-slate-800/80 transition-colors cursor-pointer text-right"
            title="צפה בפרופיל ובפעילות שלך"
          >
            <span className="w-9 h-9 rounded-full bg-gradient-to-br from-blue-600 to-indigo-600 text-white text-xs font-black flex items-center justify-center shrink-0 shadow-xs">
              {userInitials}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-xs font-extrabold text-slate-900 dark:text-slate-100 truncate rtl-safe">
                {currentUserName}
              </span>
              <span className={`inline-block mt-0.5 px-1.5 py-0.5 rounded-md text-[10px] font-bold leading-none ${roleMeta.badge}`}>
                {roleMeta.label}
              </span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => runAction(onLogoutUser)}
            className="w-9 h-9 rounded-full flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 border border-transparent hover:border-rose-200 dark:hover:border-rose-900 transition-colors cursor-pointer shrink-0"
            title="התנתק / החלף משתמש"
            aria-label="התנתק"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );

  /**
   * Collapsed Desktop Icon-Rail (~68px floating card with centered icons + tooltips)
   */
  const renderCollapsedRail = () => (
    <div
      className="flex flex-col items-center h-full py-3.5 px-2 text-slate-900 dark:text-slate-100 select-none"
      dir="rtl"
    >
      {/* Brand Mini Emblem — clicking in collapsed Icon-Rail expands the sidebar */}
      <button
        type="button"
        onClick={onExpandDesktop}
        className="rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 hover:scale-105 active:scale-95 transition-transform cursor-pointer shrink-0"
        title="פתח חלון צד"
        aria-label="פתח חלון צד"
      >
        <SidebarBrandIcon />
      </button>

      {/* Centered Icon Actions */}
      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar w-full flex flex-col items-center gap-1.5 mt-3.5 pb-2">
        {/* Search -> Expands sidebar and focuses search input */}
        <button
          type="button"
          onClick={handleExpandAndFocusSearch}
          className="w-10 h-10 rounded-xl flex items-center justify-center bg-white/80 dark:bg-slate-800/75 border border-slate-200/80 dark:border-slate-700/70 text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-sky-400 hover:border-blue-300 dark:hover:border-blue-500/50 transition-all cursor-pointer shrink-0"
          title="חיפוש מערכת או כלי"
          aria-label="חיפוש מערכת או כלי"
        >
          <Search className="w-4 h-4" aria-hidden="true" />
        </button>

        {/* Home */}
        <button
          type="button"
          onClick={() => onSelectSystem('HOME')}
          className={`w-10 h-10 rounded-xl flex items-center justify-center transition-all cursor-pointer shrink-0 ${
            !isInSystem
              ? 'tzv-nav-active text-white'
              : 'text-slate-600 dark:text-slate-300 hover:bg-white/85 dark:hover:bg-slate-800/80 hover:text-blue-600 dark:hover:text-sky-400'
          }`}
          title="דף הבית"
          aria-label="דף הבית"
        >
          <Home className="w-4 h-4" aria-hidden="true" />
        </button>

        {/* Systems -> Expands sidebar & opens systems list */}
        <button
          type="button"
          onClick={handleExpandAndShowSystems}
          className={`relative w-10 h-10 rounded-xl flex items-center justify-center transition-all cursor-pointer shrink-0 ${
            isInSystem
              ? 'tzv-nav-active text-white'
              : 'text-slate-600 dark:text-slate-300 hover:bg-white/85 dark:hover:bg-slate-800/80 hover:text-blue-600 dark:hover:text-sky-400'
          }`}
          title={isInSystem ? `מערכת פעילה: ${activeSystem} — פתח רשימת מערכות` : `המערכות שלי (${systems.length})`}
          aria-label={`המערכות שלי (${systems.length})`}
        >
          <Layers className="w-4 h-4" aria-hidden="true" />
          {totalUnreadChats > 0 && (
            <span
              className="absolute top-1.5 left-1.5 w-2 h-2 rounded-full bg-rose-500 ring-2 ring-white dark:ring-slate-900"
              aria-hidden="true"
            />
          )}
        </button>

        <div className="w-7 h-px bg-slate-200/85 dark:bg-slate-700/75 my-1 shrink-0" aria-hidden="true" />

        {/* AI Agent (MCP) */}
        {onOpenMcpModal && (
          <button
            type="button"
            onClick={onOpenMcpModal}
            className="w-10 h-10 rounded-xl flex items-center justify-center text-blue-600 dark:text-sky-400 hover:bg-white/85 dark:hover:bg-slate-800/80 transition-all cursor-pointer shrink-0"
            title="סוכן AI (MCP)"
            aria-label="סוכן AI"
          >
            <Bot className="w-4 h-4" aria-hidden="true" />
          </button>
        )}

        {/* Notifications */}
        <button
          type="button"
          onClick={onInstallAndNotify}
          className={`w-10 h-10 rounded-xl flex items-center justify-center hover:bg-white/85 dark:hover:bg-slate-800/80 transition-all cursor-pointer shrink-0 ${
            notificationsEnabled
              ? 'text-emerald-600 dark:text-emerald-400'
              : 'text-amber-600 dark:text-amber-400'
          }`}
          title={`התראות (${notificationsEnabled ? 'פעיל' : 'כבוי'})`}
          aria-label="התראות"
        >
          {notificationsEnabled ? (
            <BellRing className="w-4 h-4" aria-hidden="true" />
          ) : (
            <BellOff className="w-4 h-4" aria-hidden="true" />
          )}
        </button>

        {/* Install PWA (when available) */}
        {canInstallApp && (
          <button
            type="button"
            onClick={onInstallAppClick}
            className="w-10 h-10 rounded-xl flex items-center justify-center text-blue-600 dark:text-sky-400 hover:bg-blue-50 dark:hover:bg-blue-500/15 transition-all cursor-pointer shrink-0"
            title="התקן כאפליקציה (PWA)"
            aria-label="התקן כאפליקציה"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
          </button>
        )}

        {/* Theme Toggle */}
        <button
          type="button"
          onClick={onToggleTheme}
          className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-600 dark:text-amber-400 hover:bg-white/85 dark:hover:bg-slate-800/80 transition-all cursor-pointer shrink-0"
          title={theme === 'dark' ? 'עבור למצב בהיר' : 'עבור למצב כהה'}
          aria-label={theme === 'dark' ? 'מצב בהיר' : 'מצב כהה'}
        >
          {theme === 'dark' ? (
            <Sun className="w-4 h-4" aria-hidden="true" />
          ) : (
            <Moon className="w-4 h-4" aria-hidden="true" />
          )}
        </button>

        {/* Admin Tools (Admins only) */}
        {isAdmin && (
          <button
            type="button"
            onClick={onOpenAdminToolsModal}
            className="relative w-10 h-10 rounded-xl flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-sky-400 hover:bg-white/85 dark:hover:bg-slate-800/80 transition-all cursor-pointer shrink-0"
            title={
              hasAdminAlert
                ? `כלי מנהל (${pendingJoinRequestsCount} בקשות הצטרפות ממתינות)`
                : 'כלי מנהל'
            }
            aria-label="כלי מנהל"
          >
            <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            {hasAdminAlert && (
              <span
                className="absolute top-1.5 left-1.5 w-2.5 h-2.5 rounded-full bg-rose-500 ring-2 ring-white dark:ring-slate-900 animate-pulse"
                aria-hidden="true"
              />
            )}
          </button>
        )}
      </div>

      {/* Bottom Anchored in Icon-Rail: Live Sync Indicator + User Initials Avatar */}
      <div className="shrink-0 flex flex-col items-center gap-2 pt-2.5 border-t border-slate-200/70 dark:border-slate-800/80 w-full">
        <button
          type="button"
          onClick={triggerManualSync}
          className={`w-9 h-9 rounded-full flex items-center justify-center border transition-all cursor-pointer ${
            syncStatus.connected
              ? 'bg-emerald-50/90 dark:bg-emerald-500/15 border-emerald-200/80 dark:border-emerald-500/30 text-emerald-600 dark:text-emerald-400 hover:scale-105'
              : 'bg-amber-50/90 dark:bg-amber-500/15 border-amber-200/80 dark:border-amber-500/30 text-amber-600 dark:text-amber-400'
          }`}
          title={`${syncStatus.connected ? 'סנכרון חי' : 'מתחבר…'} · ${syncStatus.onlineCount} מחוברים — לחץ לרענון`}
          aria-label="סנכרון חי — לחץ לרענון"
        >
          {isSyncSpinning ? (
            <RefreshCw className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <span className="relative flex h-2.5 w-2.5">
              <span
                className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                  syncStatus.connected ? 'bg-emerald-500' : 'bg-amber-500'
                }`}
              />
              <span
                className={`relative inline-flex rounded-full h-2.5 w-2.5 ${
                  syncStatus.connected ? 'bg-emerald-500' : 'bg-amber-500'
                }`}
              />
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={onOpenProfileModal}
          className="w-9 h-9 rounded-full bg-gradient-to-br from-blue-600 to-indigo-600 text-white text-xs font-black flex items-center justify-center shadow-sm hover:scale-105 active:scale-95 transition-transform cursor-pointer"
          title={`פרופיל: ${currentUserName} (${roleMeta.label})`}
          aria-label={`פרופיל: ${currentUserName}`}
        >
          {userInitials}
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Premium Floating Sidebar (lg+): Smooth Expanded (~268px) <-> Collapsed Icon-Rail (~68px) */}
      <aside
        aria-label="תפריט צד ראשי"
        className={`hidden lg:flex flex-col shrink-0 sticky top-[4.125rem] h-[calc(100dvh-4.75rem)] m-2.5 ml-0 z-20 transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          isDesktopOpen ? 'w-[268px]' : 'w-[68px]'
        }`}
      >
        {/* Floating Circular Expand Button on Left Edge when Collapsed to Icon-Rail */}
        {!isDesktopOpen && (
          <button
            type="button"
            onClick={onExpandDesktop}
            className="absolute -left-3.5 top-5 z-30 w-7 h-7 rounded-full flex items-center justify-center bg-white dark:bg-slate-800 border border-slate-200/90 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-sky-400 hover:border-blue-300 dark:hover:border-blue-500/50 shadow-md hover:scale-105 active:scale-95 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            aria-label="פתח חלון צד"
            title="פתח חלון צד"
          >
            <ChevronsLeft className="w-4 h-4" aria-hidden="true" />
          </button>
        )}

        {/* Floating Glass Card Container */}
        <div className="h-full w-full rounded-3xl tzv-floating-sidebar border border-white/85 dark:border-slate-700/65 overflow-hidden">
          {isDesktopOpen ? renderExpandedBody('desktop') : renderCollapsedRail()}
        </div>
      </aside>

      {/* Mobile / Tablet Premium Slide-Over Drawer (< lg) — z-40 strictly below z-50 modals */}
      {isMobileOpen && (
        <div
          className="lg:hidden fixed inset-0 z-40 flex justify-start bg-slate-950/55 backdrop-blur-[2px] overscroll-none animate-in fade-in"
          dir="rtl"
          role="dialog"
          aria-modal="true"
          aria-label="תפריט וניווט"
          onClick={onCloseMobile}
        >
          <div
            className="w-[84vw] max-w-[312px] h-[100dvh] rounded-l-3xl tzv-floating-sidebar shadow-2xl border-l border-white/80 dark:border-slate-700/70 overflow-hidden drawer-slide-in-right"
            onClick={(e) => e.stopPropagation()}
          >
            {renderExpandedBody('mobile')}
          </div>
        </div>
      )}
    </>
  );
};
