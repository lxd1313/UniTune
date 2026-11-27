import { useMemo, useState } from 'react';
import { Disc3, Loader2, Play, Search, Trash2, X } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { SourceBadge } from './SourceBadge';
import { TrackList } from './TrackList';

export function PlaylistView() {
  const {
    selectedPlaylist,
    selectedPlaylistTracks,
    loadingPlaylist,
    playTrack,
    deleteCustomPlaylist,
  } = useAppStore();
  const [filterText, setFilterText] = useState('');

  const filteredTracks = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return selectedPlaylistTracks;
    return selectedPlaylistTracks.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.artists.some((a) => a.toLowerCase().includes(q)) ||
        t.album.toLowerCase().includes(q)
    );
  }, [selectedPlaylistTracks, filterText]);

  if (!selectedPlaylist) {
    return (
      <div className="py-16 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
        请在左侧选择一个歌单
      </div>
    );
  }

  const totalCount = selectedPlaylist.trackCount || selectedPlaylistTracks.length;
  const loadedCount = selectedPlaylistTracks.length;

  return (
    <div className="space-y-6">
      <div
        className="p-6 rounded-3xl border flex flex-col sm:flex-row items-start sm:items-center gap-6"
        style={{
          background: 'var(--bg-card)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="w-32 h-32 rounded-2xl overflow-hidden shrink-0 cover-placeholder flex items-center justify-center shadow-xl">
          {selectedPlaylist.coverUrl ? (
            <img
              src={selectedPlaylist.coverUrl}
              alt={selectedPlaylist.name}
              className="w-full h-full object-cover"
            />
          ) : (
            <Disc3 className="w-12 h-12" style={{ color: 'var(--text-muted)' }} />
          )}
        </div>

        <div className="flex-1 min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <SourceBadge source={selectedPlaylist.source} />
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
              {totalCount > loadedCount && !loadingPlaylist
                ? `已加载 ${loadedCount} / ${totalCount} 首曲目`
                : `${loadedCount} 首曲目`}
            </span>
          </div>
          <h1 className="text-2xl font-bold truncate">{selectedPlaylist.name}</h1>
          {selectedPlaylist.description && (
            <p className="text-xs line-clamp-2" style={{ color: 'var(--text-secondary)' }}>
              {selectedPlaylist.description}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => {
                if (filteredTracks[0]) {
                  void playTrack(filteredTracks[0], filteredTracks);
                }
              }}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
              style={{
                background: 'linear-gradient(135deg, var(--accent), var(--accent-2))',
              }}
            >
              <Play className="w-4 h-4" />
              <span>播放全部</span>
            </button>

            <div
              className="flex items-center gap-2 px-3 py-1.5 rounded-xl border w-56"
              style={{
                background: 'var(--bg-panel)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <Search className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
              <input
                type="text"
                value={filterText}
                onChange={(e) => setFilterText(e.target.value)}
                placeholder="筛选歌单内歌曲..."
                className="w-full bg-transparent outline-none text-xs"
              />
              {filterText && (
                <button
                  type="button"
                  onClick={() => setFilterText('')}
                  className="p-0.5 rounded hover-surface cursor-pointer"
                  aria-label="清空筛选"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            {selectedPlaylist.isCustomMix &&
              selectedPlaylist.uid !== 'mix:favorites' && (
                <button
                  type="button"
                  onClick={() => void deleteCustomPlaylist(selectedPlaylist.uid)}
                  className="px-3 py-2 rounded-xl text-xs border text-rose-500 flex items-center gap-1.5 cursor-pointer"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>删除歌单</span>
                </button>
              )}
          </div>
        </div>
      </div>

      {loadingPlaylist ? (
        <div className="py-12 flex items-center justify-center gap-2 text-sm">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>正在加载歌单曲目...</span>
        </div>
      ) : (
        <TrackList
          tracks={filteredTracks}
          playlistUid={selectedPlaylist.uid}
          allowRemove={selectedPlaylist.isCustomMix}
        />
      )}
    </div>
  );
}
