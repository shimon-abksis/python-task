import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  Check,
  Undo2,
  Trash2,
  PenTool,
  Square,
  Circle,
  MoveUpRight,
  EyeOff
} from 'lucide-react';
import { useModalUx } from '../utils/modalViewportAndBack';

interface ScreenshotAnnotatorModalProps {
  imageSrc: string;
  onSave: (annotatedDataUrl: string) => void;
  onCancel: () => void;
}

type ToolType = 'arrow' | 'rect' | 'circle' | 'pen' | 'blur';

const COLORS = [
  { name: 'אדום', value: '#ef4444' },
  { name: 'צהוב', value: '#facc15' },
  { name: 'ירוק', value: '#10b981' },
  { name: 'כחול', value: '#38bdf8' },
  { name: 'לבן', value: '#ffffff' }
];

const TOOLS: { id: ToolType; label: string; icon: React.ReactNode }[] = [
  { id: 'arrow', label: 'חץ', icon: <MoveUpRight className="w-4 h-4" /> },
  { id: 'rect', label: 'מסגרת', icon: <Square className="w-4 h-4" /> },
  { id: 'circle', label: 'עיגול', icon: <Circle className="w-4 h-4" /> },
  { id: 'pen', label: 'טוש', icon: <PenTool className="w-4 h-4" /> },
  { id: 'blur', label: 'השחרה', icon: <EyeOff className="w-4 h-4" /> }
];

export const ScreenshotAnnotatorModal: React.FC<ScreenshotAnnotatorModalProps> = ({
  imageSrc,
  onSave,
  onCancel
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [tool, setTool] = useState<ToolType>('arrow');
  const [color, setColor] = useState<string>('#ef4444');
  const [history, setHistory] = useState<ImageData[]>([]);
  const [isDrawing, setIsDrawing] = useState(false);
  const [startPos, setStartPos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const snapshotBeforeDrag = useRef<ImageData | null>(null);
  const [corsTainted, setCorsTainted] = useState(false);

  useModalUx(true, onCancel);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let didFallback = false;
    const img = new Image();
    if (!imageSrc.startsWith('data:')) {
      img.crossOrigin = 'anonymous';
    }

    img.onload = () => {
      canvas.width = img.width || 1280;
      canvas.height = img.height || 720;
      ctx.drawImage(img, 0, 0);
      try {
        const initial = ctx.getImageData(0, 0, canvas.width, canvas.height);
        setHistory([initial]);
        setCorsTainted(false);
      } catch {
        setCorsTainted(true);
      }
    };

    img.onerror = () => {
      if (!didFallback && img.crossOrigin) {
        didFallback = true;
        const fallbackImg = new Image();
        fallbackImg.onload = () => {
          canvas.width = fallbackImg.width || 1280;
          canvas.height = fallbackImg.height || 720;
          ctx.drawImage(fallbackImg, 0, 0);
          setCorsTainted(true);
        };
        fallbackImg.src = imageSrc;
      }
    };

    img.src = imageSrc;
  }, [imageSrc]);

  const handleUndo = () => {
    if (history.length <= 1) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const nextHistory = history.slice(0, -1);
    const lastImage = nextHistory[nextHistory.length - 1];
    ctx.putImageData(lastImage, 0, 0);
    setHistory(nextHistory);
  };

  // Keyboard shortcuts: Escape to close, Ctrl/Cmd+Z to undo
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCancel();
      } else if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') {
        e.preventDefault();
        handleUndo();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [history, onCancel]);

  const getCanvasCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.setPointerCapture(e.pointerId);
    const coords = getCanvasCoords(e);
    setStartPos(coords);
    setIsDrawing(true);
    try {
      snapshotBeforeDrag.current = ctx.getImageData(0, 0, canvas.width, canvas.height);
    } catch {
      snapshotBeforeDrag.current = null;
    }

    if (tool === 'pen') {
      ctx.beginPath();
      ctx.moveTo(coords.x, coords.y);
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(4, Math.round(canvas.width / 220));
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
    }
  };

  const drawArrow = (
    ctx: CanvasRenderingContext2D,
    fromX: number,
    fromY: number,
    toX: number,
    toY: number,
    strokeWidth: number
  ) => {
    const headLen = strokeWidth * 4.2;
    const angle = Math.atan2(toY - fromY, toX - fromX);

    ctx.beginPath();
    ctx.moveTo(fromX, fromY);
    ctx.lineTo(toX, toY);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(toX, toY);
    ctx.lineTo(
      toX - headLen * Math.cos(angle - Math.PI / 6),
      toY - headLen * Math.sin(angle - Math.PI / 6)
    );
    ctx.lineTo(
      toX - headLen * Math.cos(angle + Math.PI / 6),
      toY - headLen * Math.sin(angle + Math.PI / 6)
    );
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const coords = getCanvasCoords(e);
    const strokeWidth = Math.max(4, Math.round(canvas.width / 220));

    if (tool === 'pen') {
      ctx.lineTo(coords.x, coords.y);
      ctx.stroke();
      return;
    }

    if (snapshotBeforeDrag.current) {
      ctx.putImageData(snapshotBeforeDrag.current, 0, 0);
    }

    ctx.strokeStyle = color;
    ctx.lineWidth = strokeWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const w = coords.x - startPos.x;
    const h = coords.y - startPos.y;

    if (tool === 'rect') {
      ctx.strokeRect(startPos.x, startPos.y, w, h);
    } else if (tool === 'circle') {
      ctx.beginPath();
      ctx.ellipse(
        startPos.x + w / 2,
        startPos.y + h / 2,
        Math.abs(w / 2),
        Math.abs(h / 2),
        0,
        0,
        2 * Math.PI
      );
      ctx.stroke();
    } else if (tool === 'arrow') {
      drawArrow(ctx, startPos.x, startPos.y, coords.x, coords.y, strokeWidth);
    } else if (tool === 'blur') {
      ctx.save();
      ctx.fillStyle = 'rgba(15, 23, 42, 0.94)';
      ctx.fillRect(startPos.x, startPos.y, w, h);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.5)';
      ctx.lineWidth = 2;
      ctx.strokeRect(startPos.x, startPos.y, w, h);
      ctx.restore();
    }
  };

  const handlePointerUp = () => {
    if (!isDrawing) return;
    setIsDrawing(false);
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    try {
      const nextSnap = ctx.getImageData(0, 0, canvas.width, canvas.height);
      setHistory((prev) =>
        prev.length >= 10 ? [prev[0], ...prev.slice(-8), nextSnap] : [...prev, nextSnap]
      );
    } catch {
      // ignore if canvas is tainted
    }
  };

  const handleReset = () => {
    if (history.length <= 1) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const initial = history[0];
    ctx.putImageData(initial, 0, 0);
    setHistory([initial]);
  };

  const handleSaveAnnotated = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (corsTainted) {
      onSave(imageSrc);
      return;
    }
    try {
      let out = canvas.toDataURL('image/webp', 0.85);
      if (out.startsWith('data:image/png') || out.length > 260_000) {
        out = canvas.toDataURL('image/jpeg', 0.82);
      }
      if (out.length > 260_000) {
        out = canvas.toDataURL('image/jpeg', 0.72);
      }
      onSave(out);
    } catch {
      onSave(imageSrc);
    }
  };

  const canUndo = history.length > 1;

  return (
    <div
      className="fixed inset-0 z-[90] flex flex-col bg-[#070b14] text-white overflow-hidden overscroll-none select-none"
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label="עריכת תמונה"
    >
      {/* Compact Single-Row Top Bar (iOS / WhatsApp Markup Style) */}
      <header className="flex items-center justify-between gap-3 px-3.5 sm:px-5 py-3 pt-[max(0.75rem,env(safe-area-inset-top))] bg-slate-950/85 backdrop-blur-xl border-b border-white/10 shrink-0 z-20">
        <button
          type="button"
          onClick={onCancel}
          className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 text-slate-200 hover:text-white flex items-center justify-center transition cursor-pointer shrink-0"
          title="סגור ללא שמירה (Esc)"
          aria-label="סגור עורך תמונה"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2 min-w-0">
          <h2 className="text-sm sm:text-base font-extrabold tracking-tight text-white truncate">
            עריכת תמונה
          </h2>
          {canUndo && (
            <span className="px-2 py-0.5 rounded-full bg-blue-500/20 border border-blue-400/30 text-sky-300 text-[11px] font-mono font-bold tabular-nums">
              {history.length - 1}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={handleSaveAnnotated}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-blue-600 hover:bg-blue-500 active:scale-95 text-white text-xs sm:text-sm font-extrabold shadow-lg shadow-blue-600/30 transition cursor-pointer shrink-0"
        >
          <Check className="w-4 h-4 stroke-[2.5]" />
          <span>שמור סימון</span>
        </button>
      </header>

      {/* Clean Centered Canvas Stage (Zero Scrollbars!) */}
      <div className="flex-1 min-h-0 w-full flex items-center justify-center overflow-hidden p-3 sm:p-6">
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          className="max-w-full max-h-full object-contain rounded-2xl ring-1 ring-white/15 shadow-[0_24px_64px_rgba(0,0,0,0.7)] cursor-crosshair touch-none bg-slate-900"
        />
      </div>

      {/* Floating Rounded Bottom Glass Dark Dock */}
      <div className="shrink-0 px-3 sm:px-5 pt-1 pb-[max(1rem,env(safe-area-inset-bottom))] flex justify-center z-20">
        <div className="w-full sm:w-auto max-w-full flex flex-col sm:flex-row items-center justify-center gap-2 sm:gap-2.5 px-3 py-2.5 rounded-3xl bg-slate-900/90 backdrop-blur-xl border border-white/15 shadow-[0_18px_48px_rgba(0,0,0,0.6)]">
          {/* Drawing Tools */}
          <div className="flex items-center justify-center gap-1 sm:gap-1.5 w-full sm:w-auto">
            {TOOLS.map((t) => {
              const active = tool === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTool(t.id)}
                  className={`flex-1 sm:flex-initial flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-2xl text-[11px] sm:text-xs font-bold transition cursor-pointer ${
                    active
                      ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30'
                      : 'text-slate-300 hover:text-white hover:bg-white/10'
                  }`}
                  title={t.label}
                >
                  {t.icon}
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>

          <div className="hidden sm:block w-px h-6 bg-white/15 shrink-0" />

          {/* Compact Color Dots + Undo / Clear */}
          <div className="flex items-center justify-between sm:justify-center gap-3 w-full sm:w-auto pt-1.5 sm:pt-0 border-t sm:border-t-0 border-white/10">
            <div
              className={`flex items-center gap-2 px-1 transition-opacity ${
                tool === 'blur' ? 'opacity-35 pointer-events-none' : 'opacity-100'
              }`}
              aria-label="בחירת צבע"
            >
              {COLORS.map((c) => {
                const selected = color === c.value;
                return (
                  <button
                    key={c.value}
                    type="button"
                    onClick={() => setColor(c.value)}
                    style={{ backgroundColor: c.value }}
                    className={`w-6 h-6 rounded-full transition cursor-pointer ${
                      selected
                        ? 'ring-2 ring-white ring-offset-2 ring-offset-slate-900 scale-110'
                        : 'opacity-75 hover:opacity-100 hover:scale-105'
                    }`}
                    title={c.name}
                    aria-label={`צבע ${c.name}`}
                  />
                );
              })}
            </div>

            <div className="w-px h-5 bg-white/15 shrink-0" />

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleUndo}
                disabled={!canUndo}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-30 disabled:pointer-events-none text-slate-100 text-xs font-bold transition cursor-pointer"
                title="בטל פעולה אחרונה (Ctrl+Z)"
                aria-label="בטל פעולה אחרונה"
              >
                <Undo2 className="w-4 h-4" />
                <span className="hidden md:inline">בטל</span>
              </button>

              <button
                type="button"
                onClick={handleReset}
                disabled={!canUndo}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-rose-500/25 hover:text-rose-300 disabled:opacity-30 disabled:pointer-events-none text-slate-200 text-xs font-bold transition cursor-pointer"
                title="נקה את כל הסימונים"
                aria-label="נקה את כל הסימונים"
              >
                <Trash2 className="w-4 h-4" />
                <span className="hidden md:inline">נקה</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
