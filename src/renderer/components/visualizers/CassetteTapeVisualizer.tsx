import { useEffect, useRef } from 'react';
import type { LyricLine, Track } from '@shared/types';
import { audioEngine } from '../../audio/audioEngine';
import { LyricRoll } from './LyricRoll';

interface Props {
  track: Track;
  isPlaying: boolean;
  currentTime: number;
  lyrics: LyricLine[];
  onSeek: (sec: number) => void;
  lyricOffsetSec?: number;
  showTranslation?: boolean;
}

export function CassetteTapeVisualizer({
  track,
  isPlaying,
  currentTime,
  lyrics,
  onSeek,
  lyricOffsetSec = 0,
  showTranslation = true,
}: Props) {
  const leftBarRef = useRef<HTMLDivElement>(null);
  const rightBarRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let rafId = 0;
    const loop = () => {
      const freq = audioEngine.getFrequencyData();
      let left = 0;
      let right = 0;
      for (let i = 0; i < 16; i++) left += freq[i] ?? 0;
      for (let i = 16; i < 36; i++) right += freq[i] ?? 0;
      const lPct = isPlaying ? Math.max(15, Math.min(98, (left / (16 * 255)) * 135)) : 8;
      const rPct = isPlaying ? Math.max(15, Math.min(98, (right / (20 * 255)) * 145)) : 8;
      if (leftBarRef.current) leftBarRef.current.style.width = `${lPct}%`;
      if (rightBarRef.current) rightBarRef.current.style.width = `${rPct}%`;
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying]);

  return (
    <div
      className="relative w-full h-full overflow-hidden flex flex-col items-center justify-center px-8 pt-16 pb-28 gap-6 bg-[#1b1714]"
      style={{
        background:
          'linear-gradient(155deg, #1b1714 0%, #261e19 45%, #11151d 100%)',
      }}
    >
      {/* 拟物卡带机身 */}
      <div className="w-full max-w-xl rounded-3xl p-6 bg-gradient-to-b from-zinc-800 to-zinc-900 border-2 border-zinc-700/80 shadow-[0_30px_70px_rgba(0,0,0,0.75)] space-y-5">
        <div className="rounded-2xl p-4 bg-gradient-to-r from-amber-200 via-orange-200 to-rose-200 text-zinc-900 shadow-inner">
          <div className="flex items-center justify-between text-[11px] font-mono font-bold tracking-wider border-b border-zinc-900/20 pb-1.5">
            <span>UNITUNE TYPE-II CHROME 90</span>
            <span>HIGH BIAS 70μs</span>
          </div>
          <div className="py-2">
            <div className="text-lg font-extrabold truncate">{track.title}</div>
            <div className="text-xs font-medium text-zinc-700 truncate">
              {track.artists.join(' / ')} — {track.album}
            </div>
          </div>

          {/* 磁带双转轴窗口 */}
          <div className="mt-2 rounded-xl bg-zinc-900/90 px-8 py-3 flex items-center justify-between">
            {[0, 1].map((reel) => (
              <div
                key={reel}
                className={`w-14 h-14 rounded-full border-4 border-zinc-500 bg-zinc-800 flex items-center justify-center vinyl-spin ${
                  isPlaying ? '' : 'vinyl-paused'
                }`}
                style={{ animationDuration: '5.5s' }}
              >
                <div className="w-5 h-5 rounded-full bg-zinc-200 flex items-center justify-center">
                  <div className="w-2 h-2 rounded-full bg-zinc-900" />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* 双声道 VU 电平表（直接更新 DOM 宽度，避免 60fps React 重渲染） */}
        <div className="space-y-2 font-mono text-[11px] text-amber-300/90">
          <div className="flex items-center gap-3">
            <span className="w-10">L CH</span>
            <div className="flex-1 h-2.5 rounded-full bg-black/60 overflow-hidden p-0.5">
              <div
                ref={leftBarRef}
                className="h-full rounded-full transition-[width] duration-75"
                style={{
                  width: '12%',
                  background:
                    'linear-gradient(90deg, #10b981 0%, #f59e0b 70%, #ef4444 100%)',
                }}
              />
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className="w-10">R CH</span>
            <div className="flex-1 h-2.5 rounded-full bg-black/60 overflow-hidden p-0.5">
              <div
                ref={rightBarRef}
                className="h-full rounded-full transition-[width] duration-75"
                style={{
                  width: '12%',
                  background:
                    'linear-gradient(90deg, #10b981 0%, #f59e0b 70%, #ef4444 100%)',
                }}
              />
            </div>
          </div>
        </div>
      </div>

      <div className="w-full max-w-2xl h-48">
        <LyricRoll
          lines={lyrics}
          currentTime={currentTime}
          onSeek={onSeek}
          variant="focus"
          offsetSec={lyricOffsetSec}
          showTranslation={showTranslation}
        />
      </div>
    </div>
  );
}
