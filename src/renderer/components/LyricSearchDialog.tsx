import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Loader2, Search, X } from 'lucide-react';
import type { LyricSearchCandidate } from '@shared/types';
import { useAppStore } from '../store/useAppStore';
import { SourceBadge } from './SourceBadge';

export function LyricSearchDialog() {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const {
    lyricSearchOpen,
    setLyricSearchOpen,
    currentTrack,
    applyManualLyrics,
  } = useAppStore();
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [candidates, setCandidates] = useState<LyricSearchCandidate[]>([]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (lyricSearchOpen) {
      if (!dialog.open) dialog.showModal();
      const initial = currentTrack
        ? `${currentTrack.title} ${currentTrack.artists[0] ?? ''}`.trim()
        : '';
      setQuery(initial);
      if (initial) {
        setLoading(true);
        void window.unitune
          .searchLyricCandidates(initial)
          .then(setCandidates)
          .catch(() => setCandidates([]))
          .finally(() => setLoading(false));
      }
    } else if (dialog.open) {
      dialog.close();
    }
    if ('closedBy' in HTMLDialogElement.prototype) return;
    const handler = (event: MouseEvent) => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      const inside =
        rect.top <= event.clientY &&
        event.clientY <= rect.top + rect.height &&
        rect.left <= event.clientX &&
        event.clientX <= rect.left + rect.width;
      if (!inside) setLyricSearchOpen(false);
    };
    dialog.addEventListener('click', handler);
    return () => dialog.removeEventListener('click', handler);
  }, [lyricSearchOpen, setLyricSearchOpen, currentTrack]);

  const handleSearch = async (e: FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    setLoading(true);
    try {
      const list = await window.unitune.searchLyricCandidates(query.trim());
      setCandidates(list);
    } finally {
      setLoading(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: 'any' } as Record<string, string>)}
      onClose={() => setLyricSearchOpen(false)}
      aria-labelledby="lyric-search-title"
      className="unitune-dialog"
    >
      <div className="p-6 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 id="lyric-search-title" className="text-lg font-semibold">
              跨平台搜索并替换歌词
            </h1>
            <p className="text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>
              当自动匹配歌词不准确时，手动选择对应版本立即替换
            </p>
          </div>
          <button
            type="button"
            onClick={() => setLyricSearchOpen(false)}
            className="p-1.5 rounded-lg hover-surface cursor-pointer"
            aria-label="关闭搜词弹窗"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSearch(e)} className="flex gap-2">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="输入歌名或歌手关键词..."
            className="flex-1 px-3 py-2 rounded-xl border bg-transparent text-xs outline-none"
            style={{ borderColor: 'var(--border-subtle)' }}
          />
          <button
            type="submit"
            disabled={loading}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            style={{ background: 'var(--accent)' }}
          >
            {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
            <span>搜词</span>
          </button>
        </form>

        <div className="max-h-64 overflow-y-auto scroller space-y-1.5">
          {loading ? (
            <div className="py-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              正在检索各大平台歌词...
            </div>
          ) : candidates.length === 0 ? (
            <div className="py-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              暂无候选结果
            </div>
          ) : (
            candidates.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => void applyManualLyrics(c.track)}
                className="w-full px-3 py-2.5 rounded-xl border flex items-center justify-between gap-3 text-left hover-surface cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold truncate">{c.title}</div>
                  <div className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                    {c.artists.join(' / ')} · {c.album || '单曲'}
                  </div>
                </div>
                <SourceBadge source={c.source} />
              </button>
            ))
          )}
        </div>
      </div>
    </dialog>
  );
}
