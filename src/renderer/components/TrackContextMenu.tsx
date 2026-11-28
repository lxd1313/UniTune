import { useEffect, useRef } from 'react';
import {
  Disc3,
  HeartPlus,
  ListEnd,
  ListPlus,
  Play,
  RefreshCcw,
  Search,
  Trash2,
  User,
} from 'lucide-react';
import type { Track } from '@shared/types';
import { useAppStore } from '../store/useAppStore';

interface TrackContextMenuProps {
  track: Track | null;
  position: { x: number; y: number } | null;
  tracksContext: Track[];
  playlistUid?: string;
  allowRemove?: boolean;
  onClose: () => void;
}

export function TrackContextMenu({
  track,
  position,
  tracksContext,
  playlistUid,
  allowRemove,
  onClose,
}: TrackContextMenuProps) {
  const popoverRef = useRef<HTMLDivElement>(null);
  const firstBtnRef = useRef<HTMLButtonElement>(null);
  const {
    playTrack,
    insertNextInQueue,
    appendToQueue,
    tryManualReplace,
    runSearch,
    customPlaylists,
    addTrackToCustomPlaylist,
    removeTrackFromCustomPlaylist,
  } = useAppStore();

  useEffect(() => {
    const el = popoverRef.current as (HTMLDivElement & {
      showPopover?: () => void;
      hidePopover?: () => void;
    }) | null;
    if (!el) return;

    if (track && position) {
      const menuW = 224;
      const menuH = 340;
      const left = Math.max(8, Math.min(position.x, window.innerWidth - menuW - 8));
      const top = Math.max(8, Math.min(position.y, window.innerHeight - menuH - 8));
      el.style.left = `${left}px`;
      el.style.top = `${top}px`;

      try {
        if (typeof el.showPopover === 'function') {
          el.showPopover();
        }
      } catch {
        // 已处于打开状态时忽略
      }
      requestAnimationFrame(() => firstBtnRef.current?.focus());
    } else {
      try {
        if (typeof el.hidePopover === 'function' && el.matches(':popover-open')) {
          el.hidePopover();
        }
      } catch {
        // ignore
      }
    }
  }, [track, position]);

  useEffect(() => {
    const el = popoverRef.current;
    if (!el) return;
    const onToggle = (e: Event) => {
      const te = e as ToggleEvent;
      if (te.newState === 'closed') {
        onClose();
      }
    };
    el.addEventListener('toggle', onToggle);
    return () => el.removeEventListener('toggle', onToggle);
  }, [onClose]);

  const closeMenu = () => {
    const el = popoverRef.current as (HTMLDivElement & { hidePopover?: () => void }) | null;
    try {
      el?.hidePopover?.();
    } catch {
      // ignore
    }
    onClose();
  };

  if (!track || !position) {
    return (
      <div
        ref={popoverRef}
        {...({ popover: 'auto' } as Record<string, string>)}
        className="m-0 p-0 bg-transparent border-0"
      />
    );
  }

  return (
    <div
      ref={popoverRef}
      {...({ popover: 'auto' } as Record<string, string>)}
      role="menu"
      aria-label={`${track.title} 操作菜单`}
      className="fixed m-0 w-56 rounded-2xl border p-1.5 shadow-2xl backdrop-blur-xl text-xs space-y-0.5"
      style={{
        inset: 'unset',
        background: 'var(--bg-app)',
        borderColor: 'var(--border-subtle)',
        color: 'var(--text-primary)',
      }}
    >
      <button
        ref={firstBtnRef}
        type="button"
        role="menuitem"
        onClick={() => {
          void playTrack(track, tracksContext);
          closeMenu();
        }}
        className="w-full px-2.5 py-2 rounded-xl flex items-center gap-2 hover-surface cursor-pointer text-left"
      >
        <Play className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
        <span>立即播放</span>
      </button>

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          insertNextInQueue(track);
          closeMenu();
        }}
        className="w-full px-2.5 py-2 rounded-xl flex items-center gap-2 hover-surface cursor-pointer text-left"
      >
        <ListPlus className="w-3.5 h-3.5" />
        <span>下一首播放</span>
      </button>

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          appendToQueue(track);
          closeMenu();
        }}
        className="w-full px-2.5 py-2 rounded-xl flex items-center gap-2 hover-surface cursor-pointer text-left"
      >
        <ListEnd className="w-3.5 h-3.5" />
        <span>加入队尾</span>
      </button>

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          void tryManualReplace(track);
          closeMenu();
        }}
        className="w-full px-2.5 py-2 rounded-xl flex items-center gap-2 hover-surface cursor-pointer text-left"
      >
        <RefreshCcw className="w-3.5 h-3.5" />
        <span>跨平台寻找替补音源</span>
      </button>

      <div className="border-t my-1" style={{ borderColor: 'var(--border-subtle)' }} />

      {track.artists[0] && (
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            void runSearch(track.artists[0]);
            closeMenu();
          }}
          className="w-full px-2.5 py-2 rounded-xl flex items-center gap-2 hover-surface cursor-pointer text-left"
        >
          <User className="w-3.5 h-3.5" />
          <span className="truncate">搜歌手：{track.artists[0]}</span>
        </button>
      )}

      {track.album && (
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            void runSearch(track.album);
            closeMenu();
          }}
          className="w-full px-2.5 py-2 rounded-xl flex items-center gap-2 hover-surface cursor-pointer text-left"
        >
          <Disc3 className="w-3.5 h-3.5" />
          <span className="truncate">搜专辑：{track.album}</span>
        </button>
      )}

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          void runSearch(`${track.title} ${track.artists[0] ?? ''}`.trim());
          closeMenu();
        }}
        className="w-full px-2.5 py-2 rounded-xl flex items-center gap-2 hover-surface cursor-pointer text-left"
      >
        <Search className="w-3.5 h-3.5" />
        <span>全网搜同名曲目</span>
      </button>

      <div className="border-t my-1" style={{ borderColor: 'var(--border-subtle)' }} />

      <div className="px-2.5 py-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
        收藏到混合歌单
      </div>
      <div className="max-h-28 overflow-y-auto scroller space-y-0.5">
        {customPlaylists.map((pl) => (
          <button
            key={pl.uid}
            type="button"
            role="menuitem"
            onClick={() => {
              void addTrackToCustomPlaylist(pl.uid, track);
              closeMenu();
            }}
            className="w-full px-2.5 py-1.5 rounded-xl flex items-center gap-2 hover-surface cursor-pointer text-left"
          >
            <HeartPlus className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{pl.name}</span>
          </button>
        ))}
      </div>

      {allowRemove && playlistUid && (
        <>
          <div className="border-t my-1" style={{ borderColor: 'var(--border-subtle)' }} />
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              void removeTrackFromCustomPlaylist(playlistUid, track.uid);
              closeMenu();
            }}
            className="w-full px-2.5 py-2 rounded-xl flex items-center gap-2 text-rose-400 hover:bg-rose-500/15 cursor-pointer text-left"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>从当前歌单移出</span>
          </button>
        </>
      )}
    </div>
  );
}
