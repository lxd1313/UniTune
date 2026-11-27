import type { FormEvent } from 'react';
import {
  ArrowUpCircle,
  Minus,
  Maximize2,
  Palette,
  PictureInPicture2,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { AppLogo } from './AppLogo';

export function TitleBar() {
  const {
    searchQuery,
    setSearchQuery,
    runSearch,
    activeTab,
    setActiveTab,
    toggleMiniMode,
    setNowPlayingOpen,
    nowPlayingOpen,
    currentTrack,
    updateInfo,
    setUpdateModalOpen,
  } = useAppStore();

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void runSearch();
  };

  const inSkinStore = activeTab === 'skins';

  return (
    <header
      className={`${nowPlayingOpen ? '' : 'drag-region '}h-14 px-4 flex items-center justify-between gap-4 border-b shrink-0`}
      style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-sidebar)' }}
    >
      <div className="flex items-center gap-2.5 min-w-[160px]">
        <AppLogo className="w-8 h-8 rounded-lg shadow shrink-0" />
        <div className="leading-tight">
          <div className="text-sm font-semibold tracking-wide">合声 UniTune</div>
          <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
            双平台 · 自由音源
          </div>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="no-drag flex-1 max-w-xl">
        <div
          className="flex items-center gap-2 px-3.5 py-1.5 rounded-full border transition"
          style={{
            background: 'var(--bg-card)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <Search className="w-4 h-4 shrink-0" style={{ color: 'var(--text-muted)' }} />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="一次搜出 QQ音乐、网易云、B站、酷狗、酷我与免费曲库..."
            className="w-full bg-transparent outline-none text-sm"
            style={{ color: 'var(--text-primary)' }}
          />
        </div>
      </form>

      <div className="no-drag flex items-center gap-1.5 relative">
        {currentTrack && (
          <button
            type="button"
            onClick={() => setNowPlayingOpen(true)}
            className="px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition hover:opacity-90 cursor-pointer"
            style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
            title="展开全屏动效播放页"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>动效播放页</span>
          </button>
        )}

        {updateInfo?.status === 'update-available' && (
          <button
            type="button"
            onClick={() => setUpdateModalOpen(true)}
            className="px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer status-banner-ok"
            title={`发现新版本 v${updateInfo.latestVersion}，点击查看更新`}
          >
            <ArrowUpCircle className="w-3.5 h-3.5" />
            <span>新版 v{updateInfo.latestVersion}</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => setActiveTab('skins')}
          className="px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition hover:opacity-90 cursor-pointer border"
          style={{
            borderColor: inSkinStore ? 'var(--accent)' : 'var(--border-subtle)',
            background: inSkinStore ? 'var(--accent-soft)' : 'transparent',
            color: inSkinStore ? 'var(--accent)' : 'var(--text-secondary)',
          }}
          title="打开皮肤商城（12 套首页皮肤 + 播放页样式 + 网络导入）"
        >
          <Palette className="w-3.5 h-3.5" />
          <span>皮肤商城</span>
        </button>

        <button
          type="button"
          onClick={() => void toggleMiniMode()}
          className="p-2 rounded-lg transition hover:opacity-80 cursor-pointer"
          style={{ color: 'var(--text-secondary)' }}
          title="切换迷你悬浮窗"
        >
          <PictureInPicture2 className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => void window.unitune.windowControl('minimize')}
          className="p-2 rounded-lg transition hover:opacity-80 cursor-pointer"
          style={{ color: 'var(--text-secondary)' }}
          title="最小化"
        >
          <Minus className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => void window.unitune.windowControl('maximize')}
          className="p-2 rounded-lg transition hover:opacity-80 cursor-pointer"
          style={{ color: 'var(--text-secondary)' }}
          title="最大化 / 还原"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => void window.unitune.windowControl('close')}
          className="p-2 rounded-lg transition hover:bg-rose-500/20 hover:text-rose-400 cursor-pointer"
          style={{ color: 'var(--text-secondary)' }}
          title="最小化到托盘"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </header>
  );
}
