import {
  BarChart3,
  Compass,
  FileMusic,
  ListMusic,
  Palette,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Upload,
  UserCheck,
} from 'lucide-react';
import { useAppStore, type NavTab } from '../store/useAppStore';
import { SourceBadge } from './SourceBadge';

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: typeof Compass }> = [
  { id: 'discover', label: '发现音乐', icon: Compass },
  { id: 'search', label: '跨平台搜歌', icon: Search },
  { id: 'history', label: '听歌与统计', icon: BarChart3 },
  { id: 'accounts', label: '账号与同步', icon: UserCheck },
  { id: 'local', label: '本地与NAS', icon: FileMusic },
  { id: 'skins', label: '皮肤商城', icon: Palette },
  { id: 'settings', label: '设置与音源', icon: Settings },
];

function cleanDisplayNick(raw: string | undefined, fallback: string): string {
  const trimmed = (raw ?? '').trim();
  const visible = trimmed.replace(/[\s\u200B-\u200D\uFEFF\u3164\u115F\u1160\uFFA0]+/g, '');
  return visible.length > 0 ? trimmed : fallback;
}

export function Sidebar() {
  const {
    activeTab,
    setActiveTab,
    customPlaylists,
    remotePlaylists,
    selectedPlaylist,
    openPlaylist,
    setCreatePlaylistOpen,
    importM3u8File,
    syncRemotePlaylists,
    accounts,
    setLoginModalSource,
  } = useAppStore();

  const qqAcc = accounts.find((a) => a.source === 'qq');
  const ncmAcc = accounts.find((a) => a.source === 'netease');

  return (
    <aside
      className="hidden md:flex w-60 shrink-0 border-r flex-col justify-between backdrop-blur-xl"
      style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-sidebar)' }}
    >
      <div className="p-3 space-y-5 overflow-y-auto scroller flex-1">
        <nav className="space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium transition cursor-pointer"
                style={{
                  background: active ? 'var(--accent-soft)' : 'transparent',
                  color: active ? 'var(--accent)' : 'var(--text-secondary)',
                }}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div>
          <div className="px-2 pb-2 flex items-center justify-between">
            <span
              className="text-xs font-semibold tracking-wider"
              style={{ color: 'var(--text-muted)' }}
            >
              跨平台混合歌单
            </span>
            <div className="flex items-center gap-0.5">
              <label
                className="p-1 rounded-lg hover:opacity-80 cursor-pointer"
                style={{ color: 'var(--text-secondary)' }}
                title="导入 M3U8 歌单"
              >
                <Upload className="w-3.5 h-3.5" />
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
                className="p-1 rounded-lg hover:opacity-80 cursor-pointer"
                style={{ color: 'var(--text-secondary)' }}
                title="新建混合歌单"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
          <div className="space-y-1">
            {customPlaylists.map((pl) => {
              const active =
                activeTab === 'playlist' && selectedPlaylist?.uid === pl.uid;
              return (
                <button
                  key={pl.uid}
                  type="button"
                  onClick={() => void openPlaylist(pl)}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs transition text-left cursor-pointer"
                  style={{
                    background: active ? 'var(--accent-soft)' : 'transparent',
                    color: active ? 'var(--accent)' : 'var(--text-primary)',
                  }}
                >
                  <ListMusic className="w-4 h-4 shrink-0" />
                  <span className="truncate flex-1">{pl.name}</span>
                  <span style={{ color: 'var(--text-muted)' }}>{pl.trackCount}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <div className="px-2 pb-2 flex items-center justify-between">
            <span
              className="text-xs font-semibold tracking-wider"
              style={{ color: 'var(--text-muted)' }}
            >
              平台同步歌单
            </span>
            <button
              type="button"
              onClick={() => void syncRemotePlaylists()}
              className="p-1 rounded-lg hover:opacity-80 cursor-pointer"
              style={{ color: 'var(--text-secondary)' }}
              title="刷新同步歌单"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>
          {remotePlaylists.length === 0 ? (
            <div
              className="px-2.5 py-2 text-xs rounded-xl border border-dashed"
              style={{
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-muted)',
              }}
            >
              登录 QQ / 网易云 / B站后自动同步原有歌单
            </div>
          ) : (
            <div className="space-y-1">
              {remotePlaylists.map((pl) => {
                const active =
                  activeTab === 'playlist' && selectedPlaylist?.uid === pl.uid;
                return (
                  <button
                    key={pl.uid}
                    type="button"
                    onClick={() => void openPlaylist(pl)}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-xs transition text-left cursor-pointer"
                    style={{
                      background: active ? 'var(--accent-soft)' : 'transparent',
                      color: active ? 'var(--accent)' : 'var(--text-primary)',
                    }}
                  >
                    <SourceBadge source={pl.source} />
                    <span className="truncate flex-1">{pl.name}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* 左下角双平台常驻登录状态灯 */}
      <div
        className="p-3 border-t flex items-center gap-2"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        {[
          { id: 'qq' as const, label: 'QQ', acc: qqAcc, color: '#10b981' },
          { id: 'netease' as const, label: '网易云', acc: ncmAcc, color: '#e11d48' },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setLoginModalSource(item.id)}
            className="flex-1 flex items-center gap-2 px-2.5 py-1.5 rounded-xl border text-xs transition hover:opacity-90 cursor-pointer"
            style={{
              background: 'var(--bg-card)',
              borderColor: 'var(--border-subtle)',
            }}
            title={
              item.acc?.loggedIn
                ? `${item.label}已登录：${cleanDisplayNick(item.acc.nickname, '已连接')}（多平台登录态独立保存，互不覆盖）`
                : `点击登录 ${item.label}`
            }
          >
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{
                background: item.acc?.loggedIn ? '#22c55e' : '#64748b',
                boxShadow: item.acc?.loggedIn ? '0 0 8px #22c55e' : 'none',
              }}
            />
            <span className="truncate font-medium">
              {item.acc?.loggedIn
                ? `${item.label} · ${cleanDisplayNick(item.acc.nickname, '已登录')}`
                : `${item.label}未登录`}
            </span>
          </button>
        ))}
      </div>
    </aside>
  );
}
