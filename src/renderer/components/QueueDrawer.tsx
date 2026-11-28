import { useState } from 'react';
import { GripVertical, Trash2, X } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { SourceBadge } from './SourceBadge';

export function QueueDrawer() {
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const {
    queue,
    currentTrack,
    queueOpen,
    setQueueOpen,
    playTrack,
    reorderQueue,
    removeFromQueue,
    clearQueue,
  } = useAppStore();
  if (!queueOpen) return null;

  return (
    <aside
      className="fixed inset-0 z-40 md:static md:w-80 shrink-0 border-l flex flex-col backdrop-blur-xl safe-top safe-bottom"
      style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-sidebar)' }}
    >
      <div
        className="px-4 py-3 border-b flex items-center justify-between gap-2"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div>
          <div className="text-sm font-semibold">跨平台播放队列</div>
          <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
            共 {queue.length} 首连播曲目（支持拖拽排序）
          </div>
        </div>
        <div className="flex items-center gap-1">
          {queue.length > 0 && (
            <button
              type="button"
              onClick={clearQueue}
              className="px-2 py-1 rounded-lg text-[11px] hover-surface cursor-pointer flex items-center gap-1"
              style={{ color: 'var(--text-secondary)' }}
              title="清空播放队列"
            >
              <Trash2 className="w-3 h-3" />
              <span>清空</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setQueueOpen(false)}
            className="p-1.5 rounded-lg hover-surface cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto scroller p-2 space-y-1">
        {queue.length === 0 ? (
          <div
            className="py-12 text-center text-xs"
            style={{ color: 'var(--text-muted)' }}
          >
            播放队列为空
          </div>
        ) : (
          queue.map((t, idx) => {
            const active = currentTrack?.uid === t.uid;
            return (
              <div
                key={t.uid}
                draggable
                onDragStart={() => setDragIdx(idx)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragIdx !== null && dragIdx !== idx) {
                    reorderQueue(dragIdx, idx);
                  }
                  setDragIdx(null);
                }}
                className="group w-full px-2 py-2 rounded-xl flex items-center gap-1.5 transition hover-surface"
                style={{
                  background: active ? 'var(--accent-soft)' : undefined,
                }}
              >
                <span className="cursor-grab opacity-40 group-hover:opacity-90 shrink-0">
                  <GripVertical className="w-3.5 h-3.5" />
                </span>
                <button
                  type="button"
                  onClick={() => void playTrack(t)}
                  className="min-w-0 flex-1 text-left cursor-pointer"
                >
                  <div
                    className="text-xs font-medium truncate"
                    style={{ color: active ? 'var(--accent)' : 'var(--text-primary)' }}
                  >
                    {t.title}
                  </div>
                  <div
                    className="text-[11px] truncate"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {t.artists.join(' / ')}
                  </div>
                </button>
                <SourceBadge source={t.source} />
                <button
                  type="button"
                  onClick={() => removeFromQueue(t.uid)}
                  className="p-1 rounded opacity-0 group-hover:opacity-100 hover-surface cursor-pointer shrink-0"
                  style={{ color: 'var(--text-muted)' }}
                  title="移出队列"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}
