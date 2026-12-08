import React, { useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  Check,
  ChevronDown,
  Columns3,
  FileSpreadsheet,
  Flame,
  LayoutGrid,
  MessageCircle,
  MonitorSmartphone,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Table2,
  UserCheck,
  X
} from 'lucide-react';
import {
  PLATFORMS,
  STATUSES,
  STATUS_CONFIG,
  StdIssue,
  StdPlatform,
  StdStatus
} from '../types/std';
import { useMobileBackHandler } from '../utils/modalViewportAndBack';

interface FilterBarProps {
  searchQuery: string;
  onSearchChange: (q: string) => void;
  platformFilter: StdPlatform | 'ALL';
  onPlatformFilterChange: (p: StdPlatform | 'ALL') => void;
  statusFilter: StdStatus | 'ALL';
  onStatusFilterChange: (s: StdStatus | 'ALL') => void;
  quickPreset: 'ALL' | 'MY_ISSUES' | 'CRITICAL';
  onQuickPresetChange: (preset: 'ALL' | 'MY_ISSUES' | 'CRITICAL') => void;
  myIssuesCount: number;
  criticalIssuesCount: number;
  viewMode: 'cards' | 'table' | 'kanban';
  onViewModeChange: (mode: 'cards' | 'table' | 'kanban') => void;
  systemIssues: StdIssue[];
  filteredCount: number;
  onExportCsv: () => void;
  onResetFilters: () => void;
  canCreateOrEdit?: boolean;
  onOpenNewIssue?: () => void;
  onOpenSystemChat?: () => void;
  unreadChatCount?: number;
  isChatOpen?: boolean;
  hasChatTyping?: boolean;
}

export const FilterBar: React.FC<FilterBarProps> = ({
  searchQuery,
  onSearchChange,
  platformFilter,
  onPlatformFilterChange,
  statusFilter,
  onStatusFilterChange,
  quickPreset,
  onQuickPresetChange,
  myIssuesCount,
  criticalIssuesCount,
  viewMode,
  onViewModeChange,
  systemIssues,
  filteredCount,
  onExportCsv,
  onResetFilters,
  canCreateOrEdit = false,
  onOpenNewIssue,
  onOpenSystemChat,
  unreadChatCount = 0,
  isChatOpen = false,
  hasChatTyping = false
}) => {
  // Both status summary and filter panel start collapsed for an ultra-clean single-row toolbar
  const [showStatusSummary, setShowStatusSummary] = useState<boolean>(false);
  const [showFiltersPanel, setShowFiltersPanel] = useState<boolean>(false);
  const [isViewMenuOpen, setIsViewMenuOpen] = useState<boolean>(false);
  const viewMenuRef = useRef<HTMLDivElement>(null);

  useMobileBackHandler(isViewMenuOpen, () => setIsViewMenuOpen(false));

  useEffect(() => {
    if (!isViewMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (viewMenuRef.current && !viewMenuRef.current.contains(e.target as Node)) {
        setIsViewMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsViewMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [isViewMenuOpen]);

  const activeFilterCount =
    (quickPreset !== 'ALL' ? 1 : 0) +
    (platformFilter !== 'ALL' ? 1 : 0) +
    (statusFilter !== 'ALL' ? 1 : 0);

  const hasAnyFilterOrSearch = activeFilterCount > 0 || Boolean(searchQuery.trim());

  const getStatusCount = (status: StdStatus) =>
    systemIssues.filter((i) => i.status === status).length;

  const viewOptions = [
    { id: 'table' as const, label: 'טבלה חכמה', Icon: Table2 },
    { id: 'cards' as const, label: 'כרטיסיות', Icon: LayoutGrid },
    { id: 'kanban' as const, label: 'לוח קנבן', Icon: Columns3 }
  ];

  const activeViewLabel =
    viewMode === 'table' ? 'טבלה חכמה' : viewMode === 'cards' ? 'כרטיסיות' : 'קנבן';

  return (
    <div className="space-y-2.5 mb-4" dir="rtl">
      {/* SINGLE CLEAN PILL ROW — directly on canvas, zero heavy outer box */}
      <div className="flex items-center gap-2 min-w-0">
        {/* 1. Right (flex-1): Rounded-full Search Input */}
        <div className="relative flex-1 min-w-0">
          <Search
            className="w-4 h-4 text-slate-400 dark:text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="חיפוש #מזהה, כותרת, כותב…"
            aria-label="חיפוש תקלות"
            className="w-full h-10 pr-10 pl-9 rounded-full bg-white/95 dark:bg-[#111826]/95 border border-slate-200/90 dark:border-slate-700/80 shadow-[0_2px_10px_rgba(15,35,75,0.04)] text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 transition-colors rtl-safe"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              className="absolute left-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              title="נקה חיפוש"
              aria-label="נקה חיפוש"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* 2. Next to search: Clean "סינון" Pill (Collapsed by default, shows count badge only when filters active) */}
        <button
          type="button"
          onClick={() => {
            setIsViewMenuOpen(false);
            setShowFiltersPanel((prev) => !prev);
          }}
          aria-expanded={showFiltersPanel}
          className={`inline-flex items-center gap-1.5 h-10 px-3.5 rounded-full border text-xs font-extrabold transition-colors cursor-pointer shrink-0 shadow-[0_2px_10px_rgba(15,35,75,0.04)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
            showFiltersPanel
              ? 'bg-slate-900 dark:bg-blue-600 border-slate-900 dark:border-blue-500 text-white'
              : activeFilterCount > 0
              ? 'bg-blue-50 dark:bg-blue-500/15 border-blue-300 dark:border-blue-500/40 text-blue-700 dark:text-blue-300'
              : 'bg-white/95 dark:bg-[#111826]/95 border-slate-200/90 dark:border-slate-700/80 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/80'
          }`}
        >
          <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>סינון</span>
          {activeFilterCount > 0 && (
            <span
              className={`min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-mono font-black inline-flex items-center justify-center tabular-nums ${
                showFiltersPanel
                  ? 'bg-white/20 text-white'
                  : 'bg-blue-600 dark:bg-sky-400 text-white dark:text-slate-950'
              }`}
            >
              {activeFilterCount}
            </span>
          )}
        </button>

        {/* 3. Left: Compact Circular View-Mode Button with Mini Popover */}
        <div className="relative shrink-0" ref={viewMenuRef}>
          <button
            type="button"
            onClick={() => setIsViewMenuOpen((prev) => !prev)}
            aria-label={`החלף תצוגה (פעיל: ${activeViewLabel})`}
            aria-expanded={isViewMenuOpen}
            aria-haspopup="menu"
            title={`תצוגה: ${activeViewLabel}`}
            className={`w-10 h-10 rounded-full border flex items-center justify-center transition-colors cursor-pointer shadow-[0_2px_10px_rgba(15,35,75,0.04)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
              isViewMenuOpen
                ? 'bg-blue-600 border-blue-600 text-white'
                : 'bg-white/95 dark:bg-[#111826]/95 border-slate-200/90 dark:border-slate-700/80 text-blue-600 dark:text-sky-400 hover:bg-slate-50 dark:hover:bg-slate-800/80'
            }`}
          >
            {viewMode === 'table' && <Table2 className="w-4 h-4" aria-hidden="true" />}
            {viewMode === 'cards' && <LayoutGrid className="w-4 h-4" aria-hidden="true" />}
            {viewMode === 'kanban' && <Columns3 className="w-4 h-4" aria-hidden="true" />}
          </button>

          {isViewMenuOpen && (
            <div
              role="menu"
              aria-label="בחר תצוגה"
              className="absolute top-full mt-2 left-0 w-44 bg-white dark:bg-[#111826] rounded-2xl border border-slate-200 dark:border-slate-700/90 shadow-2xl p-1.5 z-40 animate-in fade-in zoom-in-95"
            >
              {viewOptions.map(({ id, label, Icon }) => {
                const active = viewMode === id;
                return (
                  <button
                    key={id}
                    type="button"
                    role="menuitemradio"
                    aria-checked={active}
                    onClick={() => {
                      onViewModeChange(id);
                      setIsViewMenuOpen(false);
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                      active
                        ? 'bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300'
                        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-slate-800/80'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{label}</span>
                    </span>
                    {active && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* 4. Direct Excel Export Pill (xl+: icon + "Excel"; smaller/mobile: compact 40x40 circle) */}
        <button
          type="button"
          onClick={() => {
            setShowFiltersPanel(false);
            setIsViewMenuOpen(false);
            onExportCsv();
          }}
          title="ייצוא לאקסל"
          aria-label="ייצוא לאקסל"
          className="inline-flex items-center justify-center gap-1.5 w-10 xl:w-auto h-10 xl:px-3.5 rounded-full border border-emerald-200/90 dark:border-emerald-800/70 bg-emerald-50/90 hover:bg-emerald-100/90 dark:bg-emerald-950/50 dark:hover:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 text-xs font-extrabold transition-colors cursor-pointer shrink-0 shadow-[0_2px_10px_rgba(15,35,75,0.04)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
        >
          <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
          <span className="hidden xl:inline">Excel</span>
        </button>

        {/* Desktop-only (sm+) Compact Quick Pills: Status Summary, Chat, + New Issue */}
        <div className="hidden sm:flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowStatusSummary((prev) => !prev)}
            aria-expanded={showStatusSummary}
            title="הצג/הסתר סיכום תקלות לפי סטטוס"
            className={`inline-flex items-center gap-1.5 h-10 px-3 rounded-full border text-xs font-bold transition-colors cursor-pointer shadow-[0_2px_10px_rgba(15,35,75,0.04)] ${
              showStatusSummary
                ? 'bg-blue-50 dark:bg-blue-500/15 border-blue-300 dark:border-blue-500/40 text-blue-700 dark:text-blue-300'
                : 'bg-white/95 dark:bg-[#111826]/95 border-slate-200/90 dark:border-slate-700/80 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/80'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5 text-blue-600 dark:text-sky-400" aria-hidden="true" />
            <span className="hidden md:inline">סיכום תקלות</span>
            <span className="px-1.5 py-0.2 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-mono text-[11px] tabular-nums">
              {systemIssues.length}
            </span>
            <ChevronDown
              className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-150 ${
                showStatusSummary ? 'rotate-180' : ''
              }`}
              aria-hidden="true"
            />
          </button>

          {onOpenSystemChat && (
            <button
              type="button"
              onClick={onOpenSystemChat}
              title="פתח צ׳אט קבוצתי של המערכת"
              className={`inline-flex items-center gap-1.5 h-10 px-3 rounded-full border text-xs font-bold transition-colors cursor-pointer shadow-[0_2px_10px_rgba(15,35,75,0.04)] ${
                isChatOpen
                  ? 'bg-blue-600 border-blue-600 text-white'
                  : unreadChatCount > 0
                  ? 'bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-200 hover:bg-rose-100/80'
                  : 'bg-white/95 dark:bg-[#111826]/95 border-slate-200/90 dark:border-slate-700/80 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/80'
              }`}
            >
              <MessageCircle
                className={`w-3.5 h-3.5 ${
                  isChatOpen
                    ? 'text-white'
                    : unreadChatCount > 0
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-blue-600 dark:text-sky-400'
                }`}
                aria-hidden="true"
              />
              <span>צ׳אט</span>
              {hasChatTyping && (
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" title="מישהו כותב עכשיו…" />
              )}
              {unreadChatCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-rose-600 text-white text-[10px] font-mono tabular-nums">
                  {unreadChatCount > 99 ? '99+' : unreadChatCount}
                </span>
              )}
            </button>
          )}

          {canCreateOrEdit && onOpenNewIssue && (
            <button
              type="button"
              onClick={onOpenNewIssue}
              className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-full bg-blue-600 hover:bg-blue-700 dark:bg-sky-500 dark:hover:bg-sky-400 active:scale-[0.98] text-white dark:text-slate-950 text-xs font-extrabold shadow-xs transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" aria-hidden="true" />
              <span>תקלה חדשה</span>
            </button>
          )}
        </div>
      </div>

      {/* Slim Removable Active-Filter Chips (shown ONLY when panel is closed & filters are active) */}
      {!showFiltersPanel && activeFilterCount > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 px-0.5 animate-in fade-in">
          {quickPreset === 'MY_ISSUES' && (
            <button
              type="button"
              onClick={() => onQuickPresetChange('ALL')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-50 dark:bg-blue-500/15 border border-blue-200 dark:border-blue-500/35 text-blue-700 dark:text-blue-300 text-xs font-bold hover:bg-blue-100/80 transition-colors cursor-pointer"
            >
              <span>התקלות שלי</span>
              <X className="w-3 h-3" aria-hidden="true" />
            </button>
          )}

          {quickPreset === 'CRITICAL' && (
            <button
              type="button"
              onClick={() => onQuickPresetChange('ALL')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-bold hover:bg-rose-100/80 transition-colors cursor-pointer"
            >
              <Flame className="w-3 h-3 fill-rose-500 text-rose-500" aria-hidden="true" />
              <span>קריטיות</span>
              <X className="w-3 h-3" aria-hidden="true" />
            </button>
          )}

          {platformFilter !== 'ALL' && (
            <button
              type="button"
              onClick={() => onPlatformFilterChange('ALL')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-50 dark:bg-blue-500/15 border border-blue-200 dark:border-blue-500/35 text-blue-700 dark:text-blue-300 text-xs font-bold hover:bg-blue-100/80 transition-colors cursor-pointer"
            >
              <span className="bidi-isolate">{platformFilter}</span>
              <X className="w-3 h-3" aria-hidden="true" />
            </button>
          )}

          {statusFilter !== 'ALL' && (
            <button
              type="button"
              onClick={() => onStatusFilterChange('ALL')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-50 dark:bg-blue-500/15 border border-blue-200 dark:border-blue-500/35 text-blue-700 dark:text-blue-300 text-xs font-bold hover:bg-blue-100/80 transition-colors cursor-pointer"
            >
              <span>סטטוס: {statusFilter}</span>
              <X className="w-3 h-3" aria-hidden="true" />
            </button>
          )}

          <button
            type="button"
            onClick={onResetFilters}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer tabular-nums"
            title="נקה את כל הסינונים"
          >
            <RotateCcw className="w-3 h-3" aria-hidden="true" />
            <span>נקה הכול ({filteredCount})</span>
          </button>
        </div>
      )}

      {/* Desktop Collapsible Status Summary Cards Strip */}
      {showStatusSummary && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 animate-in fade-in">
          <button
            type="button"
            onClick={() => onStatusFilterChange('ALL')}
            className={`flex items-center justify-between px-3.5 py-2.5 rounded-2xl border text-right transition-colors cursor-pointer tabular-nums ${
              statusFilter === 'ALL'
                ? 'bg-blue-50/90 border-blue-400 ring-2 ring-blue-500/25 dark:bg-blue-500/15 dark:border-blue-500'
                : 'bg-white/95 hover:bg-slate-50 border-slate-200/90 dark:bg-[#111826] dark:border-slate-800 dark:hover:bg-slate-800/70'
            }`}
          >
            <div>
              <div
                className={`text-[11px] font-bold ${
                  statusFilter === 'ALL'
                    ? 'text-blue-700 dark:text-blue-300'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                סה״כ תקלות
              </div>
              <div className="text-lg font-extrabold font-mono text-slate-900 dark:text-slate-100">
                {systemIssues.length}
              </div>
            </div>
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                statusFilter === 'ALL' ? 'bg-blue-600 dark:bg-blue-400' : 'bg-slate-300 dark:bg-slate-600'
              }`}
              aria-hidden="true"
            />
          </button>

          {STATUSES.map((st) => {
            const cfg = STATUS_CONFIG[st];
            const count = getStatusCount(st);
            const isSelected = statusFilter === st;

            return (
              <button
                key={st}
                type="button"
                onClick={() => onStatusFilterChange(isSelected ? 'ALL' : st)}
                className={`flex items-center justify-between px-3.5 py-2.5 rounded-2xl border text-right transition-colors cursor-pointer tabular-nums ${
                  isSelected
                    ? `${cfg.bgBadge} ${cfg.borderBadge} ring-2 ${cfg.activeRing}`
                    : 'bg-white/95 hover:bg-slate-50 border-slate-200/90 dark:bg-[#111826] dark:border-slate-800 dark:hover:bg-slate-800/70'
                }`}
              >
                <div>
                  <div className={`text-[11px] font-bold ${cfg.textBadge}`}>{st}</div>
                  <div className="text-lg font-extrabold text-slate-900 dark:text-slate-100 font-mono">
                    {count}
                  </div>
                </div>
                <span className={`w-2.5 h-2.5 rounded-full ${cfg.dotColor}`} aria-hidden="true" />
              </button>
            );
          })}
        </div>
      )}

      {/* Clean Expandable Filter Panel (Opens on clicking "סינון") */}
      {showFiltersPanel && (
        <div className="tzv-glass-card rounded-2xl border border-slate-200/90 dark:border-slate-700/80 p-3.5 sm:p-4 space-y-3.5 animate-in fade-in">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200/70 dark:border-slate-800">
            <span className="text-xs font-extrabold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
              <SlidersHorizontal className="w-3.5 h-3.5 text-blue-600 dark:text-sky-400" aria-hidden="true" />
              <span>סינון וסיכום תקלות</span>
              <span className="text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
                ({filteredCount}/{systemIssues.length})
              </span>
            </span>

            <button
              type="button"
              onClick={() => setShowFiltersPanel(false)}
              aria-label="סגור פאנל סינון"
              className="p-1 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {/* 1. Quick Presets */}
          <div className="space-y-1.5">
            <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">סינון מהיר</div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onQuickPresetChange(quickPreset === 'MY_ISSUES' ? 'ALL' : 'MY_ISSUES')}
                className={`px-3 py-1.5 rounded-full text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5 tabular-nums border ${
                  quickPreset === 'MY_ISSUES'
                    ? 'bg-blue-600 border-blue-600 text-white'
                    : 'bg-slate-50 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-blue-300'
                }`}
              >
                <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
                <span>התקלות שלי</span>
                <span
                  className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                    quickPreset === 'MY_ISSUES'
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-200/80 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {myIssuesCount}
                </span>
              </button>

              <button
                type="button"
                onClick={() => onQuickPresetChange(quickPreset === 'CRITICAL' ? 'ALL' : 'CRITICAL')}
                className={`px-3 py-1.5 rounded-full text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5 tabular-nums border ${
                  quickPreset === 'CRITICAL'
                    ? 'bg-rose-600 border-rose-600 text-white'
                    : 'bg-rose-50/70 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200/90 dark:border-rose-900/70 hover:bg-rose-100/70'
                }`}
              >
                <Flame
                  className={`w-3.5 h-3.5 ${
                    quickPreset === 'CRITICAL' ? 'text-white fill-white' : 'text-rose-500 fill-rose-500'
                  }`}
                  aria-hidden="true"
                />
                <span>קריטיות</span>
                <span
                  className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                    quickPreset === 'CRITICAL'
                      ? 'bg-white/20 text-white'
                      : 'bg-rose-100 dark:bg-rose-900/60 text-rose-800 dark:text-rose-200'
                  }`}
                >
                  {criticalIssuesCount}
                </span>
              </button>
            </div>
          </div>

          {/* 2. Status Summary & Status Filter Pills (doubles as mobile "סיכום לפי סטטוס") */}
          <div className="space-y-1.5">
            <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
              סיכום וסינון לפי סטטוס
            </div>
            <div className="flex flex-wrap items-center gap-1.5 tabular-nums">
              <button
                type="button"
                onClick={() => onStatusFilterChange('ALL')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-bold transition-colors cursor-pointer ${
                  statusFilter === 'ALL'
                    ? 'bg-slate-900 dark:bg-blue-600 border-slate-900 dark:border-blue-500 text-white'
                    : 'bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700/70'
                }`}
              >
                <span>הכול</span>
                <span className="font-mono text-[10px] opacity-80">{systemIssues.length}</span>
              </button>

              {STATUSES.map((st) => {
                const cfg = STATUS_CONFIG[st];
                const count = getStatusCount(st);
                const isSelected = statusFilter === st;
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => onStatusFilterChange(isSelected ? 'ALL' : st)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-bold transition-colors cursor-pointer ${
                      isSelected
                        ? `${cfg.bgBadge} ${cfg.borderBadge} ${cfg.textBadge} ring-2 ${cfg.activeRing}`
                        : 'bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700/70'
                    }`}
                  >
                    <span className={`w-2 h-2 rounded-full ${cfg.dotColor}`} aria-hidden="true" />
                    <span>{st}</span>
                    <span className="font-mono text-[10px] opacity-80">{count}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Platform Pills */}
          <div className="space-y-1.5">
            <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1">
              <MonitorSmartphone className="w-3.5 h-3.5" aria-hidden="true" />
              <span>פלטפורמה</span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => onPlatformFilterChange('ALL')}
                className={`px-3 py-1.5 rounded-full border text-xs font-bold transition-colors cursor-pointer ${
                  platformFilter === 'ALL'
                    ? 'bg-slate-900 dark:bg-blue-600 border-slate-900 dark:border-blue-500 text-white'
                    : 'bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700/70'
                }`}
              >
                כל הפלטפורמות
              </button>
              {PLATFORMS.map((p) => {
                const isSelected = platformFilter === p;
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() => onPlatformFilterChange(isSelected ? 'ALL' : p)}
                    className={`px-3 py-1.5 rounded-full border text-xs font-bold transition-colors cursor-pointer bidi-isolate ${
                      isSelected
                        ? 'bg-blue-50 dark:bg-blue-500/15 border-blue-400 dark:border-blue-500 text-blue-700 dark:text-blue-300'
                        : 'bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700/70'
                    }`}
                  >
                    {p}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Footer: Reset + Done */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-200/70 dark:border-slate-800">
            <div className="flex items-center gap-2">
              {hasAnyFilterOrSearch && (
                <button
                  type="button"
                  onClick={onResetFilters}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/50 dark:hover:bg-rose-900/60 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-xs font-bold transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>איפוס</span>
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowFiltersPanel(false)}
              className="px-4 py-1.5 rounded-full bg-blue-600 hover:bg-blue-700 dark:bg-sky-500 dark:hover:bg-sky-400 text-white dark:text-slate-950 text-xs font-extrabold transition-colors cursor-pointer tabular-nums"
            >
              הצג {filteredCount} תקלות
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
