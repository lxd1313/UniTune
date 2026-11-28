import { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Disc3, Layers, Loader2, Play, Search } from 'lucide-react';
import { groupSearchResults } from '@shared/searchGroup';
import { useAppStore } from '../store/useAppStore';
import { formatTime, SourceBadge } from './SourceBadge';
import { TrackList } from './TrackList';

export function SearchView() {
  const {
    searchQuery,
    searchResults,
    searching,
    searchFilter,
    setSearchFilter,
    sources,
    config,
    toggleSearchDeduplicate,
    playTrack,
  } = useAppStore();

  const [expandedKeys, setExpandedKeys] = useState<Record<string, boolean>>({});
  const deduplicate = Boolean(config?.searchDeduplicate);

  const counts = useMemo(() => {
    const map: Record<string, number> = { all: searchResults.length };
    for (const t of searchResults) {
      map[t.source] = (map[t.source] ?? 0) + 1;
    }
    return map;
  }, [searchResults]);

  const filtered = useMemo(() => {
    if (searchFilter === 'all') return searchResults;
    return searchResults.filter((t) => t.source === searchFilter);
  }, [searchResults, searchFilter]);

  const groups = useMemo(() => {
    if (!deduplicate) return [];
    return groupSearchResults(filtered, config?.sourceSettings.sourcePriority ?? []);
  }, [deduplicate, filtered, config?.sourceSettings.sourcePriority]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold flex items-center gap-2">
            <Search className="w-5 h-5" style={{ color: 'var(--accent)' }} />
            <span>{searchQuery ? `「${searchQuery}」的跨平台搜索结果` : '全平台聚合搜歌'}</span>
          </h1>
          <p className="text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>
            同时检索已启用的商业平台、NAS 私有曲库与公开免费音源；支持右键菜单与同名折叠
          </p>
        </div>

        <div className="flex items-center gap-3">
          {searching && (
            <div className="flex items-center gap-2 text-xs" style={{ color: 'var(--accent)' }}>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>正在并发检索全平台...</span>
            </div>
          )}

          <button
            type="button"
            onClick={() => void toggleSearchDeduplicate()}
            className="px-3 py-1.5 rounded-xl text-xs border flex items-center gap-1.5 cursor-pointer"
            style={{
              borderColor: deduplicate ? 'var(--accent)' : 'var(--border-subtle)',
              background: deduplicate ? 'var(--accent-soft)' : 'var(--bg-card)',
              color: deduplicate ? 'var(--accent)' : 'var(--text-secondary)',
            }}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>{deduplicate ? '已开启同名聚合' : '同名跨源折叠'}</span>
          </button>
        </div>
      </div>

      {/* 来源筛选胶囊 */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setSearchFilter('all')}
          className="px-3 py-1.5 rounded-full text-xs font-medium border cursor-pointer"
          style={{
            borderColor: 'var(--border-subtle)',
            background: searchFilter === 'all' ? 'var(--accent-soft)' : 'var(--bg-card)',
            color: searchFilter === 'all' ? 'var(--accent)' : 'var(--text-secondary)',
          }}
        >
          全部 ({counts.all ?? 0})
        </button>

        {sources.map((s) => {
          const c = counts[s.id] ?? 0;
          if (c === 0 && searchFilter !== s.id) return null;
          const active = searchFilter === s.id;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => setSearchFilter(s.id)}
              className="px-3 py-1.5 rounded-full text-xs font-medium border cursor-pointer"
              style={{
                borderColor: 'var(--border-subtle)',
                background: active ? 'var(--accent-soft)' : 'var(--bg-card)',
                color: active ? 'var(--accent)' : 'var(--text-secondary)',
              }}
            >
              {s.badge} ({c})
            </button>
          );
        })}
      </div>

      {!deduplicate ? (
        <TrackList tracks={filtered} />
      ) : (
        <div className="space-y-1.5">
          {groups.map((g) => {
            const expanded = Boolean(expandedKeys[g.key]);
            return (
              <div
                key={g.key}
                className="rounded-2xl border overflow-hidden"
                style={{
                  background: 'var(--bg-card)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <div
                  onDoubleClick={() => void playTrack(g.primary, filtered)}
                  className="flex items-center gap-3 px-3 py-2.5 cursor-pointer hover-surface"
                >
                  <button
                    type="button"
                    onClick={() => void playTrack(g.primary, filtered)}
                    className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 cursor-pointer"
                    style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                    title="播放首选源"
                  >
                    <Play className="w-3.5 h-3.5 ml-0.5" />
                  </button>
                  <div className="w-10 h-10 rounded-lg overflow-hidden cover-placeholder shrink-0 flex items-center justify-center">
                    {g.primary.coverUrl ? (
                      <img src={g.primary.coverUrl} alt={g.primary.title} className="w-full h-full object-cover" />
                    ) : (
                      <Disc3 className="w-5 h-5" style={{ color: 'var(--text-muted)' }} />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium truncate">{g.primary.title}</div>
                    <div className="text-xs truncate" style={{ color: 'var(--text-secondary)' }}>
                      {g.primary.artists.join(' / ')} · {g.primary.album || '单曲'}
                    </div>
                  </div>
                  <SourceBadge source={g.primary.source} />
                  <span className="text-xs font-mono w-12 text-right" style={{ color: 'var(--text-muted)' }}>
                    {g.primary.durationSec > 0 ? formatTime(g.primary.durationSec) : '直播'}
                  </span>
                  {g.alternatives.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedKeys((prev) => ({ ...prev, [g.key]: !prev[g.key] }))
                      }
                      className="px-2.5 py-1 rounded-lg text-[11px] border flex items-center gap-1 hover-surface cursor-pointer"
                      style={{ borderColor: 'var(--border-subtle)', color: 'var(--accent)' }}
                    >
                      {expanded ? (
                        <ChevronDown className="w-3 h-3" />
                      ) : (
                        <ChevronRight className="w-3 h-3" />
                      )}
                      <span>+{g.alternatives.length} 音源</span>
                    </button>
                  )}
                </div>

                {expanded && g.alternatives.length > 0 && (
                  <div
                    className="border-t px-4 py-2 space-y-1"
                    style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-panel)' }}
                  >
                    {g.alternatives.map((alt) => (
                      <button
                        key={alt.uid}
                        type="button"
                        onClick={() => void playTrack(alt, [alt, ...filtered])}
                        className="w-full px-3 py-1.5 rounded-xl flex items-center gap-3 hover-surface text-left cursor-pointer text-xs"
                      >
                        <SourceBadge source={alt.source} />
                        <span className="truncate flex-1">{alt.title}</span>
                        <span className="truncate max-w-[160px]" style={{ color: 'var(--text-muted)' }}>
                          {alt.artists.join(' / ')}
                        </span>
                        <span className="font-mono" style={{ color: 'var(--text-muted)' }}>
                          {alt.durationSec > 0 ? formatTime(alt.durationSec) : '直播'}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
