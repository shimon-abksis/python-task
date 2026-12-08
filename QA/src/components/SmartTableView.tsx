import React, { useEffect, useMemo, useState, useRef } from 'react';
import {
  ArrowUpDown,
  MessageSquare,
  MessageCircle,
  Edit3,
  Trash2,
  Maximize2,
  Send,
  ChevronDown,
  ChevronUp,
  Image as ImageIcon,
  ImagePlus,
  History,
  X,
  Flame,
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
  FileText,
  Copy,
  Check,
  Clock,
  User,
  Minus,
  Plus,
  AlertTriangle,
  CheckSquare
} from 'lucide-react';
import {
  SEVERITIES,
  SEVERITY_CONFIG,
  STATUSES,
  STATUS_CONFIG,
  StdIssue,
  StdSeverity,
  StdStatus,
  TeamRole
} from '../types/std';
import { PlatformIcon, formatHebrewDateTime } from './IssueCard';
import { useModalUx } from '../utils/modalViewportAndBack';
import {
  extractImagesFromClipboardEvent,
  processScreenshotFile
} from '../utils/imageUtils';
import { sanitizeImageUrl } from '../utils/securityUtils';
import { getMediaInfo } from '../utils/mediaUtils';
import { MediaThumbnail } from './MediaThumbnail';
import { envStorageKey } from '../utils/appEnv';
import { pruneSelectionToVisible } from '../utils/bulkActionsUtils';

interface SmartTableViewProps {
  issues: StdIssue[];
  showSystemColumn: boolean;
  highlightedId: string | null;
  currentUserName: string;
  currentUserRole: TeamRole;
  canEdit?: boolean;
  canDelete?: boolean;
  onStatusChange: (issueId: string, newStatus: StdStatus) => void;
  onAddComment: (issueId: string, text: string, screenshot?: string) => void;
  onEditIssue: (issue: StdIssue) => void;
  onDeleteIssue: (issueId: string) => void;
  onBulkStatusChange?: (issueIds: string[], newStatus: StdStatus) => void;
  onBulkSeverityChange?: (issueIds: string[], newSeverity: StdSeverity) => void;
  onBulkDeleteIssues?: (issueIds: string[]) => void;
  onOpenLightbox: (images: string[], index: number, title: string) => void;
  onDiscussInChat?: (issue: StdIssue) => void;
  onOpenActivityLog?: () => void;
}

type SortKey = 'testCaseId' | 'platform' | 'severity' | 'status' | 'updatedAt';

const TABLE_SCALES = [90, 100, 115, 130, 145] as const;
type TableScale = (typeof TABLE_SCALES)[number];

const READ_COMMENTS_STORAGE_KEY = 'tzavman_read_comments_v1';
const TABLE_SCALE_STORAGE_KEY = envStorageKey('tzavman_table_scale_v1');

const TABLE_SCALE_STYLES: Record<
  TableScale,
  {
    thPad: string;
    tdPad: string;
    thText: string;
    subjectText: string;
    subjectMinW: string;
    idBadge: string;
    pillHeight: string;
    pillText: string;
    pillRadius: string;
    controlWidth: string;
    commentsMinW: string;
    commentsPad: string;
    selectPad: string;
    dotPos: string;
    dotSize: string;
    chevronPos: string;
    platformBox: string;
    platformIcon: string;
    actionBtn: string;
    actionIcon: string;
    thumbBox: string;
    compactThumbBox: string;
    metaText: string;
    subMetaText: string;
    smallIcon: string;
  }
> = {
  90: {
    thPad: 'py-2 px-2',
    tdPad: 'py-2 px-2',
    thText: 'text-[11px]',
    subjectText: 'text-[13px]',
    subjectMinW: 'min-w-[170px]',
    idBadge: 'h-7 px-2 text-[11px] rounded-lg',
    pillHeight: 'h-7',
    pillText: 'text-[11px]',
    pillRadius: 'rounded-lg',
    controlWidth: 'w-[96px]',
    commentsMinW: 'min-w-[96px]',
    commentsPad: 'px-2.5',
    selectPad: 'pr-5 pl-5',
    dotPos: 'right-2',
    dotSize: 'w-1.5 h-1.5',
    chevronPos: 'left-1.5',
    platformBox: 'w-7 h-7 rounded-lg',
    platformIcon: 'w-3.5 h-3.5',
    actionBtn: 'w-7 h-7 rounded-lg',
    actionIcon: 'w-3.5 h-3.5',
    thumbBox: 'w-11 h-7 rounded-md',
    compactThumbBox: 'w-9 h-6 rounded-md',
    metaText: 'text-[11px]',
    subMetaText: 'text-[10px]',
    smallIcon: 'w-3 h-3'
  },
  100: {
    thPad: 'py-3 px-2.5',
    tdPad: 'py-3 px-2.5',
    thText: 'text-xs',
    subjectText: 'text-sm',
    subjectMinW: 'min-w-[180px]',
    idBadge: 'h-8 px-2.5 text-xs rounded-lg',
    pillHeight: 'h-8',
    pillText: 'text-xs',
    pillRadius: 'rounded-lg',
    controlWidth: 'w-[106px]',
    commentsMinW: 'min-w-[106px]',
    commentsPad: 'px-2.5',
    selectPad: 'pr-6 pl-6',
    dotPos: 'right-2.5',
    dotSize: 'w-2 h-2',
    chevronPos: 'left-2',
    platformBox: 'w-8 h-8 rounded-lg',
    platformIcon: 'w-4 h-4',
    actionBtn: 'w-8 h-8 rounded-lg',
    actionIcon: 'w-4 h-4',
    thumbBox: 'w-12 h-8 rounded-md',
    compactThumbBox: 'w-10 h-7 rounded-md',
    metaText: 'text-xs',
    subMetaText: 'text-[11px]',
    smallIcon: 'w-3.5 h-3.5'
  },
  115: {
    thPad: 'py-3.5 px-3',
    tdPad: 'py-3.5 px-3',
    thText: 'text-[13px]',
    subjectText: 'text-[15px]',
    subjectMinW: 'min-w-[200px]',
    idBadge: 'h-9 px-3 text-[13px] rounded-lg',
    pillHeight: 'h-9',
    pillText: 'text-[13px]',
    pillRadius: 'rounded-lg',
    controlWidth: 'w-[118px]',
    commentsMinW: 'min-w-[118px]',
    commentsPad: 'px-3',
    selectPad: 'pr-7 pl-6',
    dotPos: 'right-2.5',
    dotSize: 'w-2 h-2',
    chevronPos: 'left-2',
    platformBox: 'w-9 h-9 rounded-lg',
    platformIcon: 'w-[18px] h-[18px]',
    actionBtn: 'w-9 h-9 rounded-lg',
    actionIcon: 'w-[18px] h-[18px]',
    thumbBox: 'w-14 h-10 rounded-lg',
    compactThumbBox: 'w-12 h-8 rounded-md',
    metaText: 'text-[13px]',
    subMetaText: 'text-xs',
    smallIcon: 'w-4 h-4'
  },
  130: {
    thPad: 'py-4 px-3.5',
    tdPad: 'py-4 px-3.5',
    thText: 'text-sm',
    subjectText: 'text-base',
    subjectMinW: 'min-w-[225px]',
    idBadge: 'h-10 px-3.5 text-sm rounded-xl',
    pillHeight: 'h-10',
    pillText: 'text-sm',
    pillRadius: 'rounded-xl',
    controlWidth: 'w-[132px]',
    commentsMinW: 'min-w-[132px]',
    commentsPad: 'px-3.5',
    selectPad: 'pr-7 pl-7',
    dotPos: 'right-3',
    dotSize: 'w-2.5 h-2.5',
    chevronPos: 'left-2.5',
    platformBox: 'w-10 h-10 rounded-xl',
    platformIcon: 'w-5 h-5',
    actionBtn: 'w-10 h-10 rounded-xl',
    actionIcon: 'w-5 h-5',
    thumbBox: 'w-16 h-11 rounded-lg',
    compactThumbBox: 'w-14 h-9 rounded-lg',
    metaText: 'text-sm',
    subMetaText: 'text-[13px]',
    smallIcon: 'w-4 h-4'
  },
  145: {
    thPad: 'py-4 px-4',
    tdPad: 'py-4 px-4',
    thText: 'text-[15px]',
    subjectText: 'text-lg',
    subjectMinW: 'min-w-[250px]',
    idBadge: 'h-11 px-4 text-[15px] rounded-xl',
    pillHeight: 'h-11',
    pillText: 'text-[15px]',
    pillRadius: 'rounded-xl',
    controlWidth: 'w-[144px]',
    commentsMinW: 'min-w-[144px]',
    commentsPad: 'px-4',
    selectPad: 'pr-8 pl-8',
    dotPos: 'right-3',
    dotSize: 'w-2.5 h-2.5',
    chevronPos: 'left-2.5',
    platformBox: 'w-11 h-11 rounded-xl',
    platformIcon: 'w-5 h-5',
    actionBtn: 'w-11 h-11 rounded-xl',
    actionIcon: 'w-5 h-5',
    thumbBox: 'w-20 h-14 rounded-lg',
    compactThumbBox: 'w-16 h-11 rounded-lg',
    metaText: 'text-[15px]',
    subMetaText: 'text-sm',
    smallIcon: 'w-[18px] h-[18px]'
  }
};

function loadTableScale(): TableScale {
  try {
    const raw = localStorage.getItem(TABLE_SCALE_STORAGE_KEY);
    if (raw) {
      const parsed = Number(raw);
      if ((TABLE_SCALES as readonly number[]).includes(parsed)) {
        return parsed as TableScale;
      }
    }
  } catch {
    // ignore storage errors
  }
  return 100;
}

function loadReadCommentCounts(): Record<string, number> {
  try {
    const raw = localStorage.getItem(READ_COMMENTS_STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore
  }
  return {};
}

export const SmartTableView: React.FC<SmartTableViewProps> = ({
  issues,
  showSystemColumn,
  highlightedId,
  currentUserName,
  canEdit = true,
  canDelete = false,
  onStatusChange,
  onAddComment,
  onEditIssue,
  onDeleteIssue,
  onBulkStatusChange,
  onBulkSeverityChange,
  onBulkDeleteIssues,
  onOpenLightbox,
  onDiscussInChat,
  onOpenActivityLog
}) => {
  const [sortKey, setSortKey] = useState<SortKey>('testCaseId');
  const [sortAsc, setSortAsc] = useState<boolean>(true);
  const [expandedRowId, setExpandedRowId] = useState<string | null>(null);
  const [viewingIssueId, setViewingIssueId] = useState<string | null>(null);
  const [copiedDetailText, setCopiedDetailText] = useState<boolean>(false);
  const [quickComment, setQuickComment] = useState('');
  const [commentScreenshot, setCommentScreenshot] = useState<string | undefined>(undefined);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isBulkDeleteConfirmOpen, setIsBulkDeleteConfirmOpen] = useState<boolean>(false);
  const [readCounts, setReadCounts] = useState<Record<string, number>>(() =>
    loadReadCommentCounts()
  );
  const [tableScale, setTableScale] = useState<TableScale>(() => loadTableScale());
  const commentFileRef = useRef<HTMLInputElement | null>(null);
  const headerCheckboxRef = useRef<HTMLInputElement | null>(null);
  const tableWrapperRef = useRef<HTMLDivElement | null>(null);
  const tableContainerRef = useRef<HTMLDivElement | null>(null);
  const [containerWidth, setContainerWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1200
  );

  const hasBulkActions = Boolean(
    onBulkStatusChange || (canEdit && onBulkSeverityChange) || (canDelete && onBulkDeleteIssues)
  );

  // Auto-prune selection whenever filtered issues or active system changes
  useEffect(() => {
    setSelectedIds((prev) => {
      const next = pruneSelectionToVisible(prev, issues);
      return next.length === prev.length ? prev : next;
    });
  }, [issues]);

  useEffect(() => {
    if (selectedIds.length === 0) {
      setIsBulkDeleteConfirmOpen(false);
    }
  }, [selectedIds.length]);

  useModalUx(isBulkDeleteConfirmOpen, () => setIsBulkDeleteConfirmOpen(false));

  useEffect(() => {
    if (!isBulkDeleteConfirmOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsBulkDeleteConfirmOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isBulkDeleteConfirmOpen]);

  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const selectedIssuesList = useMemo(
    () => issues.filter((i) => selectedIdSet.has(i.id)),
    [issues, selectedIdSet]
  );
  const allVisibleSelected =
    issues.length > 0 && selectedIds.length === issues.length;
  const someVisibleSelected =
    selectedIds.length > 0 && selectedIds.length < issues.length;

  useEffect(() => {
    if (headerCheckboxRef.current) {
      headerCheckboxRef.current.indeterminate = someVisibleSelected;
    }
  }, [someVisibleSelected]);

  const toggleSelectAll = () => {
    if (allVisibleSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(issues.map((i) => i.id));
    }
  };

  const toggleSelectRow = (issueId: string) => {
    setSelectedIds((prev) =>
      prev.includes(issueId) ? prev.filter((id) => id !== issueId) : [...prev, issueId]
    );
  };

  const sc = TABLE_SCALE_STYLES[tableScale];
  const scaleIndex = TABLE_SCALES.indexOf(tableScale);

  const updateTableScale = (next: TableScale) => {
    setTableScale(next);
    try {
      localStorage.setItem(TABLE_SCALE_STORAGE_KEY, String(next));
    } catch {
      // ignore storage errors
    }
  };

  const handleDecreaseScale = () => {
    if (scaleIndex > 0) {
      updateTableScale(TABLE_SCALES[scaleIndex - 1]);
    }
  };

  const handleIncreaseScale = () => {
    if (scaleIndex < TABLE_SCALES.length - 1) {
      updateTableScale(TABLE_SCALES[scaleIndex + 1]);
    }
  };

  // Adaptive container-width detection (reacts to both window resizing AND sidebar open/close!)
  useEffect(() => {
    const el = tableWrapperRef.current;
    if (!el || typeof window === 'undefined') return;

    const updateWidth = () => {
      const w = el.getBoundingClientRect().width;
      if (w > 0) setContainerWidth(w);
    };
    updateWidth();

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const w = entry.contentRect?.width || el.getBoundingClientRect().width;
          if (w > 0) setContainerWidth(w);
        }
      });
      ro.observe(el);
      return () => ro.disconnect();
    }

    window.addEventListener('resize', updateWidth);
    return () => window.removeEventListener('resize', updateWidth);
  }, []);

  // Wide/open mode (>= 1046px): separate Screenshots, Urgency, Status & Updated-At columns
  // Compact mode (< 1046px): merges Status+Urgency into one column & tucks Updated-At + Screenshots under Subject
  const compactThreshold = (showSystemColumn ? 1100 : 1010) + (hasBulkActions ? 36 : 0);
  const isCompactWidth = containerWidth > 0 && containerWidth < compactThreshold;

  const viewingIssue = useMemo(
    () => (viewingIssueId ? issues.find((i) => i.id === viewingIssueId) || null : null),
    [issues, viewingIssueId]
  );

  useModalUx(Boolean(viewingIssue), () => setViewingIssueId(null));

  useEffect(() => {
    if (!viewingIssueId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setViewingIssueId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [viewingIssueId]);

  const handleCopyFullText = async (issue: StdIssue) => {
    const fullText = `${issue.subject || ''}\n\n${issue.description || ''}`.trim();
    try {
      await navigator.clipboard.writeText(fullText);
      setCopiedDetailText(true);
      setTimeout(() => setCopiedDetailText(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const scrollByDelta = (delta: number) => {
    if (!tableContainerRef.current) return;
    tableContainerRef.current.scrollBy({ left: delta, behavior: 'smooth' });
  };

  const scrollToRightEdge = () => {
    if (!tableContainerRef.current) return;
    tableContainerRef.current.scrollTo({ left: 10000, behavior: 'smooth' });
  };

  const scrollToLeftEdge = () => {
    if (!tableContainerRef.current) return;
    tableContainerRef.current.scrollTo({ left: -10000, behavior: 'smooth' });
  };

  const scrollToColumnRatio = (ratio: number) => {
    if (!tableContainerRef.current) return;
    const el = tableContainerRef.current;
    const maxScroll = el.scrollWidth - el.clientWidth;
    el.scrollTo({ left: -ratio * maxScroll, behavior: 'smooth' });
  };

  const markIssueCommentsRead = (issueId: string, count: number) => {
    setReadCounts((prev) => {
      const next = { ...prev, [issueId]: count };
      try {
        localStorage.setItem(READ_COMMENTS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortAsc(!sortAsc);
    } else {
      setSortKey(key);
      setSortAsc(true);
    }
  };

  const sortedIssues = useMemo(() => {
    return [...issues].sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'testCaseId') {
        const matchA = (a.testCaseId || '').match(/\d+/);
        const matchB = (b.testCaseId || '').match(/\d+/);
        const numA = matchA ? parseInt(matchA[0], 10) : NaN;
        const numB = matchB ? parseInt(matchB[0], 10) : NaN;
        if (!isNaN(numA) && !isNaN(numB)) {
          cmp = numA - numB;
        } else {
          cmp = (a.testCaseId || '').localeCompare(b.testCaseId || '', 'he', { numeric: true });
        }
      } else if (sortKey === 'platform') {
        cmp = a.platform.localeCompare(b.platform, 'he');
      } else if (sortKey === 'severity') {
        const sevA = a.severity || 'בינונית';
        const sevB = b.severity || 'בינונית';
        cmp = SEVERITIES.indexOf(sevA) - SEVERITIES.indexOf(sevB);
      } else if (sortKey === 'status') {
        cmp = STATUSES.indexOf(a.status) - STATUSES.indexOf(b.status);
      } else if (sortKey === 'updatedAt') {
        cmp = b.updatedAt - a.updatedAt;
      }
      return sortAsc ? cmp : -cmp;
    });
  }, [issues, sortKey, sortAsc]);

  const handleQuickCommentSubmit = (e: React.FormEvent, issue: StdIssue) => {
    e.preventDefault();
    if (!quickComment.trim() && !commentScreenshot) return;
    onAddComment(
      issue.id,
      quickComment.trim() || 'צורף צילום מסך להערה',
      commentScreenshot
    );
    markIssueCommentsRead(issue.id, (issue.comments?.length || 0) + 1);
    setQuickComment('');
    setCommentScreenshot(undefined);
  };

  const handleCommentPaste = async (e: React.ClipboardEvent) => {
    const pasted = await extractImagesFromClipboardEvent(e);
    if (pasted.length > 0) {
      setCommentScreenshot(pasted[0]);
    }
  };

  const handleCommentFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const processed = await processScreenshotFile(file);
    setCommentScreenshot(processed);
    e.target.value = '';
  };

  const hasActionsCol = canEdit || canDelete || Boolean(onDiscussInChat);
  const totalColumns =
    (hasBulkActions ? 1 : 0) + // עמודת Checkbox לבחירה מרובה
    (showSystemColumn ? 1 : 0) +
    1 + // מזהה
    1 + // נושא תקלה (כותרת בלבד)
    (!isCompactWidth ? 1 : 0) + // צילומי מסך (עמודה נפרדת במצב פתוח)
    (!isCompactWidth ? 1 : 0) + // דחיפות (עמודה נפרדת במצב פתוח)
    1 + // סטטוס (או סטטוס ודחיפות במצב מצומצם)
    1 + // פלטפורמה (עמודה קומפקטית נפרדת מיד אחרי סטטוס)
    1 + // הערות
    (!isCompactWidth ? 1 : 0) + // עדכון אחרון (עמודה נפרדת במצב פתוח)
    (hasActionsCol ? 1 : 0); // פעולות

  const renderScaleControl = () => (
    <div
      className="inline-flex items-center rounded-full bg-white dark:bg-slate-900/90 border border-slate-200/90 dark:border-slate-700/90 shadow-xs p-0.5 shrink-0"
      role="group"
      aria-label="הקטנה או הגדלה של הטבלה"
    >
      <button
        type="button"
        onClick={handleDecreaseScale}
        disabled={scaleIndex <= 0}
        aria-label="הקטן טבלה"
        title="הקטן טבלה"
        className="w-6 h-6 rounded-full inline-flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-blue-600 dark:hover:text-blue-400 disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer"
      >
        <Minus className="w-3.5 h-3.5" aria-hidden="true" />
      </button>
      <button
        type="button"
        onClick={() => updateTableScale(100)}
        disabled={tableScale === 100}
        aria-label={`גודל טבלה ${tableScale}% — לחץ לאיפוס ל-100%`}
        title={tableScale === 100 ? 'גודל ברירת מחדל (100%)' : 'לחץ לאיפוס ל-100%'}
        className={`px-2 h-6 rounded-full text-[11px] font-mono font-extrabold tabular-nums transition-colors ${
          tableScale === 100
            ? 'text-slate-600 dark:text-slate-300 cursor-default'
            : 'text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-500/15 hover:bg-blue-100 dark:hover:bg-blue-500/25 cursor-pointer'
        }`}
      >
        {tableScale}%
      </button>
      <button
        type="button"
        onClick={handleIncreaseScale}
        disabled={scaleIndex >= TABLE_SCALES.length - 1}
        aria-label="הגדל טבלה"
        title="הגדל טבלה"
        className="w-6 h-6 rounded-full inline-flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-blue-600 dark:hover:text-blue-400 disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer"
      >
        <Plus className="w-3.5 h-3.5" aria-hidden="true" />
      </button>
    </div>
  );

  return (
    <div
      ref={tableWrapperRef}
      className="bg-white dark:bg-[#111826] rounded-xl border border-slate-200/90 dark:border-slate-800 shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden"
      dir="rtl"
    >
      {/* Desktop Top Slim Control Strip — Activity History + Pill Zoom Control (- / 100% / +) */}
      <div className="hidden lg:flex items-center justify-between gap-3 px-3.5 py-2 bg-slate-50/70 dark:bg-[#0e1420]/90 border-b border-slate-200/80 dark:border-slate-800">
        <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 tabular-nums">
          {sortedIssues.length} תקלות בטבלה
        </span>
        <div className="flex items-center gap-2">
          {onOpenActivityLog && (
            <button
              type="button"
              onClick={onOpenActivityLog}
              title="שינויים אחרונים"
              aria-label="שינויים אחרונים"
              className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full bg-white dark:bg-slate-900/90 border border-slate-200/90 dark:border-slate-700/90 hover:border-indigo-300 dark:hover:border-indigo-600 text-slate-600 dark:text-slate-300 hover:text-indigo-700 dark:hover:text-indigo-300 shadow-xs text-[11px] font-bold transition-colors cursor-pointer"
            >
              <History className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" aria-hidden="true" />
              <span>שינויים אחרונים</span>
            </button>
          )}
          <span className="text-[11px] font-semibold text-slate-400 dark:text-slate-500">
            גודל טבלה
          </span>
          {renderScaleControl()}
        </div>
      </div>

      {/* Mobile Horizontal Scroll Controller, Quick Column Jump & Scale Control */}
      <div className="block lg:hidden bg-slate-50/90 dark:bg-[#0e1420] p-2.5 border-b border-slate-200/90 dark:border-slate-800">
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-300 min-w-0">
            <SlidersHorizontal className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" aria-hidden="true" />
            <span className="truncate">ניווט מהיר בטבלה</span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {onOpenActivityLog && (
              <button
                type="button"
                onClick={onOpenActivityLog}
                title="שינויים אחרונים"
                aria-label="שינויים אחרונים"
                className="w-7 h-7 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-indigo-600 dark:text-indigo-400 hover:border-indigo-300 dark:hover:border-indigo-600 flex items-center justify-center transition-colors cursor-pointer"
              >
                <History className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}

            <button
              type="button"
              onClick={() => scrollByDelta(220)}
              className="p-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-blue-600 transition-colors cursor-pointer"
              title="גלול ימינה"
              aria-label="גלול ימינה"
            >
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => scrollByDelta(-220)}
              className="p-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-blue-600 transition-colors cursor-pointer"
              title="גלול שמאלה"
              aria-label="גלול שמאלה"
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Clean Quick Column Jump Chips + Mobile Table Scale Pill */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 text-[11px] font-bold min-w-0 flex-1">
            <button
              type="button"
              onClick={scrollToRightEdge}
              className="shrink-0 px-2.5 py-1 rounded-md bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-500/30 transition-colors cursor-pointer"
            >
              מזהה
            </button>
            <button
              type="button"
              onClick={() => scrollToColumnRatio(0.28)}
              className="shrink-0 px-2.5 py-1 rounded-md bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer"
            >
              נושא תקלה
            </button>
            <button
              type="button"
              onClick={() => scrollToColumnRatio(0.6)}
              className="shrink-0 px-2.5 py-1 rounded-md bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer"
            >
              סטטוס ופלטפורמה
            </button>
            <button
              type="button"
              onClick={scrollToLeftEdge}
              className="shrink-0 px-2.5 py-1 rounded-md bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer"
            >
              הערות ופעולות
            </button>
          </div>
          {renderScaleControl()}
        </div>
      </div>

      <div
        ref={tableContainerRef}
        className="w-full overflow-x-auto mobile-table-scrollbar"
      >
        <table className="w-full text-right border-collapse">
          <thead>
            <tr
              className={`bg-slate-50/95 dark:bg-[#172033]/90 text-slate-600 dark:text-slate-300 ${sc.thText} font-extrabold border-b border-slate-200/90 dark:border-slate-800`}
            >
              {hasBulkActions && (
                <th className="py-2.5 pr-3 pl-1 w-9 text-center whitespace-nowrap">
                  <input
                    ref={headerCheckboxRef}
                    type="checkbox"
                    checked={allVisibleSelected}
                    onChange={toggleSelectAll}
                    aria-label={allVisibleSelected ? 'בטל בחירת כל התקלות' : 'בחר את כל התקלות'}
                    title={allVisibleSelected ? 'בטל בחירת הכול' : 'בחר הכול'}
                    className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 accent-blue-600 cursor-pointer align-middle"
                  />
                </th>
              )}

              {showSystemColumn && (
                <th className={`${sc.thPad} whitespace-nowrap`}>מערכת</th>
              )}

              {/* 1. מזהה (נקי — מזהה תסריט בלבד) */}
              <th className={`${sc.thPad} pr-3.5 whitespace-nowrap`}>
                <button
                  type="button"
                  onClick={() => handleSort('testCaseId')}
                  className={`inline-flex items-center gap-1 hover:text-blue-600 dark:hover:text-blue-400 transition-colors cursor-pointer ${
                    sortKey === 'testCaseId' ? 'text-blue-600 dark:text-blue-400' : ''
                  }`}
                  title="מיין לפי מזהה תסריט"
                >
                  <span>מזהה</span>
                  <ArrowUpDown className={`${sc.smallIcon} opacity-60`} aria-hidden="true" />
                </button>
              </th>

              {/* 2. נושא תקלה (כותרת בלבד; במצב מצומצם כולל גם מיון עדכון אחרון) */}
              <th className={`${sc.thPad} ${sc.subjectMinW}`}>
                <div className="flex items-center justify-between gap-2">
                  <span>נושא תקלה</span>
                  {isCompactWidth && (
                    <button
                      type="button"
                      onClick={() => handleSort('updatedAt')}
                      className={`inline-flex items-center gap-1 ${sc.subMetaText} font-bold hover:text-blue-600 dark:hover:text-blue-400 transition-colors cursor-pointer ${
                        sortKey === 'updatedAt'
                          ? 'text-blue-600 dark:text-blue-400'
                          : 'text-slate-400 dark:text-slate-500'
                      }`}
                      title="מיין לפי עדכון אחרון"
                    >
                      <span>עדכון</span>
                      <ArrowUpDown className="w-3 h-3 opacity-60" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </th>

              {/* 3. צילומי מסך (עמודה נפרדת במצב פתוח) */}
              {!isCompactWidth && (
                <th className={`${sc.thPad} whitespace-nowrap`}>צילומי מסך</th>
              )}

              {/* 4. דחיפות (עמודה נפרדת במצב פתוח; מתאחדת עם סטטוס כשמצמצמים) */}
              {!isCompactWidth && (
                <th className={`${sc.thPad} whitespace-nowrap`}>
                  <button
                    type="button"
                    onClick={() => handleSort('severity')}
                    className={`inline-flex items-center gap-1 hover:text-blue-600 dark:hover:text-blue-400 transition-colors cursor-pointer ${
                      sortKey === 'severity' ? 'text-blue-600 dark:text-blue-400' : ''
                    }`}
                    title="מיין לפי דחיפות"
                  >
                    <span>דחיפות</span>
                    <ArrowUpDown className={`${sc.smallIcon} opacity-60`} aria-hidden="true" />
                  </button>
                </th>
              )}

              {/* 5. סטטוס (או "סטטוס / דחיפות" מאוחדת כשמצמצמים רוחב) */}
              <th className={`${sc.thPad} whitespace-nowrap`}>
                {!isCompactWidth ? (
                  <button
                    type="button"
                    onClick={() => handleSort('status')}
                    className={`inline-flex items-center gap-1 hover:text-blue-600 dark:hover:text-blue-400 transition-colors cursor-pointer ${
                      sortKey === 'status' ? 'text-blue-600 dark:text-blue-400' : ''
                    }`}
                  >
                    <span>סטטוס</span>
                    <ArrowUpDown className={`${sc.smallIcon} opacity-60`} aria-hidden="true" />
                  </button>
                ) : (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleSort('status')}
                      className={`inline-flex items-center gap-1 hover:text-blue-600 dark:hover:text-blue-400 transition-colors cursor-pointer ${
                        sortKey === 'status' ? 'text-blue-600 dark:text-blue-400' : ''
                      }`}
                    >
                      <span>סטטוס</span>
                      <ArrowUpDown className="w-3 h-3 opacity-60" aria-hidden="true" />
                    </button>
                    <span className="text-slate-300 dark:text-slate-600">/</span>
                    <button
                      type="button"
                      onClick={() => handleSort('severity')}
                      className={`inline-flex items-center gap-0.5 hover:text-blue-600 dark:hover:text-blue-400 transition-colors cursor-pointer ${
                        sortKey === 'severity' ? 'text-blue-600 dark:text-blue-400' : ''
                      }`}
                      title="מיין לפי דחיפות"
                    >
                      <span>דחיפות</span>
                    </button>
                  </div>
                )}
              </th>

              {/* 6. פלטפורמה (עמודה קומפקטית נפרדת מיד אחרי סטטוס, אייקון + Tooltip + מיון) */}
              <th className={`${sc.thPad} text-center whitespace-nowrap`}>
                <button
                  type="button"
                  onClick={() => handleSort('platform')}
                  className={`inline-flex items-center justify-center gap-1 hover:text-blue-600 dark:hover:text-blue-400 transition-colors cursor-pointer ${
                    sortKey === 'platform' ? 'text-blue-600 dark:text-blue-400' : ''
                  }`}
                  title="מיין לפי פלטפורמה"
                >
                  <span>פלטפורמה</span>
                  <ArrowUpDown className={`${sc.smallIcon} opacity-60`} aria-hidden="true" />
                </button>
              </th>

              {/* 7. הערות */}
              <th className={`${sc.thPad} whitespace-nowrap`} title="הערות והיסטוריה">
                הערות
              </th>

              {/* 8. עדכון אחרון (עמודה נפרדת במצב פתוח; עובר מתחת לנושא כשמצמצמים) */}
              {!isCompactWidth && (
                <th className={`${sc.thPad} whitespace-nowrap`}>
                  <button
                    type="button"
                    onClick={() => handleSort('updatedAt')}
                    className={`inline-flex items-center gap-1 hover:text-blue-600 dark:hover:text-blue-400 transition-colors cursor-pointer ${
                      sortKey === 'updatedAt' ? 'text-blue-600 dark:text-blue-400' : ''
                    }`}
                  >
                    <span>עדכון אחרון</span>
                    <ArrowUpDown className={`${sc.smallIcon} opacity-60`} aria-hidden="true" />
                  </button>
                </th>
              )}

              {/* 9. פעולות (ריווח שמאלי נוסף למניעת חיתוך כפתור הפח) */}
              {hasActionsCol && (
                <th className={`${sc.thPad} !pl-4 text-center whitespace-nowrap`}>פעולות</th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200/75 dark:divide-slate-800/90">
            {sortedIssues.map((issue) => {
              const statusStyle = STATUS_CONFIG[issue.status] || STATUS_CONFIG['פתוח'];
              const sev = issue.severity || 'בינונית';
              const sevStyle = SEVERITY_CONFIG[sev] || SEVERITY_CONFIG['בינונית'];
              const isExpanded = expandedRowId === issue.id;
              const isHighlighted = highlightedId === issue.id;
              const lastComment =
                issue.comments && issue.comments.length > 0
                  ? issue.comments[issue.comments.length - 1]
                  : null;

              const seenCount = readCounts[issue.id] ?? 0;
              const hasUnreadComments =
                issue.comments.length > seenCount &&
                lastComment &&
                !lastComment.author.startsWith(currentUserName);

              const validShots = (issue.screenshots || [])
                .map((raw, idx) => ({ raw, info: getMediaInfo(raw), idx }))
                .filter((item): item is { raw: string; info: NonNullable<ReturnType<typeof getMediaInfo>>; idx: number } =>
                  Boolean(item.info)
                );

              const hasDescription = Boolean(issue.description && issue.description.trim().length > 0);
              const isRowSelected = selectedIdSet.has(issue.id);

              return (
                <React.Fragment key={issue.id}>
                  <tr
                    id={`issue-item-${issue.id}`}
                    className={`hover:bg-slate-50/90 dark:hover:bg-[#172033]/65 transition-colors ${
                      isHighlighted
                        ? 'bg-blue-50/80 dark:bg-blue-950/40 ring-2 ring-inset ring-blue-500'
                        : isRowSelected
                        ? 'bg-blue-50/60 dark:bg-blue-500/10'
                        : ''
                    }`}
                  >
                    {hasBulkActions && (
                      <td className="py-2.5 pr-3 pl-1 w-9 align-middle text-center whitespace-nowrap">
                        <input
                          type="checkbox"
                          checked={isRowSelected}
                          onChange={() => toggleSelectRow(issue.id)}
                          aria-label={`בחר תקלה #${issue.testCaseId}`}
                          className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 accent-blue-600 cursor-pointer align-middle"
                        />
                      </td>
                    )}

                    {showSystemColumn && (
                      <td className={`${sc.tdPad} align-middle whitespace-nowrap`}>
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-200/70 dark:border-blue-500/30 font-bold ${sc.metaText} bidi-isolate`}
                        >
                          {issue.system}
                        </span>
                      </td>
                    )}

                    {/* 1. מזהה (נקי — #מזהה בלבד) */}
                    <td className={`${sc.tdPad} pr-3.5 align-middle whitespace-nowrap`}>
                      <span
                        className={`inline-flex items-center justify-center ${sc.idBadge} bg-blue-50/90 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-200/80 dark:border-blue-500/30 font-mono font-extrabold tabular-nums`}
                      >
                        #{issue.testCaseId}
                      </span>
                    </td>

                    {/* 2. נושא תקלה (כותרת בלבד — לחיצה פותחת את מודאל המלל והפירוט המלא) */}
                    <td className={`${sc.tdPad} align-middle max-w-md`}>
                      <button
                        type="button"
                        onClick={() => {
                          setCopiedDetailText(false);
                          setViewingIssueId(issue.id);
                        }}
                        className="group/text inline-flex items-center gap-1.5 w-full text-right rounded-lg -mx-1.5 px-1.5 py-1 hover:bg-blue-50/70 dark:hover:bg-blue-500/10 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
                        title={
                          hasDescription
                            ? 'לחץ לפתיחת הפירוט המלא של התקלה'
                            : 'לחץ לצפייה בפרטי התקלה'
                        }
                      >
                        <span
                          className={`font-bold ${sc.subjectText} text-slate-900 dark:text-slate-100 group-hover/text:text-blue-700 dark:group-hover/text:text-blue-300 group-hover/text:underline decoration-blue-400/60 underline-offset-2 transition-colors rtl-safe leading-snug`}
                        >
                          {issue.subject}
                        </span>
                        {hasDescription && (
                          <FileText
                            className={`${sc.smallIcon} shrink-0 text-slate-300 dark:text-slate-600 group-hover/text:text-blue-600 dark:group-hover/text:text-blue-400 transition-colors`}
                            aria-hidden="true"
                          />
                        )}
                      </button>

                      {/* Compact-Width Only: Updated At + Inline Screenshots tucked neatly below Subject */}
                      {isCompactWidth && (
                        <div
                          className={`flex flex-wrap items-center gap-x-2 gap-y-1.5 mt-1.5 pt-1.5 border-t border-slate-100 dark:border-slate-800/80 ${sc.subMetaText} text-slate-400 dark:text-slate-500`}
                        >
                          <span className="rtl-safe truncate max-w-[140px] font-medium text-slate-500 dark:text-slate-400">
                            {issue.createdBy}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {formatHebrewDateTime(issue.updatedAt)}
                          </span>
                          {validShots.length > 0 && (
                            <div className="inline-flex items-center gap-1 mr-auto">
                              {validShots.slice(0, 2).map((shot) => (
                                <button
                                  key={shot.idx}
                                  type="button"
                                  onClick={() =>
                                    onOpenLightbox(
                                      issue.screenshots,
                                      shot.idx,
                                      `תסריט #${issue.testCaseId} - ${issue.subject}`
                                    )
                                  }
                                  className={`relative group/thumb ${sc.compactThumbBox} bg-slate-900 border border-slate-200 dark:border-slate-700 overflow-hidden flex items-center justify-center ${
                                    shot.info.isVideo ? 'cursor-pointer' : 'cursor-zoom-in'
                                  } p-0.5 hover:border-blue-500 transition-colors`}
                                  title={
                                    shot.info.isVideo
                                      ? 'לחץ לניגון סרטון במסך מלא'
                                      : 'לחץ להגדלה במסך מלא + זום'
                                  }
                                  aria-label={
                                    shot.info.isVideo
                                      ? `נגן סרטון ${shot.idx + 1}`
                                      : `הגדל צילום מסך ${shot.idx + 1}`
                                  }
                                >
                                  <MediaThumbnail
                                    src={shot.raw}
                                    compact
                                    showBadge={false}
                                    className="w-full h-full"
                                  />
                                  {!shot.info.isVideo && (
                                    <span className="absolute inset-0 bg-slate-900/45 opacity-0 group-hover/thumb:opacity-100 flex items-center justify-center transition-opacity">
                                      <Maximize2 className="w-3 h-3 text-white" aria-hidden="true" />
                                    </span>
                                  )}
                                </button>
                              ))}
                              {validShots.length > 2 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onOpenLightbox(
                                      issue.screenshots,
                                      2,
                                      `תסריט #${issue.testCaseId} - ${issue.subject}`
                                    )
                                  }
                                  className="px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[10px] font-bold text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 cursor-pointer tabular-nums"
                                >
                                  +{validShots.length - 2}
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </td>

                    {/* 3. צילומי מסך — Separate Clean Column in Open/Wide Mode */}
                    {!isCompactWidth && (
                      <td className={`${sc.tdPad} align-middle whitespace-nowrap`}>
                        {validShots.length > 0 ? (
                          <div className="flex items-center gap-1.5">
                            {validShots.slice(0, 2).map((shot) => (
                              <button
                                key={shot.idx}
                                type="button"
                                onClick={() =>
                                  onOpenLightbox(
                                    issue.screenshots,
                                    shot.idx,
                                    `תסריט #${issue.testCaseId} - ${issue.subject}`
                                  )
                                }
                                className={`relative group/thumb ${sc.thumbBox} bg-slate-900 border border-slate-200 dark:border-slate-700 overflow-hidden flex items-center justify-center ${
                                  shot.info.isVideo ? 'cursor-pointer' : 'cursor-zoom-in'
                                } p-0.5 hover:border-blue-500 transition-colors shrink-0`}
                                title={
                                  shot.info.isVideo
                                    ? 'לחץ לניגון סרטון במסך מלא'
                                    : 'לחץ להגדלה במסך מלא + זום'
                                }
                                aria-label={
                                  shot.info.isVideo
                                    ? `נגן סרטון ${shot.idx + 1}`
                                    : `הגדל צילום מסך ${shot.idx + 1}`
                                }
                              >
                                <MediaThumbnail
                                  src={shot.raw}
                                  compact
                                  showBadge={false}
                                  className="w-full h-full"
                                />
                                {!shot.info.isVideo && (
                                  <span className="absolute inset-0 bg-slate-900/40 opacity-0 group-hover/thumb:opacity-100 flex items-center justify-center transition-opacity">
                                    <Maximize2 className={`${sc.smallIcon} text-white`} aria-hidden="true" />
                                  </span>
                                )}
                              </button>
                            ))}
                            {validShots.length > 2 && (
                              <button
                                type="button"
                                onClick={() =>
                                  onOpenLightbox(
                                    issue.screenshots,
                                    2,
                                    `תסריט #${issue.testCaseId} - ${issue.subject}`
                                  )
                                }
                                className={`px-2 py-1 rounded-md bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 ${sc.metaText} font-bold text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 cursor-pointer tabular-nums shrink-0`}
                              >
                                +{validShots.length - 2}
                              </button>
                            )}
                          </div>
                        ) : (
                          <span
                            className={`inline-flex items-center gap-1 ${sc.metaText} text-slate-400 dark:text-slate-500`}
                          >
                            <ImageIcon className={`${sc.smallIcon} shrink-0`} aria-hidden="true" />
                            <span>ללא</span>
                          </span>
                        )}
                      </td>
                    )}

                    {/* 4. דחיפות — Separate Column in Open/Wide Mode (Equalized height, width, font & radius with סטטוס) */}
                    {!isCompactWidth && (
                      <td className={`${sc.tdPad} align-middle whitespace-nowrap`}>
                        <span
                          className={`inline-flex items-center justify-center gap-1.5 ${sc.pillHeight} ${sc.controlWidth} px-2.5 ${sc.pillRadius} border ${sc.pillText} font-bold leading-none whitespace-nowrap ${sevStyle.bgBadge} ${sevStyle.textBadge} ${sevStyle.borderBadge}`}
                          title={`דחיפות: ${sev}`}
                        >
                          {sev === 'קריטית' ? (
                            <Flame
                              className={`${sc.smallIcon} text-rose-600 dark:text-rose-400 shrink-0`}
                              aria-hidden="true"
                            />
                          ) : (
                            <span
                              className={`${sc.dotSize} rounded-full shrink-0 ${sevStyle.dotColor}`}
                              aria-hidden="true"
                            />
                          )}
                          <span>{sev}</span>
                        </span>
                      </td>
                    )}

                    {/* 5. סטטוס (במצב פתוח) או סטטוס + דחיפות מאוחדת בגדלים זהים (במצב מצומצם) */}
                    <td className={`${sc.tdPad} align-middle whitespace-nowrap`}>
                      <div className="flex flex-col items-start gap-1.5">
                        <div className={`relative inline-flex items-center ${sc.controlWidth}`}>
                          <select
                            value={issue.status}
                            onChange={(e) => onStatusChange(issue.id, e.target.value as StdStatus)}
                            aria-label={`סטטוס לתסריט #${issue.testCaseId}`}
                            className={`appearance-none w-full ${sc.pillHeight} ${sc.selectPad} ${sc.pillRadius} border ${sc.pillText} font-bold leading-none transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${statusStyle.bgBadge} ${statusStyle.textBadge} ${statusStyle.borderBadge}`}
                          >
                            {STATUSES.map((st) => (
                              <option
                                key={st}
                                value={st}
                                className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-semibold"
                              >
                                {st}
                              </option>
                            ))}
                          </select>
                          <span
                            className={`${sc.dotSize} rounded-full absolute ${sc.dotPos} top-1/2 -translate-y-1/2 pointer-events-none ${statusStyle.dotColor}`}
                            aria-hidden="true"
                          />
                          <ChevronDown
                            className={`${sc.smallIcon} absolute ${sc.chevronPos} top-1/2 -translate-y-1/2 pointer-events-none opacity-65 ${statusStyle.textBadge}`}
                            aria-hidden="true"
                          />
                        </div>

                        {isCompactWidth && (
                          <span
                            className={`inline-flex items-center justify-center gap-1.5 ${sc.pillHeight} ${sc.controlWidth} px-2.5 ${sc.pillRadius} border ${sc.pillText} font-bold leading-none whitespace-nowrap ${sevStyle.bgBadge} ${sevStyle.textBadge} ${sevStyle.borderBadge}`}
                            title={`דחיפות: ${sev}`}
                          >
                            {sev === 'קריטית' ? (
                              <Flame
                                className={`${sc.smallIcon} text-rose-600 dark:text-rose-400 shrink-0`}
                                aria-hidden="true"
                              />
                            ) : (
                              <span
                                className={`${sc.dotSize} rounded-full shrink-0 ${sevStyle.dotColor}`}
                                aria-hidden="true"
                              />
                            )}
                            <span>{sev}</span>
                          </span>
                        )}
                      </div>
                    </td>

                    {/* 6. פלטפורמה — Separate Compact Column Immediately After סטטוס (Clean Icon + Tooltip) */}
                    <td className={`${sc.tdPad} align-middle whitespace-nowrap text-center`}>
                      <span
                        className={`inline-flex items-center justify-center ${sc.platformBox} bg-slate-100/90 dark:bg-slate-800/90 text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700`}
                        title={`פלטפורמה: ${issue.platform}`}
                        aria-label={`פלטפורמה: ${issue.platform}`}
                      >
                        <PlatformIcon platform={issue.platform} className={sc.platformIcon} />
                      </span>
                    </td>

                    {/* 7. הערות (גובה, פונט ופינות זהים לדחיפות ולסטטוס + מגירת הערות והיסטוריה) */}
                    <td className={`${sc.tdPad} align-middle`}>
                      <button
                        type="button"
                        onClick={() => {
                          const nextExpand = isExpanded ? null : issue.id;
                          setExpandedRowId(nextExpand);
                          setQuickComment('');
                          setCommentScreenshot(undefined);
                          if (nextExpand) {
                            markIssueCommentsRead(issue.id, issue.comments.length);
                          }
                        }}
                        className={`relative inline-flex items-center justify-center gap-1.5 ${sc.pillHeight} ${sc.commentsMinW} ${sc.commentsPad} ${sc.pillRadius} border ${sc.pillText} font-bold leading-none transition-colors cursor-pointer tabular-nums whitespace-nowrap ${
                          hasUnreadComments
                            ? 'bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-800 ring-2 ring-rose-500/20'
                            : issue.comments.length > 0
                            ? 'bg-blue-50/80 hover:bg-blue-100 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-500/30'
                            : 'bg-slate-50 hover:bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                        }`}
                        title="פתח הערות והיסטוריית תקלה"
                      >
                        <MessageSquare className={`${sc.smallIcon} shrink-0`} aria-hidden="true" />
                        <span>{issue.comments.length} הערות</span>
                        {hasUnreadComments && (
                          <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[9px] font-extrabold animate-pulse">
                            חדש
                          </span>
                        )}
                        {isExpanded ? (
                          <ChevronUp className={`${sc.smallIcon} shrink-0`} aria-hidden="true" />
                        ) : (
                          <ChevronDown className={`${sc.smallIcon} shrink-0`} aria-hidden="true" />
                        )}
                      </button>
                      {lastComment && !isExpanded && (
                        <div
                          className={`${sc.subMetaText} text-slate-500 dark:text-slate-400 mt-1 max-w-[160px] truncate rtl-safe font-medium`}
                        >
                          <span className="font-semibold text-slate-700 dark:text-slate-200">
                            {lastComment.author}:
                          </span>{' '}
                          {lastComment.text}
                        </div>
                      )}
                    </td>

                    {/* 8. עדכון אחרון — Separate Column in Open/Wide Mode */}
                    {!isCompactWidth && (
                      <td
                        className={`${sc.tdPad} align-middle whitespace-nowrap ${sc.metaText} text-slate-500 dark:text-slate-400 tabular-nums`}
                      >
                        <div className="font-mono text-slate-700 dark:text-slate-300">
                          {formatHebrewDateTime(issue.updatedAt)}
                        </div>
                        <div
                          className={`${sc.subMetaText} text-slate-400 dark:text-slate-500 rtl-safe truncate max-w-[130px]`}
                        >
                          {issue.createdBy}
                        </div>
                      </td>
                    )}

                    {/* 9. פעולות (ריווח שמאלי נוסף ו-shrink-0 על כל כפתור למניעת חיתוך הפח) */}
                    {hasActionsCol && (
                      <td className={`${sc.tdPad} !pl-4 align-middle whitespace-nowrap text-center`}>
                        <div className="inline-flex items-center justify-center gap-1 flex-nowrap">
                          {onDiscussInChat && (
                            <button
                              type="button"
                              onClick={() => onDiscussInChat(issue)}
                              className={`inline-flex items-center justify-center shrink-0 ${sc.actionBtn} text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-500/15 transition-colors cursor-pointer`}
                              title={`דון בתקלה בצ׳אט (מתייג #${issue.testCaseId})`}
                              aria-label={`דון בתקלה #${issue.testCaseId} בצ׳אט`}
                            >
                              <MessageCircle className={sc.actionIcon} aria-hidden="true" />
                            </button>
                          )}
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => onEditIssue(issue)}
                              className={`inline-flex items-center justify-center shrink-0 ${sc.actionBtn} text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer`}
                              title="ערוך תקלה"
                              aria-label={`ערוך תקלה #${issue.testCaseId}`}
                            >
                              <Edit3 className={sc.actionIcon} aria-hidden="true" />
                            </button>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => onDeleteIssue(issue.id)}
                              className={`inline-flex items-center justify-center shrink-0 ${sc.actionBtn} text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer`}
                              title="מחק תקלה (מנהל בלבד)"
                              aria-label={`מחק תקלה #${issue.testCaseId}`}
                            >
                              <Trash2 className={sc.actionIcon} aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>

                  {/* Expandable Comments + Screenshot + Audit History Drawer */}
                  {isExpanded && (
                    <tr className="bg-slate-50/90 dark:bg-slate-950/70">
                      <td colSpan={totalColumns} className="p-4 border-t border-slate-200 dark:border-slate-800">
                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                          {/* Right 8 cols: Full description + Comments + Add Comment with Screenshot */}
                          <div className="lg:col-span-8 space-y-3">
                            <div className="text-xs font-bold text-slate-700 dark:text-slate-300">
                              פירוט מלא ושרשור הערות לתסריט #{issue.testCaseId}:
                            </div>
                            <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap rtl-safe">
                              {issue.description}
                            </div>

                            {issue.comments.length > 0 && (
                              <div className="space-y-2">
                                {issue.comments.map((c) => (
                                  <div
                                    key={c.id}
                                    className="flex flex-col gap-1.5 p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs"
                                  >
                                    <div className="flex items-start justify-between gap-3">
                                      <div className="space-y-0.5 rtl-safe">
                                        <span className="font-bold text-indigo-700 dark:text-indigo-400 ml-2">
                                          {c.author}:
                                        </span>
                                        <span className="text-slate-700 dark:text-slate-300">{c.text}</span>
                                      </div>
                                      <span className="text-[11px] text-slate-400 font-mono shrink-0">
                                        {formatHebrewDateTime(c.createdAt)}
                                      </span>
                                    </div>
                                    {c.screenshot && sanitizeImageUrl(c.screenshot) && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          onOpenLightbox(
                                            [c.screenshot!],
                                            0,
                                            `מדיה מצורפת בהערה של ${c.author}`
                                          )
                                        }
                                        className="self-start mt-1 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-900 w-36 h-24 p-0.5 cursor-pointer group/thumb"
                                      >
                                        <MediaThumbnail
                                          src={c.screenshot}
                                          alt="מדיה בהערה"
                                          compact
                                          className="w-full h-full rounded"
                                        />
                                      </button>
                                    )}
                                  </div>
                                ))}
                              </div>
                            )}

                            {/* Attached Comment Screenshot Preview */}
                            {commentScreenshot && (
                              <div className="inline-flex items-center gap-2 p-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/70 border border-indigo-200 dark:border-indigo-800">
                                <img
                                  src={commentScreenshot}
                                  alt="תצוגה מקדימה"
                                  className="h-12 w-auto rounded object-contain bg-slate-900"
                                />
                                <span className="text-[11px] font-bold text-indigo-800 dark:text-indigo-300">
                                  צילום מסך מצורף להערה
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setCommentScreenshot(undefined)}
                                  className="p-1 rounded-lg text-slate-500 hover:text-red-600 cursor-pointer"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}

                            <form
                              onSubmit={(e) => handleQuickCommentSubmit(e, issue)}
                              className="flex items-center gap-2"
                            >
                              <input
                                ref={commentFileRef}
                                type="file"
                                accept="image/*"
                                onChange={handleCommentFileUpload}
                                className="hidden"
                              />
                              <button
                                type="button"
                                onClick={() => commentFileRef.current?.click()}
                                className="p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 transition cursor-pointer shrink-0"
                                title="צרף צילום מסך להערה (או הדבק ב-Ctrl+V בשדה הטקסט)"
                              >
                                <ImagePlus className="w-4 h-4" />
                              </button>
                              <input
                                type="text"
                                value={quickComment}
                                onChange={(e) => setQuickComment(e.target.value)}
                                onPaste={handleCommentPaste}
                                placeholder={`כתוב הערה כ-${currentUserName}...`}
                                className="flex-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-indigo-500 rtl-safe"
                              />
                              <button
                                type="submit"
                                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition cursor-pointer shrink-0"
                              >
                                <Send className="w-3.5 h-3.5 rotate-180" />
                                <span>שלח הערה</span>
                              </button>
                            </form>
                          </div>

                          {/* Left 4 cols: Audit Log Timeline (היסטוריית שינויים) */}
                          <div className="lg:col-span-4 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2">
                            <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800 dark:text-slate-200 border-b border-slate-100 dark:border-slate-800 pb-2">
                              <History className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                              <span>ציר זמן והיסטוריית תקלה</span>
                            </div>
                            <div className="space-y-2 max-h-44 overflow-y-auto text-[11px]">
                              <div className="flex items-start justify-between gap-2 text-slate-600 dark:text-slate-400">
                                <span>
                                  נוצר ע"י <strong className="text-slate-800 dark:text-slate-200">{issue.createdBy}</strong>
                                </span>
                                <span className="font-mono text-slate-400 dark:text-slate-500 shrink-0">
                                  {formatHebrewDateTime(issue.createdAt)}
                                </span>
                              </div>
                              {(issue.auditLog || []).map((entry) => (
                                <div
                                  key={entry.id}
                                  className="flex items-start justify-between gap-2 pt-1.5 border-t border-slate-100 dark:border-slate-800 text-slate-600 dark:text-slate-400"
                                >
                                  <span className="rtl-safe">
                                    <strong className="text-indigo-700 dark:text-indigo-400">{entry.actor}:</strong>{' '}
                                    {entry.action}
                                  </span>
                                  <span className="font-mono text-slate-400 dark:text-slate-500 shrink-0">
                                    {formatHebrewDateTime(entry.timestamp)}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile Bottom Quick Scroll Bar Indicator */}
      <div className="block lg:hidden bg-slate-50/90 dark:bg-[#0e1420] px-3 py-2 border-t border-slate-200/90 dark:border-slate-800 text-center">
        <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
          גרור את הטבלה ימינה או שמאלה עם האצבע, או השתמש בניווט המהיר למעלה למעבר בין עמודות
        </span>
      </div>

      {/* Full-Text Issue Detail Modal (Opens on clicking Subject / Description in Table) */}
      {viewingIssue && (() => {
        const vStatusStyle = STATUS_CONFIG[viewingIssue.status] || STATUS_CONFIG['פתוח'];
        const vSev = viewingIssue.severity || 'בינונית';
        const vSevStyle = SEVERITY_CONFIG[vSev] || SEVERITY_CONFIG['בינונית'];
        const validScreenshots = (viewingIssue.screenshots || [])
          .map((raw, origIdx) => ({ raw, info: getMediaInfo(raw), origIdx }))
          .filter(
            (
              item
            ): item is {
              raw: string;
              info: NonNullable<ReturnType<typeof getMediaInfo>>;
              origIdx: number;
            } => Boolean(item.info)
          );

        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 dark:bg-slate-950/80 backdrop-blur-xs modal-backdrop-safe overflow-hidden overscroll-none"
            dir="rtl"
            onClick={() => setViewingIssueId(null)}
          >
            <div
              className="bg-white dark:bg-slate-900 rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-2xl overflow-hidden my-auto modal-card-safe flex flex-col animate-in fade-in zoom-in-95 duration-150"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div className="flex items-start justify-between gap-2.5 sm:gap-3 px-3.5 sm:px-6 py-3 sm:py-4 bg-gradient-to-l from-slate-950 via-indigo-950 to-slate-900 text-white border-b border-slate-800 shrink-0">
                <div className="min-w-0 space-y-1.5 sm:space-y-2">
                  <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                    <span className="inline-flex items-center px-2 sm:px-2.5 py-0.5 rounded-lg bg-white/15 text-white font-mono font-extrabold text-[11px] sm:text-xs border border-white/15">
                      #{viewingIssue.testCaseId}
                    </span>
                    <span className="px-2 sm:px-2.5 py-0.5 rounded-lg bg-indigo-500/25 text-indigo-200 border border-indigo-400/30 font-bold text-[11px] sm:text-xs bidi-isolate">
                      {viewingIssue.system}
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white/10 text-slate-200 text-[11px] sm:text-xs font-semibold">
                      <PlatformIcon platform={viewingIssue.platform} className="w-3.5 h-3.5 text-indigo-300" />
                      <span className="bidi-isolate">{viewingIssue.platform}</span>
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 px-2 sm:px-2.5 py-0.5 rounded-full border text-[11px] font-extrabold ${vSevStyle.bgBadge} ${vSevStyle.textBadge} ${vSevStyle.borderBadge}`}
                    >
                      {vSev === 'קריטית' ? (
                        <Flame className="w-3 h-3 text-rose-600" />
                      ) : (
                        <span className={`w-1.5 h-1.5 rounded-full ${vSevStyle.dotColor}`} />
                      )}
                      <span>{vSev}</span>
                    </span>
                  </div>
                  <h3 className="text-sm sm:text-lg font-black leading-snug text-white rtl-safe break-words">
                    {viewingIssue.subject}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setViewingIssueId(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer shrink-0 transition"
                  aria-label="סגור"
                  title="סגור (Esc)"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Modal Body */}
              <div className="p-3.5 sm:p-6 space-y-3 sm:space-y-4 min-h-0 overflow-y-auto flex-1 modal-scroll-area">
                {/* Status + Metadata Strip */}
                <div className="flex flex-wrap items-center justify-between gap-2.5 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-600 dark:text-slate-300">סטטוס:</span>
                    <div className="relative inline-block">
                      <select
                        value={viewingIssue.status}
                        onChange={(e) =>
                          onStatusChange(viewingIssue.id, e.target.value as StdStatus)
                        }
                        className={`appearance-none pr-6 pl-3 py-1 rounded-full border text-xs font-bold transition cursor-pointer focus:outline-none ${vStatusStyle.bgBadge} ${vStatusStyle.textBadge} ${vStatusStyle.borderBadge}`}
                      >
                        {STATUSES.map((st) => (
                          <option
                            key={st}
                            value={st}
                            className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-semibold"
                          >
                            {st}
                          </option>
                        ))}
                      </select>
                      <span
                        className={`w-2 h-2 rounded-full absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none ${vStatusStyle.dotColor}`}
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-slate-300">
                    <span className="inline-flex items-center gap-1 font-semibold">
                      <User className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                      <span className="rtl-safe">{viewingIssue.createdBy}</span>
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono">
                      <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>{formatHebrewDateTime(viewingIssue.updatedAt)}</span>
                    </span>
                  </div>
                </div>

                {/* Full Description Card */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                      <FileText className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                      <span>מהות השגיאה והפירוט המלא</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyFullText(viewingIssue)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 text-slate-600 dark:text-slate-300 hover:text-indigo-700 dark:hover:text-indigo-300 border border-slate-200 dark:border-slate-700 text-[11px] font-bold cursor-pointer transition"
                    >
                      {copiedDetailText ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          <span className="text-emerald-700 dark:text-emerald-400">הועתק!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>העתק טקסט</span>
                        </>
                      )}
                    </button>
                  </div>

                  <div className="p-3 sm:p-4 rounded-2xl bg-slate-50/90 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 text-[13px] sm:text-sm text-slate-800 dark:text-slate-100 leading-relaxed whitespace-pre-wrap break-words rtl-safe select-text">
                    {viewingIssue.description || 'אין פירוט נוסף לתקלה זו.'}
                  </div>
                </div>

                {/* Screenshots & Video Preview Grid (if present) */}
                {validScreenshots.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-xs font-extrabold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                      <ImageIcon className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                      <span>
                        {validScreenshots.some((s) => s.info.isVideo)
                          ? `מדיה וצילומי מסך (${validScreenshots.length})`
                          : `צילומי מסך (${validScreenshots.length})`}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {validScreenshots.map((item, idx) => (
                        <button
                          key={item.origIdx}
                          type="button"
                          onClick={() =>
                            onOpenLightbox(
                              viewingIssue.screenshots,
                              item.origIdx,
                              `תסריט #${viewingIssue.testCaseId} - ${viewingIssue.subject}`
                            )
                          }
                          className={`relative group/vthumb w-28 h-20 rounded-xl bg-slate-900 border border-slate-200 dark:border-slate-700 overflow-hidden flex items-center justify-center ${
                            item.info.isVideo ? 'cursor-pointer' : 'cursor-zoom-in'
                          } p-1 hover:border-indigo-500 transition`}
                          title={
                            item.info.isVideo
                              ? 'לחץ לניגון סרטון במסך מלא'
                              : 'לחץ להגדלה במסך מלא'
                          }
                        >
                          <MediaThumbnail
                            src={item.raw}
                            alt={item.info.isVideo ? `סרטון ${idx + 1}` : `צילום מסך ${idx + 1}`}
                            compact
                            className="w-full h-full rounded-lg"
                          />
                          {!item.info.isVideo && (
                            <span className="absolute inset-0 bg-slate-900/40 opacity-0 group-hover/vthumb:opacity-100 flex items-center justify-center transition">
                              <Maximize2 className="w-4 h-4 text-white" />
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Modal Footer (Single crisp row across 320px–440px+ phones & desktop) */}
              <div className="flex items-center justify-between gap-2 px-3.5 sm:px-6 py-2.5 sm:py-3.5 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 shrink-0">
                <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                  <button
                    type="button"
                    onClick={() => {
                      const targetId = viewingIssue.id;
                      const commentCount = viewingIssue.comments.length;
                      setViewingIssueId(null);
                      setExpandedRowId(targetId);
                      markIssueCommentsRead(targetId, commentCount);
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-2 min-h-[38px] rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/80 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 text-xs font-extrabold cursor-pointer transition shrink-0 whitespace-nowrap"
                  >
                    <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                    <span className="sm:hidden">הערות ({viewingIssue.comments.length})</span>
                    <span className="hidden sm:inline">הערות והיסטוריה ({viewingIssue.comments.length})</span>
                  </button>
                  {onDiscussInChat && (
                    <button
                      type="button"
                      onClick={() => {
                        const target = viewingIssue;
                        setViewingIssueId(null);
                        onDiscussInChat(target);
                      }}
                      className="inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-2 min-h-[38px] rounded-xl border border-violet-200 dark:border-violet-800 bg-violet-50/80 dark:bg-violet-950/60 hover:bg-violet-100 dark:hover:bg-violet-900/60 text-violet-700 dark:text-violet-300 text-xs font-extrabold cursor-pointer transition shrink-0 whitespace-nowrap"
                      title={`פתח צ׳אט עם תיוג #${viewingIssue.testCaseId}`}
                    >
                      <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                      <span className="sm:hidden">צ׳אט</span>
                      <span className="hidden sm:inline">תייג בצ׳אט</span>
                    </button>
                  )}
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => {
                        const target = viewingIssue;
                        setViewingIssueId(null);
                        onEditIssue(target);
                      }}
                      className="inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-2 min-h-[38px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer transition shrink-0 whitespace-nowrap"
                    >
                      <Edit3 className="w-3.5 h-3.5 shrink-0" />
                      <span className="sm:hidden">ערוך</span>
                      <span className="hidden sm:inline">ערוך תקלה</span>
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setViewingIssueId(null)}
                  className="px-4 sm:px-5 py-2 min-h-[38px] rounded-xl bg-slate-900 dark:bg-indigo-600 hover:bg-slate-800 dark:hover:bg-indigo-500 text-white text-xs font-extrabold cursor-pointer transition shrink-0 whitespace-nowrap"
                >
                  סגור
                </button>
              </div>
            </div>
          </div>
        );
      })()}
      {/* Floating Bulk Actions Pill Bar (visible whenever 1+ rows are selected) */}
      {hasBulkActions && selectedIds.length > 0 && (
        <div
          className="fixed bottom-20 md:bottom-5 left-1/2 -translate-x-1/2 z-30 w-[min(94vw,680px)] px-3 sm:px-4 py-2.5 rounded-2xl sm:rounded-full bg-slate-900/95 dark:bg-slate-900/95 text-white border border-slate-700/80 shadow-[0_18px_42px_rgba(15,23,42,0.38)] backdrop-blur-xl flex flex-wrap items-center justify-between gap-2 animate-in fade-in"
          dir="rtl"
          role="region"
          aria-label="סרגל פעולות מרובות"
        >
          <div className="flex items-center gap-2 shrink-0">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-600 text-white text-xs font-extrabold tabular-nums">
              <CheckSquare className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>נבחרו {selectedIds.length} תקלות</span>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            {/* Bulk Status Change (all roles who can update status) */}
            {onBulkStatusChange && (
              <select
                value=""
                onChange={(e) => {
                  const val = e.target.value as StdStatus;
                  if (!val) return;
                  onBulkStatusChange(selectedIds, val);
                  setSelectedIds([]);
                }}
                aria-label="שנה סטטוס לכל התקלות הנבחרות"
                className="h-8 px-2.5 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-600/80 text-xs font-bold cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-400"
              >
                <option value="" disabled>
                  שינוי סטטוס…
                </option>
                {STATUSES.map((st) => (
                  <option key={st} value={st} className="bg-slate-900 text-white">
                    {st}
                  </option>
                ))}
              </select>
            )}

            {/* Bulk Urgency Change (QA & Admin only: canEdit) */}
            {canEdit && onBulkSeverityChange && (
              <select
                value=""
                onChange={(e) => {
                  const val = e.target.value as StdSeverity;
                  if (!val) return;
                  onBulkSeverityChange(selectedIds, val);
                  setSelectedIds([]);
                }}
                aria-label="שנה דחיפות לכל התקלות הנבחרות"
                className="h-8 px-2.5 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-600/80 text-xs font-bold cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-400"
              >
                <option value="" disabled>
                  שינוי דחיפות…
                </option>
                {SEVERITIES.map((sv) => (
                  <option key={sv} value={sv} className="bg-slate-900 text-white">
                    {sv}
                  </option>
                ))}
              </select>
            )}

            {/* Bulk Delete (Admin ONLY: canDelete + explicit confirmation modal) */}
            {canDelete && onBulkDeleteIssues && (
              <button
                type="button"
                onClick={() => setIsBulkDeleteConfirmOpen(true)}
                className="inline-flex items-center gap-1 h-8 px-3 rounded-full bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold transition-colors cursor-pointer shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>מחק ({selectedIds.length})</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="inline-flex items-center gap-1 h-8 px-2.5 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 text-xs font-bold transition-colors cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>בטל בחירה</span>
            </button>
          </div>
        </div>
      )}

      {/* Bulk Delete Confirmation Modal (Admin Only) */}
      {isBulkDeleteConfirmOpen && canDelete && onBulkDeleteIssues && selectedIds.length > 0 && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 dark:bg-slate-950/80 backdrop-blur-xs modal-backdrop-safe overflow-hidden overscroll-none"
          dir="rtl"
          role="dialog"
          aria-modal="true"
          aria-label="אישור מחיקת תקלות נבחרות"
          onClick={() => setIsBulkDeleteConfirmOpen(false)}
        >
          <div
            className="bg-white dark:bg-slate-900 rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-md overflow-hidden modal-card-safe flex flex-col animate-in fade-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 px-5 py-4 bg-rose-50 dark:bg-rose-950/50 border-b border-rose-200/80 dark:border-rose-900/70 shrink-0">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-xl bg-rose-100 dark:bg-rose-900/60 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="text-sm sm:text-base font-black text-rose-950 dark:text-rose-100">
                    אישור מחיקה מרובה
                  </h3>
                  <p className="text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                    פעולה זו בלתי הפיכה (מנהל בלבד)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsBulkDeleteConfirmOpen(false)}
                className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-100 dark:hover:bg-rose-900/50 cursor-pointer"
                aria-label="סגור"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="p-5 space-y-3 min-h-0 overflow-y-auto modal-scroll-area">
              <p className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 leading-relaxed">
                האם למחוק לצמיתות{' '}
                <span className="text-rose-600 dark:text-rose-400 font-black tabular-nums">
                  {selectedIds.length}
                </span>{' '}
                תקלות נבחרות?
              </p>

              <div className="rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 p-2.5 space-y-1.5 max-h-40 overflow-y-auto modal-scroll-area">
                {selectedIssuesList.slice(0, 6).map((iss) => (
                  <div
                    key={iss.id}
                    className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300"
                  >
                    <span className="font-mono font-extrabold text-blue-700 dark:text-sky-400 shrink-0 tabular-nums">
                      #{iss.testCaseId}
                    </span>
                    <span className="truncate rtl-safe">{iss.subject}</span>
                  </div>
                ))}
                {selectedIssuesList.length > 6 && (
                  <div className="text-[11px] font-bold text-slate-400 pt-1">
                    ועוד {selectedIssuesList.length - 6} תקלות נוספות…
                  </div>
                )}
              </div>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setIsBulkDeleteConfirmOpen(false)}
                className="px-4 py-2 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-bold cursor-pointer transition-colors"
              >
                ביטול
              </button>
              <button
                type="button"
                onClick={() => {
                  const idsToDelete = [...selectedIds];
                  setIsBulkDeleteConfirmOpen(false);
                  setSelectedIds([]);
                  onBulkDeleteIssues(idsToDelete);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold cursor-pointer transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>מחק {selectedIds.length} תקלות</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
