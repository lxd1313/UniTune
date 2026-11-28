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

export function ParticleFocusVisualizer({
  track,
  isPlaying,
  currentTime,
  lyrics,
  onSeek,
  lyricOffsetSec = 0,
  showTranslation = true,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const particles = Array.from({ length: 72 }, () => ({
      x: Math.random(),
      y: Math.random(),
      vx: (Math.random() - 0.5) * 0.0012,
      vy: (Math.random() - 0.5) * 0.0012,
      size: 1.5 + Math.random() * 2.5,
    }));

    let rafId = 0;
    const draw = () => {
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const w = canvas.width;
          const h = canvas.height;
          ctx.fillStyle = 'rgba(5, 8, 18, 0.25)';
          ctx.fillRect(0, 0, w, h);

          const freq = audioEngine.getFrequencyData();
          let avg = 0;
          for (let i = 0; i < 24; i++) avg += freq[i] ?? 0;
          const pulse = isPlaying ? 1 + (avg / (24 * 255)) * 2.4 : 0.8;

          for (const p of particles) {
            p.x = (p.x + p.vx * pulse + 1) % 1;
            p.y = (p.y + p.vy * pulse + 1) % 1;
            const px = p.x * w;
            const py = p.y * h;
            ctx.beginPath();
            ctx.arc(px, py, p.size * (0.8 + pulse * 0.4), 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(125, 211, 252, 0.72)';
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
    <div className="relative w-full h-full overflow-hidden flex flex-col items-center justify-center bg-[#050812]">
      <canvas
        ref={canvasRef}
        width={1280}
        height={720}
        className="absolute inset-0 w-full h-full object-cover"
      />
      <div className="relative z-10 w-full max-w-4xl h-full px-8 pt-20 pb-28 flex flex-col items-center">
        <div className="text-center space-y-1 mb-4">
          <h2 className="text-2xl font-bold text-white">{track.title}</h2>
          <p className="text-sm text-white/65">{track.artists.join(' / ')}</p>
        </div>
        <div className="flex-1 w-full min-h-0">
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
    </div>
  );
}
