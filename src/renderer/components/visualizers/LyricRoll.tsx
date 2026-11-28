import { useEffect, useMemo, useRef } from 'react';
import { findActiveLyricIndex } from '@shared/lyrics';
import type { LyricLine } from '@shared/types';

interface LyricRollProps {
  lines: LyricLine[];
  currentTime: number;
  onSeek: (sec: number) => void;
  variant?: 'amll' | 'compact' | 'focus';
  offsetSec?: number;
  showTranslation?: boolean;
}

export function LyricRoll({
  lines,
  currentTime,
  onSeek,
  variant = 'amll',
  offsetSec = 0,
  showTranslation = true,
}: LyricRollProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const activeIdx = useMemo(
    () => findActiveLyricIndex(lines, currentTime, offsetSec),
    [lines, currentTime, offsetSec]
  );

  useEffect(() => {
    if (activeIdx < 0) return;
    const el = itemRefs.current[activeIdx];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [activeIdx]);

  if (lines.length === 0) {
    return (
      <div className="h-full flex flex-col items-center justify-center text-white/60 text-sm gap-2">
        <div className="text-base font-medium text-white/80">纯音乐或暂无滚动歌词</div>
        <div>享受此刻旋律与实时音频律动（可点击顶部「搜词」手动匹配）</div>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="h-full overflow-y-auto scroller px-4 py-28 space-y-5"
    >
      {lines.map((line, idx) => {
        const dist = Math.abs(idx - activeIdx);
        const active = idx === activeIdx;
        const blurPx =
          variant === 'amll' ? (active ? 0 : Math.min(3.2, dist * 0.85)) : 0;
        const opacity = active ? 1 : Math.max(0.26, 0.72 - dist * 0.14);

        return (
          <button
            key={`${line.timeSec}-${idx}`}
            ref={(el) => {
              itemRefs.current[idx] = el;
            }}
            type="button"
            onClick={() => onSeek(Math.max(0, line.timeSec - offsetSec))}
            className={`w-full block transition-all duration-300 cursor-pointer ${
              variant === 'focus' ? 'text-center' : 'text-left'
            }`}
            style={{
              opacity,
              filter: blurPx > 0 ? `blur(${blurPx}px)` : 'none',
              transform: active ? 'scale(1.03)' : 'scale(0.98)',
            }}
          >
            <div
              className={`font-bold leading-snug ${
                variant === 'focus'
                  ? active
                    ? 'text-3xl md:text-4xl text-white'
                    : 'text-xl text-white/75'
                  : active
                    ? 'text-2xl md:text-3xl text-white drop-shadow'
                    : 'text-lg md:text-xl text-white/80'
              }`}
            >
              {line.text}
            </div>
            {showTranslation && line.translation && (
              <div className="text-sm text-white/65 mt-1">{line.translation}</div>
            )}
          </button>
        );
      })}
    </div>
  );
}
