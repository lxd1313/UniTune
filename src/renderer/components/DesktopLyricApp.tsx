import { useEffect, useState } from 'react';
import { Pause, Play, SkipBack, SkipForward, X } from 'lucide-react';
import type { PlaybackSnapshot } from '@shared/types';

const INITIAL_SNAPSHOT: PlaybackSnapshot = {
  title: '合声 UniTune',
  artist: '',
  isPlaying: false,
  isFavorite: false,
  playMode: 'sequence',
  volume: 0.78,
  lyricText: '合声 UniTune · 桌面歌词',
  desktopLyricVisible: true,
  theme: 'shelf-dark',
};

export function DesktopLyricApp() {
  const [snap, setSnap] = useState<PlaybackSnapshot>(INITIAL_SNAPSHOT);

  useEffect(() => {
    void window.unitune.getPlaybackState().then(setSnap);
    return window.unitune.onPlaybackState(setSnap);
  }, []);

  const send = (cmd: Parameters<typeof window.unitune.sendTrayCommand>[0]) => {
    void window.unitune.sendTrayCommand(cmd);
  };

  return (
    <div className="group drag-region w-full h-full flex flex-col items-center justify-center px-6 py-2 rounded-2xl hover:bg-slate-950/55 transition select-none">
      {/* 悬停时显示顶部极简播控条 */}
      <div className="no-drag opacity-0 group-hover:opacity-100 transition flex items-center gap-2 mb-1 px-3 py-1 rounded-full bg-black/65 text-white text-xs backdrop-blur-md">
        <button
          type="button"
          onClick={() => send({ type: 'prev' })}
          className="p-1 hover:text-emerald-400 cursor-pointer"
          title="上一首"
        >
          <SkipBack className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => send({ type: 'play-pause' })}
          className="p-1 hover:text-emerald-400 cursor-pointer"
          title="播放 / 暂停"
        >
          {snap.isPlaying ? (
            <Pause className="w-3.5 h-3.5" />
          ) : (
            <Play className="w-3.5 h-3.5" />
          )}
        </button>
        <button
          type="button"
          onClick={() => send({ type: 'next' })}
          className="p-1 hover:text-emerald-400 cursor-pointer"
          title="下一首"
        >
          <SkipForward className="w-3.5 h-3.5" />
        </button>
        <span className="text-white/40">|</span>
        <button
          type="button"
          onClick={() => send({ type: 'toggle-desktop-lyric' })}
          className="p-1 hover:text-rose-400 cursor-pointer"
          title="关闭桌面歌词"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* 桌面歌词主行与翻译 */}
      <div className="text-center max-w-full">
        <div
          className="text-2xl md:text-3xl font-extrabold tracking-wide truncate px-2"
          style={{
            background: 'linear-gradient(90deg, #6ee7b7, #38bdf8, #a78bfa)',
            WebkitBackgroundClip: 'text',
            color: 'transparent',
            filter: 'drop-shadow(0 2px 6px rgba(0,0,0,0.92))',
          }}
        >
          {snap.lyricText || `${snap.title}${snap.artist ? ` - ${snap.artist}` : ''}`}
        </div>
        {snap.lyricTranslation && (
          <div
            className="text-sm font-medium text-white/90 truncate mt-0.5"
            style={{ textShadow: '0 1px 4px rgba(0,0,0,0.95)' }}
          >
            {snap.lyricTranslation}
          </div>
        )}
      </div>
    </div>
  );
}
