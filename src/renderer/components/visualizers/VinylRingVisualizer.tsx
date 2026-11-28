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

export function VinylRingVisualizer({
  track,
  isPlaying,
  currentTime,
  lyrics,
  onSeek,
  lyricOffsetSec = 0,
  showTranslation = true,
}: Props) {
  const ringCanvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let rafId = 0;
    let tick = 0;

    const draw = () => {
      const canvas = ringCanvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const size = canvas.width;
          const cx = size / 2;
          const cy = size / 2;
          const radius = size * 0.37;
          ctx.clearRect(0, 0, size, size);

          const freq = audioEngine.getFrequencyData();
          tick += isPlaying ? 0.04 : 0.008;

          const points = 96;
          ctx.beginPath();
          for (let i = 0; i <= points; i++) {
            const idx = i % points;
            const angle = (idx / points) * Math.PI * 2 - Math.PI / 2;
            const val = freq[idx % 64] ?? 0;
            const amp = isPlaying
              ? Math.max(4, (val / 255) * 32 + 4 * Math.sin(tick + idx * 0.3))
              : 3;
            const r = radius + amp;
            const x = cx + Math.cos(angle) * r;
            const y = cy + Math.sin(angle) * r;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.closePath();

          const grad = ctx.createLinearGradient(0, 0, size, size);
          grad.addColorStop(0, '#38bdf8');
          grad.addColorStop(0.5, '#a855f7');
          grad.addColorStop(1, '#f43f5e');
          ctx.strokeStyle = grad;
          ctx.lineWidth = 3;
          ctx.shadowBlur = 16;
          ctx.shadowColor = '#38bdf8';
          ctx.stroke();
          ctx.shadowBlur = 0;
        }
      }
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying]);

  return (
    <div
      className="relative w-full h-full overflow-hidden flex items-center justify-center bg-[#070b14]"
      style={{
        backgroundImage:
          'radial-gradient(circle at 28% 45%, rgba(var(--cover-rgb-1), 0.28), #070b14 68%)',
      }}
    >
      <div className="relative z-10 w-full max-w-6xl h-full px-8 pt-16 pb-28 grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
        <div className="md:col-span-6 flex flex-col items-center justify-center relative">
          {/* 唱针（播放时落针，暂停时抬针） */}
          <div
            className="absolute top-2 right-14 z-20 origin-top-right transition-transform duration-500 pointer-events-none"
            style={{ transform: isPlaying ? 'rotate(18deg)' : 'rotate(-6deg)' }}
          >
            <div className="w-5 h-5 rounded-full bg-slate-300 border-2 border-slate-500 shadow" />
            <div className="w-1.5 h-32 mx-auto bg-gradient-to-b from-slate-200 to-slate-500 rounded-full shadow-lg" />
            <div className="w-3 h-5 mx-auto bg-slate-400 rounded-sm -mt-1" />
          </div>

          <div className="relative w-80 h-80 md:w-96 md:h-96 flex items-center justify-center">
            <canvas
              ref={ringCanvasRef}
              width={420}
              height={420}
              className="absolute inset-0 w-full h-full"
            />
            <div
              className={`w-64 h-64 md:w-72 md:h-72 rounded-full p-8 shadow-[0_20px_70px_rgba(0,0,0,0.85)] border border-white/10 flex items-center justify-center vinyl-spin ${
                isPlaying ? '' : 'vinyl-paused'
              }`}
              style={{
                background:
                  'repeating-radial-gradient(circle, #0e1118 0px, #0e1118 3px, #171c26 4px, #0e1118 6px)',
              }}
            >
              <div className="w-28 h-28 rounded-full overflow-hidden border-4 border-slate-900 shadow-inner bg-slate-800 flex items-center justify-center">
                {track.coverUrl ? (
                  <img
                    src={track.coverUrl}
                    alt={track.title}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-8 h-8 rounded-full bg-sky-400" />
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="md:col-span-6 h-[64vh] flex flex-col">
          <div className="px-4 pb-3 border-b border-white/10">
            <h2 className="text-2xl font-bold text-white truncate">{track.title}</h2>
            <p className="text-sm text-white/70 truncate">
              {track.artists.join(' / ')} · {track.album}
            </p>
          </div>
          <div className="flex-1 min-h-0">
            <LyricRoll
              lines={lyrics}
              currentTime={currentTime}
              onSeek={onSeek}
              variant="amll"
              offsetSec={lyricOffsetSec}
              showTranslation={showTranslation}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
