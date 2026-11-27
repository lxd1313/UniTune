import { useEffect, useState } from 'react';
import {
  Disc3,
  HeartPlus,
  Play,
  RefreshCcw,
  Trash2,
} from 'lucide-react';
import type { Track } from '@shared/types';
import { useAppStore } from '../store/useAppStore';
import { formatTime, SourceBadge } from './SourceBadge';

interface TrackListProps {
  tracks: Track[];
  playlistUid?: string;
  allowRemove?: boolean;
}

export function TrackList({ tracks, playlistUid, allowRemove }: TrackListProps) {
  const {
    currentTrack,
    isPlaying,
    playTrack,
    customPlaylists,
    addTrackToCustomPlaylist,
    removeTrackFromCustomPlaylist,
    tryManualReplace,
  } = useAppStore();
  const [pickingTrackUid, setPickingTrackUid] = useState<string | null>(null);

  useEffect(() => {
    if (!pickingTrackUid) return;
    const close = () => setPickingTrackUid(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    document.addEventListener('click', close);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('click', close);
      window.removeEventListener('keydown', onKey);
    };
  }, [pickingTrackUid]);

  if (tracks.length === 0) {
    return (
      <div
        className="py-12 text-center text-sm rounded-2xl border border-dashed"
        style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
      >
        暂无曲目
      </div>
    );
  }

  return (
    <div className="space-y-1">
      {tracks.map((track, idx) => {
        const isCurrent = currentTrack?.uid === track.uid;
        return (
          <div
            key={track.uid}
            onDoubleClick={() => void playTrack(track, tracks)}
            className="group relative flex items-center gap-3 px-3 py-2.5 rounded-xl border border-transparent transition cursor-pointer"
            style={{
              background: isCurrent ? 'var(--accent-soft)' : 'transparent',
              borderColor: isCurrent ? 'var(--border-subtle)' : 'transparent',
            }}
          >
            <button
              type="button"
              onClick={() => void playTrack(track, tracks)}
              className="w-7 text-center text-xs font-mono shrink-0 cursor-pointer"
              style={{ color: isCurrent ? 'var(--accent)' : 'var(--text-muted)' }}
              title="点击播放"
            >
              {isCurrent && isPlaying ? (
                <Disc3 className="w-4 h-4 mx-auto animate-spin" />
              ) : (
                <span className="group-hover:hidden">{idx + 1}</span>
              )}
              <Play className="w-3.5 h-3.5 mx-auto hidden group-hover:block" />
            </button>

            <div className="w-10 h-10 rounded-lg overflow-hidden shrink-0 cover-placeholder flex items-center justify-center">
              {track.coverUrl ? (
                <img
                  src={track.coverUrl}
                  alt={track.title}
                  className="w-full h-full object-cover"
                  loading="lazy"
                />
              ) : (
                <Disc3 className="w-5 h-5" style={{ color: 'var(--text-muted)' }} />
              )}
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span
                  className="text-sm font-medium truncate"
                  style={{ color: isCurrent ? 'var(--accent)' : 'var(--text-primary)' }}
                >
                  {track.title}
                </span>
                {track.vip && (
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold badge-vip">
                    VIP
                  </span>
                )}
              </div>
              <div
                className="text-xs truncate"
                style={{ color: 'var(--text-secondary)' }}
              >
                {track.artists.join(' / ')} · {track.album || '单曲'}
              </div>
            </div>

            <SourceBadge source={track.source} />

            <div
              className="w-14 text-right text-xs font-mono tabular-nums"
              style={{ color: 'var(--text-muted)' }}
            >
              {track.durationSec > 0 ? formatTime(track.durationSec) : '直播'}
            </div>

            <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  void tryManualReplace(track);
                }}
                className="p-1.5 rounded-lg hover-surface cursor-pointer"
                style={{ color: 'var(--text-secondary)' }}
                title="跨平台寻找可播替补音源"
              >
                <RefreshCcw className="w-3.5 h-3.5" />
              </button>

              <div className="relative">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setPickingTrackUid(
                      pickingTrackUid === track.uid ? null : track.uid
                    );
                  }}
                  className="p-1.5 rounded-lg hover-surface cursor-pointer"
                  style={{ color: 'var(--text-secondary)' }}
                  title="收藏到跨平台混合歌单"
                >
                  <HeartPlus className="w-3.5 h-3.5" />
                </button>
                {pickingTrackUid === track.uid && (
                  <div
                    className={`absolute right-0 ${
                      idx >= tracks.length - 3 ? 'bottom-8' : 'top-8'
                    } w-44 rounded-xl border p-1.5 shadow-2xl z-30 backdrop-blur-xl`}
                    style={{
                      background: 'var(--bg-app)',
                      borderColor: 'var(--border-subtle)',
                    }}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div
                      className="px-2 py-1 text-[11px]"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      添加到混合歌单
                    </div>
                    {customPlaylists.map((pl) => (
                      <button
                        key={pl.uid}
                        type="button"
                        onClick={() => {
                          void addTrackToCustomPlaylist(pl.uid, track);
                          setPickingTrackUid(null);
                        }}
                        className="w-full text-left px-2 py-1.5 rounded-lg text-xs hover-surface truncate cursor-pointer"
                      >
                        {pl.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {allowRemove && playlistUid && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    void removeTrackFromCustomPlaylist(playlistUid, track.uid);
                  }}
                  className="p-1.5 rounded-lg hover:bg-rose-500/20 text-rose-400 cursor-pointer"
                  title="从歌单移出"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
