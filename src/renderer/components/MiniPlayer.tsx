import { Disc3, Maximize2, Pause, Play, SkipBack, SkipForward } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { SourceBadge } from './SourceBadge';

export function MiniPlayer() {
  const { currentTrack, isPlaying, togglePlay, playPrev, playNext, toggleMiniMode } =
    useAppStore();

  return (
    <div
      className="drag-region w-full h-full px-3 flex items-center gap-3 app-ambient-backdrop border rounded-2xl"
      style={{ borderColor: 'var(--border-subtle)' }}
    >
      <div className="w-16 h-16 rounded-xl overflow-hidden shrink-0 cover-placeholder flex items-center justify-center">
        {currentTrack?.coverUrl ? (
          <img
            src={currentTrack.coverUrl}
            alt={currentTrack.title}
            className="w-full h-full object-cover"
          />
        ) : (
          <Disc3 className="w-7 h-7" style={{ color: 'var(--text-muted)' }} />
        )}
      </div>

      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-center gap-1.5">
          <span className="text-sm font-semibold truncate">
            {currentTrack?.title ?? '合声 UniTune'}
          </span>
          {currentTrack && <SourceBadge source={currentTrack.source} />}
        </div>
        <div className="text-xs truncate" style={{ color: 'var(--text-secondary)' }}>
          {currentTrack ? currentTrack.artists.join(' / ') : '等待播放'}
        </div>

        <div className="no-drag flex items-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => void playPrev()}
            className="p-1.5 rounded-lg hover-surface cursor-pointer"
          >
            <SkipBack className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => void togglePlay()}
            className="w-7 h-7 rounded-full flex items-center justify-center text-white cursor-pointer"
            style={{ background: 'var(--accent)' }}
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
          </button>
          <button
            type="button"
            onClick={() => void playNext(false)}
            className="p-1.5 rounded-lg hover-surface cursor-pointer"
          >
            <SkipForward className="w-4 h-4" />
          </button>
        </div>
      </div>

      <button
        type="button"
        onClick={() => void toggleMiniMode()}
        className="no-drag p-2 rounded-lg hover-surface cursor-pointer"
        style={{ color: 'var(--text-secondary)' }}
        title="恢复完整窗口"
      >
        <Maximize2 className="w-4 h-4" />
      </button>
    </div>
  );
}
