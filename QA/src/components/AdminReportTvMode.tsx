import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Play,
  Pause,
  Maximize,
  Minimize,
  Moon,
  Sun,
  X,
  ShieldCheck,
  ShieldAlert,
  Clock,
  CheckCircle2,
  Flame,
  AlertTriangle,
  Layers,
  Image as ImageIcon,
  Film,
  Sparkles,
  Tv
} from 'lucide-react';
import type { StdSeverity } from '../types/std';
import {
  ExecutiveReportData,
  ReportTimeRange,
  TV_AUTOPLAY_INTERVAL_MS,
  TV_CONTROLS_IDLE_HIDE_MS,
  TvSlide,
  buildTvSlideDeck,
  getTimeRangeLabel
} from '../utils/adminReportUtils';
import { PlatformIcon } from './IssueCard';
import { MediaThumbnail } from './MediaThumbnail';
import { useModalUx } from '../utils/modalViewportAndBack';

interface AdminReportTvModeProps {
  selectedScope: string;
  timeRange: ReportTimeRange;
  data: ExecutiveReportData;
  onExit: () => void;
  onOpenLightbox: (images: string[], index: number, title: string) => void;
}

const SEVERITY_BAR_META: Record<
  StdSeverity,
  { bar: string; badgeDark: string; badgeLight: string }
> = {
  קריטית: {
    bar: 'bg-gradient-to-l from-rose-500 to-red-600',
    badgeDark: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
    badgeLight: 'bg-rose-100 text-rose-800 border-rose-200'
  },
  גבוהה: {
    bar: 'bg-gradient-to-l from-orange-500 to-amber-500',
    badgeDark: 'bg-orange-500/20 text-orange-300 border-orange-500/40',
    badgeLight: 'bg-orange-100 text-orange-800 border-orange-200'
  },
  בינונית: {
    bar: 'bg-gradient-to-l from-amber-400 to-yellow-500',
    badgeDark: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
    badgeLight: 'bg-amber-100 text-amber-800 border-amber-200'
  },
  נמוכה: {
    bar: 'bg-gradient-to-l from-emerald-400 to-teal-500',
    badgeDark: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
    badgeLight: 'bg-emerald-100 text-emerald-800 border-emerald-200'
  }
};

export const AdminReportTvMode: React.FC<AdminReportTvModeProps> = ({
  selectedScope,
  timeRange,
  data,
  onExit,
  onOpenLightbox
}) => {
  const slides: TvSlide[] = useMemo(
    () =>
      buildTvSlideDeck({
        selectedScope,
        perSystemStats: data.perSystemStats,
        hasMedia: data.mediaSamples.length > 0
      }),
    [selectedScope, data.perSystemStats, data.mediaSamples.length]
  );

  const [slideIndex, setSlideIndex] = useState(0);
  const [isAutoPlay, setIsAutoPlay] = useState(false);
  const [autoPlayCycleKey, setAutoPlayCycleKey] = useState(0);
  const [tvTheme, setTvTheme] = useState<'dark' | 'light'>('dark');
  const [isFullscreen, setIsFullscreen] = useState<boolean>(() =>
    typeof document !== 'undefined' ? Boolean(document.fullscreenElement) : false
  );
  const [controlsVisible, setControlsVisible] = useState(true);
  const [liveClock, setLiveClock] = useState(() =>
    new Intl.DateTimeFormat('he-IL', { hour: '2-digit', minute: '2-digit' }).format(new Date())
  );

  const idleTimerRef = useRef<number | null>(null);
  const hoveringControlsRef = useRef(false);
  const manualFullscreenToggleRef = useRef(false);
  const enteredFullscreenRef = useRef(false);
  const isExitingRef = useRef(false);

  const safeSlideIndex = slides.length > 0 ? Math.min(slideIndex, slides.length - 1) : 0;
  const currentSlide = slides[safeSlideIndex] || slides[0];

  const safeExitPresentation = useCallback(() => {
    if (isExitingRef.current) return;
    isExitingRef.current = true;
    if (typeof document !== 'undefined' && document.fullscreenElement) {
      manualFullscreenToggleRef.current = true;
      document.exitFullscreen?.().catch(() => {});
    }
    onExit();
  }, [onExit]);

  useModalUx(true, safeExitPresentation);

  // Attempt true browser Fullscreen on documentElement (so z-[80] Lightbox stays visible above!)
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const rootEl = document.documentElement;
    if (!document.fullscreenElement && typeof rootEl.requestFullscreen === 'function') {
      rootEl
        .requestFullscreen()
        .then(() => {
          enteredFullscreenRef.current = true;
          setIsFullscreen(true);
        })
        .catch(() => {
          // Graceful fallback if browser blocks fullscreen without direct gesture / iframe policy
          setIsFullscreen(false);
        });
    }

    const handleFsChange = () => {
      const active = Boolean(document.fullscreenElement);
      setIsFullscreen(active);
      if (active) {
        enteredFullscreenRef.current = true;
        manualFullscreenToggleRef.current = false;
        return;
      }
      // Browser Escape exited fullscreen -> exit presentation cleanly unless user toggled F manually
      if (enteredFullscreenRef.current && !manualFullscreenToggleRef.current && !isExitingRef.current) {
        isExitingRef.current = true;
        onExit();
      }
      manualFullscreenToggleRef.current = false;
    };

    document.addEventListener('fullscreenchange', handleFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFsChange);
      if (document.fullscreenElement) {
        manualFullscreenToggleRef.current = true;
        document.exitFullscreen?.().catch(() => {});
      }
    };
  }, [onExit]);

  // Live clock update (every 20s)
  useEffect(() => {
    const timer = window.setInterval(() => {
      setLiveClock(
        new Intl.DateTimeFormat('he-IL', { hour: '2-digit', minute: '2-digit' }).format(new Date())
      );
    }, 20_000);
    return () => window.clearInterval(timer);
  }, []);

  // Auto-hide bottom controls after ~3s without mouse movement
  const revealControlsTemporarily = useCallback(() => {
    setControlsVisible(true);
    if (idleTimerRef.current !== null) {
      window.clearTimeout(idleTimerRef.current);
    }
    idleTimerRef.current = window.setTimeout(() => {
      if (!hoveringControlsRef.current) {
        setControlsVisible(false);
      }
    }, TV_CONTROLS_IDLE_HIDE_MS);
  }, []);

  useEffect(() => {
    revealControlsTemporarily();
    return () => {
      if (idleTimerRef.current !== null) {
        window.clearTimeout(idleTimerRef.current);
      }
    };
  }, [revealControlsTemporarily]);

  const goNextSlide = useCallback(() => {
    if (slides.length <= 1) return;
    setSlideIndex((prev) => (prev + 1) % slides.length);
    setAutoPlayCycleKey((k) => k + 1);
  }, [slides.length]);

  const goPrevSlide = useCallback(() => {
    if (slides.length <= 1) return;
    setSlideIndex((prev) => (prev - 1 + slides.length) % slides.length);
    setAutoPlayCycleKey((k) => k + 1);
  }, [slides.length]);

  const toggleFullscreen = useCallback(() => {
    if (typeof document === 'undefined') return;
    manualFullscreenToggleRef.current = true;
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {
        manualFullscreenToggleRef.current = false;
      });
    } else if (typeof document.documentElement.requestFullscreen === 'function') {
      document.documentElement
        .requestFullscreen()
        .then(() => {
          enteredFullscreenRef.current = true;
          manualFullscreenToggleRef.current = false;
        })
        .catch(() => {
          manualFullscreenToggleRef.current = false;
        });
    }
  }, []);

  // Auto-Play every 12s (paused automatically while Lightbox is open)
  useEffect(() => {
    if (!isAutoPlay || slides.length <= 1) return;
    const interval = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.querySelector('[data-tzv-lightbox="open"]')) {
        return;
      }
      setSlideIndex((prev) => (prev + 1) % slides.length);
      setAutoPlayCycleKey((k) => k + 1);
    }, TV_AUTOPLAY_INTERVAL_MS);
    return () => window.clearInterval(interval);
  }, [isAutoPlay, slides.length]);

  // Keyboard shortcuts (RTL ArrowLeft/ArrowRight, Space Auto-Play, F Fullscreen, Escape Exit)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Do not hijack keys while Lightbox is open above TV Presentation Mode
      if (typeof document !== 'undefined' && document.querySelector('[data-tzv-lightbox="open"]')) {
        return;
      }

      if (e.key === 'Escape') {
        e.preventDefault();
        safeExitPresentation();
        return;
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        revealControlsTemporarily();
        goNextSlide();
        return;
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        revealControlsTemporarily();
        goPrevSlide();
        return;
      }
      if (e.code === 'Space' || e.key === ' ') {
        e.preventDefault();
        revealControlsTemporarily();
        setIsAutoPlay((prev) => !prev);
        setAutoPlayCycleKey((k) => k + 1);
        return;
      }
      if (e.code === 'KeyF' || e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        revealControlsTemporarily();
        toggleFullscreen();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [goNextSlide, goPrevSlide, revealControlsTemporarily, safeExitPresentation, toggleFullscreen]);

  const isDark = tvTheme === 'dark';

  // Large SVG Donut calculation for Slide 1
  const bigDonutSegments = useMemo(() => {
    const radius = 92;
    const circumference = 2 * Math.PI * radius;
    const total = data.stats.total || 1;
    const raw = [
      { label: 'נבדק תקין', count: data.stats.passed, color: '#10b981' },
      { label: 'ניתן לבדוק שוב', count: data.stats.readyToRetest, color: '#38bdf8' },
      { label: 'בטיפול', count: data.stats.inProgress, color: '#f59e0b' },
      { label: 'פתוח', count: data.stats.open, color: '#f43f5e' },
      { label: 'חסום לבדיקה', count: data.stats.blocked, color: '#8b5cf6' }
    ];
    let acc = 0;
    return raw.map((seg) => {
      const frac = data.stats.total > 0 ? seg.count / total : 0;
      const strokeDasharray = `${frac * circumference} ${circumference}`;
      const strokeDashoffset = -acc * circumference;
      acc += frac;
      return { ...seg, radius, strokeDasharray, strokeDashoffset };
    });
  }, [data.stats]);

  const readinessStyles = useMemo(() => {
    if (data.readiness.status === 'ready') {
      return {
        icon: <ShieldCheck className="w-9 h-9 lg:w-11 lg:h-11 shrink-0" />,
        box: isDark
          ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-200 shadow-[0_0_40px_rgba(16,185,129,0.2)]'
          : 'bg-emerald-50 border-emerald-300 text-emerald-900 shadow-lg shadow-emerald-500/10',
        pill: isDark ? 'bg-emerald-500 text-slate-950' : 'bg-emerald-600 text-white'
      };
    }
    if (data.readiness.status === 'blocked') {
      return {
        icon: <ShieldAlert className="w-9 h-9 lg:w-11 lg:h-11 shrink-0" />,
        box: isDark
          ? 'bg-rose-500/15 border-rose-400/55 text-rose-200 shadow-[0_0_40px_rgba(244,63,94,0.22)]'
          : 'bg-rose-50 border-rose-300 text-rose-900 shadow-lg shadow-rose-500/10',
        pill: isDark ? 'bg-rose-500 text-white' : 'bg-rose-600 text-white'
      };
    }
    return {
      icon: <Clock className="w-9 h-9 lg:w-11 lg:h-11 shrink-0" />,
      box: isDark
        ? 'bg-amber-500/15 border-amber-400/50 text-amber-200 shadow-[0_0_36px_rgba(245,158,11,0.18)]'
        : 'bg-amber-50 border-amber-300 text-amber-900 shadow-lg shadow-amber-500/10',
      pill: isDark ? 'bg-amber-400 text-slate-950' : 'bg-amber-500 text-white'
    };
  }, [data.readiness.status, isDark]);

  const surfaceCard = isDark
    ? 'bg-slate-900/75 border-slate-800/90 backdrop-blur-md'
    : 'bg-white border-slate-200 shadow-sm';

  const mutedText = isDark ? 'text-slate-400' : 'text-slate-500';
  const strongText = isDark ? 'text-white' : 'text-slate-900';

  const scopeLabel =
    selectedScope === 'ALL' ? 'כלל המערכות הפעילות' : `מערכת ${selectedScope}`;

  return (
    <div
      dir="rtl"
      onMouseMove={revealControlsTemporarily}
      onTouchStart={revealControlsTemporarily}
      className={`fixed inset-0 z-[70] w-screen h-screen overflow-hidden overscroll-none flex flex-col select-none transition-colors duration-300 ${
        isDark
          ? 'bg-[#050a14] text-white'
          : 'bg-[#f4f7fc] bg-gradient-to-br from-[#f8fafc] via-[#f1f6fd] to-[#eef2ff] text-slate-900'
      }`}
      style={
        isDark
          ? {
              backgroundColor: '#050a14',
              backgroundImage:
                'radial-gradient(ellipse 80% 55% at 85% 0%, rgba(37, 99, 235, 0.22), transparent 65%), radial-gradient(ellipse 70% 50% at 10% 100%, rgba(14, 165, 233, 0.14), transparent 60%)'
            }
          : {
              backgroundColor: '#f4f7fc'
            }
      }
      role="dialog"
      aria-modal="true"
      aria-label="מצב מצגת לטלוויזיה - דוח התקדמות"
    >
      {/* Top Broadcast Header Bar (Compact, zero-scroll safe) */}
      <header
        className={`flex items-center justify-between gap-4 px-6 lg:px-12 py-3.5 border-b shrink-0 ${
          isDark
            ? 'bg-slate-950/70 border-slate-800/80 backdrop-blur-md'
            : 'bg-white border-slate-200'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-md shrink-0">
            <Tv className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className={`text-base lg:text-lg font-black tracking-tight ${strongText}`}>
                צב מן • דוח התקדמות
              </span>
              <span
                className={`hidden sm:inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-extrabold border ${
                  isDark
                    ? 'bg-blue-500/15 text-sky-300 border-blue-400/30'
                    : 'bg-blue-50 text-blue-700 border-blue-200'
                }`}
              >
                <span className="bidi-isolate">{scopeLabel}</span>
                <span>•</span>
                <span>{getTimeRangeLabel(timeRange)}</span>
              </span>
            </div>
          </div>
        </div>

        {/* Center Slide Title */}
        <div className="hidden md:flex items-center gap-2.5">
          <span
            className={`px-3 py-1 rounded-full text-xs font-extrabold border ${
              isDark
                ? 'bg-slate-900 border-slate-700 text-slate-200'
                : 'bg-slate-100 border-slate-200 text-slate-700'
            }`}
          >
            {currentSlide?.title}
          </span>
          <span className={`text-xs font-mono font-bold tabular-nums ${mutedText}`}>
            {safeSlideIndex + 1} / {slides.length}
          </span>
        </div>

        {/* LIVE Indicator + Clock */}
        <div className="flex items-center gap-3 shrink-0">
          <div
            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full border text-xs font-extrabold ${
              isDark
                ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
                : 'bg-emerald-50 border-emerald-200 text-emerald-800'
            }`}
          >
            <span className="relative flex h-2.5 w-2.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500" />
            </span>
            <span className="tracking-wider">LIVE</span>
            <span className="opacity-50">|</span>
            <span className="font-mono tabular-nums">{liveClock}</span>
          </div>
        </div>
      </header>

      {/* Main 16:9 Presentation Stage (Zero Scroll!) */}
      <main className="flex-1 min-h-0 w-full max-w-[1680px] mx-auto px-6 lg:px-14 py-4 lg:py-6 flex flex-col justify-center overflow-hidden">
        {/* ==================== SLIDE 1: EXECUTIVE OVERVIEW ==================== */}
        {currentSlide?.kind === 'overview' && (
          <div className="flex flex-col justify-between gap-5 lg:gap-7 h-full max-h-[820px] min-h-0">
            {/* Hero Title + Massive Release Readiness Banner */}
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 shrink-0">
              <div className="space-y-1.5 min-w-0">
                <div className="inline-flex items-center gap-2 text-xs lg:text-sm font-extrabold text-sky-500">
                  <Sparkles className="w-4 h-4" />
                  <span>צוות בדיקות QA מדור נחשון</span>
                  <span>•</span>
                  <span className="font-mono" dir="ltr">
                    {data.dateRangeLabel}
                  </span>
                </div>
                <h1 className={`text-3xl sm:text-4xl lg:text-5xl xl:text-6xl font-black tracking-tight leading-tight ${strongText}`}>
                  {selectedScope === 'ALL' ? 'סקירת איכות כלל המערכות' : `סטטוס איכות — ${selectedScope}`}
                </h1>
              </div>

              {/* Huge Release Readiness Badge */}
              <div
                className={`flex items-center gap-4 px-6 py-4 rounded-3xl border-2 shrink-0 ${readinessStyles.box}`}
              >
                {readinessStyles.icon}
                <div>
                  <div className="text-xs font-extrabold uppercase tracking-wider opacity-80">
                    מוכנות לשחרור
                  </div>
                  <div className="text-2xl lg:text-3xl xl:text-4xl font-black leading-tight">
                    {data.readiness.label}
                  </div>
                  <div className="text-xs lg:text-sm font-bold opacity-90 mt-0.5">
                    {data.readiness.reason}
                  </div>
                </div>
              </div>
            </div>

            {/* Middle Split: Giant Donut + 4 Massive KPI Cards */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-7 flex-1 min-h-0 items-center">
              {/* Giant Donut Card */}
              <div
                className={`lg:col-span-5 rounded-3xl border p-5 lg:p-7 flex flex-col items-center justify-center gap-4 h-full min-h-0 ${surfaceCard}`}
              >
                <div className="relative w-52 h-52 lg:w-64 lg:h-64 xl:w-72 xl:h-72 flex items-center justify-center shrink-0">
                  <svg className="w-full h-full -rotate-90" viewBox="0 0 220 220">
                    <circle
                      cx="110"
                      cy="110"
                      r="92"
                      fill="transparent"
                      className={isDark ? 'stroke-slate-800' : 'stroke-slate-200'}
                      strokeWidth="24"
                    />
                    {bigDonutSegments.map((seg, i) =>
                      seg.count > 0 ? (
                        <circle
                          key={i}
                          cx="110"
                          cy="110"
                          r={seg.radius}
                          fill="transparent"
                          stroke={seg.color}
                          strokeWidth="24"
                          strokeDasharray={seg.strokeDasharray}
                          strokeDashoffset={seg.strokeDashoffset}
                          strokeLinecap="butt"
                        />
                      ) : null
                    )}
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span className="text-5xl lg:text-6xl xl:text-7xl font-black font-mono tabular-nums text-emerald-500 leading-none">
                      {data.stats.passedPct}%
                    </span>
                    <span className={`text-sm lg:text-base font-extrabold mt-1.5 ${mutedText}`}>
                      נבדק תקין
                    </span>
                  </div>
                </div>

                {/* Compact Legend */}
                <div className="grid grid-cols-2 gap-x-5 gap-y-2 w-full max-w-sm text-xs lg:text-sm font-bold">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2">
                      <span className="w-3 h-3 rounded-full bg-emerald-500" />
                      <span>תקין</span>
                    </span>
                    <span className="font-mono tabular-nums">{data.stats.passed}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2">
                      <span className="w-3 h-3 rounded-full bg-sky-400" />
                      <span>לבדיקה חוזרת</span>
                    </span>
                    <span className="font-mono tabular-nums">{data.stats.readyToRetest}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2">
                      <span className="w-3 h-3 rounded-full bg-amber-500" />
                      <span>בטיפול</span>
                    </span>
                    <span className="font-mono tabular-nums">{data.stats.inProgress}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2">
                      <span className="w-3 h-3 rounded-full bg-rose-500" />
                      <span>פתוח</span>
                    </span>
                    <span className="font-mono tabular-nums">{data.stats.open}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2">
                      <span className="w-3 h-3 rounded-full bg-violet-500" />
                      <span>חסום לבדיקה</span>
                    </span>
                    <span className="font-mono tabular-nums">{data.stats.blocked}</span>
                  </div>
                </div>
              </div>

              {/* 4 Massive KPI Cards */}
              <div className="lg:col-span-7 grid grid-cols-2 gap-4 lg:gap-6 h-full min-h-0">
                <div
                  className={`rounded-3xl border p-5 lg:p-7 flex flex-col justify-between ${surfaceCard}`}
                >
                  <div className="flex items-center justify-between">
                    <span className={`text-base lg:text-lg font-extrabold ${mutedText}`}>
                      סה״כ תסריטים ובדיקות
                    </span>
                    <Layers className="w-6 h-6 lg:w-7 lg:h-7 text-blue-500" />
                  </div>
                  <div className={`text-5xl lg:text-6xl xl:text-7xl font-black font-mono tabular-nums ${strongText}`}>
                    {data.stats.total}
                  </div>
                  <div className={`text-xs lg:text-sm font-bold ${mutedText}`}>
                    {selectedScope === 'ALL'
                      ? `ב-${data.perSystemStats.length} מערכות פעילות`
                      : `במערכת ${selectedScope}`}
                  </div>
                </div>

                <div
                  className={`rounded-3xl border p-5 lg:p-7 flex flex-col justify-between ${
                    isDark
                      ? 'bg-emerald-950/35 border-emerald-500/35'
                      : 'bg-emerald-50 border-emerald-200'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-base lg:text-lg font-extrabold text-emerald-500">
                      נבדק תקין
                    </span>
                    <CheckCircle2 className="w-6 h-6 lg:w-7 lg:h-7 text-emerald-500" />
                  </div>
                  <div className="text-5xl lg:text-6xl xl:text-7xl font-black font-mono tabular-nums text-emerald-500">
                    {data.stats.passed}
                  </div>
                  <div className={`text-xs lg:text-sm font-bold ${mutedText}`}>
                    {data.stats.passedPct}% מכלל הבדיקות בטווח
                  </div>
                </div>

                <div
                  className={`rounded-3xl border p-5 lg:p-7 flex flex-col justify-between ${
                    isDark
                      ? 'bg-amber-950/30 border-amber-500/35'
                      : 'bg-amber-50 border-amber-200'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-base lg:text-lg font-extrabold text-amber-500">
                      בטיפול / לבדיקה חוזרת
                    </span>
                    <Clock className="w-6 h-6 lg:w-7 lg:h-7 text-amber-500" />
                  </div>
                  <div className="text-5xl lg:text-6xl xl:text-7xl font-black font-mono tabular-nums text-amber-500">
                    {data.stats.handlingOrRetest}
                  </div>
                  <div className={`text-xs lg:text-sm font-bold ${mutedText}`}>
                    {data.stats.inProgress} בטיפול • {data.stats.readyToRetest} מוכנות לבדיקה חוזרת
                  </div>
                </div>

                <div
                  className={`rounded-3xl border p-5 lg:p-7 flex flex-col justify-between ${
                    data.readiness.openCriticalCount > 0
                      ? isDark
                        ? 'bg-rose-950/45 border-rose-500/50'
                        : 'bg-rose-50 border-rose-300'
                      : surfaceCard
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-base lg:text-lg font-extrabold text-rose-500">
                      תקלות פתוחות
                    </span>
                    <Flame className="w-6 h-6 lg:w-7 lg:h-7 text-rose-500" />
                  </div>
                  <div className="text-5xl lg:text-6xl xl:text-7xl font-black font-mono tabular-nums text-rose-500">
                    {data.stats.open}
                  </div>
                  <div className="text-xs lg:text-sm font-extrabold">
                    {data.readiness.openCriticalCount > 0 ? (
                      <span className="text-rose-500">
                        🔥 {data.readiness.openCriticalCount} קריטיות פתוחות
                      </span>
                    ) : (
                      <span className="text-emerald-500">✓ 0 תקלות קריטיות פתוחות</span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ==================== SLIDE 2: ALL SYSTEMS COMPARISON (AUTO-PAGINATED, MAX 6/SLIDE) ==================== */}
        {currentSlide?.kind === 'systems' && (
          <div className="flex flex-col gap-5 h-full max-h-[820px] min-h-0">
            <div className="flex items-end justify-between gap-4 shrink-0">
              <div>
                <div className="text-xs lg:text-sm font-extrabold text-sky-500 mb-1">
                  השוואת מערכות • {getTimeRangeLabel(timeRange)}
                </div>
                <h2 className={`text-3xl lg:text-4xl xl:text-5xl font-black tracking-tight ${strongText}`}>
                  התקדמות בדיקות לפי מערכת
                </h2>
              </div>
              {currentSlide.totalPages > 1 && (
                <span
                  className={`px-4 py-1.5 rounded-full text-sm lg:text-base font-extrabold border ${
                    isDark
                      ? 'bg-slate-900 border-slate-700 text-sky-300'
                      : 'bg-white border-slate-200 text-indigo-700'
                  }`}
                >
                  קבוצה {currentSlide.pageIndex + 1} מתוך {currentSlide.totalPages}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 lg:gap-6 flex-1 min-h-0 content-center">
              {currentSlide.systems.map((sys) => (
                <div
                  key={sys.system}
                  className={`rounded-3xl border p-5 lg:p-6 flex flex-col justify-between gap-4 ${surfaceCard}`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className={`text-xl lg:text-2xl xl:text-3xl font-black truncate bidi-isolate ${strongText}`}>
                        {sys.system}
                      </h3>
                      <div className={`text-xs lg:text-sm font-bold mt-0.5 ${mutedText}`}>
                        סה״כ {sys.total} בדיקות • {sys.passed} תקינות • {sys.open} פתוחות
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      {sys.openCriticalCount > 0 ? (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-500/20 border border-rose-500/50 text-rose-500 text-xs lg:text-sm font-black">
                          <Flame className="w-4 h-4" />
                          <span>{sys.openCriticalCount} קריטיות</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-500 text-xs lg:text-sm font-extrabold">
                          <CheckCircle2 className="w-4 h-4" />
                          <span>0 קריטיות</span>
                        </span>
                      )}

                      <span className="text-3xl lg:text-4xl font-black font-mono tabular-nums text-emerald-500 min-w-[78px] text-left">
                        {sys.passedPct}%
                      </span>
                    </div>
                  </div>

                  {/* Thick Multi-Segment Progress Bar */}
                  <div
                    className={`w-full h-5 rounded-full overflow-hidden flex ${
                      isDark ? 'bg-slate-800' : 'bg-slate-200'
                    }`}
                  >
                    {sys.passed > 0 && (
                      <div style={{ width: `${sys.passedPct}%` }} className="bg-emerald-500 h-full" />
                    )}
                    {sys.readyToRetest > 0 && (
                      <div style={{ width: `${sys.readyToRetestPct}%` }} className="bg-sky-400 h-full" />
                    )}
                    {sys.inProgress > 0 && (
                      <div style={{ width: `${sys.inProgressPct}%` }} className="bg-amber-500 h-full" />
                    )}
                    {sys.open > 0 && (
                      <div style={{ width: `${sys.openPct}%` }} className="bg-rose-500 h-full" />
                    )}
                    {sys.blocked > 0 && (
                      <div style={{ width: `${sys.blockedPct}%` }} className="bg-violet-500 h-full" />
                    )}
                  </div>

                  <div className={`flex items-center justify-between text-xs lg:text-sm font-bold ${mutedText}`}>
                    <span className="text-emerald-500">תקין: {sys.passed}</span>
                    <span className="text-sky-400">לבדיקה חוזרת: {sys.readyToRetest}</span>
                    <span className="text-amber-500">בטיפול: {sys.inProgress}</span>
                    <span className="text-rose-500">פתוח: {sys.open}</span>
                    {sys.blocked > 0 && <span className="text-violet-400">חסום: {sys.blocked}</span>}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ==================== SLIDE 3: FOCUS AREA (OPEN CRITICAL/HIGH + SEVERITY & PLATFORMS) ==================== */}
        {currentSlide?.kind === 'focus' && (
          <div className="flex flex-col gap-5 h-full max-h-[820px] min-h-0">
            <div className="flex items-end justify-between gap-4 shrink-0">
              <div>
                <div className="text-xs lg:text-sm font-extrabold text-rose-500 mb-1">
                  מוקד תשומת לב ניהולי • {scopeLabel}
                </div>
                <h2 className={`text-3xl lg:text-4xl xl:text-5xl font-black tracking-tight ${strongText}`}>
                  תקלות קריטיות / גבוהות פתוחות ופילוח סיכונים
                </h2>
              </div>
              <span
                className={`px-4 py-1.5 rounded-full text-sm lg:text-base font-black border ${
                  data.openHighPriorityIssues.length > 0
                    ? 'bg-rose-500/15 border-rose-500/40 text-rose-500'
                    : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-500'
                }`}
              >
                {data.openHighPriorityIssues.length} פתוחות בדחיפות גבוהה/קריטית
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-7 flex-1 min-h-0">
              {/* Right 7 cols: Top Open Critical & High Issues */}
              <div className={`lg:col-span-7 rounded-3xl border p-5 lg:p-6 flex flex-col min-h-0 ${surfaceCard}`}>
                <div className="flex items-center justify-between mb-4 shrink-0">
                  <h3 className={`text-lg lg:text-xl font-black flex items-center gap-2 ${strongText}`}>
                    <AlertTriangle className="w-5 h-5 text-rose-500" />
                    <span>תקלות הדורשות טיפול מיידי</span>
                  </h3>
                  {data.openHighPriorityIssues.length > 5 && (
                    <span className={`text-xs lg:text-sm font-bold ${mutedText}`}>
                      מציג 5 מתוך {data.openHighPriorityIssues.length}
                    </span>
                  )}
                </div>

                {data.openHighPriorityIssues.length === 0 ? (
                  <div className="flex-1 flex flex-col items-center justify-center text-center gap-3">
                    <div className="w-20 h-20 rounded-3xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-500 flex items-center justify-center">
                      <ShieldCheck className="w-11 h-11" />
                    </div>
                    <div className={`text-2xl lg:text-3xl font-black ${strongText}`}>
                      אין תקלות קריטיות או גבוהות פתוחות!
                    </div>
                    <p className={`text-sm lg:text-base font-semibold ${mutedText}`}>
                      כלל התקלות בעדיפות גבוהה נבדקו ונמצאו תקינות בטווח זה.
                    </p>
                  </div>
                ) : (
                  <div className="flex flex-col gap-3 flex-1 min-h-0 justify-center">
                    {data.openHighPriorityIssues.slice(0, 5).map((iss) => {
                      const sev = iss.severity || 'בינונית';
                      const isCrit = sev === 'קריטית';
                      const hasShots = Array.isArray(iss.screenshots) && iss.screenshots.length > 0;
                      return (
                        <div
                          key={iss.id}
                          className={`flex items-center justify-between gap-3 p-3.5 lg:p-4 rounded-2xl border ${
                            isCrit
                              ? isDark
                                ? 'bg-rose-950/35 border-rose-500/40'
                                : 'bg-rose-50 border-rose-200'
                              : isDark
                              ? 'bg-slate-800/70 border-slate-700/80'
                              : 'bg-slate-50 border-slate-200'
                          }`}
                        >
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="px-2 py-0.5 rounded-lg bg-slate-950 text-sky-300 font-mono font-extrabold text-xs">
                                #{iss.testCaseId}
                              </span>
                              <span
                                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-black border ${
                                  isDark
                                    ? SEVERITY_BAR_META[sev].badgeDark
                                    : SEVERITY_BAR_META[sev].badgeLight
                                }`}
                              >
                                {isCrit && <Flame className="w-3 h-3" />}
                                <span>{sev}</span>
                              </span>
                              {selectedScope === 'ALL' && (
                                <span
                                  className={`px-2 py-0.5 rounded-md text-xs font-bold bidi-isolate ${
                                    isDark
                                      ? 'bg-indigo-500/20 text-indigo-300'
                                      : 'bg-indigo-100 text-indigo-800'
                                  }`}
                                >
                                  {iss.system}
                                </span>
                              )}
                              <span className={`text-xs font-bold ${mutedText}`}>
                                • {iss.status} • {iss.platform}
                              </span>
                            </div>
                            <div className={`text-base lg:text-lg font-extrabold truncate rtl-safe ${strongText}`}>
                              {iss.subject}
                            </div>
                          </div>

                          {hasShots && (
                            <button
                              type="button"
                              onClick={() =>
                                onOpenLightbox(
                                  iss.screenshots,
                                  0,
                                  `תסריט #${iss.testCaseId} - ${iss.subject}`
                                )
                              }
                              className="w-16 h-12 rounded-xl overflow-hidden border border-white/20 bg-slate-950 shrink-0 cursor-pointer hover:scale-105 transition"
                              title="פתח תצוגת מדיה במסך מלא"
                            >
                              <MediaThumbnail
                                src={iss.screenshots[0]}
                                compact
                                showBadge={false}
                                className="w-full h-full"
                              />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Left 5 cols: Severity Breakdown + Platform Distribution */}
              <div className="lg:col-span-5 flex flex-col gap-5 min-h-0">
                {/* Severity Breakdown Card */}
                <div className={`rounded-3xl border p-5 lg:p-6 flex-1 flex flex-col justify-between ${surfaceCard}`}>
                  <h3 className={`text-lg lg:text-xl font-black mb-3 ${strongText}`}>
                    התפלגות לפי דחיפות
                  </h3>
                  <div className="space-y-3.5 my-auto">
                    {data.severityStats.map((s) => (
                      <div key={s.severity} className="space-y-1.5">
                        <div className="flex items-center justify-between text-sm lg:text-base font-extrabold">
                          <span className="flex items-center gap-2">
                            <span>{s.severity}</span>
                            {s.openCount > 0 && (
                              <span className={`text-xs font-bold ${mutedText}`}>
                                ({s.openCount} פתוחות)
                              </span>
                            )}
                          </span>
                          <span className="font-mono tabular-nums" dir="ltr">
                            {s.total} ({s.pct}%)
                          </span>
                        </div>
                        <div
                          className={`w-full h-4 rounded-full overflow-hidden ${
                            isDark ? 'bg-slate-800' : 'bg-slate-200'
                          }`}
                        >
                          <div
                            style={{ width: `${s.pct}%` }}
                            className={`h-full rounded-full ${SEVERITY_BAR_META[s.severity].bar}`}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Platform Breakdown Card */}
                <div className={`rounded-3xl border p-5 lg:p-6 shrink-0 ${surfaceCard}`}>
                  <h3 className={`text-lg lg:text-xl font-black mb-4 ${strongText}`}>
                    פילוח לפי פלטפורמה
                  </h3>
                  <div className="grid grid-cols-3 gap-3">
                    {data.platformStats.map((p) => (
                      <div
                        key={p.platform}
                        className={`rounded-2xl border p-3.5 text-center flex flex-col items-center gap-1.5 ${
                          isDark
                            ? 'bg-slate-800/70 border-slate-700/80'
                            : 'bg-slate-50 border-slate-200'
                        }`}
                      >
                        <PlatformIcon
                          platform={p.platform}
                          className="w-6 h-6 text-sky-500"
                        />
                        <div className="text-xs lg:text-sm font-extrabold bidi-isolate">
                          {p.platform}
                        </div>
                        <div className={`text-2xl lg:text-3xl font-black font-mono tabular-nums ${strongText}`}>
                          {p.count}
                        </div>
                        <div className={`text-xs font-mono font-bold ${mutedText}`}>{p.pct}%</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ==================== SLIDE 4: VISUAL FINDINGS (ONLY IF SCREENSHOTS/VIDEOS EXIST) ==================== */}
        {currentSlide?.kind === 'media' && (
          <div className="flex flex-col gap-5 h-full max-h-[820px] min-h-0">
            <div className="flex items-end justify-between gap-4 shrink-0">
              <div>
                <div className="text-xs lg:text-sm font-extrabold text-sky-500 mb-1">
                  תיעוד חזותי • לחץ על כל פריט להצגה או ניגון במסך מלא
                </div>
                <h2 className={`text-3xl lg:text-4xl xl:text-5xl font-black tracking-tight flex items-center gap-3 ${strongText}`}>
                  <ImageIcon className="w-8 h-8 lg:w-10 lg:h-10 text-sky-500" />
                  <span>ממצאים ויזואליים בולטים</span>
                </h2>
              </div>
              <span className={`text-sm font-bold ${mutedText}`}>
                מציג {Math.min(4, data.mediaSamples.length)} מתוך {data.mediaSamples.length} תקלות עם מדיה
              </span>
            </div>

            <div
              className={`grid gap-5 flex-1 min-h-0 ${
                data.mediaSamples.length === 1
                  ? 'grid-cols-1 max-w-4xl mx-auto w-full'
                  : 'grid-cols-2'
              }`}
            >
              {data.mediaSamples.slice(0, 4).map((sample) => (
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
                  className={`group/img rounded-3xl border overflow-hidden flex flex-col text-right transition hover:border-sky-400 cursor-pointer min-h-0 ${surfaceCard}`}
                >
                  <div className="relative flex-1 min-h-0 w-full bg-slate-950 p-2 flex items-center justify-center overflow-hidden">
                    <MediaThumbnail
                      src={sample.mediaUrl}
                      alt={sample.subject}
                      objectFit="contain"
                      className="w-full h-full rounded-2xl"
                      mediaClassName="rounded-2xl transition duration-200 group-hover/img:scale-[1.02]"
                    />
                  </div>
                  <div
                    className={`px-4 py-3 border-t flex items-center justify-between gap-3 shrink-0 ${
                      isDark ? 'border-slate-800 bg-slate-900/90' : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs font-extrabold">
                        <span className="font-mono text-sky-500">#{sample.testCaseId}</span>
                        <span className="bidi-isolate opacity-80">{sample.system}</span>
                        <span className="opacity-40">•</span>
                        <span>{sample.severity}</span>
                      </div>
                      <div className={`text-sm lg:text-base font-black truncate rtl-safe mt-0.5 ${strongText}`}>
                        {sample.subject}
                      </div>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-extrabold shrink-0 ${
                        isDark
                          ? 'bg-sky-500/20 text-sky-300 border border-sky-400/30'
                          : 'bg-sky-50 text-sky-700 border border-sky-200'
                      }`}
                    >
                      {sample.isVideo ? <Film className="w-3.5 h-3.5" /> : <ImageIcon className="w-3.5 h-3.5" />}
                      <span>{sample.isVideo ? 'נגן' : 'הגדל'}</span>
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </main>

      {/* Auto-Hiding Minimal Floating Bottom Control Bar */}
      <div
        onMouseEnter={() => {
          hoveringControlsRef.current = true;
          setControlsVisible(true);
        }}
        onMouseLeave={() => {
          hoveringControlsRef.current = false;
          revealControlsTemporarily();
        }}
        className={`fixed bottom-5 left-1/2 -translate-x-1/2 z-30 transition-all duration-300 ${
          controlsVisible
            ? 'opacity-100 translate-y-0'
            : 'opacity-0 translate-y-5 pointer-events-none'
        }`}
      >
        <div
          className={`flex items-center gap-2 sm:gap-2.5 px-3.5 py-2 rounded-full border shadow-2xl backdrop-blur-xl ${
            isDark
              ? 'bg-slate-900/90 border-slate-700/80 text-white'
              : 'bg-white border-slate-200 text-slate-800'
          }`}
        >
          {/* Prev / Dots / Next (RTL: Right = Prev, Left = Next) */}
          <button
            type="button"
            onClick={goPrevSlide}
            disabled={slides.length <= 1}
            className="p-2 rounded-full hover:bg-slate-500/20 disabled:opacity-35 transition cursor-pointer"
            title="שקופית קודמת (חץ ימינה)"
            aria-label="שקופית קודמת"
          >
            <ChevronRight className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-1.5 px-1">
            {slides.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  setSlideIndex(idx);
                  setAutoPlayCycleKey((k) => k + 1);
                }}
                title={s.title}
                aria-label={`עבור לשקופית ${idx + 1}: ${s.title}`}
                className={`h-2 rounded-full transition-all cursor-pointer ${
                  idx === safeSlideIndex
                    ? 'w-7 bg-sky-500'
                    : isDark
                    ? 'w-2 bg-slate-600 hover:bg-slate-400'
                    : 'w-2 bg-slate-300 hover:bg-slate-500'
                }`}
              />
            ))}
          </div>

          <button
            type="button"
            onClick={goNextSlide}
            disabled={slides.length <= 1}
            className="p-2 rounded-full hover:bg-slate-500/20 disabled:opacity-35 transition cursor-pointer"
            title="שקופית הבאה (חץ שמאלה)"
            aria-label="שקופית הבאה"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <div className={`w-px h-5 ${isDark ? 'bg-slate-700' : 'bg-slate-200'}`} />

          {/* Auto-Play Toggle (12s) */}
          <button
            type="button"
            onClick={() => {
              setIsAutoPlay((prev) => !prev);
              setAutoPlayCycleKey((k) => k + 1);
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-extrabold transition cursor-pointer ${
              isAutoPlay
                ? 'bg-emerald-500 text-slate-950 shadow-sm'
                : isDark
                ? 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
            }`}
            title="הפעל / השהה הרצה אוטומטית כל 12 שניות (רווח)"
          >
            {isAutoPlay ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">
              {isAutoPlay ? 'השהה (12 שנ׳)' : 'הרצה אוטומטית'}
            </span>
          </button>

          {/* Theme Toggle (Dark TV / Light Bright Room) */}
          <button
            type="button"
            onClick={() => setTvTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold transition cursor-pointer ${
              isDark
                ? 'bg-slate-800 hover:bg-slate-700 text-amber-300'
                : 'bg-slate-100 hover:bg-slate-200 text-indigo-700'
            }`}
            title={isDark ? 'עבור לתצוגה בהירה (חדר מואר)' : 'עבור לתצוגה כהה (טלוויזיה)'}
          >
            {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            <span className="hidden md:inline">{isDark ? 'חדר מואר' : 'כהה לטלוויזיה'}</span>
          </button>

          {/* Fullscreen Toggle (F) */}
          <button
            type="button"
            onClick={toggleFullscreen}
            className={`p-2 rounded-full transition cursor-pointer ${
              isDark
                ? 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
            }`}
            title={isFullscreen ? 'צא ממסך מלא (F)' : 'מסך מלא (F)'}
            aria-label={isFullscreen ? 'צא ממסך מלא' : 'מסך מלא'}
          >
            {isFullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
          </button>

          {/* Exit Presentation (Esc) */}
          <button
            type="button"
            onClick={safeExitPresentation}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-rose-500/20 hover:bg-rose-500/35 border border-rose-500/40 text-rose-400 text-xs font-extrabold transition cursor-pointer"
            title="יציאה ממצב מצגת חזרה לדוח (Esc)"
          >
            <X className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">יציאה</span>
          </button>
        </div>
      </div>

      {/* Subtle Bottom Edge Auto-Play Progress Bar (12s) */}
      {isAutoPlay && slides.length > 1 && (
        <div
          className={`fixed bottom-0 left-0 right-0 h-1 overflow-hidden pointer-events-none ${
            isDark ? 'bg-slate-800/80' : 'bg-slate-200'
          }`}
          aria-hidden="true"
        >
          <div
            key={`${safeSlideIndex}-${autoPlayCycleKey}`}
            className="h-full w-full bg-gradient-to-l from-sky-400 via-indigo-500 to-emerald-400 tzv-tv-progress-bar"
          />
        </div>
      )}
    </div>
  );
};
