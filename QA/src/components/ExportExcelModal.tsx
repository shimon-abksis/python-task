import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  Download,
  FileSpreadsheet,
  FileText,
  Filter,
  Image as ImageIcon,
  Layers,
  Loader2,
  Sparkles,
  X
} from 'lucide-react';
import { STATUS_CONFIG, StdIssue, StdStatus } from '../types/std';
import { useModalUx } from '../utils/modalViewportAndBack';
import {
  ACTIVE_EXPORT_STATUSES,
  EXPORT_STATUS_ORDER,
  ExcelExportProgress,
  ExportFormat,
  ExportScope,
  countEmbeddableImagesForIssues,
  countIssuesByStatus,
  exportIssuesToCsv,
  exportIssuesToExcel,
  filterIssuesForExport
} from '../utils/excelExportUtils';

export interface ExportExcelModalProps {
  systemLabel: string;
  includeSystemColumn: boolean;
  allSystemIssues: StdIssue[];
  filteredScopeIssues: StdIssue[];
  hasActiveNonStatusFilters: boolean;
  currentStatusFilter: StdStatus | 'ALL';
  onClose: () => void;
  onExportSuccess?: (summary: {
    format: ExportFormat;
    exportedCount: number;
    embeddedImagesCount?: number;
  }) => void;
}

export const ExportExcelModal: React.FC<ExportExcelModalProps> = ({
  systemLabel,
  includeSystemColumn,
  allSystemIssues,
  filteredScopeIssues,
  hasActiveNonStatusFilters,
  currentStatusFilter,
  onClose,
  onExportSuccess
}) => {
  const [scope, setScope] = useState<ExportScope>(() =>
    hasActiveNonStatusFilters ? 'current_filtered' : 'all_system'
  );
  const [selectedStatuses, setSelectedStatuses] = useState<StdStatus[]>(() =>
    currentStatusFilter !== 'ALL' ? [currentStatusFilter] : [...EXPORT_STATUS_ORDER]
  );
  const [format, setFormat] = useState<ExportFormat>('xlsx');
  const [includeImages, setIncludeImages] = useState<boolean>(true);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [progress, setProgress] = useState<ExcelExportProgress | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const handleSafeClose = useCallback(() => {
    if (isExporting) return;
    onClose();
  }, [isExporting, onClose]);

  useModalUx(true, handleSafeClose);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isExporting) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isExporting, onClose]);

  const baseIssues = useMemo(() => {
    const list = scope === 'current_filtered' ? filteredScopeIssues : allSystemIssues;
    return [...list].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  }, [scope, filteredScopeIssues, allSystemIssues]);

  const statusCounts = useMemo(() => countIssuesByStatus(baseIssues), [baseIssues]);

  const issuesToExport = useMemo(
    () => filterIssuesForExport(baseIssues, selectedStatuses),
    [baseIssues, selectedStatuses]
  );

  const mediaStats = useMemo(
    () => countEmbeddableImagesForIssues(issuesToExport),
    [issuesToExport]
  );

  const selectedSet = useMemo(() => new Set<StdStatus>(selectedStatuses), [selectedStatuses]);

  const toggleStatus = (status: StdStatus) => {
    if (isExporting) return;
    setExportError(null);
    setSelectedStatuses((prev) =>
      prev.includes(status) ? prev.filter((s) => s !== status) : [...prev, status]
    );
  };

  const selectAllStatuses = () => {
    if (isExporting) return;
    setExportError(null);
    setSelectedStatuses([...EXPORT_STATUS_ORDER]);
  };

  const selectActiveOnlyStatuses = () => {
    if (isExporting) return;
    setExportError(null);
    setSelectedStatuses([...ACTIVE_EXPORT_STATUSES]);
  };

  const clearStatuses = () => {
    if (isExporting) return;
    setExportError(null);
    setSelectedStatuses([]);
  };

  const isAllSelected = selectedStatuses.length === EXPORT_STATUS_ORDER.length;
  const isActiveOnlySelected =
    selectedStatuses.length === ACTIVE_EXPORT_STATUSES.length &&
    ACTIVE_EXPORT_STATUSES.every((s) => selectedSet.has(s));

  const handleRunExport = async () => {
    if (isExporting || issuesToExport.length === 0) return;
    setExportError(null);

    if (format === 'csv') {
      try {
        const res = exportIssuesToCsv(issuesToExport, {
          systemLabel,
          includeSystemColumn
        });
        onExportSuccess?.({ format: 'csv', exportedCount: res.exportedCount });
        onClose();
      } catch (err: any) {
        setExportError(err?.message || 'שגיאה ביצירת קובץ ה-CSV. נסה שוב.');
      }
      return;
    }

    setIsExporting(true);
    setProgress({
      phase: 'preparing',
      currentImage: 0,
      totalImages: includeImages ? mediaStats.totalEmbeddedSlots : 0,
      percent: 4,
      message: 'מכין גיליון Excel...'
    });

    try {
      const res = await exportIssuesToExcel(issuesToExport, {
        systemLabel,
        includeSystemColumn,
        includeImages,
        onProgress: (p) => setProgress(p)
      });
      onExportSuccess?.({
        format: 'xlsx',
        exportedCount: res.exportedCount,
        embeddedImagesCount: res.embeddedImagesCount
      });
      onClose();
    } catch (err: any) {
      setExportError(err?.message || 'שגיאה בבניית קובץ ה-Excel. ניתן לנסות שוב או לבחור CSV מהיר.');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 dark:bg-slate-950/80 backdrop-blur-sm modal-backdrop-safe overflow-hidden overscroll-none"
      dir="rtl"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleSafeClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="export-excel-modal-title"
        className="bg-white dark:bg-[#0f172a] rounded-3xl shadow-2xl border border-slate-200/90 dark:border-slate-800 w-full max-w-xl modal-card-safe flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150"
      >
        {/* Clean Light/Dark Glass Header */}
        <div className="flex items-center justify-between gap-3 px-5 sm:px-6 py-4 bg-gradient-to-l from-emerald-50/90 via-white to-teal-50/70 dark:from-emerald-950/40 dark:via-slate-900 dark:to-slate-900 border-b border-slate-200/80 dark:border-slate-800 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-emerald-600 dark:bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center text-white dark:text-emerald-300 shadow-sm shrink-0">
              <FileSpreadsheet className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id="export-excel-modal-title"
                className="text-base sm:text-lg font-black text-slate-900 dark:text-white tracking-tight truncate"
              >
                ייצוא תקלות ל-Excel
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate bidi-isolate">
                מערכת: <span className="font-bold text-slate-700 dark:text-slate-200">{systemLabel}</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isExporting}
            onClick={handleSafeClose}
            aria-label="סגור חלון ייצוא"
            className="w-9 h-9 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 transition cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="p-5 sm:p-6 space-y-5 flex-1 min-h-0 overflow-y-auto modal-scroll-area">
          {/* 1. Scope Selector (All system vs current search/filters) */}
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-600 dark:text-slate-300">
              <Filter className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              <span>טווח נתונים</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-1 rounded-2xl bg-slate-100/90 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
              <button
                type="button"
                disabled={isExporting}
                onClick={() => setScope('all_system')}
                className={`flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                  scope === 'all_system'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs ring-1 ring-slate-200 dark:ring-slate-700'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <span className="inline-flex items-center gap-1.5 truncate">
                  <Layers className="w-3.5 h-3.5 text-indigo-500 shrink-0" aria-hidden="true" />
                  <span className="truncate">כלל התקלות במערכת</span>
                </span>
                <span className="font-mono text-[11px] px-1.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-700/80 text-slate-700 dark:text-slate-200 tabular-nums shrink-0">
                  {allSystemIssues.length}
                </span>
              </button>

              <button
                type="button"
                disabled={isExporting}
                onClick={() => setScope('current_filtered')}
                className={`flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                  scope === 'current_filtered'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs ring-1 ring-slate-200 dark:ring-slate-700'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <span className="inline-flex items-center gap-1.5 truncate">
                  <Filter className="w-3.5 h-3.5 text-emerald-500 shrink-0" aria-hidden="true" />
                  <span className="truncate">רק תוצאות החיפוש/סינון הנוכחי</span>
                </span>
                <span className="font-mono text-[11px] px-1.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-700/80 text-slate-700 dark:text-slate-200 tabular-nums shrink-0">
                  {filteredScopeIssues.length}
                </span>
              </button>
            </div>
          </div>

          {/* 2. Multi-Select Statuses + Quick Presets */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-slate-600 dark:text-slate-300">
                בחירת סטטוסים לייצוא
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={selectAllStatuses}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition cursor-pointer ${
                    isAllSelected
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                  }`}
                >
                  בחר הכל
                </button>
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={selectActiveOnlyStatuses}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition cursor-pointer ${
                    isActiveOnlySelected
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                  }`}
                >
                  פעילות בלבד (ללא נבדק תקין)
                </button>
                <button
                  type="button"
                  disabled={isExporting || selectedStatuses.length === 0}
                  onClick={clearStatuses}
                  className="px-2.5 py-1 rounded-full text-[11px] font-bold border bg-slate-50 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:text-rose-600 hover:border-rose-200 dark:hover:text-rose-300 disabled:opacity-40 transition cursor-pointer"
                >
                  נקה
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {EXPORT_STATUS_ORDER.map((st) => {
                const cfg = STATUS_CONFIG[st];
                const checked = selectedSet.has(st);
                const count = statusCounts[st] || 0;
                return (
                  <button
                    key={st}
                    type="button"
                    role="checkbox"
                    aria-checked={checked}
                    disabled={isExporting}
                    onClick={() => toggleStatus(st)}
                    className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-2xl border text-right transition-all cursor-pointer tabular-nums ${
                      checked
                        ? `${cfg.bgBadge} ${cfg.borderBadge} ring-2 ${cfg.activeRing}`
                        : 'bg-white dark:bg-slate-900/70 border-slate-200/90 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/60 opacity-75'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-4 h-4 rounded-md flex items-center justify-center border shrink-0 transition ${
                          checked
                            ? 'bg-slate-900 dark:bg-white border-slate-900 dark:border-white text-white dark:text-slate-900'
                            : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-600'
                        }`}
                      >
                        {checked && <Check className="w-3 h-3 stroke-[3]" />}
                      </span>
                      <span className={`w-2 h-2 rounded-full shrink-0 ${cfg.dotColor}`} aria-hidden="true" />
                      <span className={`text-xs font-extrabold truncate ${checked ? cfg.textBadge : ''}`}>
                        {st}
                      </span>
                    </span>
                    <span className="text-xs font-mono font-black px-1.5 py-0.5 rounded-lg bg-white/80 dark:bg-slate-900/80 text-slate-800 dark:text-slate-200 shrink-0">
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Format Selector & Embedded Screenshots Toggle */}
          <div className="space-y-3">
            <span className="block text-xs font-extrabold text-slate-600 dark:text-slate-300">
              פורמט קובץ ותמונות
            </span>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={isExporting}
                onClick={() => setFormat('xlsx')}
                className={`relative flex items-start gap-3 p-3.5 rounded-2xl border text-right transition cursor-pointer ${
                  format === 'xlsx'
                    ? 'bg-emerald-50/80 dark:bg-emerald-950/35 border-emerald-400 dark:border-emerald-600 ring-2 ring-emerald-500/20'
                    : 'bg-white dark:bg-slate-900/60 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                }`}
              >
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    format === 'xlsx'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                  }`}
                >
                  <FileSpreadsheet className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-black text-slate-900 dark:text-white">
                      Excel מעוצב (.xlsx)
                    </span>
                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 text-[10px] font-extrabold">
                      <Sparkles className="w-2.5 h-2.5" />
                      מומלץ
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                    גיליון RTL עם צבעים, כותרות מקובעות ותמונות מוטמעות
                  </p>
                </div>
              </button>

              <button
                type="button"
                disabled={isExporting}
                onClick={() => setFormat('csv')}
                className={`flex items-start gap-3 p-3.5 rounded-2xl border text-right transition cursor-pointer ${
                  format === 'csv'
                    ? 'bg-indigo-50/80 dark:bg-indigo-950/35 border-indigo-400 dark:border-indigo-600 ring-2 ring-indigo-500/20'
                    : 'bg-white dark:bg-slate-900/60 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                }`}
              >
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    format === 'csv'
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                  }`}
                >
                  <FileText className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <span className="text-xs font-black text-slate-900 dark:text-white">
                    CSV מהיר (.csv)
                  </span>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                    קובץ טקסט פשוט ומהיר ללא תמונות מוטמעות
                  </p>
                </div>
              </button>
            </div>

            {format === 'xlsx' && (
              <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-slate-50/90 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-800">
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-sky-100 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0 mt-0.5">
                    <ImageIcon className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                      כלול צילומי מסך בתוך האקסל
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                      {mediaStats.totalEmbeddedSlots > 0
                        ? `יוטמעו עד ${mediaStats.totalEmbeddedSlots} תמונות בתאים (עד 2 לתקלה)`
                        : 'אין צילומי מסך להטמעה בתקלות שנבחרו'}
                      {mediaStats.totalVideos > 0 ? ` • ${mediaStats.totalVideos} סרטונים יצוינו כטקסט` : ''}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={includeImages}
                  aria-label="כלול צילומי מסך בתוך האקסל"
                  disabled={isExporting}
                  onClick={() => setIncludeImages((v) => !v)}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                    includeImages ? 'bg-emerald-600' : 'bg-slate-300 dark:bg-slate-700'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
                      includeImages ? '-translate-x-6' : '-translate-x-1'
                    }`}
                  />
                </button>
              </div>
            )}
          </div>

          {/* Live Progress Bar while building .xlsx and embedding images */}
          {isExporting && progress && (
            <div className="rounded-2xl bg-emerald-50/90 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/80 px-4 py-3 space-y-2 animate-in fade-in">
              <div className="flex items-center justify-between gap-2 text-xs font-extrabold text-emerald-900 dark:text-emerald-200">
                <span className="inline-flex items-center gap-2 min-w-0">
                  <Loader2 className="w-4 h-4 animate-spin text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span className="truncate">{progress.message}</span>
                </span>
                <span className="font-mono tabular-nums shrink-0">{progress.percent}%</span>
              </div>
              <div className="w-full h-2 rounded-full bg-emerald-200/70 dark:bg-slate-800 overflow-hidden">
                <div
                  style={{ width: `${Math.max(4, Math.min(100, progress.percent))}%` }}
                  className="h-full rounded-full bg-gradient-to-l from-teal-500 to-emerald-600 transition-all duration-200"
                />
              </div>
            </div>
          )}

          {exportError && (
            <div className="flex items-start gap-2 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 px-3.5 py-2.5 text-xs font-bold text-rose-700 dark:text-rose-300">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{exportError}</span>
            </div>
          )}
        </div>

        {/* Sticky Footer with Live Issue Count & Action Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 sm:px-6 py-3.5 bg-slate-50/90 dark:bg-slate-900/90 border-t border-slate-200/80 dark:border-slate-800 shrink-0">
          <div
            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-extrabold tabular-nums border ${
              issuesToExport.length > 0
                ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200 border-emerald-200 dark:border-emerald-800/80'
                : 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/80'
            }`}
          >
            <span>
              {issuesToExport.length > 0
                ? `ייוצאו ${issuesToExport.length} תקלות`
                : 'בחר לפחות סטטוס אחד לייצוא'}
            </span>
          </div>

          <div className="flex items-center gap-2 mr-auto sm:mr-0">
            <button
              type="button"
              disabled={isExporting}
              onClick={handleSafeClose}
              className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 disabled:opacity-40 transition cursor-pointer"
            >
              ביטול
            </button>

            <button
              type="button"
              disabled={isExporting || issuesToExport.length === 0}
              onClick={handleRunExport}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-extrabold shadow-sm shadow-emerald-600/20 transition cursor-pointer tabular-nums"
            >
              {isExporting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>מייצא...</span>
                </>
              ) : (
                <>
                  <Download className="w-4 h-4" />
                  <span>
                    {format === 'xlsx' ? 'ייצא ל-Excel' : 'ייצא CSV'} ({issuesToExport.length})
                  </span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
