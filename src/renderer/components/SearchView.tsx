import { useMemo } from 'react';
import { Loader2, Search } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { TrackList } from './TrackList';

export function SearchView() {
  const {
    searchQuery,
    searchResults,
    searching,
    searchFilter,
    setSearchFilter,
    sources,
  } = useAppStore();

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

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold flex items-center gap-2">
            <Search className="w-5 h-5" style={{ color: 'var(--accent)' }} />
            <span>{searchQuery ? `「${searchQuery}」的跨平台搜索结果` : '全平台聚合搜歌'}</span>
          </h1>
          <p className="text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>
            同时检索已启用的商业平台与公开免费音源；灰歌支持点击右侧换源按钮跨平台替补
          </p>
        </div>

        {searching && (
          <div className="flex items-center gap-2 text-xs" style={{ color: 'var(--accent)' }}>
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>正在并发检索全平台...</span>
          </div>
        )}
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

      <TrackList tracks={filtered} />
    </div>
  );
}
