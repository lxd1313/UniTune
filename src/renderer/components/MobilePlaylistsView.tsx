import {
  FileMusic,
  ListMusic,
  Palette,
  Plus,
  RefreshCw,
  Server,
  Upload,
  UserCheck,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { SourceBadge } from './SourceBadge';

export function MobilePlaylistsView() {
  const {
    customPlaylists,
    remotePlaylists,
    nasPlaylists,
    openPlaylist,
    setCreatePlaylistOpen,
    importM3u8File,
    syncRemotePlaylists,
    setActiveTab,
  } = useAppStore();

  return (
    <div className="space-y-6 pb-8">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-xl font-bold">我的音乐与歌单</h1>
        <div className="flex items-center gap-2">
          <label
            className="px-3 py-1.5 rounded-xl text-xs border flex items-center gap-1.5 cursor-pointer"
            style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-card)' }}
          >
            <Upload className="w-3.5 h-3.5" />
            <span>导入 M3U8</span>
            <input
              type="file"
              accept=".m3u,.m3u8,audio/mpegurl"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const name = file.name.replace(/\.m3u8?$/i, '') || 'M3U8 导入歌单';
                void file.text().then((text) => importM3u8File(name, text));
                e.target.value = '';
              }}
            />
          </label>
          <button
            type="button"
            onClick={() => setCreatePlaylistOpen(true)}
            className="px-3 py-1.5 rounded-xl text-xs font-semibold text-white flex items-center gap-1 cursor-pointer"
            style={{ background: 'var(--accent)' }}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>新建歌单</span>
          </button>
        </div>
      </div>

      {/* 常用功能快捷网格 */}
      <div className="grid grid-cols-3 gap-2.5">
        <button
          type="button"
          onClick={() => setActiveTab('accounts')}
          className="p-3 rounded-2xl border flex flex-col items-center gap-1.5 text-xs cursor-pointer"
          style={{ background: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}
        >
          <UserCheck className="w-5 h-5" style={{ color: 'var(--accent)' }} />
          <span>账号同步</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('local')}
          className="p-3 rounded-2xl border flex flex-col items-center gap-1.5 text-xs cursor-pointer"
          style={{ background: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}
        >
          <FileMusic className="w-5 h-5" style={{ color: 'var(--accent)' }} />
          <span>本地 / NAS</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('skins')}
          className="p-3 rounded-2xl border flex flex-col items-center gap-1.5 text-xs cursor-pointer"
          style={{ background: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}
        >
          <Palette className="w-5 h-5" style={{ color: 'var(--accent)' }} />
          <span>皮肤商城</span>
        </button>
      </div>

      {/* 跨平台混合歌单 */}
      <section className="space-y-2.5">
        <h2 className="text-sm font-bold" style={{ color: 'var(--text-secondary)' }}>
          跨平台混合歌单
        </h2>
        <div className="space-y-1.5">
          {customPlaylists.map((pl) => (
            <button
              key={pl.uid}
              type="button"
              onClick={() => void openPlaylist(pl)}
              className="w-full p-3 rounded-2xl border flex items-center gap-3 text-left hover-surface cursor-pointer"
              style={{ background: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}
            >
              <div
                className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
                style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
              >
                <ListMusic className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold truncate">{pl.name}</div>
                <div className="text-xs truncate" style={{ color: 'var(--text-muted)' }}>
                  {pl.trackCount} 首曲目 · {pl.description || '跨平台自由混排'}
                </div>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* 平台同步歌单 */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold" style={{ color: 'var(--text-secondary)' }}>
            平台同步歌单
          </h2>
          <button
            type="button"
            onClick={() => void syncRemotePlaylists()}
            className="px-2.5 py-1 rounded-lg border text-xs flex items-center gap-1 cursor-pointer"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <RefreshCw className="w-3 h-3" />
            <span>同步</span>
          </button>
        </div>
        {remotePlaylists.length === 0 ? (
          <div
            className="p-4 rounded-2xl border border-dashed text-xs text-center"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
          >
            在账号中心登录 QQ / 网易云 / B 站后自动同步原有歌单
          </div>
        ) : (
          <div className="space-y-1.5">
            {remotePlaylists.map((pl) => (
              <button
                key={pl.uid}
                type="button"
                onClick={() => void openPlaylist(pl)}
                className="w-full p-3 rounded-2xl border flex items-center gap-3 text-left hover-surface cursor-pointer"
                style={{ background: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}
              >
                <SourceBadge source={pl.source} />
                <span className="text-sm font-medium truncate flex-1">{pl.name}</span>
                <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  {pl.trackCount} 首
                </span>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* NAS 私有歌单 */}
      {nasPlaylists.length > 0 && (
        <section className="space-y-2.5">
          <h2 className="text-sm font-bold flex items-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
            <Server className="w-4 h-4" />
            <span>NAS 私有歌单</span>
          </h2>
          <div className="space-y-1.5">
            {nasPlaylists.map((pl) => (
              <button
                key={pl.uid}
                type="button"
                onClick={() => void openPlaylist(pl)}
                className="w-full p-3 rounded-2xl border flex items-center gap-3 text-left hover-surface cursor-pointer"
                style={{ background: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}
              >
                <SourceBadge source="nas" />
                <span className="text-sm font-medium truncate flex-1">{pl.name}</span>
                <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  {pl.trackCount} 首
                </span>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
