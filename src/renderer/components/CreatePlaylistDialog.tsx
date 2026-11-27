import { useEffect, useRef, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';

export function CreatePlaylistDialog() {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const { createPlaylistOpen, setCreatePlaylistOpen, createCustomPlaylist } =
    useAppStore();
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (createPlaylistOpen) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [createPlaylistOpen]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    void createCustomPlaylist(name.trim(), desc.trim());
    setName('');
    setDesc('');
  };

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      onClose={() => setCreatePlaylistOpen(false)}
      aria-labelledby="create-playlist-title"
      className="unitune-dialog"
    >
      <form onSubmit={handleSubmit} className="p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h1 id="create-playlist-title" className="text-base font-semibold">
            新建跨平台混合歌单
          </h1>
          <button
            type="button"
            onClick={() => setCreatePlaylistOpen(false)}
            className="p-1 rounded-lg hover-surface cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs" style={{ color: 'var(--text-secondary)' }}>
            歌单名称
          </label>
          <input
            type="text"
            required
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="例如：深夜跨平台精选"
            className="w-full px-3 py-2 rounded-xl border bg-transparent text-sm outline-none"
            style={{ borderColor: 'var(--border-subtle)' }}
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs" style={{ color: 'var(--text-secondary)' }}>
            简介（可选）
          </label>
          <input
            type="text"
            value={desc}
            onChange={(e) => setDesc(e.target.value)}
            placeholder="可以同时收录 QQ音乐、网易云、B站和本地歌曲"
            className="w-full px-3 py-2 rounded-xl border bg-transparent text-sm outline-none"
            style={{ borderColor: 'var(--border-subtle)' }}
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={() => setCreatePlaylistOpen(false)}
            className="px-4 py-2 rounded-xl text-xs border cursor-pointer"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            取消
          </button>
          <button
            type="submit"
            className="px-4 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer"
            style={{ background: 'var(--accent)' }}
          >
            创建歌单
          </button>
        </div>
      </form>
    </dialog>
  );
}
