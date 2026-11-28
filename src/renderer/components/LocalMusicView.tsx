import { useMemo, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Disc3,
  FolderPlus,
  HardDrive,
  Plus,
  RefreshCw,
  Server,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { NasServerConfig } from '@shared/types';
import { useAppStore } from '../store/useAppStore';
import { TrackList } from './TrackList';

type LocalSubTab = 'local' | 'nas';
type LocalGroupMode = 'all' | 'artist' | 'album';

export function LocalMusicView() {
  const {
    config,
    localTracks,
    pickLocalFolder,
    scanLocalTracks,
    enrichLocalTracks,
    updateConfig,
    nasServers,
    nasTracks,
    nasPlaylists,
    nasSecretFlags,
    saveNasServer,
    deleteNasServer,
    refreshNasData,
    openPlaylist,
    notify,
  } = useAppStore();

  const [subTab, setSubTab] = useState<LocalSubTab>('local');
  const [groupMode, setGroupMode] = useState<LocalGroupMode>('all');
  const [selectedGroup, setSelectedGroup] = useState<string | null>(null);
  const [enriching, setEnriching] = useState(false);

  const [nasName, setNasName] = useState('');
  const [nasType, setNasType] = useState<'subsonic' | 'webdav'>('subsonic');
  const [nasUrl, setNasUrl] = useState('');
  const [nasUsername, setNasUsername] = useState('');
  const [nasPassword, setNasPassword] = useState('');
  const [nasRootPath, setNasRootPath] = useState('');
  const [testingNas, setTestingNas] = useState(false);

  const folders = config?.localFolders ?? [];

  const removeFolder = (target: string) => {
    void updateConfig({
      localFolders: folders.filter((f) => f !== target),
    }).then(() => scanLocalTracks());
  };

  const groups = useMemo(() => {
    if (groupMode === 'all') return [];
    const map = new Map<string, typeof localTracks>();
    for (const t of localTracks) {
      const key =
        groupMode === 'artist' ? t.artists[0] || '未知歌手' : t.album || '未知专辑';
      const arr = map.get(key) ?? [];
      arr.push(t);
      map.set(key, arr);
    }
    return [...map.entries()].sort((a, b) => b[1].length - a[1].length);
  }, [localTracks, groupMode]);

  const displayedLocalTracks = useMemo(() => {
    if (groupMode === 'all' || !selectedGroup) return localTracks;
    return groups.find(([k]) => k === selectedGroup)?.[1] ?? [];
  }, [groupMode, selectedGroup, localTracks, groups]);

  const handleEnrich = async () => {
    setEnriching(true);
    try {
      await enrichLocalTracks();
    } finally {
      setEnriching(false);
    }
  };

  const buildDraftServer = (): NasServerConfig => ({
    id: `nas_${Date.now()}`,
    name: nasName.trim() || (nasType === 'subsonic' ? 'Navidrome 曲库' : 'WebDAV 曲库'),
    type: nasType,
    url: nasUrl.trim(),
    username: nasUsername.trim(),
    enabled: true,
    rootPath: nasRootPath.trim() || undefined,
  });

  const handleTestNas = async () => {
    if (!nasUrl.trim()) {
      notify('请先填写服务器地址', 'warning');
      return;
    }
    setTestingNas(true);
    try {
      const res = await window.unitune.testNasServer(buildDraftServer(), nasPassword);
      notify(res.message, res.ok ? 'success' : 'error');
    } finally {
      setTestingNas(false);
    }
  };

  const handleSaveNas = async (e: FormEvent) => {
    e.preventDefault();
    if (!nasUrl.trim()) return;
    await saveNasServer(buildDraftServer(), nasPassword);
    setNasName('');
    setNasUrl('');
    setNasUsername('');
    setNasPassword('');
    setNasRootPath('');
  };

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2 p-1 rounded-2xl border" style={{ background: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}>
          <button
            type="button"
            onClick={() => setSubTab('local')}
            className="px-4 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition"
            style={{
              background: subTab === 'local' ? 'var(--accent)' : 'transparent',
              color: subTab === 'local' ? '#fff' : 'var(--text-secondary)',
            }}
          >
            <HardDrive className="w-3.5 h-3.5" />
            <span>本机离线音乐库 ({localTracks.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('nas')}
            className="px-4 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition"
            style={{
              background: subTab === 'nas' ? 'var(--accent)' : 'transparent',
              color: subTab === 'nas' ? '#fff' : 'var(--text-secondary)',
            }}
          >
            <Server className="w-3.5 h-3.5" />
            <span>NAS 私有曲库 ({nasServers.length})</span>
          </button>
        </div>

        {subTab === 'local' ? (
          <div className="flex flex-wrap items-center gap-2">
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
              onClick={() => void handleEnrich()}
              disabled={enriching}
              className="px-3 py-2 rounded-xl text-xs border flex items-center gap-1.5 hover-surface cursor-pointer disabled:opacity-50"
              style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-card)' }}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{enriching ? '补全中...' : '一键补全封面'}</span>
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
        ) : (
          <button
            type="button"
            onClick={() => void refreshNasData()}
            className="px-3 py-2 rounded-xl text-xs border flex items-center gap-1.5 cursor-pointer"
            style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-card)' }}
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>刷新私有曲库</span>
          </button>
        )}
      </div>

      {subTab === 'local' ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs flex items-center gap-2" style={{ color: 'var(--text-secondary)' }}>
              <span>支持 MP3 / FLAC / WAV / OGG / M4A，自动读取封面与同名 .lrc</span>
              {folders.length > 0 && (
                <span className="px-2 py-0.5 rounded-full text-[11px] bg-emerald-500/15 text-emerald-400">
                  已开启文件夹变动自动监听
                </span>
              )}
            </p>

            <div className="flex items-center gap-1.5">
              {(
                [
                  { id: 'all', label: '全部歌曲' },
                  { id: 'artist', label: '按歌手' },
                  { id: 'album', label: '按专辑' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setGroupMode(m.id);
                    setSelectedGroup(null);
                  }}
                  className="px-3 py-1 rounded-full text-xs border cursor-pointer"
                  style={{
                    borderColor: groupMode === m.id ? 'var(--accent)' : 'var(--border-subtle)',
                    background: groupMode === m.id ? 'var(--accent-soft)' : 'var(--bg-card)',
                    color: groupMode === m.id ? 'var(--accent)' : 'var(--text-secondary)',
                  }}
                >
                  {m.label}
                </button>
              ))}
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

          {groupMode !== 'all' && groups.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {groups.map(([name, items]) => {
                const active = selectedGroup === name;
                return (
                  <button
                    key={name}
                    type="button"
                    onClick={() => setSelectedGroup(active ? null : name)}
                    className="px-3 py-1.5 rounded-xl border text-xs flex items-center gap-1.5 cursor-pointer"
                    style={{
                      background: active ? 'var(--accent-soft)' : 'var(--bg-card)',
                      borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                      color: active ? 'var(--accent)' : 'var(--text-primary)',
                    }}
                  >
                    <span>{name}</span>
                    <span style={{ color: 'var(--text-muted)' }}>({items.length})</span>
                  </button>
                );
              })}
            </div>
          )}

          <TrackList tracks={displayedLocalTracks} />
        </>
      ) : (
        <div className="space-y-6">
          {/* 添加 NAS 服务器 */}
          <form
            onSubmit={(e) => void handleSaveNas(e)}
            className="p-4 rounded-2xl border space-y-3"
            style={{ background: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="text-sm font-semibold">接入 Navidrome / Subsonic 或 WebDAV 私有曲库</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
              <input
                type="text"
                value={nasName}
                onChange={(e) => setNasName(e.target.value)}
                placeholder="服务器名称（如：家里 NAS）"
                className="px-3 py-2 rounded-xl border bg-transparent outline-none"
                style={{ borderColor: 'var(--border-subtle)' }}
              />
              <select
                value={nasType}
                onChange={(e) => setNasType(e.target.value as 'subsonic' | 'webdav')}
                className="px-3 py-2 rounded-xl border outline-none"
                style={{
                  background: 'var(--bg-app)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              >
                <option value="subsonic">Navidrome / Subsonic API</option>
                <option value="webdav">WebDAV 音乐目录</option>
              </select>
              <input
                type="url"
                value={nasUrl}
                onChange={(e) => setNasUrl(e.target.value)}
                placeholder="地址，如 http://192.168.1.10:4533"
                required
                className="px-3 py-2 rounded-xl border bg-transparent outline-none"
                style={{ borderColor: 'var(--border-subtle)' }}
              />
              <input
                type="text"
                value={nasUsername}
                onChange={(e) => setNasUsername(e.target.value)}
                placeholder="用户名"
                className="px-3 py-2 rounded-xl border bg-transparent outline-none"
                style={{ borderColor: 'var(--border-subtle)' }}
              />
              <input
                type="password"
                value={nasPassword}
                onChange={(e) => setNasPassword(e.target.value)}
                placeholder="密码（将使用 DPAPI 加密保存）"
                className="px-3 py-2 rounded-xl border bg-transparent outline-none"
                style={{ borderColor: 'var(--border-subtle)' }}
              />
              {nasType === 'webdav' && (
                <input
                  type="text"
                  value={nasRootPath}
                  onChange={(e) => setNasRootPath(e.target.value)}
                  placeholder="WebDAV 子目录（可选，如 /Music）"
                  className="px-3 py-2 rounded-xl border bg-transparent outline-none"
                  style={{ borderColor: 'var(--border-subtle)' }}
                />
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleTestNas()}
                disabled={testingNas}
                className="px-3.5 py-2 rounded-xl text-xs border hover-surface cursor-pointer disabled:opacity-50"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                {testingNas ? '测试中...' : '测试连接'}
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl text-xs font-semibold text-white flex items-center gap-1 cursor-pointer"
                style={{ background: 'var(--accent)' }}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>保存服务器</span>
              </button>
            </div>
          </form>

          {/* 已配置服务器列表 */}
          {nasServers.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {nasServers.map((s) => (
                <div
                  key={s.id}
                  className="p-3.5 rounded-2xl border flex items-center justify-between gap-3"
                  style={{ background: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-sm font-semibold">
                      <span className="truncate">{s.name}</span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] bg-teal-500/15 text-teal-400">
                        {s.type === 'subsonic' ? 'Subsonic' : 'WebDAV'}
                      </span>
                      {nasSecretFlags[s.id] && (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      )}
                    </div>
                    <div className="text-xs truncate mt-0.5" style={{ color: 'var(--text-muted)' }}>
                      {s.url} · {s.username || '匿名'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void deleteNasServer(s.id)}
                    className="p-2 rounded-xl text-rose-400 hover:bg-rose-500/15 cursor-pointer"
                    title="移除服务器"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* NAS 歌单 */}
          {nasPlaylists.length > 0 && (
            <div className="space-y-2">
              <h2 className="text-base font-bold">私有服务器歌单</h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                {nasPlaylists.map((pl) => (
                  <button
                    key={pl.uid}
                    type="button"
                    onClick={() => void openPlaylist(pl)}
                    className="p-3 rounded-2xl border text-left hover-surface cursor-pointer"
                    style={{ background: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}
                  >
                    <div className="aspect-square rounded-xl overflow-hidden cover-placeholder mb-2 flex items-center justify-center">
                      {pl.coverUrl ? (
                        <img src={pl.coverUrl} alt={pl.name} className="w-full h-full object-cover" />
                      ) : (
                        <Disc3 className="w-8 h-8" style={{ color: 'var(--text-muted)' }} />
                      )}
                    </div>
                    <div className="text-xs font-semibold truncate">{pl.name}</div>
                    <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      {pl.trackCount} 首曲目
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* NAS 曲目列表 */}
          <div className="space-y-2">
            <h2 className="text-base font-bold">私有曲库随机/目录曲目</h2>
            <TrackList tracks={nasTracks} />
          </div>
        </div>
      )}
    </div>
  );
}
