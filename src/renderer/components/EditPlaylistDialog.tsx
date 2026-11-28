import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Pencil, X } from 'lucide-react';
import type { Playlist } from '@shared/types';
import { useAppStore } from '../store/useAppStore';

interface EditPlaylistDialogProps {
  playlist: Playlist | null;
  open: boolean;
  onClose: () => void;
}

export function EditPlaylistDialog({
  playlist,
  open,
  onClose,
}: EditPlaylistDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const { updateCustomPlaylist } = useAppStore();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [coverUrl, setCoverUrl] = useState('');

  useEffect(() => {
    if (playlist && open) {
      setName(playlist.name);
      setDescription(playlist.description ?? '');
      setCoverUrl(playlist.coverUrl ?? '');
    }
  }, [playlist, open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) dialog.showModal();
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
      if (!inside) onClose();
    };
    dialog.addEventListener('click', handler);
    return () => dialog.removeEventListener('click', handler);
  }, [open, onClose]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!playlist || !name.trim()) return;
    await updateCustomPlaylist(playlist.uid, {
      name: name.trim(),
      description: description.trim(),
      coverUrl: coverUrl.trim(),
    });
    onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: 'any' } as Record<string, string>)}
      onClose={onClose}
      aria-labelledby="edit-playlist-title"
      className="unitune-dialog"
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="p-6 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <h1 id="edit-playlist-title" className="text-lg font-semibold flex items-center gap-2">
            <Pencil className="w-4 h-4" style={{ color: 'var(--accent)' }} />
            <span>编辑混合歌单信息</span>
          </h1>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover-surface cursor-pointer"
            aria-label="关闭编辑歌单弹窗"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3">
          <div>
            <label className="block text-xs mb-1" style={{ color: 'var(--text-secondary)' }}>
              歌单名称
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              className="w-full px-3 py-2 rounded-xl border bg-transparent text-xs outline-none"
              style={{ borderColor: 'var(--border-subtle)' }}
            />
          </div>

          <div>
            <label className="block text-xs mb-1" style={{ color: 'var(--text-secondary)' }}>
              歌单简介
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border bg-transparent text-xs outline-none resize-none"
              style={{ borderColor: 'var(--border-subtle)' }}
            />
          </div>

          <div>
            <label className="block text-xs mb-1" style={{ color: 'var(--text-secondary)' }}>
              自定义封面 URL（留空则自动使用首曲封面）
            </label>
            <input
              type="url"
              value={coverUrl}
              onChange={(e) => setCoverUrl(e.target.value)}
              placeholder="https://..."
              className="w-full px-3 py-2 rounded-xl border bg-transparent text-xs outline-none"
              style={{ borderColor: 'var(--border-subtle)' }}
            />
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs border hover-surface cursor-pointer"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            取消
          </button>
          <button
            type="submit"
            className="px-4 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer"
            style={{ background: 'var(--accent)' }}
          >
            保存修改
          </button>
        </div>
      </form>
    </dialog>
  );
}
