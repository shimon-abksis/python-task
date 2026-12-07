import React, { useEffect, useState } from 'react';
import { Film, Play } from 'lucide-react';
import { getMediaInfo } from '../utils/mediaUtils';

interface MediaThumbnailProps {
  src: string;
  alt?: string;
  className?: string;
  mediaClassName?: string;
  objectFit?: 'contain' | 'cover';
  compact?: boolean;
  showBadge?: boolean;
}

/**
 * רכיב תצוגה מקדימה אחיד ומאובטח לתמונות, GIF מונפש וסרטונים (Google Drive / קליפ ישיר).
 * עבור וידאו מציג thumbnail או פריים ראשון + כפתור Play בולט ו-fallback אלגנטי אם Drive עדיין מעבד תצוגה מקדימה.
 */
export const MediaThumbnail: React.FC<MediaThumbnailProps> = ({
  src,
  alt,
  className = 'w-full h-full',
  mediaClassName = '',
  objectFit = 'contain',
  compact = false,
  showBadge = true
}) => {
  const info = getMediaInfo(src);
  const [thumbFailed, setThumbFailed] = useState(false);

  useEffect(() => {
    setThumbFailed(false);
  }, [src]);

  if (!info) return null;

  const fitClass = objectFit === 'cover' ? 'w-full h-full object-cover' : 'max-w-full max-h-full object-contain';

  if (info.isVideo) {
    return (
      <div className={`relative flex items-center justify-center overflow-hidden bg-slate-950 ${className}`}>
        {info.kind === 'drive-video' ? (
          info.thumbnailUrl && !thumbFailed ? (
            <img
              src={info.thumbnailUrl}
              alt={alt || 'תצוגה מקדימה של סרטון'}
              loading="lazy"
              decoding="async"
              onError={() => setThumbFailed(true)}
              className={`${fitClass} ${mediaClassName}`}
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-slate-800 via-slate-900 to-indigo-950 text-slate-300 select-none">
              <Film className={compact ? 'w-4 h-4 opacity-45' : 'w-8 h-8 opacity-40'} aria-hidden="true" />
            </div>
          )
        ) : (
          <video
            src={info.safeUrl}
            preload="metadata"
            muted
            playsInline
            className={`${fitClass} pointer-events-none ${mediaClassName}`}
          />
        )}

        {/* Prominent Play Overlay */}
        <span
          className="pointer-events-none absolute inset-0 flex items-center justify-center bg-slate-950/25 group-hover/img:bg-slate-950/40 group-hover/thumb:bg-slate-950/40 group-hover/vthumb:bg-slate-950/40 transition-colors"
          aria-hidden="true"
        >
          <span
            className={`rounded-full bg-slate-950/80 border border-white/35 text-white flex items-center justify-center shadow-lg transition-transform duration-150 group-hover/img:scale-110 group-hover/thumb:scale-110 group-hover/vthumb:scale-110 ${
              compact ? 'w-6 h-6' : 'w-11 h-11'
            }`}
          >
            <Play
              className={`${compact ? 'w-3 h-3' : 'w-5 h-5'} fill-white text-white translate-x-[-1px]`}
            />
          </span>
        </span>

        {/* Video Pill Badge */}
        {showBadge && !compact && (
          <span
            className="pointer-events-none absolute bottom-1.5 right-1.5 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-slate-950/85 border border-white/15 text-[10px] font-extrabold text-white shadow-xs"
            aria-hidden="true"
          >
            <Film className="w-2.5 h-2.5 text-sky-400" />
            <span>וידאו</span>
          </span>
        )}
      </div>
    );
  }

  return (
    <div className={`relative flex items-center justify-center overflow-hidden ${className}`}>
      <img
        src={info.safeUrl}
        alt={alt || (info.isGif ? 'אנימציית GIF' : 'צילום מסך')}
        loading="lazy"
        decoding="async"
        className={`${fitClass} ${mediaClassName}`}
      />
      {info.isGif && showBadge && (
        <span
          className={`pointer-events-none absolute bottom-1 right-1 rounded bg-slate-950/85 border border-sky-400/40 text-sky-300 font-mono font-black tracking-wide shadow-xs ${
            compact ? 'text-[8px] px-1 py-0' : 'text-[10px] px-1.5 py-0.5'
          }`}
          aria-hidden="true"
        >
          GIF
        </span>
      )}
    </div>
  );
};
