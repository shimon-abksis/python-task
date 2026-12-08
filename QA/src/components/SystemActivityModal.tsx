import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  ChevronLeft,
  History,
  Image as ImageIcon,
  MessageSquare,
  Pencil,
  Search,
  X
} from 'lucide-react';
import { STATUS_CONFIG, StdIssue } from '../types/std';
import { TeamMember } from '../utils/teamMembers';
import {
  ActivityCategory,
  ActivityKind,
  buildSystemActivityFeed,
  countActivityByCategory,
  filterActivityFeed
} from '../utils/activityLogUtils';
import { getRoleBadgeStyle, getRoleDisplayLabel } from '../utils/roleUtils';
import { useModalUx } from '../utils/modalViewportAndBack';

interface SystemActivityModalProps {
  systemName: string;
  systemIssues: StdIssue[];
  teamMembers: TeamMember[];
  onSelectIssue: (issueId: string) => void;
  onClose: () => void;
}

const PAGE_SIZE = 25;

const CATEGORY_TABS: ReadonlyArray<{ key: ActivityCategory; label: string }> = [
  { key: 'all', label: 'הכל' },
  { key: 'status', label: 'שינויי סטטוס' },
  { key: 'edit', label: 'דחיפות ועריכות' },
  { key: 'comment', label: 'הערות' }
];

function formatActivityTime(ts: number): string {
  if (!ts) return '';
  try {
    return new Intl.DateTimeFormat('he-IL', {
      day: '2-digit',
      month: '2-digit',
      year: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    }).format(new Date(ts));
  } catch {
    return '';
  }
}

function getKindMeta(kind: ActivityKind): {
  label: string;
  iconBg: string;
  Icon: React.FC<{ className?: string }>;
} {
  if (kind === 'status') {
    return {
      label: 'סטטוס',
      iconBg:
        'bg-sky-100/90 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border-sky-200/80 dark:border-sky-800/80',
      Icon: ArrowLeftRight
    };
  }
  if (kind === 'comment') {
    return {
      label: 'הערה',
      iconBg:
        'bg-emerald-100/90 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-800/80',
      Icon: MessageSquare
    };
  }
  return {
    label: 'עריכה',
    iconBg:
      'bg-amber-100/90 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200/80 dark:border-amber-800/80',
    Icon: Pencil
  };
}

export const SystemActivityModal: React.FC<SystemActivityModalProps> = ({
  systemName,
  systemIssues,
  teamMembers,
  onSelectIssue,
  onClose
}) => {
  const [category, setCategory] = useState<ActivityCategory>('all');
  const [query, setQuery] = useState('');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  useModalUx(true, onClose);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [category, query, systemName]);

  const allItems = useMemo(
    () => buildSystemActivityFeed(systemIssues, teamMembers),
    [systemIssues, teamMembers]
  );

  const categoryCounts = useMemo(() => countActivityByCategory(allItems), [allItems]);

  const filteredItems = useMemo(
    () => filterActivityFeed(allItems, { category, query }),
    [allItems, category, query]
  );

  const visibleItems = useMemo(
    () => filteredItems.slice(0, visibleCount),
    [filteredItems, visibleCount]
  );

  const remainingCount = Math.max(0, filteredItems.length - visibleItems.length);
  const displaySystemLabel =
    systemName === 'ALL' || !systemName ? 'כלל המערכות המורשות' : systemName;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-xs modal-backdrop-safe sm:p-5 overflow-hidden overscroll-none"
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label="שינויים אחרונים במערכת"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-slate-900 rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200/90 dark:border-slate-800 w-full max-w-2xl my-auto overflow-hidden flex flex-col modal-card-safe sm:max-h-[86dvh] animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-4 border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/75 dark:bg-slate-950/60 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200/80 dark:border-indigo-800/70 flex items-center justify-center text-indigo-600 dark:text-indigo-400 shrink-0">
              <History className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white tracking-tight">
                  שינויים אחרונים
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-sky-300 border border-blue-200/80 dark:border-blue-800/80 truncate max-w-[180px] bidi-isolate">
                  {displaySystemLabel}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                יומן פעילות ועדכוני תקלות • לחץ על שורה כדי לקפוץ ישירות לתקלה בטבלה
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 transition cursor-pointer shrink-0"
            aria-label="סגור"
            title="סגור (Esc)"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Search + Category Filter Strip */}
        <div className="px-4 sm:px-6 py-3 border-b border-slate-200/75 dark:border-slate-800/90 bg-white dark:bg-slate-900 space-y-2.5 shrink-0">
          <div className="relative">
            <Search
              className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="חיפוש לפי שם משתמש, #מזהה תקלה או תיאור שינוי..."
              aria-label="חיפוש בהיסטוריית השינויים"
              className="w-full pr-9 pl-8 py-2 rounded-xl border border-slate-200/90 dark:border-slate-700/80 bg-slate-50/75 dark:bg-slate-950/60 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-400 dark:focus:border-indigo-500 transition rtl-safe"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition cursor-pointer"
                aria-label="נקה חיפוש"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {CATEGORY_TABS.map((tab) => {
              const isActive = category === tab.key;
              const count = categoryCounts[tab.key];
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setCategory(tab.key)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition cursor-pointer ${
                    isActive
                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                      : 'bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-slate-200/90 dark:border-slate-700/80 hover:border-indigo-300 dark:hover:border-indigo-500/50 hover:text-indigo-700 dark:hover:text-indigo-300'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono font-extrabold leading-none tabular-nums ${
                      isActive
                        ? 'bg-white/20 text-white'
                        : 'bg-slate-200/75 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Activity Feed */}
        <div className="flex-1 min-h-0 overflow-y-auto modal-scroll-area p-3.5 sm:p-5 space-y-2 bg-slate-50/50 dark:bg-slate-950/40">
          {visibleItems.length === 0 ? (
            <div className="py-12 px-4 text-center space-y-2.5">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 flex items-center justify-center">
                <History className="w-6 h-6" />
              </div>
              <p className="text-sm font-extrabold text-slate-700 dark:text-slate-200">
                {allItems.length === 0
                  ? 'אין עדיין היסטוריית שינויים במערכת זו'
                  : 'לא נמצאו שינויים התואמים לסינון'}
              </p>
              {(category !== 'all' || query.trim()) && (
                <button
                  type="button"
                  onClick={() => {
                    setCategory('all');
                    setQuery('');
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 text-xs font-bold hover:bg-indigo-100 dark:hover:bg-indigo-900/50 transition cursor-pointer"
                >
                  נקה סינון
                </button>
              )}
            </div>
          ) : (
            <>
              {visibleItems.map((item) => {
                const { iconBg, Icon } = getKindMeta(item.kind);
                const statusCfg = STATUS_CONFIG[item.issueStatus];
                const roleLabel = item.actorRole
                  ? getRoleDisplayLabel(item.actorRole, item.actorIsTeamLead)
                  : null;
                const roleBadge = item.actorRole
                  ? getRoleBadgeStyle(item.actorRole, item.actorIsTeamLead).badge
                  : null;

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectIssue(item.issueId)}
                    className="group w-full text-right p-3 sm:p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/85 dark:border-slate-800 hover:border-indigo-300 dark:hover:border-indigo-500/60 hover:bg-indigo-50/35 dark:hover:bg-indigo-950/25 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition flex items-start gap-3 cursor-pointer"
                  >
                    <div
                      className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${iconBg}`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>

                    <div className="flex-1 min-w-0 space-y-1.5">
                      {/* Row 1: Actor + Role Badge + Timestamp */}
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                          <span className="text-xs sm:text-[13px] font-extrabold text-slate-900 dark:text-slate-100 truncate rtl-safe">
                            {item.actor}
                          </span>
                          {roleLabel && roleBadge && (
                            <span
                              className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold border leading-none ${roleBadge}`}
                            >
                              {roleLabel}
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] font-mono text-slate-400 dark:text-slate-500 tabular-nums shrink-0">
                          {formatActivityTime(item.timestamp)}
                        </span>
                      </div>

                      {/* Row 2: Change Description */}
                      <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed line-clamp-2 rtl-safe">
                        {item.actionText}
                      </p>

                      {/* Row 3: Issue Chip + Status + Jump Cue */}
                      <div className="flex items-center justify-between gap-2 pt-0.5 flex-wrap">
                        <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200/80 dark:border-slate-700 text-[11px] font-bold max-w-full">
                            <span className="font-mono text-indigo-600 dark:text-indigo-400 shrink-0">
                              #{item.testCaseId}
                            </span>
                            <span className="truncate max-w-[240px] sm:max-w-[320px] rtl-safe">
                              {item.issueSubject}
                            </span>
                          </span>
                          {statusCfg && (
                            <span
                              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold border ${statusCfg.bgBadge} ${statusCfg.textBadge} ${statusCfg.borderBadge}`}
                            >
                              <span className={`w-1.5 h-1.5 rounded-full ${statusCfg.dotColor}`} />
                              <span>{item.issueStatus}</span>
                            </span>
                          )}
                          {item.hasAttachment && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                              <ImageIcon className="w-3 h-3" />
                              <span>מדיה</span>
                            </span>
                          )}
                        </div>

                        <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-indigo-600 dark:text-indigo-400 opacity-70 group-hover:opacity-100 transition shrink-0">
                          <span>לתקלה</span>
                          <ChevronLeft className="w-3.5 h-3.5 group-hover:-translate-x-0.5 transition-transform" />
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}

              {remainingCount > 0 && (
                <div className="pt-2 pb-1 flex justify-center">
                  <button
                    type="button"
                    onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                    className="px-4 py-2 rounded-xl bg-white dark:bg-slate-900 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 border border-slate-200 dark:border-slate-700 hover:border-indigo-300 dark:hover:border-indigo-600 text-xs font-extrabold text-indigo-700 dark:text-indigo-300 shadow-2xs transition cursor-pointer"
                  >
                    טען עוד ({remainingCount} נוספים)
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer Summary */}
        <div className="px-4 sm:px-6 py-2.5 border-t border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
          <span className="font-semibold tabular-nums">
            מציג {visibleItems.length} מתוך {filteredItems.length} פעולות
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition cursor-pointer"
          >
            סגור
          </button>
        </div>
      </div>
    </div>
  );
};
