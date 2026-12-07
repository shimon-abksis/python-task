import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  Archive,
  Check,
  ChevronDown,
  Flame,
  Home,
  Layers,
  Menu,
  Search
} from 'lucide-react';
import { StdIssue } from '../types/std';
import { useMobileBackHandler } from '../utils/modalViewportAndBack';

export interface NavbarProps {
  systems: string[];
  archivedSystems: string[];
  activeSystem: string;
  onSelectSystem: (sys: string) => void;
  issues: StdIssue[];
  currentUserName: string;
  isAdmin: boolean;
  pendingJoinRequestsCount?: number;
  isDesktopSidebarOpen: boolean;
  isMobileSidebarOpen: boolean;
  onToggleMobileSidebar: () => void;
  onOpenCommandPalette?: () => void;
  onOpenProfileModal: () => void;
}

/**
 * סמל יחידתי מלוטש וקומפקטי עבור "צב מן"
 */
const TzavManEmblem: React.FC = () => {
  const uniqueId = useId().replace(/:/g, '');
  const shieldGradId = `tzvShieldGrad-${uniqueId}`;
  const innerWingGradId = `tzvInnerWing-${uniqueId}`;

  return (
    <div className="relative w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-slate-950 p-0.5 shadow-sm border border-blue-400/30 flex items-center justify-center overflow-hidden shrink-0">
      <svg
        viewBox="0 0 64 64"
        className="w-full h-full"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={shieldGradId} x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#1D4ED8" />
            <stop offset="55%" stopColor="#2563EB" />
            <stop offset="100%" stopColor="#06B6D4" />
          </linearGradient>
          <linearGradient id={innerWingGradId} x1="14" y1="12" x2="50" y2="52" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#E0F2FE" stopOpacity="0.96" />
            <stop offset="100%" stopColor="#67E8F9" stopOpacity="0.9" />
          </linearGradient>
        </defs>
        <path
          d="M32 4L9 13.5V30.5C9 45.8 18.8 56.9 32 61C45.2 56.9 55 45.8 55 30.5V13.5L32 4Z"
          fill={`url(#${shieldGradId})`}
          stroke="#93C5FD"
          strokeWidth="1.5"
        />
        <path
          d="M32 9L14 16.5V30.2C14 42.4 21.6 51.5 32 55.2C42.4 51.5 50 42.4 50 30.2V16.5L32 9Z"
          fill="#0B1220"
          fillOpacity="0.84"
        />
        <path
          d="M21.5 31.5L28.5 38.5L43.5 22.5"
          stroke={`url(#${innerWingGradId})`}
          strokeWidth="4.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
};

export const Navbar: React.FC<NavbarProps> = ({
  systems,
  archivedSystems,
  activeSystem,
  onSelectSystem,
  issues,
  currentUserName,
  isAdmin,
  pendingJoinRequestsCount = 0,
  isDesktopSidebarOpen,
  isMobileSidebarOpen,
  onToggleMobileSidebar,
  onOpenCommandPalette,
  onOpenProfileModal
}) => {
  const [isSwitcherOpen, setIsSwitcherOpen] = useState(false);
  const switcherRef = useRef<HTMLDivElement>(null);

  const isInSystem = Boolean(activeSystem && activeSystem !== 'HOME');
  const isViewingArchived = isInSystem && archivedSystems.includes(activeSystem);

  // Close the header system switcher whenever sidebar opens or user navigates home
  useEffect(() => {
    if (isDesktopSidebarOpen || isMobileSidebarOpen || !isInSystem) {
      setIsSwitcherOpen(false);
    }
  }, [isDesktopSidebarOpen, isMobileSidebarOpen, isInSystem]);

  useMobileBackHandler(isSwitcherOpen, () => setIsSwitcherOpen(false));

  useEffect(() => {
    if (!isSwitcherOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (switcherRef.current && !switcherRef.current.contains(e.target as Node)) {
        setIsSwitcherOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsSwitcherOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [isSwitcherOpen]);

  const systemCounters = useMemo(() => {
    const totalBySys: Record<string, number> = {};
    const openBySys: Record<string, number> = {};
    const criticalBySys: Record<string, number> = {};

    for (const iss of issues) {
      const sys = iss.system;
      totalBySys[sys] = (totalBySys[sys] || 0) + 1;
      if (iss.status !== 'נבדק תקין') {
        openBySys[sys] = (openBySys[sys] || 0) + 1;
        if (iss.severity === 'קריטית') {
          criticalBySys[sys] = (criticalBySys[sys] || 0) + 1;
        }
      }
    }
    return { totalBySys, openBySys, criticalBySys };
  }, [issues]);

  const userInitials = useMemo(() => {
    const parts = (currentUserName || '').trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return 'צמ';
    if (parts.length === 1) return parts[0].slice(0, 2);
    return `${parts[0][0] || ''}${parts[1][0] || ''}`;
  }, [currentUserName]);

  const hasAdminAlert = isAdmin && pendingJoinRequestsCount > 0;

  return (
    <header
      dir="rtl"
      className="sticky top-0 z-30 h-14 bg-white/85 dark:bg-[#0b1120]/85 backdrop-blur-xl border-b border-slate-200/80 dark:border-slate-800/80 safe-top"
    >
      <div className="h-full max-w-[1600px] mx-auto px-2.5 sm:px-4 flex items-center justify-between gap-2 min-w-0 sm:grid sm:grid-cols-[1fr_auto_1fr]">
        {/* RIGHT (RTL Start): Sidebar Toggle + Logo (and "צב מן" on Home & sm+) */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 min-w-0 sm:justify-self-start">
          {/* Mobile Drawer Toggle (< lg only — Desktop uses the Floating Sidebar circular toggle) */}
          <button
            type="button"
            onClick={onToggleMobileSidebar}
            aria-label={isMobileSidebarOpen ? 'סגור תפריט צד' : 'פתח תפריט צד'}
            aria-expanded={isMobileSidebarOpen}
            className="lg:hidden relative flex items-center justify-center w-9 h-9 rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-95 transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            title={isMobileSidebarOpen ? 'סגור תפריט צד' : 'פתח תפריט צד'}
          >
            <Menu className="w-5 h-5" aria-hidden="true" />
            {hasAdminAlert && !isMobileSidebarOpen && (
              <span
                className="absolute top-1.5 left-1.5 w-2 h-2 rounded-full bg-rose-500 ring-2 ring-white dark:ring-[#0b1120]"
                aria-hidden="true"
              />
            )}
          </button>

          {/* Brand Button: Logo + "צב מן" (text hidden on < sm only while inside a system to guarantee zero overlap) */}
          <button
            type="button"
            onClick={() => {
              onSelectSystem('HOME');
              if (typeof window !== 'undefined') {
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }
            }}
            title="מעבר לדף הבית"
            aria-label="צב מן — מעבר לדף הבית"
            className="flex items-center gap-2 py-1 px-0.5 sm:px-1 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 active:scale-[0.98] transition-opacity hover:opacity-90 cursor-pointer shrink-0"
          >
            <TzavManEmblem />
            <span
              className={`${
                isInSystem ? 'hidden sm:inline' : 'inline'
              } text-base sm:text-lg font-black tracking-tight text-slate-900 dark:text-white whitespace-nowrap`}
            >
              צב מן
            </span>
          </button>
        </div>

        {/* CENTER: Active System Switcher Pill — ONLY when inside a system AND Sidebar is CLOSED */}
        <div className="flex-1 min-w-0 flex justify-center sm:flex-none sm:justify-self-center">
          {isInSystem && (
            <div
              ref={switcherRef}
              className={`relative max-w-full min-w-0 ${
                isMobileSidebarOpen ? 'hidden' : 'inline-flex'
              } ${isDesktopSidebarOpen ? 'lg:hidden' : 'lg:inline-flex'}`}
            >
              <button
                type="button"
                onClick={() => setIsSwitcherOpen((prev) => !prev)}
                aria-expanded={isSwitcherOpen}
                aria-haspopup="listbox"
                title="לחץ להחלפה מהירה בין מערכות"
                className={`inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-3.5 py-1.5 rounded-full border text-xs sm:text-sm font-extrabold max-w-full sm:max-w-[280px] min-w-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                  isSwitcherOpen
                    ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                    : isViewingArchived
                    ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200 border-amber-300 dark:border-amber-700'
                    : 'bg-slate-100/90 dark:bg-slate-800/90 hover:bg-slate-200/80 dark:hover:bg-slate-700/80 text-slate-900 dark:text-slate-100 border-slate-200/90 dark:border-slate-700/90'
                }`}
              >
                {isViewingArchived ? (
                  <Archive className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      isSwitcherOpen ? 'bg-white' : 'bg-blue-600 dark:bg-sky-400'
                    }`}
                    aria-hidden="true"
                  />
                )}
                <span className="truncate bidi-isolate">{activeSystem}</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 shrink-0 transition-transform duration-150 ${
                    isSwitcherOpen ? 'rotate-180 text-white' : 'text-slate-400 dark:text-slate-400'
                  }`}
                  aria-hidden="true"
                />
              </button>

              {isSwitcherOpen && (
                <div
                  role="listbox"
                  aria-label="בחר מערכת"
                  className="absolute top-full mt-2 left-1/2 -translate-x-1/2 w-[min(88vw,300px)] bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl p-2 z-50 animate-in fade-in zoom-in-95"
                >
                  <div className="flex items-center justify-between px-2.5 py-1.5 mb-1 border-b border-slate-100 dark:border-slate-800">
                    <span className="text-[11px] font-extrabold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5 text-blue-600 dark:text-sky-400" aria-hidden="true" />
                      <span>החלפת מערכת מהירה</span>
                    </span>
                    <span className="text-[11px] font-mono tabular-nums text-slate-400">
                      {systems.length}
                    </span>
                  </div>

                  <div className="max-h-64 overflow-y-auto modal-scroll-area space-y-1 py-0.5">
                    {systems.map((sys) => {
                      const isCurrent = activeSystem === sys;
                      const openCount = systemCounters.openBySys[sys] || 0;
                      const criticalCount = systemCounters.criticalBySys[sys] || 0;

                      return (
                        <button
                          key={sys}
                          type="button"
                          role="option"
                          aria-selected={isCurrent}
                          onClick={() => {
                            onSelectSystem(sys);
                            setIsSwitcherOpen(false);
                          }}
                          className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer text-right ${
                            isCurrent
                              ? 'bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-500/30'
                              : 'hover:bg-slate-100/80 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 border border-transparent'
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <span
                              className={`w-2 h-2 rounded-full shrink-0 ${
                                isCurrent
                                  ? 'bg-blue-600 dark:bg-sky-400'
                                  : criticalCount > 0
                                  ? 'bg-rose-500'
                                  : 'bg-slate-300 dark:bg-slate-600'
                              }`}
                              aria-hidden="true"
                            />
                            <span className="truncate bidi-isolate">{sys}</span>
                          </span>

                          <span className="flex items-center gap-1.5 shrink-0 tabular-nums">
                            {criticalCount > 0 && (
                              <span className="inline-flex items-center gap-0.5 text-[10px] font-mono font-bold text-rose-600 dark:text-rose-400">
                                <Flame className="w-3 h-3 fill-rose-500 text-rose-500" aria-hidden="true" />
                                <span>{criticalCount}</span>
                              </span>
                            )}
                            <span className="px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] font-mono">
                              {openCount}
                            </span>
                            {isCurrent && (
                              <Check className="w-3.5 h-3.5 text-blue-600 dark:text-sky-400" aria-hidden="true" />
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="pt-1.5 mt-1 border-t border-slate-100 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectSystem('HOME');
                        setIsSwitcherOpen(false);
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-blue-700 dark:hover:text-sky-300 hover:bg-slate-100/80 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                      <Home className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>חזור לדף הבית</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* LEFT (RTL End): Compact desktop Ctrl+K pill + User Name Pill (zero mobile header clutter!) */}
        <div className="flex items-center gap-2 shrink-0 sm:justify-self-end">
          {onOpenCommandPalette && (
            <button
              type="button"
              onClick={onOpenCommandPalette}
              title="חיפוש גלובלי ופקודות מהירות (Ctrl+K)"
              aria-label="פתח חיפוש מהיר (Ctrl+K)"
              className="hidden md:inline-flex items-center gap-2 h-9 px-3 rounded-full bg-slate-100/90 hover:bg-slate-200/80 dark:bg-slate-800/90 dark:hover:bg-slate-700/80 border border-slate-200/80 dark:border-slate-700/80 text-xs font-bold text-slate-600 dark:text-slate-300 transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
              <span className="hidden xl:inline">חיפוש מהיר</span>
              <kbd
                dir="ltr"
                className="px-1.5 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700 text-[10px] font-mono font-extrabold text-slate-500 dark:text-slate-300"
              >
                Ctrl+K
              </kbd>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenProfileModal}
            title={`פרופיל משתמש: ${currentUserName}`}
            aria-label={`פרופיל משתמש: ${currentUserName}`}
            className={`inline-flex items-center justify-center rounded-full bg-slate-100/90 hover:bg-slate-200/80 dark:bg-slate-800/90 dark:hover:bg-slate-700/80 border border-slate-200/80 dark:border-slate-700/80 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
              isInSystem
                ? 'p-0.5 sm:gap-2 sm:pl-3 sm:pr-1 sm:py-1 sm:max-w-[200px]'
                : 'gap-1.5 sm:gap-2 pl-2.5 sm:pl-3 pr-1 py-1 max-w-[175px] sm:max-w-[220px]'
            }`}
          >
            <span className="w-7 h-7 rounded-full bg-blue-600 dark:bg-sky-500 text-white dark:text-slate-950 text-[11px] font-black flex items-center justify-center shrink-0">
              {userInitials}
            </span>
            <span
              className={`${
                isInSystem ? 'hidden sm:inline' : 'inline'
              } text-xs font-bold text-slate-800 dark:text-slate-100 truncate rtl-safe`}
            >
              {currentUserName}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
};
