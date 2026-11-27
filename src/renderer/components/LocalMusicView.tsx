import { FolderPlus, RefreshCw, X } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { TrackList } from './TrackList';

export function LocalMusicView() {
  const { config, localTracks, pickLocalFolder, scanLocalTracks, updateConfig } =
    useAppStore();
  const folders = config?.localFolders ?? [];

  const removeFolder = (target: string) => {
    void updateConfig({
      localFolders: folders.filter((f) => f !== target),
    }).then(() => scanLocalTracks());
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold">本机离线音乐库</h1>
          <p className="text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>
            支持扫描 MP3 / FLAC / WAV / OGG / M4A，自动提取内嵌专辑封面与同名 .lrc 歌词
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void pickLocalFolder()}
            className="px-3.5 py-2 rounded-xl text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
            style={{ background: 'var(--accent)' }}
          >
            <FolderPlus className="w-4 h-4" />
            <span>添加音乐文件夹</span>
          </button>
          <button
            type="button"
            onClick={() => void scanLocalTracks()}
            className="px-3 py-2 rounded-xl text-xs border flex items-center gap-1.5 cursor-pointer"
            style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-card)' }}
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>重新扫描</span>
          </button>
        </div>
      </div>

      {folders.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {folders.map((f) => (
            <div
              key={f}
              className="px-3 py-1.5 rounded-xl border text-xs flex items-center gap-2"
              style={{
                background: 'var(--bg-card)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <span className="truncate max-w-xs">{f}</span>
              <button
                type="button"
                onClick={() => removeFolder(f)}
                className="hover:text-rose-400 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      <TrackList tracks={localTracks} />
    </div>
  );
}
