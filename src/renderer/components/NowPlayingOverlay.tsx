import { useEffect, useState } from 'react';
import {
  ChevronDown,
  Disc,
  Heart,
  Pause,
  Play,
  RefreshCcw,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Sparkles,
  TvMinimalPlay,
  Waves,
} from 'lucide-react';
import type { VisualizerMode } from '@shared/types';
import { useAppStore } from '../store/useAppStore';
import { formatTime, SourceBadge } from './SourceBadge';
import { CassetteTapeVisualizer } from './visualizers/CassetteTapeVisualizer';
import { FluidLyricsVisualizer } from './visualizers/FluidLyricsVisualizer';
import { ParticleFocusVisualizer } from './visualizers/ParticleFocusVisualizer';
import { VinylRingVisualizer } from './visualizers/VinylRingVisualizer';

const MODES: Array<{
  id: VisualizerMode;
  label: string;
  icon: typeof Waves;
}> = [
  { id: 'fluid-lyrics', label: '流体歌词', icon: Waves },
  { id: 'vinyl-ring', label: '黑胶声波', icon: Disc },
  { id: 'cassette-tape', label: '复古磁带', icon: TvMinimalPlay },
  { id: 'particle-focus', label: '星空专注', icon: Sparkles },
];

export function NowPlayingOverlay() {
  const [draggingTime, setDraggingTime] = useState<number | null>(null);
  const {
    nowPlayingOpen,
    setNowPlayingOpen,
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    lyrics,
    config,
    customPlaylists,
    replacedNotice,
    setVisualizer,
    togglePlay,
    playPrev,
    playNext,
    seek,
    tryManualReplace,
    toggleFavoriteCurrent,
    cyclePlayMode,
  } = useAppStore();

  useEffect(() => {
    if (!nowPlayingOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setNowPlayingOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [nowPlayingOpen, setNowPlayingOpen]);

  if (!nowPlayingOpen || !currentTrack) return null;

  const mode = config?.visualizer ?? 'fluid-lyrics';
  const playMode = config?.playMode ?? 'sequence';
  const maxDur = duration || currentTrack.durationSec || 0;
  const displayTime = draggingTime ?? currentTime;
  const favPlaylist = customPlaylists.find((p) => p.uid === 'mix:favorites');
  const isFavorite = Boolean(favPlaylist?.tracks?.some((t) => t.uid === currentTrack.uid));

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#070b14] no-drag">
      {/* 顶栏：收起按钮 + 4 套动效一键切换胶囊（全部显式 no-drag，避免被 Electron 拖动区拦截点击） */}
      <div className="no-drag absolute top-0 inset-x-0 z-30 px-6 py-4 flex items-center justify-between">
        <button
          type="button"
          onClick={() => setNowPlayingOpen(false)}
          className="no-drag px-3.5 py-1.5 rounded-full bg-black/55 hover:bg-black/75 text-white text-xs font-medium flex items-center gap-1.5 backdrop-blur-md border border-white/20 cursor-pointer shadow-lg"
        >
          <ChevronDown className="w-4 h-4" />
          <span>收起播放页</span>
        </button>

        <div className="no-drag flex items-center gap-1 p-1 rounded-full bg-black/55 backdrop-blur-xl border border-white/15">
          {MODES.map((m) => {
            const Icon = m.icon;
            const active = mode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => void setVisualizer(m.id)}
                className="no-drag px-3 py-1.5 rounded-full text-xs font-medium flex items-center gap-1.5 transition cursor-pointer"
                style={{
                  background: active ? 'rgba(255,255,255,0.92)' : 'transparent',
                  color: active ? '#0f172a' : 'rgba(255,255,255,0.82)',
                }}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{m.label}</span>
              </button>
            );
          })}
        </div>

        <div className="no-drag flex items-center gap-2">
          <SourceBadge source={currentTrack.source} />
          <button
            type="button"
            onClick={() => void tryManualReplace(currentTrack)}
            className="no-drag px-2.5 py-1.5 rounded-full bg-black/55 hover:bg-black/75 text-white/90 text-xs flex items-center gap-1 backdrop-blur-md border border-white/15 cursor-pointer"
            title="换一个平台音源播放此歌"
          >
            <RefreshCcw className="w-3.5 h-3.5" />
            <span>换源</span>
          </button>
        </div>
      </div>

      {/* 动态可视化核心区域 */}
      <div className="flex-1 min-h-0">
        {mode === 'fluid-lyrics' && (
          <FluidLyricsVisualizer
            track={currentTrack}
            isPlaying={isPlaying}
            currentTime={currentTime}
            lyrics={lyrics}
            onSeek={seek}
          />
        )}
        {mode === 'vinyl-ring' && (
          <VinylRingVisualizer
            track={currentTrack}
            isPlaying={isPlaying}
            currentTime={currentTime}
            lyrics={lyrics}
            onSeek={seek}
          />
        )}
        {mode === 'cassette-tape' && (
          <CassetteTapeVisualizer
            track={currentTrack}
            isPlaying={isPlaying}
            currentTime={currentTime}
            lyrics={lyrics}
            onSeek={seek}
          />
        )}
        {mode === 'particle-focus' && (
          <ParticleFocusVisualizer
            track={currentTrack}
            isPlaying={isPlaying}
            currentTime={currentTime}
            lyrics={lyrics}
            onSeek={seek}
          />
        )}
      </div>

      {/* 底部悬浮毛玻璃播控条 */}
      <div className="absolute bottom-5 inset-x-0 z-20 flex flex-col items-center px-6 pointer-events-none">
        {replacedNotice && (
          <div className="mb-2 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-emerald-200 text-xs backdrop-blur-md">
            {replacedNotice}
          </div>
        )}
        <div className="pointer-events-auto w-full max-w-2xl px-6 py-3 rounded-2xl bg-black/45 backdrop-blur-2xl border border-white/15 shadow-2xl space-y-2">
          <div className="flex items-center gap-3 text-[11px] font-mono text-white/75">
            <span>{formatTime(displayTime)}</span>
            <input
              type="range"
              min={0}
              max={maxDur || 100}
              disabled={maxDur <= 0}
              value={Math.min(displayTime, maxDur || 100)}
              onChange={(e) => setDraggingTime(Number(e.target.value))}
              onMouseUp={() => {
                if (draggingTime !== null) {
                  seek(draggingTime);
                  setDraggingTime(null);
                }
              }}
              onTouchEnd={() => {
                if (draggingTime !== null) {
                  seek(draggingTime);
                  setDraggingTime(null);
                }
              }}
              className="flex-1 h-1.5 cursor-pointer accent-white disabled:opacity-40"
            />
            <span>{maxDur > 0 ? formatTime(maxDur) : 'LIVE'}</span>
          </div>

          <div className="flex items-center justify-center gap-5 text-white">
            <button
              type="button"
              onClick={() => void toggleFavoriteCurrent()}
              className="p-2 rounded-full hover:bg-white/15 cursor-pointer"
              title={isFavorite ? '取消红心收藏' : '加入跨平台红心收藏'}
            >
              <Heart
                className="w-4 h-4"
                fill={isFavorite ? '#fb7185' : 'none'}
                color={isFavorite ? '#fb7185' : '#ffffff'}
              />
            </button>
            <button
              type="button"
              onClick={() => void playPrev()}
              className="p-2 rounded-full hover:bg-white/15 cursor-pointer"
              title="上一首"
            >
              <SkipBack className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => void togglePlay()}
              className="w-11 h-11 rounded-full bg-white text-slate-900 flex items-center justify-center shadow-lg hover:scale-105 transition cursor-pointer"
              title="播放 / 暂停"
            >
              {isPlaying ? (
                <Pause className="w-5 h-5" />
              ) : (
                <Play className="w-5 h-5 ml-0.5" />
              )}
            </button>
            <button
              type="button"
              onClick={() => void playNext(false)}
              className="p-2 rounded-full hover:bg-white/15 cursor-pointer"
              title="下一首"
            >
              <SkipForward className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => void cyclePlayMode()}
              className="p-2 rounded-full hover:bg-white/15 cursor-pointer"
              title="切换播放模式"
            >
              {playMode === 'loop-one' ? (
                <Repeat1 className="w-4 h-4 text-sky-400" />
              ) : playMode === 'shuffle' ? (
                <Shuffle className="w-4 h-4 text-sky-400" />
              ) : (
                <Repeat className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
