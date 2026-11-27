import { Disc3, Play, Radio, RefreshCw, Sparkles } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { SourceBadge } from './SourceBadge';
import { TrackList } from './TrackList';

export function DiscoverView() {
  const {
    discoverPlaylists,
    discoverTracks,
    discoverLoading,
    refreshDiscover,
    openPlaylist,
    playTrack,
    accounts,
    setLoginModalSource,
  } = useAppStore();

  const qqLogged = accounts.some((a) => a.source === 'qq' && a.loggedIn);
  const ncmLogged = accounts.some((a) => a.source === 'netease' && a.loggedIn);

  return (
    <div className="space-y-8">
      {/* 顶部双平台快捷状态卡片 */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div
          className="p-4 rounded-2xl border backdrop-blur-md flex flex-col justify-between gap-3"
          style={{
            background: 'var(--bg-card)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-emerald-400">QQ 音乐连接状态</span>
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                qqLogged ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]' : 'bg-slate-500'
              }`}
            />
          </div>
          <div className="text-sm font-medium">
            {qqLogged ? '已保留登录态，同步专属歌单' : '登录 QQ 音乐，听周杰伦等独家曲库'}
          </div>
          <button
            type="button"
            onClick={() => setLoginModalSource('qq')}
            className="self-start px-3 py-1.5 rounded-xl text-xs font-semibold text-white cursor-pointer"
            style={{ background: '#10b981' }}
          >
            {qqLogged ? '管理 / 刷新状态' : '扫码或网页登录'}
          </button>
        </div>

        <div
          className="p-4 rounded-2xl border backdrop-blur-md flex flex-col justify-between gap-3"
          style={{
            background: 'var(--bg-card)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-rose-400">网易云音乐连接状态</span>
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                ncmLogged ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]' : 'bg-slate-500'
              }`}
            />
          </div>
          <div className="text-sm font-medium">
            {ncmLogged ? '已保留登录态，可听每日推荐' : '登录网易云，同步日推与红心歌单'}
          </div>
          <button
            type="button"
            onClick={() => setLoginModalSource('netease')}
            className="self-start px-3 py-1.5 rounded-xl text-xs font-semibold text-white cursor-pointer"
            style={{ background: '#e11d48' }}
          >
            {ncmLogged ? '管理 / 刷新状态' : '扫码或网页登录'}
          </button>
        </div>

        <div
          className="p-4 rounded-2xl border backdrop-blur-md flex flex-col justify-between gap-3"
          style={{
            background: 'var(--bg-card)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-sky-400 flex items-center gap-1">
              <Radio className="w-3.5 h-3.5" /> 公开免费音源
            </span>
            <span className="w-2.5 h-2.5 rounded-full bg-sky-400 shadow-[0_0_8px_#38bdf8]" />
          </div>
          <div className="text-sm font-medium">
            B站音乐、Audius、全球免费电台与本地曲库免登录直接听
          </div>
          <button
            type="button"
            onClick={() => {
              if (discoverTracks[0]) void playTrack(discoverTracks[0], discoverTracks);
            }}
            className="self-start px-3 py-1.5 rounded-xl text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
            style={{ background: 'var(--accent)' }}
          >
            <Play className="w-3.5 h-3.5" />
            <span>立即播放精选流</span>
          </button>
        </div>
      </section>

      {/* 横向唱片架（YesPlayMusic 风格） */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4" style={{ color: 'var(--accent)' }} />
            <h2 className="text-lg font-bold">唱片架精选歌单</h2>
          </div>
          <button
            type="button"
            onClick={() => void refreshDiscover()}
            disabled={discoverLoading}
            className="px-3 py-1 rounded-lg text-xs border flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-card)' }}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${discoverLoading ? 'animate-spin' : ''}`} />
            <span>{discoverLoading ? '刷新中...' : '刷新推荐'}</span>
          </button>
        </div>
        {discoverPlaylists.length === 0 ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {Array.from({ length: 5 }).map((_, i) => (
              <div
                key={i}
                className="rounded-2xl p-2.5 border animate-pulse"
                style={{
                  background: 'var(--bg-card)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <div className="aspect-square rounded-xl mb-2.5 bg-slate-700/35" />
                <div className="h-3 rounded bg-slate-700/35 w-3/4" />
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {discoverPlaylists.slice(0, 10).map((pl) => (
              <button
                key={pl.uid}
                type="button"
                onClick={() => void openPlaylist(pl)}
                className="group text-left rounded-2xl p-2.5 border transition hover:-translate-y-0.5 cursor-pointer"
                style={{
                  background: 'var(--bg-card)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <div className="relative aspect-square rounded-xl overflow-hidden mb-2.5 cover-placeholder flex items-center justify-center">
                  {pl.coverUrl ? (
                    <img
                      src={pl.coverUrl}
                      alt={pl.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                      loading="lazy"
                    />
                  ) : (
                    <Disc3 className="w-10 h-10" style={{ color: 'var(--text-muted)' }} />
                  )}
                  <div className="absolute top-2 right-2">
                    <SourceBadge source={pl.source} />
                  </div>
                </div>
                <div className="text-xs font-semibold line-clamp-2 leading-snug">
                  {pl.name}
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* 跨平台新歌与免费推荐 */}
      <section className="space-y-3">
        <h2 className="text-lg font-bold">跨平台热门与免费曲库</h2>
        {discoverTracks.length === 0 ? (
          <div
            className="py-10 text-center text-xs rounded-2xl border border-dashed"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
          >
            正在从 QQ 音乐、网易云、B站、Audius 与全球免费电台拉取推荐曲库...
          </div>
        ) : (
          <TrackList tracks={discoverTracks} />
        )}
      </section>
    </div>
  );
}
