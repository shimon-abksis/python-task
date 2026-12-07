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
  Loader2
} from 'lucide-react';
import { getMediaInfo, sanitizeMediaUrl } from '../utils/mediaUtils';
import { useModalUx } from '../utils/modalViewportAndBack';
import { MediaThumbnail } from './MediaThumbnail';

interface LightboxModalProps {
  images: string[];
  initialIndex: number;
  title?: string;
  onClose: () => void;
}

const DIRECT_STREAM_TIMEOUT_MS = 4000;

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
  const [streamAttemptIndex, setStreamAttemptIndex] = useState(0);
  const [videoLoading, setVideoLoading] = useState(false);
  const [isPlayerFullscreen, setIsPlayerFullscreen] = useState(false);
  const [inlineBlobUrl, setInlineBlobUrl] = useState<string | null>(null);

  const dragStartRef = useRef({ x: 0, y: 0 });
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const playerContainerRef = useRef<HTMLDivElement | null>(null);
  const videoElRef = useRef<HTMLVideoElement | null>(null);

  const currentInfo = getMediaInfo(images[currentIndex]);
  const currentSrc = currentInfo?.safeUrl || '';
  const isVideo = Boolean(currentInfo?.isVideo);
  const isCloudVideo = currentInfo?.kind === 'drive-video';
  const isDirectVideo = currentInfo?.kind === 'direct-video';
  const isGif = Boolean(currentInfo?.isGif);

  const directStreamCandidates = currentInfo?.directStreamUrls || [];
  const activeDirectStreamUrl =
    isCloudVideo && streamAttemptIndex < directStreamCandidates.length
      ? directStreamCandidates[streamAttemptIndex]
      : null;
  const useDirectVideoPlayer = isDirectVideo || Boolean(activeDirectStreamUrl);
  const useIframeFallback = isCloudVideo && !activeDirectStreamUrl;

  const safeClose = useCallback(() => {
    if (
      typeof document !== 'undefined' &&
      document.fullscreenElement &&
      playerContainerRef.current &&
      document.fullscreenElement === playerContainerRef.current
    ) {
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
    setStreamAttemptIndex(0);
    setVideoLoading(isVideo);
  }, [currentIndex, isVideo]);

  // Convert inline data:video/... to a temporary Blob URL for smooth iOS Safari / Android playback & seeking
  useEffect(() => {
    if (!isDirectVideo || !currentSrc.startsWith('data:video/')) {
      setInlineBlobUrl(null);
      return;
    }
    const blobUrl = dataUrlToVideoBlobUrl(currentSrc);
    setInlineBlobUrl(blobUrl);
    return () => {
      if (blobUrl) {
        try {
          URL.revokeObjectURL(blobUrl);
        } catch {
          // ignore
        }
      }
    };
  }, [isDirectVideo, currentSrc]);

  // 4-second watchdog timeout for direct stream URLs: if stalled without error, auto-advance to next URL / iframe fallback
  useEffect(() => {
    if (!isCloudVideo || !activeDirectStreamUrl || !videoLoading) return;
    const timer = window.setTimeout(() => {
      setStreamAttemptIndex((prev) => prev + 1);
    }, DIRECT_STREAM_TIMEOUT_MS);
    return () => window.clearTimeout(timer);
  }, [isCloudVideo, activeDirectStreamUrl, videoLoading, streamAttemptIndex]);

  // Safety timeout for iframe fallback loading spinner so it never stays stuck visually
  useEffect(() => {
    if (!useIframeFallback || !videoLoading) return;
    const timer = window.setTimeout(() => {
      setVideoLoading(false);
    }, 3500);
    return () => window.clearTimeout(timer);
  }, [useIframeFallback, videoLoading]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const handleFsChange = () => {
      const container = playerContainerRef.current;
      setIsPlayerFullscreen(Boolean(container && document.fullscreenElement === container));
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  const handleTogglePlayerFullscreen = useCallback(() => {
    if (typeof document === 'undefined') return;
    const container = playerContainerRef.current;
    if (!container) return;

    if (document.fullscreenElement === container) {
      document.exitFullscreen?.().catch(() => {});
      return;
    }

    if (typeof container.requestFullscreen === 'function') {
      container.requestFullscreen().catch(() => {
        const videoEl = videoElRef.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null;
        videoEl?.webkitEnterFullscreen?.();
      });
    } else {
      const videoEl = videoElRef.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null;
      videoEl?.webkitEnterFullscreen?.();
    }
  }, []);

  const goPrev = () => {
    if (images.length <= 1) return;
    setCurrentIndex((prev) => (prev - 1 + images.length) % images.length);
  };

  const goNext = () => {
    if (images.length <= 1) return;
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
          handleTogglePlayerFullscreen();
        }
      } else {
        if (e.key === '+' || e.key === '=') handleZoomIn();
        if (e.key === '-') handleZoomOut();
        if (e.key === '0') resetTransform();
      }
      if (images.length > 1) {
        if (e.key === 'ArrowLeft') {
          setCurrentIndex((prev) => (prev + 1) % images.length);
        } else if (e.key === 'ArrowRight') {
          setCurrentIndex((prev) => (prev - 1 + images.length) % images.length);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [images.length, isVideo, safeClose, handleTogglePlayerFullscreen]);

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
    const safeUrl = sanitizeMediaUrl(activeDirectStreamUrl || currentSrc);
    if (!safeUrl) return;
    const link = document.createElement('a');
    link.href = safeUrl;
    link.rel = 'noopener noreferrer';
    let ext = 'png';
    if (isVideo) {
      if (/video\/mp4|\.mp4/i.test(safeUrl)) ext = 'mp4';
      else if (/video\/quicktime|\.mov/i.test(safeUrl)) ext = 'mov';
      else ext = 'webm';
    } else if (isGif) {
      ext = 'gif';
    }
    link.download = `STD-${isVideo ? 'video' : 'screenshot'}-${currentIndex + 1}.${ext}`;
    link.click();
  };

  if (!currentInfo || !currentSrc) return null;

  const directVideoSrc = isDirectVideo
    ? inlineBlobUrl || currentSrc
    : activeDirectStreamUrl || '';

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
              {/* In-App Fullscreen Control (keeps team strictly inside Tzav-Man) */}
              <button
                type="button"
                onClick={handleTogglePlayerFullscreen}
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

              {isDirectVideo && (
                <button
                  type="button"
                  onClick={handleDownload}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold transition cursor-pointer"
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
            ref={playerContainerRef}
            onClick={(e) => e.stopPropagation()}
            className={`relative flex items-center justify-center bg-black overflow-hidden shadow-2xl ${
              isPlayerFullscreen
                ? 'w-screen h-screen rounded-none border-0'
                : 'w-[96vw] h-[72dvh] md:w-[min(92vw,1120px)] md:h-[min(78vh,680px)] rounded-2xl border border-slate-700/80'
            }`}
          >
            {/* Clean Loading Indicator instead of blank black frame */}
            {videoLoading && (
              <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-slate-950/80 backdrop-blur-xs text-white">
                <Loader2 className="w-9 h-9 animate-spin text-sky-400" />
                <span className="text-xs sm:text-sm font-bold text-slate-200">
                  טוען סרטון באיכות מלאה...
                </span>
              </div>
            )}

            {useDirectVideoPlayer && directVideoSrc ? (
              <video
                ref={videoElRef}
                key={directVideoSrc}
                src={directVideoSrc}
                controls
                playsInline
                autoPlay
                preload="metadata"
                onLoadedMetadata={(e) => {
                  setVideoLoading(false);
                  // Gently attempt playback without getting stuck if mobile browser blocks autoplay
                  const playPromise = e.currentTarget.play?.();
                  if (playPromise && typeof playPromise.catch === 'function') {
                    playPromise.catch(() => {});
                  }
                }}
                onLoadedData={() => setVideoLoading(false)}
                onCanPlay={() => setVideoLoading(false)}
                onError={() => {
                  if (isCloudVideo) {
                    // Silently fall back to next direct stream candidate or embedded iframe
                    setVideoLoading(true);
                    setStreamAttemptIndex((prev) => prev + 1);
                  } else {
                    setVideoLoading(false);
                  }
                }}
                className="w-full h-full object-contain bg-black"
              />
            ) : useIframeFallback ? (
              <>
                <iframe
                  key={currentSrc}
                  src={currentSrc}
                  title={title || `סרטון ${currentIndex + 1}`}
                  onLoad={() => setVideoLoading(false)}
                  className="w-full h-full border-0 bg-black"
                  allow="autoplay; fullscreen"
                  allowFullScreen
                  referrerPolicy="strict-origin-when-cross-origin"
                />
                {/* Compact corner shield covering top-right external pop-out icon in embedded player */}
                <div
                  aria-hidden="true"
                  className="absolute top-0 right-0 z-20 w-11 h-11 bg-black/90 pointer-events-auto cursor-default"
                />
              </>
            ) : null}

            {/* Floating Exit Fullscreen Button while player container is fullscreen */}
            {isPlayerFullscreen && (
              <button
                type="button"
                onClick={handleTogglePlayerFullscreen}
                className="absolute top-3 left-3 z-30 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900/85 hover:bg-slate-800 text-white border border-slate-700 text-xs font-bold shadow-lg cursor-pointer transition"
                title="צא ממסך מלא (Esc / F)"
              >
                <Minimize className="w-4 h-4" />
                <span>צא ממסך מלא</span>
              </button>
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
              onClick={() => setCurrentIndex(idx)}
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
