import React, { useEffect, useState, useRef } from 'react';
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
  Move,
  ExternalLink,
  Film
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
  const dragStartRef = useRef({ x: 0, y: 0 });
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const currentInfo = getMediaInfo(images[currentIndex]);
  const currentSrc = currentInfo?.safeUrl || '';
  const isVideo = Boolean(currentInfo?.isVideo);
  const isDriveVideo = currentInfo?.kind === 'drive-video';
  const isDirectVideo = currentInfo?.kind === 'direct-video';
  const isGif = Boolean(currentInfo?.isGif);

  useModalUx(true, onClose);

  const resetTransform = () => {
    setScale(1);
    setRotation(0);
    setPosition({ x: 0, y: 0 });
  };

  useEffect(() => {
    resetTransform();
  }, [currentIndex]);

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
      if (e.key === 'Escape') onClose();
      if (!isVideo) {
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
  }, [images.length, isVideo, onClose]);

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

    // Horizontal swipe navigation (RTL: swipe left -> next, swipe right -> prev)
    if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.35) {
      if (dx < 0) goNext();
      else goPrev();
    }
  };

  const handleDownload = () => {
    const safeUrl = sanitizeMediaUrl(currentSrc);
    if (!safeUrl) return;
    const link = document.createElement('a');
    link.href = safeUrl;
    link.rel = 'noopener noreferrer';
    let ext = 'png';
    if (isDirectVideo) {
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

  const itemTypeLabel = isVideo ? 'סרטון' : isGif ? 'GIF' : 'תמונה';

  return (
    <div
      data-tzv-lightbox="open"
      className="fixed inset-0 z-[80] flex flex-col bg-slate-950/95 backdrop-blur-md select-none overflow-hidden overscroll-none"
      dir="rtl"
    >
      {/* Top Toolbar */}
      <div className="flex items-center justify-between gap-2 px-3 sm:px-4 py-3 bg-slate-900/90 border-b border-slate-800 text-white z-20 shrink-0">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-500/20 border border-indigo-400/30 text-indigo-300 text-xs font-semibold shrink-0">
            {isVideo && <Film className="w-3.5 h-3.5 text-sky-400" />}
            <span>
              {itemTypeLabel} {currentIndex + 1} מתוך {images.length}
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
              {isDriveVideo && currentInfo.externalDriveUrl && (
                <a
                  href={currentInfo.externalDriveUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600/35 hover:bg-indigo-600/55 border border-indigo-400/40 text-indigo-100 text-xs font-bold transition cursor-pointer"
                  title="פתח סרטון במסך מלא ב-Google Drive"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>פתח ב-Drive</span>
                </a>
              )}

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
            onClick={onClose}
            className="p-2 rounded-lg bg-red-500/20 hover:bg-red-500/40 text-red-300 border border-red-500/30 transition cursor-pointer"
            title="סגור (Esc)"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Main Media Stage */}
      <div
        className={`relative flex-1 flex items-center justify-center overflow-hidden p-3 sm:p-6 ${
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
            onClose();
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
              className="absolute right-3 sm:right-4 z-20 p-2.5 sm:p-3 rounded-full bg-slate-900/85 hover:bg-indigo-600 text-white border border-slate-700 shadow-xl transition cursor-pointer"
              title="פריט קודם"
              aria-label="פריט קודם"
            >
              <ChevronRight className="w-5 h-5 sm:w-6 sm:h-6" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                goNext();
              }}
              className="absolute left-3 sm:left-4 z-20 p-2.5 sm:p-3 rounded-full bg-slate-900/85 hover:bg-indigo-600 text-white border border-slate-700 shadow-xl transition cursor-pointer"
              title="פריט הבא"
              aria-label="פריט הבא"
            >
              <ChevronLeft className="w-5 h-5 sm:w-6 sm:h-6" />
            </button>
          </>
        )}

        {isDriveVideo ? (
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-[min(90vw,1040px)] aspect-video max-h-[78vh] rounded-2xl overflow-hidden bg-black border border-slate-700/80 shadow-2xl"
          >
            <iframe
              key={currentSrc}
              src={currentSrc}
              title={title || `סרטון ${currentIndex + 1}`}
              className="w-full h-full border-0 bg-black"
              allow="autoplay; fullscreen"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
            />
          </div>
        ) : isDirectVideo ? (
          <video
            key={currentSrc}
            src={currentSrc}
            controls
            playsInline
            autoPlay
            onClick={(e) => e.stopPropagation()}
            className="max-h-[82vh] max-w-[90vw] rounded-2xl shadow-2xl bg-black border border-slate-700/80"
          />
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
