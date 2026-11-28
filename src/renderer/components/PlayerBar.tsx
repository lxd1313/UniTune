import { useState } from 'react';
import {
  Clock,
  Disc3,
  ListMusic,
  Maximize2,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Sliders,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { formatTime, SourceBadge } from './SourceBadge';

export function PlayerBar() {
  const [draggingTime, setDraggingTime] = useState<number | null>(null);
  const {
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    playbackRate,
    muted,
    qualityLabel,
    config,
    sleepTimerMode,
    sleepTimerRemainingSec,
    togglePlay,
    playNext,
    playPrev,
    seek,
    setVolume,
    toggleMute,
    cyclePlaybackRate,
    cyclePlayMode,
    setNowPlayingOpen,
    setEqModalOpen,
    setSleepTimerOpen,
    queueOpen,
    setQueueOpen,
  } = useAppStore();

  const playMode = config?.playMode ?? 'sequence';
  const volume = config?.volume ?? 0.78;
  const maxDur = duration || currentTrack?.durationSec || 0;
  const displayTime = draggingTime ?? currentTime;

  return (
    <footer
      className="hidden md:flex h-20 px-4 border-t items-center justify-between gap-6 backdrop-blur-xl shrink-0"
      style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-player)' }}
    >
      {/* 左侧封面与曲目信息 */}
      <div className="flex items-center gap-3 w-72 min-w-0">
        <button
          type="button"
          onClick={() => currentTrack && setNowPlayingOpen(true)}
          className="relative w-12 h-12 rounded-xl overflow-hidden shrink-0 cover-placeholder flex items-center justify-center group cursor-pointer shadow-lg"
          title="点击展开沉浸式动效播放页"
        >
          {currentTrack?.coverUrl ? (
            <img
              src={currentTrack.coverUrl}
              alt={currentTrack.title}
              className="w-full h-full object-cover"
            />
          ) : (
            <Disc3 className="w-6 h-6" style={{ color: 'var(--text-muted)' }} />
          )}
          <div className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition flex items-center justify-center">
            <Maximize2 className="w-4 h-4 text-white" />
          </div>
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold truncate">
              {currentTrack?.title ?? '未播放任何歌曲'}
            </span>
            {currentTrack && <SourceBadge source={currentTrack.source} />}
          </div>
          <div className="text-xs truncate" style={{ color: 'var(--text-secondary)' }}>
            {currentTrack
              ? `${currentTrack.artists.join(' / ')}${qualityLabel ? ` · ${qualityLabel}` : ''}`
              : '搜一首歌或点击发现页立刻开始'}
          </div>
        </div>
      </div>

      {/* 中央播控与进度条 */}
      <div className="flex-1 max-w-xl flex flex-col items-center gap-1.5">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => void cyclePlayMode()}
            className="p-1.5 rounded-lg hover:opacity-80 cursor-pointer"
            style={{ color: 'var(--text-secondary)' }}
            title={
              playMode === 'sequence'
                ? '列表循环'
                : playMode === 'loop-one'
                  ? '单曲循环'
                  : '随机播放'
            }
          >
            {playMode === 'loop-one' ? (
              <Repeat1 className="w-4 h-4" style={{ color: 'var(--accent)' }} />
            ) : playMode === 'shuffle' ? (
              <Shuffle className="w-4 h-4" style={{ color: 'var(--accent)' }} />
            ) : (
              <Repeat className="w-4 h-4" />
            )}
          </button>

          <button
            type="button"
            onClick={() => void playPrev()}
            className="p-1.5 rounded-lg hover:opacity-80 cursor-pointer"
            style={{ color: 'var(--text-primary)' }}
            title="上一首"
          >
            <SkipBack className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => void togglePlay()}
            className="w-10 h-10 rounded-full flex items-center justify-center text-white shadow-lg transition hover:scale-105 cursor-pointer"
            style={{
              background: 'linear-gradient(135deg, var(--accent), var(--accent-2))',
            }}
            title="播放 / 暂停"
          >
            {isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 ml-0.5" />}
          </button>

          <button
            type="button"
            onClick={() => void playNext(false)}
            className="p-1.5 rounded-lg hover:opacity-80 cursor-pointer"
            style={{ color: 'var(--text-primary)' }}
            title="下一首"
          >
            <SkipForward className="w-5 h-5" />
          </button>
        </div>

        <div className="w-full flex items-center gap-2.5 text-[11px] font-mono tabular-nums">
          <span style={{ color: 'var(--text-muted)' }}>{formatTime(displayTime)}</span>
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
            className="flex-1 h-1.5 rounded-full cursor-pointer disabled:opacity-40"
            style={{ accentColor: 'var(--accent)' }}
          />
          <span style={{ color: 'var(--text-muted)' }}>
            {maxDur > 0 ? formatTime(maxDur) : 'LIVE'}
          </span>
        </div>
      </div>

      {/* 右侧倍速、EQ、睡眠定时、桌面歌词、音量与队列 */}
      <div className="flex items-center justify-end gap-2 shrink-0">
        <button
          type="button"
          onClick={cyclePlaybackRate}
          className="px-2 py-1 rounded-lg border text-[11px] font-mono tabular-nums transition cursor-pointer shrink-0"
          style={{
            borderColor: 'var(--border-subtle)',
            color: playbackRate === 1 ? 'var(--text-secondary)' : 'var(--accent)',
            background: playbackRate === 1 ? 'transparent' : 'var(--accent-soft)',
          }}
          title="点击切换播放倍速"
        >
          {playbackRate}x
        </button>

        <button
          type="button"
          onClick={() => setEqModalOpen(true)}
          className="p-2 rounded-xl border transition cursor-pointer"
          style={{
            borderColor: 'var(--border-subtle)',
            background: config?.audio?.enabled ? 'var(--accent-soft)' : 'transparent',
            color: config?.audio?.enabled ? 'var(--accent)' : 'var(--text-secondary)',
          }}
          title="10 段音效均衡器 (EQ)"
        >
          <Sliders className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={() => setSleepTimerOpen(true)}
          className="px-2 py-1.5 rounded-xl border transition cursor-pointer flex items-center gap-1 text-[11px]"
          style={{
            borderColor: 'var(--border-subtle)',
            background: sleepTimerMode !== 'off' ? 'var(--accent-soft)' : 'transparent',
            color: sleepTimerMode !== 'off' ? 'var(--accent)' : 'var(--text-secondary)',
          }}
          title="睡眠定时"
        >
          <Clock className="w-3.5 h-3.5" />
          {sleepTimerMode === 'countdown' && sleepTimerRemainingSec !== null && (
            <span className="font-mono">{Math.ceil(sleepTimerRemainingSec / 60)}m</span>
          )}
        </button>

        <button
          type="button"
          onClick={() => void window.unitune.sendTrayCommand({ type: 'toggle-desktop-lyric' })}
          className="px-2 py-1.5 rounded-xl border text-[11px] font-bold transition cursor-pointer"
          style={{
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-secondary)',
          }}
          title="显示 / 隐藏桌面歌词"
        >
          词
        </button>

        <div className="flex items-center gap-1.5 w-24">
          <button
            type="button"
            onClick={() => void toggleMute()}
            className="p-1 rounded-lg hover:opacity-80 cursor-pointer shrink-0"
            style={{ color: muted || volume === 0 ? '#f87171' : 'var(--text-secondary)' }}
            title={muted || volume === 0 ? '取消静音' : '一键静音'}
          >
            {muted || volume === 0 ? (
              <VolumeX className="w-4 h-4" />
            ) : (
              <Volume2 className="w-4 h-4" />
            )}
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.02}
            value={volume}
            onChange={(e) => void setVolume(Number(e.target.value))}
            className="w-full h-1.5 cursor-pointer"
            style={{ accentColor: 'var(--accent)' }}
          />
        </div>
        <button
          type="button"
          onClick={() => setQueueOpen(!queueOpen)}
          className="p-2 rounded-xl border transition cursor-pointer"
          style={{
            borderColor: 'var(--border-subtle)',
            background: queueOpen ? 'var(--accent-soft)' : 'transparent',
            color: queueOpen ? 'var(--accent)' : 'var(--text-secondary)',
          }}
          title="播放队列"
        >
          <ListMusic className="w-4 h-4" />
        </button>
      </div>
    </footer>
  );
}
