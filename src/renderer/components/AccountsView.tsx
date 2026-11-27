import { useState, type FormEvent } from 'react';
import { Link2, LogOut, RefreshCw, ShieldCheck } from 'lucide-react';
import type { SourceId } from '@shared/types';
import { useAppStore } from '../store/useAppStore';
import { SourceBadge } from './SourceBadge';

export function AccountsView() {
  const {
    sources,
    accounts,
    setLoginModalSource,
    logoutSource,
    syncRemotePlaylists,
    refreshAccounts,
    importPlaylistByUrl,
  } = useAppStore();

  const [importSource, setImportSource] = useState<SourceId>('netease');
  const [importInput, setImportInput] = useState('');

  const handleImport = (e: FormEvent) => {
    e.preventDefault();
    if (!importInput.trim()) return;
    void importPlaylistByUrl(importSource, importInput.trim());
    setImportInput('');
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold flex items-center gap-2">
            <ShieldCheck className="w-5 h-5" style={{ color: 'var(--accent)' }} />
            <span>平台账号与歌单同步中心</span>
          </h1>
          <p className="text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>
            所有账号 Cookie 通过 Windows 系统加密（safeStorage）保存在本地，重启自动恢复登录态
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void refreshAccounts()}
            className="px-3 py-2 rounded-xl text-xs border flex items-center gap-1.5 cursor-pointer"
            style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-card)' }}
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>检测全部登录态</span>
          </button>
          <button
            type="button"
            onClick={() => void syncRemotePlaylists()}
            className="px-3.5 py-2 rounded-xl text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
            style={{ background: 'var(--accent)' }}
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>同步全部已登录歌单</span>
          </button>
        </div>
      </div>

      {/* 账号状态网格 */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {sources.map((src) => {
          const acc = accounts.find((a) => a.source === src.id);
          return (
            <div
              key={src.id}
              className="p-4 rounded-2xl border flex items-start justify-between gap-4"
              style={{
                background: 'var(--bg-card)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <div className="space-y-1.5 min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <SourceBadge source={src.id} />
                  <span className="text-sm font-semibold">{src.name}</span>
                  {acc?.vipLabel && (
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-medium badge-vip">
                      {acc.vipLabel}
                    </span>
                  )}
                </div>
                <div className="text-xs font-medium">
                  {acc?.loggedIn ? `当前账号：${acc.nickname}` : '未登录'}
                </div>
                <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  {acc?.statusMessage || src.description}
                </div>
              </div>

              {src.supportsLogin ? (
                <div className="flex flex-col gap-1.5 shrink-0">
                  {src.qrLoginModes && src.qrLoginModes.length > 1 && !acc?.loggedIn ? (
                    <div className="flex items-center gap-1.5">
                      {src.qrLoginModes.map((mode) => (
                        <button
                          key={mode.id}
                          type="button"
                          onClick={() => setLoginModalSource(src.id, mode.id)}
                          className="px-2.5 py-1.5 rounded-xl text-xs font-semibold text-white cursor-pointer"
                          style={{
                            background: mode.id === 'wx' ? '#07c160' : '#12b7f5',
                          }}
                        >
                          {mode.label}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setLoginModalSource(src.id)}
                      className="px-3 py-1.5 rounded-xl text-xs font-semibold text-white cursor-pointer"
                      style={{ background: src.badgeColor }}
                    >
                      {acc?.loggedIn ? '续期 / 切号' : '去登录'}
                    </button>
                  )}
                  {acc?.loggedIn && (
                    <button
                      type="button"
                      onClick={() => void logoutSource(src.id)}
                      className="px-3 py-1.5 rounded-xl text-xs border flex items-center justify-center gap-1 cursor-pointer"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      <LogOut className="w-3 h-3" />
                      <span>退出</span>
                    </button>
                  )}
                </div>
              ) : (
                <span className="px-2.5 py-1 rounded-full text-[11px] bg-emerald-500/15 text-emerald-400 shrink-0">
                  免登录直连
                </span>
              )}
            </div>
          );
        })}
      </div>

      {/* 按歌单链接 / ID 同步导入 */}
      <form
        onSubmit={handleImport}
        className="p-5 rounded-2xl border space-y-3"
        style={{
          background: 'var(--bg-panel)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="flex items-center gap-2 text-sm font-semibold">
          <Link2 className="w-4 h-4" style={{ color: 'var(--accent)' }} />
          <span>粘贴公开歌单链接或歌单 ID 一键导入为跨平台歌单</span>
        </div>
        <div className="flex flex-wrap gap-2">
          <select
            value={importSource}
            onChange={(e) => setImportSource(e.target.value as SourceId)}
            className="px-3 py-2 rounded-xl border text-xs outline-none"
            style={{
              background: 'var(--bg-app)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          >
            <option value="netease">网易云音乐</option>
            <option value="qq">QQ 音乐</option>
            <option value="kuwo">酷我音乐</option>
            <option value="kugou">酷狗音乐</option>
          </select>
          <input
            type="text"
            value={importInput}
            onChange={(e) => setImportInput(e.target.value)}
            placeholder="粘贴歌单网页链接或纯数字歌单 ID..."
            className="flex-1 min-w-[220px] px-3 py-2 rounded-xl border bg-transparent text-xs outline-none"
            style={{ borderColor: 'var(--border-subtle)' }}
          />
          <button
            type="submit"
            className="px-4 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer"
            style={{ background: 'var(--accent)' }}
          >
            导入歌单
          </button>
        </div>
      </form>
    </div>
  );
}
