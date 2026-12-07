import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  Repeat,
  Maximize,
  Minimize,
  Loader2
} from 'lucide-react';
import {
  VIDEO_CONTROLS_AUTO_HIDE_MS,
  formatVideoDuration,
  getNextPlaybackRate
} from '../utils/mediaUtils';

interface CustomVideoPlayerProps {
  src: string;
  poster?: string;
  fullscreenTrigger?: number;
  onFullscreenChange?: (isFs: boolean) => void;
  onError?: () => void;
}

/**
 * נגן וידאו יוקרתי ומותאם-אישית של צב מן:
 * - תומך אוטומטית בסרטוני מובייל אנכיים (9:16) ומחשב אופקיים (16:9) ב-object-contain ללא חיתוך
 * - פקדים מלוטשים הנעלמים אחרי 2.5 שניות בזמן ניגון (ללא החשכת הסרטון)
 * - בקרת מהירות ל-QA (0.5x הילוך איטי / 1x / 1.5x / 2x), לולאה, השתקה ומסך מלא מקומי (כולל iOS Safari)
 */
export const CustomVideoPlayer: React.FC<CustomVideoPlayerProps> = ({
  src,
  poster,
  fullscreenTrigger = 0,
  onFullscreenChange,
  onError
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hideTimerRef = useRef<number | null>(null);
  const isHoveringControlsRef = useRef(false);
  const isSeekingRef = useRef(false);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [isLoop, setIsLoop] = useState(false);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const clearHideTimer = useCallback(() => {
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  const scheduleAutoHide = useCallback(
    (currentlyPlaying: boolean) => {
      clearHideTimer();
      if (!currentlyPlaying) {
        setControlsVisible(true);
        return;
      }
      hideTimerRef.current = window.setTimeout(() => {
        if (!isHoveringControlsRef.current && !isSeekingRef.current) {
          setControlsVisible(false);
        }
      }, VIDEO_CONTROLS_AUTO_HIDE_MS);
    },
    [clearHideTimer]
  );

  const revealControls = useCallback(
    (playingOverride?: boolean) => {
      setControlsVisible(true);
      const playingNow =
        playingOverride !== undefined
          ? playingOverride
          : Boolean(videoRef.current && !videoRef.current.paused);
      scheduleAutoHide(playingNow);
    },
    [scheduleAutoHide]
  );

  useEffect(() => {
    return () => clearHideTimer();
  }, [clearHideTimer]);

  // Reset player state cleanly when source changes
  useEffect(() => {
    setIsPlaying(false);
    setIsBuffering(true);
    setCurrentTime(0);
    setDuration(0);
    setControlsVisible(true);
    clearHideTimer();
  }, [src, clearHideTimer]);

  // Sync playbackRate onto <video>
  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate, src]);

  // Track Fullscreen state
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const handleFsChange = () => {
      const active = Boolean(
        containerRef.current && document.fullscreenElement === containerRef.current
      );
      setIsFullscreen(active);
      onFullscreenChange?.(active);
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, [onFullscreenChange]);

  const toggleFullscreen = useCallback(() => {
    if (typeof document === 'undefined') return;
    const container = containerRef.current;
    const videoEl = videoRef.current as
      | (HTMLVideoElement & { webkitEnterFullscreen?: () => void })
      | null;

    if (container && document.fullscreenElement === container) {
      document.exitFullscreen?.().catch(() => {});
      return;
    }

    if (container && typeof container.requestFullscreen === 'function') {
      container.requestFullscreen().catch(() => {
        videoEl?.webkitEnterFullscreen?.();
      });
      return;
    }

    videoEl?.webkitEnterFullscreen?.();
  }, []);

  // Respond to external Fullscreen button / F key trigger from Lightbox top bar
  const lastTriggerRef = useRef(fullscreenTrigger);
  useEffect(() => {
    if (fullscreenTrigger !== lastTriggerRef.current) {
      lastTriggerRef.current = fullscreenTrigger;
      toggleFullscreen();
    }
  }, [fullscreenTrigger, toggleFullscreen]);

  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused || v.ended) {
      const p = v.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          setIsPlaying(false);
          setControlsVisible(true);
        });
      }
      revealControls(true);
    } else {
      v.pause();
      revealControls(false);
    }
  }, [revealControls]);

  const toggleMute = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    const next = !v.muted;
    v.muted = next;
    setIsMuted(next);
    revealControls();
  }, [revealControls]);

  const cycleSpeed = useCallback(() => {
    setPlaybackRate((prev) => getNextPlaybackRate(prev));
    revealControls();
  }, [revealControls]);

  const toggleLoop = useCallback(() => {
    setIsLoop((prev) => !prev);
    revealControls();
  }, [revealControls]);

  // Keyboard Space to play/pause while player is active
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.key === ' ') {
        e.preventDefault();
        togglePlay();
      } else if (e.code === 'KeyM') {
        e.preventDefault();
        toggleMute();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [togglePlay, toggleMute]);

  const handleSeekChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextTime = Number(e.target.value);
    setCurrentTime(nextTime);
    if (videoRef.current && Number.isFinite(nextTime)) {
      videoRef.current.currentTime = nextTime;
    }
  };

  const progressPct =
    duration > 0 && Number.isFinite(duration)
      ? Math.max(0, Math.min(100, (currentTime / duration) * 100))
      : 0;

  return (
    <div
      ref={containerRef}
      onMouseMove={() => revealControls()}
      onTouchStart={() => revealControls()}
      onClick={togglePlay}
      className={`relative flex items-center justify-center bg-black overflow-hidden select-none cursor-pointer ${
        isFullscreen ? 'w-screen h-screen rounded-none' : 'w-full h-full'
      }`}
    >
      <video
        ref={videoRef}
        key={src}
        src={src}
        poster={poster}
        playsInline
        preload="metadata"
        loop={isLoop}
        muted={isMuted}
        onLoadedMetadata={(e) => {
          const v = e.currentTarget;
          v.playbackRate = playbackRate;
          if (Number.isFinite(v.duration) && v.duration > 0) {
            setDuration(v.duration);
          }
          setIsBuffering(false);
        }}
        onDurationChange={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) {
            setDuration(d);
          }
        }}
        onTimeUpdate={(e) => {
          if (!isSeekingRef.current) {
            setCurrentTime(e.currentTarget.currentTime || 0);
          }
        }}
        onPlay={() => {
          setIsPlaying(true);
          setIsBuffering(false);
          scheduleAutoHide(true);
        }}
        onPause={() => {
          setIsPlaying(false);
          clearHideTimer();
          setControlsVisible(true);
        }}
        onEnded={() => {
          if (!isLoop) {
            setIsPlaying(false);
            clearHideTimer();
            setControlsVisible(true);
          }
        }}
        onWaiting={() => setIsBuffering(true)}
        onLoadedData={() => setIsBuffering(false)}
        onCanPlay={() => setIsBuffering(false)}
        onError={() => {
          setIsBuffering(false);
          onError?.();
        }}
        className="w-full h-full object-contain bg-black"
      />

      {/* Buffering Spinner (only when actually loading frames — never darkens playing video) */}
      {isBuffering && (
        <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center gap-2.5 bg-slate-950/60 backdrop-blur-[2px] text-white">
          <Loader2 className="w-9 h-9 animate-spin text-sky-400" />
          <span className="text-xs sm:text-sm font-bold text-slate-200">
            טוען סרטון באיכות מלאה...
          </span>
        </div>
      )}

      {/* Exact Dead-Center Circular Play / Pause Button (only shown when paused or briefly on hover/tap — zero full-screen dimming!) */}
      {!isBuffering && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            togglePlay();
          }}
          aria-label={isPlaying ? 'השהה סרטון' : 'נגן סרטון'}
          className={`absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-20 w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-slate-950/70 hover:bg-blue-600/90 backdrop-blur-md border border-white/30 text-white shadow-[0_14px_40px_rgba(0,0,0,0.55)] flex items-center justify-center transition-all duration-200 cursor-pointer ${
            !isPlaying || controlsVisible
              ? 'opacity-100 scale-100'
              : 'opacity-0 scale-90 pointer-events-none'
          }`}
        >
          {isPlaying ? (
            <Pause className="w-7 h-7 sm:w-8 sm:h-8 fill-white text-white" />
          ) : (
            <Play className="w-7 h-7 sm:w-8 sm:h-8 fill-white text-white translate-x-[2px]" />
          )}
        </button>
      )}

      {/* Sleek Auto-Hiding Bottom Control Bar (fades out after 2.5s while playing) */}
      <div
        dir="ltr"
        onClick={(e) => e.stopPropagation()}
        onTouchStart={(e) => {
          e.stopPropagation();
          revealControls();
        }}
        onTouchEnd={(e) => e.stopPropagation()}
        onMouseEnter={() => {
          isHoveringControlsRef.current = true;
          setControlsVisible(true);
          clearHideTimer();
        }}
        onMouseLeave={() => {
          isHoveringControlsRef.current = false;
          if (isPlaying) scheduleAutoHide(true);
        }}
        className={`absolute inset-x-0 bottom-0 z-20 px-3 sm:px-5 pb-3 pt-10 bg-gradient-to-t from-black/85 via-black/40 to-transparent transition-all duration-300 ${
          controlsVisible || !isPlaying
            ? 'opacity-100 translate-y-0'
            : 'opacity-0 translate-y-3 pointer-events-none'
        }`}
      >
        {/* Smooth Interactive Seek Bar */}
        <div className="relative w-full h-5 flex items-center group/seek mb-1.5">
          <div className="w-full h-1.5 group-hover/seek:h-2 rounded-full bg-white/25 overflow-hidden transition-all">
            <div
              style={{ width: `${progressPct}%` }}
              className="h-full rounded-full bg-gradient-to-r from-sky-400 to-blue-500"
            />
          </div>
          <div
            style={{ left: `${progressPct}%` }}
            className="pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-white shadow-md ring-2 ring-sky-400/70 scale-90 group-hover/seek:scale-110 transition-transform"
          />
          <input
            type="range"
            min={0}
            max={duration > 0 ? duration : 0}
            step={0.05}
            value={Math.min(currentTime, duration || 0)}
            disabled={duration <= 0}
            onPointerDown={() => {
              isSeekingRef.current = true;
              clearHideTimer();
            }}
            onPointerUp={() => {
              isSeekingRef.current = false;
              if (isPlaying) scheduleAutoHide(true);
            }}
            onChange={handleSeekChange}
            aria-label="פס התקדמות סרטון"
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
          />
        </div>

        {/* Bottom Action Buttons Row */}
        <div className="flex items-center justify-between gap-2 text-white">
          {/* Left: Play/Pause, Mute, Timer */}
          <div className="flex items-center gap-1.5 sm:gap-2.5">
            <button
              type="button"
              onClick={togglePlay}
              className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition cursor-pointer"
              title={isPlaying ? 'השהה (רווח)' : 'נגן (רווח)'}
              aria-label={isPlaying ? 'השהה' : 'נגן'}
            >
              {isPlaying ? (
                <Pause className="w-4 h-4 fill-white" />
              ) : (
                <Play className="w-4 h-4 fill-white translate-x-[1px]" />
              )}
            </button>

            <button
              type="button"
              onClick={toggleMute}
              className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition cursor-pointer"
              title={isMuted ? 'בטל השתקה (M)' : 'השתק (M)'}
              aria-label={isMuted ? 'בטל השתקה' : 'השתק'}
            >
              {isMuted ? (
                <VolumeX className="w-4 h-4 text-rose-400" />
              ) : (
                <Volume2 className="w-4 h-4" />
              )}
            </button>

            <span className="text-[11px] sm:text-xs font-mono font-bold tabular-nums text-white/95 select-none">
              {formatVideoDuration(currentTime)}
              {duration > 0 ? ` / ${formatVideoDuration(duration)}` : ''}
            </span>
          </div>

          {/* Right: QA Speed (0.5x / 1x / 1.5x / 2x), Loop, Fullscreen */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={cycleSpeed}
              className={`px-2.5 h-8 rounded-full text-[11px] sm:text-xs font-mono font-extrabold border transition cursor-pointer ${
                playbackRate !== 1
                  ? 'bg-sky-500/25 border-sky-400/60 text-sky-300'
                  : 'bg-white/10 hover:bg-white/20 border-white/15 text-white'
              }`}
              title="מהירות ניגון לבדיקות QA (0.5x הילוך איטי / 1x / 1.5x / 2x)"
              aria-label={`מהירות ניגון ${playbackRate}x`}
            >
              {playbackRate}x
            </button>

            <button
              type="button"
              onClick={toggleLoop}
              className={`w-8 h-8 rounded-full border flex items-center justify-center transition cursor-pointer ${
                isLoop
                  ? 'bg-emerald-500/25 border-emerald-400/60 text-emerald-300'
                  : 'bg-white/10 hover:bg-white/20 border-white/15 text-white'
              }`}
              title={isLoop ? 'בטל ניגון בלולאה' : 'נגן בלולאה'}
              aria-label="ניגון בלולאה"
            >
              <Repeat className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={toggleFullscreen}
              className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 flex items-center justify-center transition cursor-pointer"
              title={isFullscreen ? 'צא ממסך מלא (F)' : 'מסך מלא (F)'}
              aria-label={isFullscreen ? 'צא ממסך מלא' : 'מסך מלא'}
            >
              {isFullscreen ? (
                <Minimize className="w-4 h-4" />
              ) : (
                <Maximize className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
