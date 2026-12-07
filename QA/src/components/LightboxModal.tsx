import React, { useCallback, useEffect, useState, useRef } from 'react';
import {
  X,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  RotateCw,
  Download,
  ChevronRight,
  ChevronLeft,
  Maximize2,
  Maximize,
  Minimize,
  Move,
  Film,
  Image as ImageIcon,
  Loader2,
  RefreshCw
} from 'lucide-react';
import { formatFileSizeMb, getMediaInfo, sanitizeMediaUrl } from '../utils/mediaUtils';
import {
  fetchMediaBlobFromCloud,
  type CloudMediaFetchProgress
} from '../services/googleDriveService';
import { useModalUx } from '../utils/modalViewportAndBack';
import { MediaThumbnail } from './MediaThumbnail';
import { CustomVideoPlayer } from './CustomVideoPlayer';

interface LightboxModalProps {
  images: string[];
  initialIndex: number;
  title?: string;
  onClose: () => void;
}

function dataUrlToVideoBlobUrl(dataUrl: string): string | null {
  try {
    const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/i);
    if (!match) return null;
    const mime = match[1];
    const binStr = atob(match[2].replace(/\s+/g, ''));
    const bytes = new Uint8Array(binStr.length);
    for (let i = 0; i < binStr.length; i++) {
      bytes[i] = binStr.charCodeAt(i);
    }
    const blob = new Blob([bytes], { type: mime });
    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}

export const LightboxModal: React.FC<LightboxModalProps> = ({
  images,
  initialIndex,
  title,
  onClose
}) => {
  const safeInitial =
    images.length > 0 ? Math.min(Math.max(initialIndex, 0), images.length - 1) : 0;
  const [currentIndex, setCurrentIndex] = useState(safeInitial);
  const [scale, setScale] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);

  // Native original-quality cloud video resolution state (IndexedDB 0ms cache -> GET_MEDIA / GET_MEDIA_CHUNK -> iframe fallback)
  const [resolvedVideoUrl, setResolvedVideoUrl] = useState<string | null>(null);
  const [resolvedVideoMime, setResolvedVideoMime] = useState<string>('');
  const [videoMode, setVideoMode] = useState<'loading' | 'native' | 'iframe'>('loading');
  const [videoLoadProgress, setVideoLoadProgress] = useState<CloudMediaFetchProgress | null>(null);
  const [iframeLoading, setIframeLoading] = useState(false);
  const [retryCounter, setRetryCounter] = useState(0);
  const [isPlayerFullscreen, setIsPlayerFullscreen] = useState(false);
  const [fullscreenTrigger, setFullscreenTrigger] = useState(0);

  const dragStartRef = useRef({ x: 0, y: 0 });
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const iframeContainerRef = useRef<HTMLDivElement | null>(null);

  const currentInfo = getMediaInfo(images[currentIndex]);
  const currentSrc = currentInfo?.safeUrl || '';
  const isVideo = Boolean(currentInfo?.isVideo);
  const isCloudVideo = currentInfo?.kind === 'drive-video';
  const isDirectVideo = currentInfo?.kind === 'direct-video';
  const isGif = Boolean(currentInfo?.isGif);

  const safeClose = useCallback(() => {
    if (typeof document !== 'undefined' && document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
    }
    onClose();
  }, [onClose]);

  useModalUx(true, safeClose);

  const resetTransform = () => {
    setScale(1);
    setRotation(0);
    setPosition({ x: 0, y: 0 });
  };

  useEffect(() => {
    resetTransform();
  }, [currentIndex]);

  // Resolve original-quality video Blob URL (0ms IndexedDB cache -> authenticated GET_MEDIA -> graceful iframe fallback)
  useEffect(() => {
    let cancelled = false;
    let createdObjectUrl: string | null = null;

    if (!isVideo || !currentSrc) {
      setResolvedVideoUrl(null);
      setResolvedVideoMime('');
      setVideoLoadProgress(null);
      setVideoMode('loading');
      setIframeLoading(false);
      return;
    }

    // Direct inline video (data:video/...) or direct HTTPS video file
    if (isDirectVideo) {
      setVideoLoadProgress(null);
      if (currentSrc.startsWith('data:video/')) {
        createdObjectUrl = dataUrlToVideoBlobUrl(currentSrc);
        setResolvedVideoUrl(createdObjectUrl || currentSrc);
        const mimeMatch = currentSrc.match(/^data:([^;]+);/i);
        setResolvedVideoMime(mimeMatch ? mimeMatch[1] : '');
      } else {
        setResolvedVideoUrl(currentSrc);
        setResolvedVideoMime('');
      }
      setVideoMode('native');
      setIframeLoading(false);
      return () => {
        if (createdObjectUrl) {
          try {
            URL.revokeObjectURL(createdObjectUrl);
          } catch {
            // ignore
          }
        }
      };
    }

    // Cloud video: check IndexedDB cache first (0ms), then authenticated GET_MEDIA / GET_MEDIA_CHUNK, else fall back cleanly to iframe
    const fileId = currentInfo?.driveFileId;
    if (!isCloudVideo || !fileId) {
      setResolvedVideoUrl(null);
      setResolvedVideoMime('');
      setVideoLoadProgress(null);
      setVideoMode('iframe');
      setIframeLoading(true);
      return;
    }

    setResolvedVideoUrl(null);
    setResolvedVideoMime('');
    setVideoLoadProgress(null);
    setVideoMode('loading');
    setIframeLoading(false);

    fetchMediaBlobFromCloud(fileId, {
      bypassCache: retryCounter > 0,
      onProgress: (p) => {
        if (!cancelled) setVideoLoadProgress(p);
      }
    })
      .then((res) => {
        if (cancelled) return;
        if (res.ok && res.blob && res.blob.size > 0) {
          createdObjectUrl = URL.createObjectURL(res.blob);
          setResolvedVideoUrl(createdObjectUrl);
          setResolvedVideoMime(res.mimeType || res.blob.type || 'video/mp4');
          setVideoLoadProgress(null);
          setVideoMode('native');
          setIframeLoading(false);
        } else {
          // Graceful fallback (e.g. older Apps Script returning Unknown action or >150MB file)
          setResolvedVideoUrl(null);
          setResolvedVideoMime('');
          setVideoLoadProgress(null);
          setVideoMode('iframe');
          setIframeLoading(true);
        }
      })
      .catch(() => {
        if (cancelled) return;
        setResolvedVideoUrl(null);
        setResolvedVideoMime('');
        setVideoLoadProgress(null);
        setVideoMode('iframe');
        setIframeLoading(true);
      });

    return () => {
      cancelled = true;
      if (createdObjectUrl) {
        try {
          URL.revokeObjectURL(createdObjectUrl);
        } catch {
          // ignore
        }
      }
    };
  }, [isVideo, isDirectVideo, isCloudVideo, currentSrc, currentInfo?.driveFileId, retryCounter]);

  // Safety timeout for iframe fallback loading spinner
  useEffect(() => {
    if (videoMode !== 'iframe' || !iframeLoading) return;
    const t = window.setTimeout(() => setIframeLoading(false), 3500);
    return () => window.clearTimeout(t);
  }, [videoMode, iframeLoading, retryCounter]);

  // Track iframe container fullscreen state
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const handleFsChange = () => {
      if (videoMode === 'iframe') {
        setIsPlayerFullscreen(
          Boolean(iframeContainerRef.current && document.fullscreenElement === iframeContainerRef.current)
        );
      }
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, [videoMode]);

  const handleToggleFullscreen = useCallback(() => {
    if (!isVideo) return;
    if (videoMode === 'native') {
      setFullscreenTrigger((n) => n + 1);
      return;
    }
    if (typeof document === 'undefined') return;
    const container = iframeContainerRef.current;
    if (!container) return;
    if (document.fullscreenElement === container) {
      document.exitFullscreen?.().catch(() => {});
    } else if (typeof container.requestFullscreen === 'function') {
      container.requestFullscreen().catch(() => {});
    }
  }, [isVideo, videoMode]);

  const goPrev = () => {
    if (images.length <= 1) return;
    setRetryCounter(0);
    setCurrentIndex((prev) => (prev - 1 + images.length) % images.length);
  };

  const goNext = () => {
    if (images.length <= 1) return;
    setRetryCounter(0);
    setCurrentIndex((prev) => (prev + 1) % images.length);
  };

  const handleZoomIn = () => {
    if (isVideo) return;
    setScale((prev) => Math.min(prev + 0.35, 5));
  };

  const handleZoomOut = () => {
    if (isVideo) return;
    setScale((prev) => {
      const next = Math.max(prev - 0.35, 0.5);
      if (next <= 1) setPosition({ x: 0, y: 0 });
      return next;
    });
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        safeClose();
        return;
      }
      if (isVideo) {
        if (e.code === 'KeyF' || e.key === 'f' || e.key === 'F') {
          e.preventDefault();
          handleToggleFullscreen();
        }
      } else {
        if (e.key === '+' || e.key === '=') handleZoomIn();
        if (e.key === '-') handleZoomOut();
        if (e.key === '0') resetTransform();
      }
      if (images.length > 1) {
        if (e.key === 'ArrowLeft') {
          setRetryCounter(0);
          setCurrentIndex((prev) => (prev + 1) % images.length);
        } else if (e.key === 'ArrowRight') {
          setRetryCounter(0);
          setCurrentIndex((prev) => (prev - 1 + images.length) % images.length);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [images.length, isVideo, safeClose, handleToggleFullscreen]);

  const handleWheel = (e: React.WheelEvent) => {
    if (isVideo) return;
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.25 : -0.25;
    setScale((prev) => {
      const next = Math.min(Math.max(prev + delta, 0.5), 5);
      if (next <= 1) setPosition({ x: 0, y: 0 });
      return next;
    });
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (isVideo || scale <= 1) return;
    e.preventDefault();
    setIsDragging(true);
    dragStartRef.current = {
      x: e.clientX - position.x,
      y: e.clientY - position.y
    };
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging || isVideo) return;
    setPosition({
      x: e.clientX - dragStartRef.current.x,
      y: e.clientY - dragStartRef.current.y
    });
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  const handleDoubleClick = () => {
    if (isVideo) return;
    if (scale > 1) {
      resetTransform();
    } else {
      setScale(2.2);
    }
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (images.length <= 1 || scale > 1 || e.touches.length !== 1) return;
    const t = e.touches[0];
    touchStartRef.current = { x: t.clientX, y: t.clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (!touchStartRef.current || images.length <= 1 || scale > 1) {
      touchStartRef.current = null;
      return;
    }
    const t = e.changedTouches[0];
    if (!t) {
      touchStartRef.current = null;
      return;
    }
    const dx = t.clientX - touchStartRef.current.x;
    const dy = t.clientY - touchStartRef.current.y;
    touchStartRef.current = null;

    if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.35) {
      if (dx < 0) goNext();
      else goPrev();
    }
  };

  const handleDownload = () => {
    const downloadUrl =
      isVideo && resolvedVideoUrl ? resolvedVideoUrl : sanitizeMediaUrl(currentSrc);
    if (!downloadUrl) return;
    const link = document.createElement('a');
    link.href = downloadUrl;
    link.rel = 'noopener noreferrer';
    let ext = 'png';
    if (isVideo) {
      const mimeOrSrc = `${resolvedVideoMime} ${currentSrc}`;
      if (/video\/mp4|\.mp4/i.test(mimeOrSrc)) ext = 'mp4';
      else if (/video\/quicktime|\.mov/i.test(mimeOrSrc)) ext = 'mov';
      else ext = 'webm';
    } else if (isGif) {
      ext = 'gif';
    }
    link.download = `STD-${isVideo ? 'video' : 'screenshot'}-${currentIndex + 1}.${ext}`;
    link.click();
  };

  if (!currentInfo || !currentSrc) return null;

  return (
    <div
      data-tzv-lightbox="open"
      className="fixed inset-0 z-[80] flex flex-col bg-slate-950/95 backdrop-blur-md select-none overflow-hidden overscroll-none"
      dir="rtl"
    >
      {/* Top Toolbar */}
      <div className="flex items-center justify-between gap-2 px-3 sm:px-4 py-3 bg-slate-900/90 border-b border-slate-800 text-white z-20 shrink-0">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-500/20 border border-indigo-400/30 text-indigo-300 text-xs font-semibold shrink-0 tabular-nums">
            {isVideo ? (
              <Film className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
            ) : (
              <ImageIcon className="w-3.5 h-3.5 text-indigo-300" aria-hidden="true" />
            )}
            <span>
              {currentIndex + 1} מתוך {images.length}
            </span>
          </span>
          {title && (
            <h3 className="text-xs sm:text-sm md:text-base font-medium text-slate-200 truncate rtl-safe">
              {title}
            </h3>
          )}
        </div>

        {/* Media Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {!isVideo ? (
            <>
              <div className="hidden md:flex items-center gap-1.5 text-xs text-slate-400 ml-3 bg-slate-800/70 px-3 py-1.5 rounded-lg border border-slate-700/60">
                <Move className="w-3.5 h-3.5 text-indigo-400" />
                <span>גלגלת עכבר או לחיצה כפולה לזום • גרירה להזזה</span>
              </div>

              <button
                type="button"
                onClick={handleZoomOut}
                className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition cursor-pointer"
                title="הקטן תצוגה (-)"
              >
                <ZoomOut className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={resetTransform}
                className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-mono font-semibold text-indigo-300 min-w-[60px] text-center transition cursor-pointer"
                title="איפוס זום (100%)"
              >
                {Math.round(scale * 100)}%
              </button>

              <button
                type="button"
                onClick={handleZoomIn}
                className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition cursor-pointer"
                title="הגדל תצוגה (+)"
              >
                <ZoomIn className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => setScale(2.5)}
                className="hidden sm:flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-600/30 hover:bg-indigo-600/50 border border-indigo-500/40 text-indigo-200 text-xs font-medium transition cursor-pointer"
                title="זום מהיר לקריאת טקסט מובייל קטן"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span>זום מובייל (250%)</span>
              </button>

              <button
                type="button"
                onClick={() => setRotation((r) => (r + 90) % 360)}
                className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition cursor-pointer"
                title="סובב תמונה"
              >
                <RotateCw className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={resetTransform}
                className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition cursor-pointer"
                title="אפס תצוגה"
              >
                <RotateCcw className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={handleDownload}
                className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition cursor-pointer"
                title="הורד תמונה"
              >
                <Download className="w-4 h-4" />
              </button>
            </>
          ) : (
            <>
              {/* Retry reload button in fallback mode (e.g. while cloud video is still processing on legacy script) */}
              {videoMode === 'iframe' && (
                <button
                  type="button"
                  onClick={() => setRetryCounter((c) => c + 1)}
                  className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-bold transition cursor-pointer"
                  title="נסה לטעון את הסרטון מחדש"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-sky-400" />
                  <span className="hidden sm:inline">נסה לטעון שוב</span>
                </button>
              )}

              {/* In-App Fullscreen Control (keeps team strictly inside Tzav-Man) */}
              <button
                type="button"
                onClick={handleToggleFullscreen}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600/35 hover:bg-indigo-600/55 border border-indigo-400/40 text-indigo-100 text-xs font-bold transition cursor-pointer"
                title={isPlayerFullscreen ? 'צא ממסך מלא (F)' : 'פתח סרטון במסך מלא (F)'}
              >
                {isPlayerFullscreen ? (
                  <Minimize className="w-3.5 h-3.5" />
                ) : (
                  <Maximize className="w-3.5 h-3.5" />
                )}
                <span>{isPlayerFullscreen ? 'צא ממסך מלא' : 'מסך מלא'}</span>
              </button>

              {videoMode === 'native' && resolvedVideoUrl && (
                <button
                  type="button"
                  onClick={handleDownload}
                  className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold transition cursor-pointer"
                  title="הורד סרטון"
                >
                  <Download className="w-4 h-4" />
                  <span className="hidden sm:inline">הורד סרטון</span>
                </button>
              )}
            </>
          )}

          <div className="w-px h-6 bg-slate-700 mx-1" />

          <button
            type="button"
            onClick={safeClose}
            className="p-2 rounded-lg bg-red-500/20 hover:bg-red-500/40 text-red-300 border border-red-500/30 transition cursor-pointer"
            title="סגור (Esc)"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Main Media Stage */}
      <div
        className={`relative flex-1 flex items-center justify-center overflow-hidden p-1.5 sm:p-6 ${
          isVideo
            ? 'cursor-default'
            : scale > 1
            ? isDragging
              ? 'cursor-grabbing'
              : 'cursor-grab'
            : 'cursor-zoom-in'
        }`}
        onWheel={handleWheel}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onDoubleClick={handleDoubleClick}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        onClick={(e) => {
          if (e.target === e.currentTarget && (isVideo || scale === 1)) {
            safeClose();
          }
        }}
      >
        {images.length > 1 && (
          <>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                goPrev();
              }}
              className="absolute right-1.5 sm:right-4 top-1/2 -translate-y-1/2 z-20 p-1.5 sm:p-3 rounded-full bg-slate-900/65 sm:bg-slate-900/85 hover:bg-indigo-600 text-white/90 hover:text-white border border-white/15 sm:border-slate-700 shadow-lg transition cursor-pointer"
              title="פריט קודם"
              aria-label="פריט קודם"
            >
              <ChevronRight className="w-4 h-4 sm:w-6 sm:h-6" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                goNext();
              }}
              className="absolute left-1.5 sm:left-4 top-1/2 -translate-y-1/2 z-20 p-1.5 sm:p-3 rounded-full bg-slate-900/65 sm:bg-slate-900/85 hover:bg-indigo-600 text-white/90 hover:text-white border border-white/15 sm:border-slate-700 shadow-lg transition cursor-pointer"
              title="פריט הבא"
              aria-label="פריט הבא"
            >
              <ChevronLeft className="w-4 h-4 sm:w-6 sm:h-6" />
            </button>
          </>
        )}

        {isVideo ? (
          <div
            ref={iframeContainerRef}
            onClick={(e) => e.stopPropagation()}
            className={`relative flex items-center justify-center bg-black overflow-hidden shadow-2xl ${
              isPlayerFullscreen && videoMode === 'iframe'
                ? 'w-screen h-screen rounded-none border-0'
                : 'w-[96vw] h-[74dvh] md:w-[min(92vw,1140px)] md:h-[min(78vh,700px)] rounded-2xl border border-slate-700/80'
            }`}
          >
            {videoMode === 'loading' ? (
              <div className="w-full h-full flex flex-col items-center justify-center gap-4 bg-slate-950 text-white p-6 text-center">
                <div className="w-14 h-14 rounded-2xl bg-sky-500/15 border border-sky-400/30 flex items-center justify-center">
                  <Loader2 className="w-7 h-7 animate-spin text-sky-400" />
                </div>
                <div className="space-y-1">
                  <div className="text-sm sm:text-base font-extrabold text-white tabular-nums">
                    {videoLoadProgress && videoLoadProgress.percent > 0
                      ? `טוען סרטון באיכות מלאה... ${videoLoadProgress.percent}%`
                      : 'טוען סרטון באיכות מלאה...'}
                  </div>
                  <div className="text-xs text-slate-400 tabular-nums">
                    {videoLoadProgress &&
                    videoLoadProgress.totalBytes &&
                    videoLoadProgress.totalBytes > 0 &&
                    typeof videoLoadProgress.loadedBytes === 'number'
                      ? `${formatFileSizeMb(videoLoadProgress.loadedBytes)}MB / ${formatFileSizeMb(videoLoadProgress.totalBytes)}MB • ללא הורדת איכות`
                      : 'שולף קובץ מקורי ללא הורדת איכות'}
                  </div>
                </div>
                {videoLoadProgress && videoLoadProgress.percent > 0 && (
                  <div className="w-full max-w-xs space-y-1.5">
                    <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden border border-white/10">
                      <div
                        style={{ width: `${Math.max(4, Math.min(100, videoLoadProgress.percent))}%` }}
                        className="h-full rounded-full bg-gradient-to-l from-sky-400 to-indigo-500 transition-all duration-200"
                      />
                    </div>
                  </div>
                )}
              </div>
            ) : videoMode === 'native' && resolvedVideoUrl ? (
              <CustomVideoPlayer
                src={resolvedVideoUrl}
                poster={currentInfo.thumbnailUrl}
                fullscreenTrigger={fullscreenTrigger}
                onFullscreenChange={setIsPlayerFullscreen}
                onError={() => {
                  if (isCloudVideo) {
                    setResolvedVideoUrl(null);
                    setVideoMode('iframe');
                    setIframeLoading(true);
                  }
                }}
              />
            ) : (
              <>
                {iframeLoading && (
                  <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-slate-950/85 text-white">
                    <Loader2 className="w-8 h-8 animate-spin text-sky-400" />
                    <span className="text-xs sm:text-sm font-bold text-slate-200">
                      טוען סרטון באיכות מלאה...
                    </span>
                  </div>
                )}
                <iframe
                  key={`${currentSrc}-${retryCounter}`}
                  src={currentSrc}
                  title={title || `סרטון ${currentIndex + 1}`}
                  onLoad={() => setIframeLoading(false)}
                  className="w-full h-full border-0 bg-black"
                  allow="autoplay; fullscreen"
                  allowFullScreen
                  referrerPolicy="strict-origin-when-cross-origin"
                />
                {/* Compact corner shield covering top-right external pop-out icon in embedded fallback */}
                <div
                  aria-hidden="true"
                  className="absolute top-0 right-0 z-20 w-11 h-11 bg-black/90 pointer-events-auto cursor-default"
                />

                {/* Clean Retry Pill in bottom-left when in fallback mode */}
                <button
                  type="button"
                  onClick={() => setRetryCounter((c) => c + 1)}
                  className="sm:hidden absolute bottom-3 left-3 z-20 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-900/90 border border-white/20 text-white text-xs font-bold shadow-lg cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-sky-400" />
                  <span>נסה לטעון שוב</span>
                </button>
              </>
            )}
          </div>
        ) : (
          <img
            src={currentSrc}
            alt={title || (isGif ? 'אנימציית GIF' : 'צילום מסך')}
            draggable={false}
            style={{
              transform: `translate3d(${position.x}px, ${position.y}px, 0) scale(${scale}) rotate(${rotation}deg)`,
              transition: isDragging ? 'none' : 'transform 0.15s ease-out'
            }}
            className="max-h-[85vh] max-w-[92vw] object-contain rounded-lg shadow-2xl"
          />
        )}
      </div>

      {/* Bottom Thumbnail Strip if multiple media items */}
      {images.length > 1 && (
        <div className="flex items-center justify-center gap-2.5 py-3 px-4 bg-slate-900/90 border-t border-slate-800 z-20 overflow-x-auto shrink-0">
          {images.map((media, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => {
                setRetryCounter(0);
                setCurrentIndex(idx);
              }}
              className={`relative h-14 w-20 rounded-lg overflow-hidden border-2 transition shrink-0 cursor-pointer bg-slate-950 ${
                idx === currentIndex
                  ? 'border-indigo-500 ring-2 ring-indigo-500/40 scale-105'
                  : 'border-slate-700 opacity-65 hover:opacity-100'
              }`}
              aria-label={`עבור לפריט ${idx + 1}`}
            >
              <MediaThumbnail src={media} compact showBadge={true} className="w-full h-full" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
