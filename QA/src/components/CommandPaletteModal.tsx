import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  BarChart3,
  BellRing,
  Bot,
  CornerDownLeft,
  Flame,
  Home,
  Layers,
  MessageCircle,
  Moon,
  Plus,
  Search,
  ShieldCheck,
  Sun,
  Terminal,
  User,
  UserPlus,
  Users,
  X
} from 'lucide-react';
import { SEVERITY_CONFIG, STATUS_CONFIG, StdIssue } from '../types/std';
import { useModalUx } from '../utils/modalViewportAndBack';
import {
  CommandPaletteActionId,
  CommandPaletteFlatItem,
  isSystemAuthorizedForPalette,
  searchCommandPalette
} from '../utils/commandPaletteUtils';

export interface CommandPaletteModalProps {
  systems: string[];
  archivedSystems: string[];
  issues: StdIssue[];
  activeSystem: string;
  isAdmin: boolean;
  isTeamLead?: boolean;
  canCreateOrEdit: boolean;
  userAllowedSystems: string[] | null;
  hasMcp: boolean;
  theme: 'light' | 'dark';
  onSelectSystem: (sys: string) => void;
  onSelectIssue: (issue: StdIssue) => void;
  onExecuteAction: (actionId: CommandPaletteActionId) => void;
  onClose: () => void;
}

export const CommandPaletteModal: React.FC<CommandPaletteModalProps> = ({
  systems,
  archivedSystems,
  issues,
  activeSystem,
  isAdmin,
  isTeamLead = false,
  canCreateOrEdit,
  userAllowedSystems,
  hasMcp,
  theme,
  onSelectSystem,
  onSelectIssue,
  onExecuteAction,
  onClose
}) => {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const itemRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  // Locks body scroll + closes cleanly on phone Back button / swipe-back
  useModalUx(true, onClose);

  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
    return () => cancelAnimationFrame(raf);
  }, []);

  const results = useMemo(
    () =>
      searchCommandPalette({
        query,
        systems,
        archivedSystems,
        issues,
        isAdmin,
        isTeamLead,
        userAllowedSystems,
        canCreateOrEdit,
        activeSystem,
        hasMcp,
        theme
      }),
    [
      query,
      systems,
      archivedSystems,
      issues,
      isAdmin,
      isTeamLead,
      userAllowedSystems,
      canCreateOrEdit,
      activeSystem,
      hasMcp,
      theme
    ]
  );

  // Authorized system whitelist for navigation guard
  const authorizedSystemsList = useMemo(() => {
    const archivedSet = new Set(archivedSystems || []);
    const active = (systems || []).filter((s) => Boolean(s) && !archivedSet.has(s));
    if (isAdmin || userAllowedSystems === null) return active;
    const allowedSet = new Set(userAllowedSystems);
    return active.filter((s) => allowedSet.has(s));
  }, [systems, archivedSystems, isAdmin, userAllowedSystems]);

  const systemCounters = useMemo(() => {
    const openBySys: Record<string, number> = {};
    const critBySys: Record<string, number> = {};
    const authSet = new Set(authorizedSystemsList);
    for (const iss of issues) {
      if (!authSet.has(iss.system)) continue;
      if (iss.status !== 'נבדק תקין' && iss.status !== 'חסום לבדיקה') {
        openBySys[iss.system] = (openBySys[iss.system] || 0) + 1;
        if (iss.severity === 'קריטית') {
          critBySys[iss.system] = (critBySys[iss.system] || 0) + 1;
        }
      }
    }
    return { openBySys, critBySys };
  }, [issues, authorizedSystemsList]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, results.flatItems.length]);

  useEffect(() => {
    const activeItem = results.flatItems[activeIndex];
    if (!activeItem) return;
    const el = itemRefs.current[activeItem.id];
    el?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, results.flatItems]);

  const handleTriggerItem = (item: CommandPaletteFlatItem) => {
    if (item.type === 'system') {
      if (!isSystemAuthorizedForPalette(item.system, authorizedSystemsList)) return;
      onClose();
      onSelectSystem(item.system);
      return;
    }
    if (item.type === 'issue') {
      if (!isSystemAuthorizedForPalette(item.issue.system, authorizedSystemsList)) return;
      onClose();
      onSelectIssue(item.issue);
      return;
    }
    onClose();
    onExecuteAction(item.action.id);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (results.flatItems.length === 0) return;

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => (prev + 1) % results.flatItems.length);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) =>
          prev <= 0 ? results.flatItems.length - 1 : prev - 1
        );
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const item = results.flatItems[activeIndex];
        if (item) {
          handleTriggerItem(item);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [results.flatItems, activeIndex, onClose]);

  const renderActionIcon = (id: CommandPaletteActionId) => {
    switch (id) {
      case 'home':
        return <Home className="w-4 h-4 text-blue-600 dark:text-sky-400" aria-hidden="true" />;
      case 'new-issue':
        return <Plus className="w-4 h-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />;
      case 'open-chat':
        return <MessageCircle className="w-4 h-4 text-violet-600 dark:text-violet-400" aria-hidden="true" />;
      case 'mcp':
        return <Bot className="w-4 h-4 text-blue-600 dark:text-sky-400" aria-hidden="true" />;
      case 'notifications':
        return <BellRing className="w-4 h-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />;
      case 'toggle-theme':
        return theme === 'dark' ? (
          <Sun className="w-4 h-4 text-amber-400" aria-hidden="true" />
        ) : (
          <Moon className="w-4 h-4 text-slate-600" aria-hidden="true" />
        );
      case 'profile':
        return <User className="w-4 h-4 text-slate-600 dark:text-slate-300" aria-hidden="true" />;
      case 'admin-tools':
        return <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-sky-400" aria-hidden="true" />;
      case 'admin-team':
        return <Users className="w-4 h-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />;
      case 'admin-join-requests':
        return <UserPlus className="w-4 h-4 text-rose-600 dark:text-rose-400" aria-hidden="true" />;
      case 'admin-report':
        return <BarChart3 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />;
      case 'admin-archive':
        return <Archive className="w-4 h-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />;
      case 'admin-dev-vault':
        return <Terminal className="w-4 h-4 text-slate-600 dark:text-slate-300" aria-hidden="true" />;
    }
  };

  const getFlatIndex = (itemId: string) =>
    results.flatItems.findIndex((x) => x.id === itemId);

  return (
    <div
      className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-slate-950/60 dark:bg-slate-950/80 backdrop-blur-xs modal-backdrop-safe overflow-hidden overscroll-none pt-10 sm:pt-4"
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label="חיפוש מהיר ותפריט פקודות"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-white/95 dark:bg-[#0f172a]/95 backdrop-blur-xl rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200/90 dark:border-slate-700/80 overflow-hidden modal-card-safe flex flex-col animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Search Input */}
        <div className="flex items-center gap-2.5 px-4 py-3.5 border-b border-slate-200/85 dark:border-slate-800 shrink-0">
          <Search className="w-5 h-5 text-blue-600 dark:text-sky-400 shrink-0" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="חיפוש מהיר: #מזהה תקלה, נושא, מערכת, כותב או פקודה..."
            aria-label="חיפוש גלובלי ותפריט פקודות"
            className="flex-1 min-w-0 bg-transparent text-sm sm:text-[15px] font-semibold text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none rtl-safe"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="p-1 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition-colors"
              aria-label="נקה חיפוש"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[11px] font-mono font-bold text-slate-500 dark:text-slate-300 cursor-pointer shrink-0 transition-colors"
            aria-label="סגור חיפוש מהיר"
            title="סגור (Esc)"
          >
            Esc
          </button>
        </div>

        {/* Scrollable Results Body */}
        <div className="flex-1 min-h-0 overflow-y-auto modal-scroll-area p-2.5 sm:p-3 space-y-3.5 max-h-[65dvh]">
          {results.flatItems.length === 0 ? (
            <div className="py-12 px-4 text-center space-y-1.5">
              <div className="text-sm font-extrabold text-slate-700 dark:text-slate-200">
                לא נמצאו תוצאות עבור &quot;{query.trim()}&quot;
              </div>
              <p className="text-xs text-slate-400 dark:text-slate-500">
                נסה לחפש לפי מספר תסריט (למשל #12), שם מערכת מורשית, סטטוס או פקודה מהירה.
              </p>
            </div>
          ) : (
            <>
              {/* 1. Authorized Systems */}
              {results.systems.length > 0 && (
                <section aria-label="מערכות" className="space-y-1">
                  <div className="px-2.5 text-[11px] font-extrabold text-slate-400 dark:text-slate-500">
                    מערכות מורשות ({results.systems.length})
                  </div>
                  <div className="space-y-0.5">
                    {results.systems.map((sys) => {
                      const itemId = `sys:${sys}`;
                      const idx = getFlatIndex(itemId);
                      const isActive = idx === activeIndex;
                      const openCount = systemCounters.openBySys[sys] || 0;
                      const critCount = systemCounters.critBySys[sys] || 0;

                      return (
                        <button
                          key={itemId}
                          ref={(el) => {
                            itemRefs.current[itemId] = el;
                          }}
                          type="button"
                          onMouseEnter={() => setActiveIndex(idx)}
                          onClick={() => handleTriggerItem({ type: 'system', id: itemId, system: sys })}
                          className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl text-right transition-colors cursor-pointer ${
                            isActive
                              ? 'bg-blue-600 text-white shadow-sm'
                              : 'text-slate-800 dark:text-slate-100 hover:bg-slate-100/90 dark:hover:bg-slate-800/80'
                          }`}
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <span
                              className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                                isActive
                                  ? 'bg-white/20 text-white'
                                  : 'bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-sky-400'
                              }`}
                            >
                              <Layers className="w-4 h-4" aria-hidden="true" />
                            </span>
                            <span className="min-w-0">
                              <span className="block text-xs sm:text-sm font-extrabold truncate bidi-isolate">
                                {sys}
                              </span>
                              <span
                                className={`block text-[11px] ${
                                  isActive ? 'text-blue-100' : 'text-slate-400 dark:text-slate-500'
                                }`}
                              >
                                {sys === activeSystem ? 'מערכת פעילה כעת' : 'מעבר ללוח התקלות'}
                              </span>
                            </span>
                          </span>

                          <span className="flex items-center gap-1.5 shrink-0 tabular-nums">
                            {critCount > 0 && (
                              <span
                                className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[10px] font-mono font-bold ${
                                  isActive
                                    ? 'bg-rose-500/35 text-white'
                                    : 'bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400'
                                }`}
                              >
                                <Flame className="w-3 h-3" aria-hidden="true" />
                                <span>{critCount}</span>
                              </span>
                            )}
                            <span
                              className={`px-2 py-0.5 rounded-md text-[11px] font-mono font-bold ${
                                isActive
                                  ? 'bg-white/20 text-white'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              {openCount} פתוחות
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* 2. Authorized Issues */}
              {results.issues.length > 0 && (
                <section aria-label="תקלות" className="space-y-1">
                  <div className="px-2.5 text-[11px] font-extrabold text-slate-400 dark:text-slate-500">
                    {query.trim() ? `תקלות תואמות (${results.issues.length})` : 'תקלות אחרונות'}
                  </div>
                  <div className="space-y-0.5">
                    {results.issues.map((iss) => {
                      const itemId = `iss:${iss.id}`;
                      const idx = getFlatIndex(itemId);
                      const isActive = idx === activeIndex;
                      const stStyle = STATUS_CONFIG[iss.status] || STATUS_CONFIG['פתוח'];
                      const sev = iss.severity || 'בינונית';
                      const sevStyle = SEVERITY_CONFIG[sev] || SEVERITY_CONFIG['בינונית'];

                      return (
                        <button
                          key={itemId}
                          ref={(el) => {
                            itemRefs.current[itemId] = el;
                          }}
                          type="button"
                          onMouseEnter={() => setActiveIndex(idx)}
                          onClick={() => handleTriggerItem({ type: 'issue', id: itemId, issue: iss })}
                          className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl text-right transition-colors cursor-pointer ${
                            isActive
                              ? 'bg-blue-600 text-white shadow-sm'
                              : 'text-slate-800 dark:text-slate-100 hover:bg-slate-100/90 dark:hover:bg-slate-800/80'
                          }`}
                        >
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span
                                className={`px-1.5 py-0.5 rounded-md font-mono font-extrabold text-[11px] shrink-0 tabular-nums ${
                                  isActive
                                    ? 'bg-white/20 text-white'
                                    : 'bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-sky-300 border border-blue-200/70 dark:border-blue-500/30'
                                }`}
                              >
                                #{iss.testCaseId}
                              </span>
                              <span className="text-xs sm:text-[13px] font-bold truncate rtl-safe">
                                {iss.subject}
                              </span>
                            </div>
                            <div
                              className={`flex items-center gap-2 text-[11px] ${
                                isActive ? 'text-blue-100' : 'text-slate-500 dark:text-slate-400'
                              }`}
                            >
                              <span className="font-semibold truncate max-w-[140px] bidi-isolate">
                                {iss.system}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="truncate rtl-safe">{iss.createdBy}</span>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <span
                              className={`hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                                isActive
                                  ? 'bg-white/15 text-white border-white/25'
                                  : `${sevStyle.bgBadge} ${sevStyle.textBadge} ${sevStyle.borderBadge}`
                              }`}
                            >
                              {sev}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                                isActive
                                  ? 'bg-white/20 text-white border-white/30'
                                  : `${stStyle.bgBadge} ${stStyle.textBadge} ${stStyle.borderBadge}`
                              }`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                  isActive ? 'bg-white' : stStyle.dotColor
                                }`}
                                aria-hidden="true"
                              />
                              <span>{iss.status}</span>
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* 3. Role-Gated Quick Actions */}
              {results.actions.length > 0 && (
                <section aria-label="פעולות מהירות" className="space-y-1">
                  <div className="px-2.5 text-[11px] font-extrabold text-slate-400 dark:text-slate-500">
                    פעולות מהירות
                  </div>
                  <div className="space-y-0.5">
                    {results.actions.map((act) => {
                      const itemId = `act:${act.id}`;
                      const idx = getFlatIndex(itemId);
                      const isActive = idx === activeIndex;

                      return (
                        <button
                          key={itemId}
                          ref={(el) => {
                            itemRefs.current[itemId] = el;
                          }}
                          type="button"
                          onMouseEnter={() => setActiveIndex(idx)}
                          onClick={() =>
                            handleTriggerItem({ type: 'action', id: itemId, action: act })
                          }
                          className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl text-right transition-colors cursor-pointer ${
                            isActive
                              ? 'bg-blue-600 text-white shadow-sm'
                              : 'text-slate-800 dark:text-slate-100 hover:bg-slate-100/90 dark:hover:bg-slate-800/80'
                          }`}
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <span
                              className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                                isActive
                                  ? 'bg-white/20 text-white'
                                  : 'bg-slate-100 dark:bg-slate-800'
                              }`}
                            >
                              {renderActionIcon(act.id)}
                            </span>
                            <span className="min-w-0">
                              <span className="block text-xs sm:text-[13px] font-bold truncate">
                                {act.title}
                              </span>
                              <span
                                className={`block text-[11px] truncate ${
                                  isActive ? 'text-blue-100' : 'text-slate-400 dark:text-slate-500'
                                }`}
                              >
                                {act.subtitle}
                              </span>
                            </span>
                          </span>

                          {isActive && (
                            <CornerDownLeft className="w-3.5 h-3.5 shrink-0 opacity-90" aria-hidden="true" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}
            </>
          )}
        </div>

        {/* Compact Footer Hints */}
        <div className="px-4 py-2.5 border-t border-slate-200/80 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-950/60 flex items-center justify-between gap-2 text-[11px] text-slate-400 dark:text-slate-500 shrink-0">
          <div className="hidden sm:flex items-center gap-3 font-medium">
            <span className="inline-flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono text-[10px] text-slate-600 dark:text-slate-300">
                ↑↓
              </kbd>
              <span>ניווט</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono text-[10px] text-slate-600 dark:text-slate-300">
                Enter
              </kbd>
              <span>בחירה</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono text-[10px] text-slate-600 dark:text-slate-300">
                Esc
              </kbd>
              <span>סגירה</span>
            </span>
          </div>
          <span className="font-mono text-[10px] tabular-nums">
            Ctrl+K · חיפוש מאובטח במערכות המורשות שלך
          </span>
        </div>
      </div>
    </div>
  );
};
