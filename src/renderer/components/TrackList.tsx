import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Disc3,
  GripVertical,
  HeartPlus,
  ListPlus,
  MoreHorizontal,
  Play,
  RefreshCcw,
  Trash2,
} from 'lucide-react';
import type { Track } from '@shared/types';
import { useAppStore } from '../store/useAppStore';
import { formatTime, SourceBadge } from './SourceBadge';
import { TrackContextMenu } from './TrackContextMenu';

interface TrackListProps {
  tracks: Track[];
  playlistUid?: string;
  allowRemove?: boolean;
  allowReorder?: boolean;
  onReorder?: (fromIndex: number, toIndex: number) => void;
}

const ROW_HEIGHT = 60;
const VIRTUAL_THRESHOLD = 80;
const OVERSCAN = 8;

export function TrackList({
  tracks,
  playlistUid,
  allowRemove,
  allowReorder,
  onReorder,
}: TrackListProps) {
  const {
    currentTrack,
    isPlaying,
    playTrack,
    insertNextInQueue,
    customPlaylists,
    addTrackToCustomPlaylist,
    removeTrackFromCustomPlaylist,
    tryManualReplace,
  } = useAppStore();

  const [pickingTrackUid, setPickingTrackUid] = useState<string | null>(null);
  const [menuState, setMenuState] = useState<{
    track: Track;
    position: { x: number; y: number };
  } | null>(null);
  const [dragIndex, setDragIndex] = useState<number | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const [visibleRange, setVisibleRange] = useState<{ start: number; end: number }>({
    start: 0,
    end: 40,
  });

  const isVirtual = tracks.length > VIRTUAL_THRESHOLD;

  const updateWindow = useCallback(() => {
    if (!isVirtual) return;
    const container = containerRef.current;
    if (!container) return;
    const scrollParent = container.closest('main') as HTMLElement | null;
    if (!scrollParent) return;

    const parentRect = scrollParent.getBoundingClientRect();
    const containerRect = container.getBoundingClientRect();
    const offsetTop = Math.max(0, parentRect.top - containerRect.top);
    const viewHeight = scrollParent.clientHeight || 600;

    const start = Math.max(0, Math.floor(offsetTop / ROW_HEIGHT) - OVERSCAN);
    const end = Math.min(
      tracks.length,
      Math.ceil((offsetTop + viewHeight) / ROW_HEIGHT) + OVERSCAN
    );
    setVisibleRange((prev) =>
      prev.start === start && prev.end === end ? prev : { start, end }
    );
  }, [isVirtual, tracks.length]);

  useEffect(() => {
    if (!isVirtual) return;
    const container = containerRef.current;
    const scrollParent = container?.closest('main') as HTMLElement | null;
    if (!scrollParent) return;

    updateWindow();
    const onScroll = () => updateWindow();
    scrollParent.addEventListener('scroll', onScroll, { passive: true });
    const ro = new ResizeObserver(onScroll);
    ro.observe(scrollParent);
    return () => {
      scrollParent.removeEventListener('scroll', onScroll);
      ro.disconnect();
    };
  }, [isVirtual, updateWindow]);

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

  const startIdx = isVirtual ? visibleRange.start : 0;
  const endIdx = isVirtual ? Math.min(tracks.length, visibleRange.end) : tracks.length;
  const visibleSlice = tracks.slice(startIdx, endIdx);
  const topPad = isVirtual ? startIdx * ROW_HEIGHT : 0;
  const bottomPad = isVirtual ? Math.max(0, (tracks.length - endIdx) * ROW_HEIGHT) : 0;

  return (
    <div ref={containerRef} className="space-y-1">
      {topPad > 0 && <div style={{ height: topPad }} aria-hidden="true" />}
      {visibleSlice.map((track, localIdx) => {
        const idx = startIdx + localIdx;
        const isCurrent = currentTrack?.uid === track.uid;
        const deferClass = !isVirtual && idx >= 20 ? 'track-row-deferred' : '';

        return (
          <div
            key={track.uid}
            draggable={Boolean(allowReorder)}
            onDragStart={() => allowReorder && setDragIndex(idx)}
            onDragOver={(e) => {
              if (allowReorder) e.preventDefault();
            }}
            onDrop={() => {
              if (allowReorder && dragIndex !== null && dragIndex !== idx) {
                onReorder?.(dragIndex, idx);
              }
              setDragIndex(null);
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              setMenuState({ track, position: { x: e.clientX, y: e.clientY } });
            }}
            onDoubleClick={() => void playTrack(track, tracks)}
            className={`group relative flex items-center gap-3 px-3 py-2 rounded-xl border border-transparent transition cursor-pointer ${deferClass}`}
            style={{
              minHeight: isVirtual ? ROW_HEIGHT - 4 : undefined,
              background: isCurrent ? 'var(--accent-soft)' : 'transparent',
              borderColor: isCurrent ? 'var(--border-subtle)' : 'transparent',
            }}
          >
            {allowReorder && (
              <span
                className="cursor-grab opacity-45 group-hover:opacity-90 shrink-0"
                title="拖拽调整顺序"
              >
                <GripVertical className="w-3.5 h-3.5" />
              </span>
            )}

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

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  insertNextInQueue(track);
                }}
                className="p-1.5 rounded-lg hover-surface cursor-pointer opacity-0 group-hover:opacity-100 transition"
                style={{ color: 'var(--text-secondary)' }}
                title="下一首播放"
              >
                <ListPlus className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  void tryManualReplace(track);
                }}
                className="p-1.5 rounded-lg hover-surface cursor-pointer opacity-0 group-hover:opacity-100 transition"
                style={{ color: 'var(--text-secondary)' }}
                title="跨平台寻找可播替补音源"
              >
                <RefreshCcw className="w-3.5 h-3.5" />
              </button>

              <div className="relative opacity-0 group-hover:opacity-100 transition">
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
                  className="p-1.5 rounded-lg hover:bg-rose-500/20 text-rose-400 cursor-pointer opacity-0 group-hover:opacity-100 transition"
                  title="从歌单移出"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  const rect = e.currentTarget.getBoundingClientRect();
                  setMenuState({
                    track,
                    position: { x: rect.left - 160, y: rect.bottom + 4 },
                  });
                }}
                aria-label={`${track.title} 更多操作`}
                aria-haspopup="menu"
                className="w-6 h-6 rounded-lg flex items-center justify-center hover-surface cursor-pointer shrink-0"
                style={{ color: 'var(--text-muted)' }}
                title="更多操作（或右键点击行）"
              >
                <MoreHorizontal className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        );
      })}
      {bottomPad > 0 && <div style={{ height: bottomPad }} aria-hidden="true" />}

      <TrackContextMenu
        track={menuState?.track ?? null}
        position={menuState?.position ?? null}
        tracksContext={tracks}
        playlistUid={playlistUid}
        allowRemove={allowRemove}
        onClose={() => setMenuState(null)}
      />
    </div>
  );
}
