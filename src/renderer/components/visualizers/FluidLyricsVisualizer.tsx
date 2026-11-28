import { useEffect, useRef } from 'react';
import { Disc3 } from 'lucide-react';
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

export function FluidLyricsVisualizer({
  track,
  isPlaying,
  currentTime,
  lyrics,
  onSeek,
  lyricOffsetSec = 0,
  showTranslation = true,
}: Props) {
  const bgCanvasRef = useRef<HTMLCanvasElement>(null);
  const barCanvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let rafId = 0;
    let phase = 0;

    const draw = () => {
      const freq = audioEngine.getFrequencyData();
      let bass = 0;
      for (let i = 0; i < 12; i++) bass += freq[i] ?? 0;
      bass = bass / (12 * 255);
      const energy = isPlaying ? Math.max(0.18, bass) : 0.08;
      phase += 0.012 + energy * 0.035;

      // 1. 封面取色流体背景
      const bgCanvas = bgCanvasRef.current;
      if (bgCanvas) {
        const ctx = bgCanvas.getContext('2d');
        if (ctx) {
          const w = bgCanvas.width;
          const h = bgCanvas.height;
          const rootStyle = getComputedStyle(document.documentElement);
          const c1 = rootStyle.getPropertyValue('--cover-rgb-1').trim() || '56, 189, 248';
          const c2 = rootStyle.getPropertyValue('--cover-rgb-2').trim() || '129, 140, 248';
          const c3 = rootStyle.getPropertyValue('--cover-rgb-3').trim() || '244, 63, 94';

          ctx.fillStyle = '#090d1a';
          ctx.fillRect(0, 0, w, h);

          const blobs = [
            {
              x: w * (0.28 + 0.16 * Math.sin(phase)),
              y: h * (0.35 + 0.14 * Math.cos(phase * 0.8)),
              r: w * (0.45 + energy * 0.12),
              color: `rgba(${c1}, 0.55)`,
            },
            {
              x: w * (0.72 + 0.15 * Math.cos(phase * 0.7)),
              y: h * (0.36 + 0.18 * Math.sin(phase * 1.1)),
              r: w * (0.48 + energy * 0.12),
              color: `rgba(${c2}, 0.52)`,
            },
            {
              x: w * (0.5 + 0.18 * Math.sin(phase * 1.3)),
              y: h * (0.78 + 0.1 * Math.cos(phase)),
              r: w * (0.42 + energy * 0.1),
              color: `rgba(${c3}, 0.45)`,
            },
          ];

          for (const b of blobs) {
            const grad = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r);
            grad.addColorStop(0, b.color);
            grad.addColorStop(1, 'rgba(9, 13, 26, 0)');
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, w, h);
          }
        }
      }

      // 2. 封面下方律动频谱柱
      const barCanvas = barCanvasRef.current;
      if (barCanvas) {
        const ctx = barCanvas.getContext('2d');
        if (ctx) {
          const w = barCanvas.width;
          const h = barCanvas.height;
          ctx.clearRect(0, 0, w, h);

          const bars = 32;
          const gap = 4;
          const barW = (w - gap * (bars - 1)) / bars;

          for (let i = 0; i < bars; i++) {
            const raw = freq[i * 2] ?? 0;
            const ratio = isPlaying
              ? Math.max(0.1, raw / 255, 0.15 * Math.abs(Math.sin(phase * 2 + i * 0.35)))
              : 0.08;
            const barH = Math.max(6, ratio * (h - 6));
            const x = i * (barW + gap);
            const y = h - barH;

            const g = ctx.createLinearGradient(0, y, 0, h);
            g.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
            g.addColorStop(1, 'rgba(255, 160, 140, 0.55)');
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.roundRect(x, y, barW, barH, 4);
            ctx.fill();
          }
        }
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying]);

  return (
    <div className="relative w-full h-full overflow-hidden flex items-center justify-center bg-[#090d1a]">
      <canvas
        ref={bgCanvasRef}
        width={960}
        height={540}
        className="absolute inset-0 w-full h-full object-cover"
      />
      <div className="absolute inset-0 backdrop-blur-3xl bg-black/20" />

      <div className="relative z-10 w-full max-w-6xl h-full px-8 pt-16 pb-28 grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
        <div className="md:col-span-5 flex flex-col items-center text-center space-y-5">
          <div className="w-64 h-64 md:w-72 md:h-72 rounded-3xl overflow-hidden shadow-[0_24px_60px_rgba(0,0,0,0.55)] border border-white/15 bg-slate-900/70 flex items-center justify-center">
            {track.coverUrl ? (
              <img
                src={track.coverUrl}
                alt={track.title}
                className="w-full h-full object-cover"
              />
            ) : (
              <Disc3 className="w-20 h-20 text-white/40" />
            )}
          </div>

          <canvas
            ref={barCanvasRef}
            width={288}
            height={58}
            className="w-72 h-14"
          />

          <div className="space-y-1 max-w-xs">
            <h2 className="text-2xl font-bold text-white truncate">{track.title}</h2>
            <p className="text-sm text-white/75 truncate">
              {track.artists.join(' / ')} · {track.album}
            </p>
          </div>
        </div>

        <div className="md:col-span-7 h-[64vh]">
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
  );
}
