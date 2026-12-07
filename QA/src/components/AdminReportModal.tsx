import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  BarChart3,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Calendar,
  MonitorSmartphone,
  FileText,
  Printer,
  Copy,
  Check,
  Layers,
  Image as ImageIcon,
  Sparkles,
  TrendingUp,
  ArrowRight,
  ChevronDown,
  Search,
  ShieldCheck,
  ShieldAlert,
  Flame,
  Tv,
  Film
} from 'lucide-react';
import type { StdIssue, StdSeverity } from '../types/std';
import { PlatformIcon } from './IssueCard';
import { MediaThumbnail } from './MediaThumbnail';
import { AdminReportTvMode } from './AdminReportTvMode';
import { useModalUx } from '../utils/modalViewportAndBack';
import {
  REPORT_TIME_RANGE_OPTIONS,
  ReportTimeRange,
  buildExecutiveSummaryText,
  computeExecutiveReportData,
  getTimeRangeLabel
} from '../utils/adminReportUtils';
import { getMediaInfo } from '../utils/mediaUtils';

interface AdminReportModalProps {
  systems: string[];
  issues: StdIssue[];
  initialSystem?: string;
  onBack?: () => void;
  onClose: () => void;
  onOpenLightbox: (images: string[], index: number, title: string) => void;
}

const SEVERITY_BAR_STYLES: Record<
  StdSeverity,
  { bar: string; pill: string; dot: string }
> = {
  קריטית: {
    bar: 'bg-gradient-to-l from-rose-500 to-red-600',
    pill: 'bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-800',
    dot: 'bg-rose-500'
  },
  גבוהה: {
    bar: 'bg-gradient-to-l from-orange-500 to-amber-500',
    pill: 'bg-orange-100 dark:bg-orange-950/60 text-orange-800 dark:text-orange-300 border-orange-200 dark:border-orange-800',
    dot: 'bg-orange-500'
  },
  בינונית: {
    bar: 'bg-gradient-to-l from-amber-400 to-yellow-500',
    pill: 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800',
    dot: 'bg-amber-400'
  },
  נמוכה: {
    bar: 'bg-gradient-to-l from-emerald-500 to-teal-500',
    pill: 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
    dot: 'bg-emerald-500'
  }
};

export const AdminReportModal: React.FC<AdminReportModalProps> = ({
  systems,
  issues,
  initialSystem = 'ALL',
  onBack,
  onClose,
  onOpenLightbox
}) => {
  const [selectedScope, setSelectedScope] = useState<string>(() =>
    !initialSystem || initialSystem === 'ALL' || initialSystem === 'HOME' ? 'ALL' : initialSystem
  );
  const [timeRange, setTimeRange] = useState<ReportTimeRange>('ALL');
  const [isScopeDropdownOpen, setIsScopeDropdownOpen] = useState(false);
  const [scopeSearch, setScopeSearch] = useState('');
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [isPresentationOpen, setIsPresentationOpen] = useState(false);

  const scopeDropdownRef = useRef<HTMLDivElement | null>(null);
  const scopeSearchInputRef = useRef<HTMLInputElement | null>(null);

  useModalUx(true, onBack || onClose);

  // Close scope dropdown on outside click or Escape
  useEffect(() => {
    if (!isScopeDropdownOpen) return;
    const focusTimer = window.setTimeout(() => {
      scopeSearchInputRef.current?.focus();
    }, 30);

    const handleClickOutside = (e: MouseEvent) => {
      if (scopeDropdownRef.current && !scopeDropdownRef.current.contains(e.target as Node)) {
        setIsScopeDropdownOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setIsScopeDropdownOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleEsc, true);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleEsc, true);
    };
  }, [isScopeDropdownOpen]);

  const reportData = useMemo(
    () =>
      computeExecutiveReportData({
        systems,
        issues,
        selectedScope,
        timeRange
      }),
    [systems, issues, selectedScope, timeRange]
  );

  const {
    timeFilteredIssues,
    scopedIssues,
    stats,
    readiness,
    severityStats,
    platformStats,
    perSystemStats,
    openHighPriorityIssues,
    mediaSamples,
    dateRangeLabel
  } = reportData;

  const filteredDropdownSystems = useMemo(() => {
    const q = scopeSearch.trim().toLowerCase();
    if (!q) return perSystemStats;
    return perSystemStats.filter((s) => s.system.toLowerCase().includes(q));
  }, [perSystemStats, scopeSearch]);

  // SVG Donut Chart calculations
  const donutSegments = useMemo(() => {
    const radius = 58;
    const circumference = 2 * Math.PI * radius;
    const total = stats.total || 1;

    const rawSegments = [
      { label: 'נבדק תקין', count: stats.passed, color: '#10b981' },
      { label: 'ניתן לבדוק שוב', count: stats.readyToRetest, color: '#3b82f6' },
      { label: 'בטיפול', count: stats.inProgress, color: '#f59e0b' },
      { label: 'פתוח', count: stats.open, color: '#ef4444' },
      { label: 'חסום לבדיקה', count: stats.blocked, color: '#8b5cf6' }
    ];

    let accumulatedFraction = 0;
    return rawSegments.map((seg) => {
      const fraction = stats.total > 0 ? seg.count / total : 0;
      const strokeDasharray = `${fraction * circumference} ${circumference}`;
      const strokeDashoffset = -accumulatedFraction * circumference;
      accumulatedFraction += fraction;
      return {
        ...seg,
        radius,
        circumference,
        strokeDasharray,
        strokeDashoffset
      };
    });
  }, [stats]);

  const readinessUi = useMemo(() => {
    if (readiness.status === 'ready') {
      return {
        icon: <ShieldCheck className="w-6 h-6 text-emerald-600 dark:text-emerald-400 shrink-0" />,
        card: 'bg-emerald-50/90 dark:bg-emerald-950/45 border-emerald-300 dark:border-emerald-700/80',
        badge: 'bg-emerald-600 text-white',
        text: 'text-emerald-900 dark:text-emerald-200'
      };
    }
    if (readiness.status === 'blocked') {
      return {
        icon: <ShieldAlert className="w-6 h-6 text-rose-600 dark:text-rose-400 shrink-0" />,
        card: 'bg-rose-50/90 dark:bg-rose-950/45 border-rose-300 dark:border-rose-700/80',
        badge: 'bg-rose-600 text-white',
        text: 'text-rose-900 dark:text-rose-200'
      };
    }
    return {
      icon: <Clock className="w-6 h-6 text-amber-600 dark:text-amber-400 shrink-0" />,
      card: 'bg-amber-50/90 dark:bg-amber-950/45 border-amber-300 dark:border-amber-700/80',
      badge: 'bg-amber-500 text-white',
      text: 'text-amber-900 dark:text-amber-200'
    };
  }, [readiness.status]);

  const handleCopySummaryText = async () => {
    const summaryText = buildExecutiveSummaryText({
      selectedScope,
      timeRange,
      data: reportData
    });
    try {
      await navigator.clipboard.writeText(summaryText);
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 2500);
    } catch {
      // ignore
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs modal-backdrop-safe sm:p-5 overflow-hidden overscroll-none"
      dir="rtl"
    >
      <div className="bg-[#f4f7fc] dark:bg-slate-950 rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200/90 dark:border-slate-800 w-full max-w-7xl my-auto overflow-hidden flex flex-col modal-card-safe sm:max-h-[95dvh] animate-in fade-in zoom-in-95 duration-150">
        {/* Top Executive Action & Filter Bar (Hidden when printing) */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 px-4 sm:px-6 py-3 bg-slate-900 text-white border-b border-slate-800 print:hidden shrink-0">
          {/* Right: Back + Title */}
          <div className="flex items-center gap-2.5 min-w-0">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition cursor-pointer shrink-0"
                title="חזור שלב אחד אחורה"
              >
                <ArrowRight className="w-4 h-4" />
                <span>חזור</span>
              </button>
            )}
            <div className="w-9 h-9 rounded-xl bg-indigo-600/30 border border-indigo-400/40 flex items-center justify-center text-indigo-300 shrink-0">
              <BarChart3 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-extrabold truncate">
                דוח התקדמות מנהלים – צב מן
              </h2>
              <p className="text-[11px] text-slate-400 hidden xl:block">
                תמונת מצב ניהולית, מוכנות לשחרור ומצב מצגת לטלוויזיה
              </p>
            </div>
          </div>

          {/* Center: Searchable System Dropdown + Quick Time Range Filter */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Searchable System Selector Dropdown (Scales cleanly to 20+ systems) */}
            <div className="relative" ref={scopeDropdownRef}>
              <button
                type="button"
                onClick={() => {
                  setIsScopeDropdownOpen((prev) => !prev);
                  setScopeSearch('');
                }}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-750 border border-slate-700 hover:border-indigo-400/60 text-xs font-bold text-white transition cursor-pointer min-w-[170px] max-w-[240px] justify-between"
                aria-expanded={isScopeDropdownOpen}
                aria-haspopup="listbox"
                title="בחר כלל המערכות או מערכת ספציפית"
              >
                <span className="inline-flex items-center gap-1.5 min-w-0">
                  <Layers className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  <span className="truncate bidi-isolate">
                    {selectedScope === 'ALL' ? 'כלל המערכות' : selectedScope}
                  </span>
                </span>
                <span className="inline-flex items-center gap-1.5 shrink-0">
                  <span className="px-1.5 py-0.5 rounded-md bg-indigo-600/80 text-[10px] font-mono font-extrabold tabular-nums">
                    {scopedIssues.length}
                  </span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-slate-400 transition-transform ${
                      isScopeDropdownOpen ? 'rotate-180 text-sky-400' : ''
                    }`}
                  />
                </span>
              </button>

              {isScopeDropdownOpen && (
                <div
                  className="absolute right-0 mt-2 w-72 rounded-2xl bg-slate-900 border border-slate-700/90 shadow-2xl overflow-hidden z-40 animate-in fade-in zoom-in-95 duration-100"
                  role="listbox"
                  aria-label="בחירת מערכת לדוח"
                >
                  {/* Search Box inside Dropdown */}
                  <div className="p-2.5 border-b border-slate-800">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        ref={scopeSearchInputRef}
                        type="text"
                        value={scopeSearch}
                        onChange={(e) => setScopeSearch(e.target.value)}
                        placeholder="חיפוש מערכת…"
                        className="w-full pr-8 pl-3 py-1.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                      />
                    </div>
                  </div>

                  {/* All Systems + Filtered Systems List */}
                  <div className="max-h-64 overflow-y-auto p-1.5 space-y-0.5">
                    {!scopeSearch.trim() && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedScope('ALL');
                          setIsScopeDropdownOpen(false);
                        }}
                        className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                          selectedScope === 'ALL'
                            ? 'bg-indigo-600 text-white'
                            : 'text-slate-200 hover:bg-slate-800'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2">
                          <Layers className="w-3.5 h-3.5 shrink-0" />
                          <span>כלל המערכות ({systems.length})</span>
                        </span>
                        <span className="font-mono text-[11px] opacity-85 tabular-nums">
                          {timeFilteredIssues.length}
                        </span>
                      </button>
                    )}

                    {filteredDropdownSystems.length === 0 ? (
                      <div className="py-4 text-center text-xs text-slate-400">
                        לא נמצאה מערכת תואמת
                      </div>
                    ) : (
                      filteredDropdownSystems.map((sysStat) => {
                        const isSelected = selectedScope === sysStat.system;
                        const dotColor =
                          sysStat.readiness === 'blocked'
                            ? 'bg-rose-500'
                            : sysStat.readiness === 'ready'
                            ? 'bg-emerald-500'
                            : 'bg-amber-400';
                        return (
                          <button
                            key={sysStat.system}
                            type="button"
                            onClick={() => {
                              setSelectedScope(sysStat.system);
                              setIsScopeDropdownOpen(false);
                            }}
                            className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                              isSelected
                                ? 'bg-indigo-600 text-white'
                                : 'text-slate-200 hover:bg-slate-800'
                            }`}
                          >
                            <span className="inline-flex items-center gap-2 min-w-0">
                              <span className={`w-2 h-2 rounded-full shrink-0 ${dotColor}`} />
                              <span className="truncate bidi-isolate">{sysStat.system}</span>
                            </span>
                            <span className="inline-flex items-center gap-1.5 shrink-0 font-mono text-[11px]">
                              {sysStat.openCriticalCount > 0 && (
                                <span
                                  className="px-1.5 py-0.2 rounded bg-rose-500/25 text-rose-300 text-[10px] font-extrabold"
                                  title={`${sysStat.openCriticalCount} קריטיות פתוחות`}
                                >
                                  🔥{sysStat.openCriticalCount}
                                </span>
                              )}
                              <span className="opacity-85 tabular-nums">{sysStat.total}</span>
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Quick Time-Range Segmented Pill */}
            <div
              className="inline-flex items-center gap-0.5 bg-slate-800/90 p-1 rounded-xl border border-slate-700"
              role="group"
              aria-label="סינון טווח זמן"
            >
              {REPORT_TIME_RANGE_OPTIONS.map((opt) => {
                const active = timeRange === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setTimeRange(opt.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'text-slate-300 hover:text-white hover:bg-slate-700/60'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Left: TV Presentation Mode + Copy Summary + Print/PDF + Close */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setIsPresentationOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 rounded-xl bg-gradient-to-l from-sky-500 to-indigo-600 hover:from-sky-400 hover:to-indigo-500 text-white text-xs font-extrabold shadow-md shadow-sky-500/20 transition cursor-pointer"
              title="פתח מצב מצגת 16:9 למסך טלוויזיה (Fullscreen)"
            >
              <Tv className="w-4 h-4 shrink-0" />
              <span>מצגת לטלוויזיה</span>
            </button>

            <button
              type="button"
              onClick={handleCopySummaryText}
              className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-bold transition cursor-pointer"
              title="העתק תקציר טקסטואלי לוואטסאפ או למייל"
            >
              {copiedSummary ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="text-emerald-300">הועתק!</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-indigo-400" />
                  <span className="hidden md:inline">העתק תקציר</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 text-xs font-bold transition cursor-pointer"
              title="הדפס דוח או שמור כקובץ PDF"
            >
              <Printer className="w-3.5 h-3.5 text-sky-400" />
              <span className="hidden md:inline">הדפס / PDF</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
              title="סגור דוח"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Executive Dashboard Report Body */}
        <div className="p-4 sm:p-6 space-y-5 overflow-y-auto min-h-0 flex-1 modal-scroll-area">
          {/* Executive Header Banner with Prominent Release Readiness Badge */}
          <div className="bg-gradient-to-l from-white via-indigo-50/40 to-sky-50/60 dark:from-slate-900 dark:via-slate-900 dark:to-indigo-950/40 rounded-3xl p-4 sm:p-6 border border-indigo-100/90 dark:border-slate-800 shadow-xs flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="relative w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-gradient-to-tr from-blue-600 via-indigo-600 to-sky-400 p-0.5 shadow-lg shadow-indigo-500/20 shrink-0">
                <div className="w-full h-full bg-white dark:bg-slate-900 rounded-[14px] flex flex-col items-center justify-center">
                  <FileText className="w-7 h-7 text-indigo-600 stroke-[1.8]" />
                  <span className="mt-0.5 px-1.5 py-0.2 rounded-full bg-indigo-600 text-[8px] font-black text-white">
                    QA STD
                  </span>
                </div>
              </div>

              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-indigo-100/80 dark:bg-indigo-900/60 text-indigo-800 dark:text-indigo-300 text-[11px] font-extrabold">
                    <Sparkles className="w-3 h-3 text-indigo-600" />
                    <span>צב מן • מדור נחשון</span>
                  </span>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[11px] font-bold">
                    <Calendar className="w-3 h-3 text-blue-500" />
                    <span>{getTimeRangeLabel(timeRange)}</span>
                    <span className="opacity-40">•</span>
                    <span className="font-mono" dir="ltr">
                      {dateRangeLabel}
                    </span>
                  </span>
                </div>
                <h1 className="text-xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight leading-tight">
                  דוח בדיקות QA —{' '}
                  <span className="text-blue-700 dark:text-sky-400 bidi-isolate">
                    {selectedScope === 'ALL'
                      ? `כלל המערכות (${systems.length})`
                      : selectedScope}
                  </span>
                </h1>
              </div>
            </div>

            {/* Release Readiness Badge Card */}
            <div
              className={`flex items-center gap-3.5 px-4 py-3 rounded-2xl border shrink-0 ${readinessUi.card}`}
            >
              {readinessUi.icon}
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-extrabold text-slate-600 dark:text-slate-300">
                    מוכנות לשחרור:
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-black shadow-2xs ${readinessUi.badge}`}
                  >
                    {readiness.label}
                  </span>
                </div>
                <p className={`text-xs font-bold mt-1 ${readinessUi.text}`}>
                  {readiness.reason}
                </p>
              </div>
            </div>
          </div>

          {/* 3 Executive Insight Cards: Results Donut | Severity & Platforms | Open Critical/High Issues */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* Card 1: סיכום תוצאות (Donut Chart + Compact Legend) */}
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-200/90 dark:border-slate-800 shadow-xs flex flex-col justify-between">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3 mb-4">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-slate-900 dark:bg-slate-800 text-white flex items-center justify-center">
                    <CheckCircle2 className="w-4 h-4" />
                  </div>
                  <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                    סיכום תוצאות
                  </h3>
                </div>
                <span className="text-xs font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 px-2.5 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-800">
                  {stats.passedPct}% תקין
                </span>
              </div>

              <div className="flex flex-col sm:flex-row items-center justify-around gap-4 my-auto">
                {/* SVG Donut */}
                <div className="relative w-36 h-36 flex items-center justify-center shrink-0">
                  <svg className="w-full h-full -rotate-90" viewBox="0 0 140 140">
                    <circle
                      cx="70"
                      cy="70"
                      r="58"
                      fill="transparent"
                      className="text-slate-100 dark:text-slate-800 stroke-current"
                      strokeWidth="18"
                    />
                    {donutSegments.map((seg, idx) =>
                      seg.count > 0 ? (
                        <circle
                          key={idx}
                          cx="70"
                          cy="70"
                          r={seg.radius}
                          fill="transparent"
                          stroke={seg.color}
                          strokeWidth="18"
                          strokeDasharray={seg.strokeDasharray}
                          strokeDashoffset={seg.strokeDashoffset}
                          strokeLinecap="butt"
                        />
                      ) : null
                    )}
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span className="text-3xl font-black text-slate-900 dark:text-white font-mono leading-none tabular-nums">
                      {stats.total}
                    </span>
                    <span className="text-xs font-bold text-slate-500 dark:text-slate-400 mt-1">
                      בדיקות
                    </span>
                  </div>
                </div>

                {/* Status Legend */}
                <div className="w-full space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2 p-2 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-100 dark:border-emerald-900/50">
                    <span className="flex items-center gap-2 font-bold text-slate-800 dark:text-slate-200">
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0" />
                      <span>נבדק תקין</span>
                    </span>
                    <span className="font-extrabold font-mono text-slate-900 dark:text-white tabular-nums" dir="ltr">
                      {stats.passed} ({stats.passedPct}%)
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 p-2 rounded-xl bg-blue-50/60 dark:bg-blue-950/30 border border-blue-100 dark:border-blue-900/50">
                    <span className="flex items-center gap-2 font-bold text-slate-800 dark:text-slate-200">
                      <span className="w-2.5 h-2.5 rounded-full bg-blue-500 shrink-0" />
                      <span>ניתן לבדוק שוב</span>
                    </span>
                    <span className="font-extrabold font-mono text-slate-900 dark:text-white tabular-nums" dir="ltr">
                      {stats.readyToRetest} ({stats.readyToRetestPct}%)
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 p-2 rounded-xl bg-amber-50/60 dark:bg-amber-950/30 border border-amber-100 dark:border-amber-900/50">
                    <span className="flex items-center gap-2 font-bold text-slate-800 dark:text-slate-200">
                      <span className="w-2.5 h-2.5 rounded-full bg-amber-500 shrink-0" />
                      <span>בטיפול</span>
                    </span>
                    <span className="font-extrabold font-mono text-slate-900 dark:text-white tabular-nums" dir="ltr">
                      {stats.inProgress} ({stats.inProgressPct}%)
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 p-2 rounded-xl bg-red-50/60 dark:bg-red-950/30 border border-red-100 dark:border-red-900/50">
                    <span className="flex items-center gap-2 font-bold text-slate-800 dark:text-slate-200">
                      <span className="w-2.5 h-2.5 rounded-full bg-red-500 shrink-0" />
                      <span>פתוח</span>
                    </span>
                    <span className="font-extrabold font-mono text-slate-900 dark:text-white tabular-nums" dir="ltr">
                      {stats.open} ({stats.openPct}%)
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 p-2 rounded-xl bg-violet-50/60 dark:bg-violet-950/30 border border-violet-100 dark:border-violet-900/50">
                    <span className="flex items-center gap-2 font-bold text-slate-800 dark:text-slate-200">
                      <span className="w-2.5 h-2.5 rounded-full bg-violet-500 shrink-0" />
                      <span>חסום לבדיקה</span>
                    </span>
                    <span className="font-extrabold font-mono text-slate-900 dark:text-white tabular-nums" dir="ltr">
                      {stats.blocked} ({stats.blockedPct}%)
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Card 2: התפלגות לפי דחיפות + פלטפורמות */}
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-200/90 dark:border-slate-800 shadow-xs flex flex-col justify-between">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3 mb-4">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-rose-500 text-white flex items-center justify-center">
                    <Flame className="w-4 h-4" />
                  </div>
                  <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                    התפלגות לפי דחיפות
                  </h3>
                </div>
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                  כולל פתוחות
                </span>
              </div>

              <div className="space-y-3 my-auto">
                {severityStats.map((s) => (
                  <div key={s.severity} className="space-y-1">
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span className="flex items-center gap-1.5 text-slate-800 dark:text-slate-200">
                        <span className={`w-2.5 h-2.5 rounded-full ${SEVERITY_BAR_STYLES[s.severity].dot}`} />
                        <span>{s.severity}</span>
                        {s.openCount > 0 && (
                          <span className="text-[11px] text-rose-600 dark:text-rose-400 font-extrabold">
                            ({s.openCount} פתוחות)
                          </span>
                        )}
                      </span>
                      <span className="font-mono font-extrabold text-slate-900 dark:text-white tabular-nums" dir="ltr">
                        {s.total} ({s.pct}%)
                      </span>
                    </div>
                    <div className="w-full h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        style={{ width: `${s.pct}%` }}
                        className={`h-full rounded-full transition-all ${SEVERITY_BAR_STYLES[s.severity].bar}`}
                      />
                    </div>
                  </div>
                ))}
              </div>

              {/* Compact Platform Strip */}
              <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-slate-500 dark:text-slate-400 mb-2">
                  <MonitorSmartphone className="w-3.5 h-3.5 text-indigo-500" />
                  <span>פילוח לפי פלטפורמות</span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {platformStats.map((p) => (
                    <div
                      key={p.platform}
                      className="flex flex-col items-center justify-center py-2 px-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/70 text-center"
                    >
                      <div className="flex items-center gap-1 text-[11px] font-bold text-slate-700 dark:text-slate-200">
                        <PlatformIcon platform={p.platform} className="w-3.5 h-3.5 text-indigo-500" />
                        <span className="bidi-isolate">{p.platform}</span>
                      </div>
                      <div className="text-xs font-mono font-black text-slate-900 dark:text-white mt-0.5 tabular-nums">
                        {p.count} <span className="text-[10px] font-semibold text-slate-400">({p.pct}%)</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Card 3: תקלות קריטיות/גבוהות פתוחות (Practical Actionable Card with Lightbox Access) */}
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-200/90 dark:border-slate-800 shadow-xs flex flex-col">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3 mb-3 shrink-0">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-amber-500 text-white flex items-center justify-center">
                    <AlertTriangle className="w-4 h-4" />
                  </div>
                  <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                    תקלות קריטיות/גבוהות פתוחות
                  </h3>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full text-xs font-black font-mono tabular-nums ${
                    openHighPriorityIssues.length > 0
                      ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                      : 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                  }`}
                >
                  {openHighPriorityIssues.length}
                </span>
              </div>

              {openHighPriorityIssues.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center py-6 px-3 gap-2">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                    <ShieldCheck className="w-6 h-6" />
                  </div>
                  <div className="text-sm font-extrabold text-slate-800 dark:text-slate-100">
                    אין תקלות קריטיות או גבוהות פתוחות
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    מצב מצוין! אין חסמים בעדיפות גבוהה בטווח שנבחר.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5 max-h-[260px] overflow-y-auto pl-1 flex-1">
                  {openHighPriorityIssues.slice(0, 8).map((iss) => {
                    const sev = iss.severity || 'בינונית';
                    const validMedia = (iss.screenshots || []).filter((s) => Boolean(getMediaInfo(s)));
                    return (
                      <div
                        key={iss.id}
                        className={`flex items-center justify-between gap-2.5 p-2.5 rounded-2xl border transition ${
                          sev === 'קריטית'
                            ? 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-200/80 dark:border-rose-800/70'
                            : 'bg-slate-50/80 dark:bg-slate-800/60 border-slate-200/80 dark:border-slate-700/80'
                        }`}
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-mono font-extrabold text-[11px] text-indigo-700 dark:text-sky-400">
                              #{iss.testCaseId}
                            </span>
                            <span
                              className={`px-2 py-0.2 rounded-full border text-[10px] font-extrabold ${SEVERITY_BAR_STYLES[sev].pill}`}
                            >
                              {sev}
                            </span>
                            {selectedScope === 'ALL' && (
                              <span className="px-1.5 py-0.2 rounded bg-slate-200/80 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-[10px] font-bold bidi-isolate">
                                {iss.system}
                              </span>
                            )}
                            <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                              {iss.status}
                            </span>
                          </div>
                          <div className="text-xs font-extrabold text-slate-900 dark:text-slate-100 line-clamp-2 rtl-safe leading-snug">
                            {iss.subject}
                          </div>
                        </div>

                        {validMedia.length > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              onOpenLightbox(
                                validMedia,
                                0,
                                `תסריט #${iss.testCaseId} - ${iss.subject}`
                              )
                            }
                            className="w-12 h-11 rounded-xl overflow-hidden bg-slate-900 border border-slate-300 dark:border-slate-700 hover:border-indigo-500 transition cursor-pointer shrink-0 group/thumb"
                            title="לחץ לפתיחת צילום מסך / סרטון ב-Lightbox"
                          >
                            <MediaThumbnail
                              src={validMedia[0]}
                              compact
                              showBadge={false}
                              className="w-full h-full"
                            />
                          </button>
                        )}
                      </div>
                    );
                  })}
                  {openHighPriorityIssues.length > 8 && (
                    <div className="text-center text-[11px] font-bold text-slate-500 dark:text-slate-400 pt-1">
                      + ועוד {openHighPriorityIssues.length - 8} תקלות נוספות בטבלה למטה
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Per-System Progress Comparison Grid (Compact, scales smoothly to 20+ systems) */}
          {perSystemStats.length > 1 && (
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-200/90 dark:border-slate-800 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3 mb-4">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-blue-600 text-white flex items-center justify-center">
                    <TrendingUp className="w-4 h-4" />
                  </div>
                  <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                    השוואת התקדמות לפי מערכות ({perSystemStats.length})
                  </h3>
                </div>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                  לחץ על כרטיס מערכת למיקוד הדוח
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3 max-h-[300px] overflow-y-auto pl-1">
                {perSystemStats.map((sysStat) => {
                  const isFocused = selectedScope === sysStat.system;
                  const dotColor =
                    sysStat.readiness === 'blocked'
                      ? 'bg-rose-500'
                      : sysStat.readiness === 'ready'
                      ? 'bg-emerald-500'
                      : 'bg-amber-400';
                  return (
                    <button
                      key={sysStat.system}
                      type="button"
                      onClick={() => setSelectedScope(isFocused ? 'ALL' : sysStat.system)}
                      className={`text-right p-3 rounded-2xl border transition cursor-pointer ${
                        isFocused
                          ? 'bg-indigo-50/90 dark:bg-indigo-950/60 border-indigo-400 dark:border-indigo-700 ring-1 ring-indigo-400/40'
                          : 'bg-slate-50/70 dark:bg-slate-950/60 hover:bg-slate-100/80 dark:hover:bg-slate-800/80 border-slate-200/80 dark:border-slate-800'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs mb-2">
                        <span className="inline-flex items-center gap-1.5 font-extrabold text-slate-900 dark:text-white min-w-0">
                          <span className={`w-2 h-2 rounded-full shrink-0 ${dotColor}`} />
                          <span className="truncate bidi-isolate">{sysStat.system}</span>
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0 text-[11px] font-bold">
                          {sysStat.openCriticalCount > 0 && (
                            <span className="px-1.5 py-0.2 rounded bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 font-extrabold">
                              🔥 {sysStat.openCriticalCount}
                            </span>
                          )}
                          <span className="text-emerald-700 dark:text-emerald-400 font-mono tabular-nums">
                            {sysStat.passedPct}%
                          </span>
                          <span className="text-slate-400">·</span>
                          <span className="text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                            {sysStat.total}
                          </span>
                        </div>
                      </div>

                      <div className="w-full h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden flex">
                        {sysStat.passed > 0 && (
                          <div style={{ width: `${sysStat.passedPct}%` }} className="bg-emerald-500 h-full" />
                        )}
                        {sysStat.readyToRetest > 0 && (
                          <div style={{ width: `${sysStat.readyToRetestPct}%` }} className="bg-blue-500 h-full" />
                        )}
                        {sysStat.inProgress > 0 && (
                          <div style={{ width: `${sysStat.inProgressPct}%` }} className="bg-amber-500 h-full" />
                        )}
                        {sysStat.open > 0 && (
                          <div style={{ width: `${sysStat.openPct}%` }} className="bg-red-500 h-full" />
                        )}
                        {sysStat.blocked > 0 && (
                          <div style={{ width: `${sysStat.blockedPct}%` }} className="bg-violet-500 h-full" />
                        )}
                      </div>

                      <div className="flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400 mt-1.5 font-semibold tabular-nums">
                        <span>תקין: {sysStat.passed}</span>
                        <span>לבדיקה: {sysStat.readyToRetest}</span>
                        <span>בטיפול: {sysStat.inProgress}</span>
                        <span>פתוח: {sysStat.open}</span>
                        {sysStat.blocked > 0 && <span className="text-violet-500">חסום: {sysStat.blocked}</span>}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Bottom Row: Main Findings Table + Visual Media Showcase */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Findings Table */}
            <div
              className={`bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-200/90 dark:border-slate-800 shadow-xs ${
                mediaSamples.length > 0 ? 'lg:col-span-7' : 'lg:col-span-12'
              }`}
            >
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3 mb-4">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-slate-900 dark:bg-slate-800 text-white flex items-center justify-center">
                    <FileText className="w-4 h-4" />
                  </div>
                  <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                    ריכוז ממצאים וסטטוס ביצוע
                  </h3>
                </div>
                <span className="text-xs text-slate-500 dark:text-slate-400 font-semibold tabular-nums">
                  {scopedIssues.length} רשומות
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-right border-collapse">
                  <thead>
                    <tr className="bg-gradient-to-l from-blue-700 to-indigo-600 text-white text-xs font-extrabold">
                      <th className="py-2.5 px-3 rounded-tr-xl">מס׳</th>
                      {selectedScope === 'ALL' && <th className="py-2.5 px-3">מערכת</th>}
                      <th className="py-2.5 px-3">פלטפורמה</th>
                      <th className="py-2.5 px-3">נושא</th>
                      <th className="py-2.5 px-3">מדווח</th>
                      <th className="py-2.5 px-3 text-center">סטטוס</th>
                      <th className="py-2.5 px-3 rounded-tl-xl text-center">דחיפות</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                    {scopedIssues.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-slate-400 dark:text-slate-500">
                          אין תקלות מתועדות בטווח ובמערכת שנבחרו.
                        </td>
                      </tr>
                    ) : (
                      scopedIssues.map((iss) => {
                        const badgeStyle =
                          iss.status === 'נבדק תקין'
                            ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                            : iss.status === 'ניתן לבדוק שוב'
                            ? 'bg-blue-100 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 border-blue-200 dark:border-blue-800'
                            : iss.status === 'חסום לבדיקה'
                            ? 'bg-violet-100 dark:bg-violet-950/60 text-violet-800 dark:text-violet-300 border-violet-200 dark:border-violet-800'
                            : iss.status === 'בטיפול'
                            ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                            : 'bg-red-100 dark:bg-red-950/60 text-red-800 dark:text-red-300 border-red-200 dark:border-red-800';

                        const sev = iss.severity || 'בינונית';
                        const validMedia = (iss.screenshots || []).filter((s) => Boolean(getMediaInfo(s)));
                        const hasVideo = validMedia.some((s) => Boolean(getMediaInfo(s)?.isVideo));

                        return (
                          <tr key={iss.id} className="hover:bg-slate-50/90 dark:hover:bg-slate-800/60 transition">
                            <td className="py-2.5 px-3 font-mono font-extrabold text-slate-900 dark:text-white whitespace-nowrap">
                              #{iss.testCaseId}
                            </td>
                            {selectedScope === 'ALL' && (
                              <td className="py-2.5 px-3 font-bold text-indigo-700 dark:text-indigo-400 bidi-isolate whitespace-nowrap">
                                {iss.system}
                              </td>
                            )}
                            <td className="py-2.5 px-3 font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
                              <span className="inline-flex items-center gap-1">
                                <PlatformIcon
                                  platform={iss.platform}
                                  className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400"
                                />
                                <span className="bidi-isolate">{iss.platform}</span>
                              </span>
                            </td>
                            <td className="py-2.5 px-3 max-w-[260px]">
                              <div className="flex items-center gap-2">
                                <span className="font-extrabold text-slate-900 dark:text-white rtl-safe line-clamp-2">
                                  {iss.subject}
                                </span>
                                {validMedia.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onOpenLightbox(
                                        validMedia,
                                        0,
                                        `תסריט #${iss.testCaseId} - ${iss.subject}`
                                      )
                                    }
                                    className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/70 text-indigo-700 dark:text-sky-300 border border-indigo-200 dark:border-indigo-800 text-[10px] font-bold shrink-0 cursor-pointer print:hidden"
                                    title="פתח מדיה מצורפת"
                                  >
                                    {hasVideo ? (
                                      <Film className="w-3 h-3" />
                                    ) : (
                                      <ImageIcon className="w-3 h-3" />
                                    )}
                                    <span>{validMedia.length}</span>
                                  </button>
                                )}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-slate-500 dark:text-slate-400 font-medium whitespace-nowrap">
                              {iss.createdBy}
                            </td>
                            <td className="py-2.5 px-3 text-center whitespace-nowrap">
                              <span
                                className={`inline-block px-2.5 py-0.5 rounded-full border text-[11px] font-extrabold ${badgeStyle}`}
                              >
                                {iss.status}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-center whitespace-nowrap">
                              <span
                                className={`inline-block px-2.5 py-0.5 rounded-full border text-[11px] font-extrabold ${SEVERITY_BAR_STYLES[sev].pill}`}
                              >
                                {sev}
                              </span>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Visual Media Showcase (Screenshots & Videos -> Lightbox) */}
            {mediaSamples.length > 0 && (
              <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-200/90 dark:border-slate-800 shadow-xs lg:col-span-5 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3 mb-4">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-lg bg-slate-900 dark:bg-slate-800 text-white flex items-center justify-center">
                        <ImageIcon className="w-4 h-4" />
                      </div>
                      <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                        ממצאים ויזואליים ומדיה
                      </h3>
                    </div>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      לחץ להגדלה / ניגון
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-3">
                    {mediaSamples.slice(0, 4).map((sample) => (
                      <button
                        key={sample.issueId}
                        type="button"
                        onClick={() =>
                          onOpenLightbox(
                            sample.allMedia,
                            0,
                            `תסריט #${sample.testCaseId} - ${sample.subject}`
                          )
                        }
                        className="group/img flex flex-col items-center text-right cursor-pointer"
                      >
                        <div className="w-full aspect-video rounded-2xl bg-slate-950 p-1.5 border border-slate-300 dark:border-slate-700 shadow-sm group-hover/img:border-indigo-400 group-hover/img:scale-[1.02] transition overflow-hidden relative">
                          <MediaThumbnail
                            src={sample.mediaUrl}
                            alt={sample.subject}
                            objectFit="cover"
                            compact
                            className="w-full h-full rounded-xl bg-slate-900"
                            mediaClassName="rounded-xl"
                          />
                        </div>

                        <div className="w-full mt-2 p-2 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 text-center">
                          <div className="text-[10px] font-extrabold text-indigo-700 dark:text-sky-400">
                            תסריט #{sample.testCaseId} ({sample.system})
                          </div>
                          <div className="text-[10px] text-slate-700 dark:text-slate-300 font-semibold line-clamp-2 leading-snug mt-0.5 rtl-safe">
                            {sample.subject}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Dedicated 16:9 Fullscreen TV Presentation Mode */}
      {isPresentationOpen && (
        <AdminReportTvMode
          selectedScope={selectedScope}
          timeRange={timeRange}
          data={reportData}
          onExit={() => setIsPresentationOpen(false)}
          onOpenLightbox={onOpenLightbox}
        />
      )}
    </div>
  );
};
