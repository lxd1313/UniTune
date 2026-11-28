import { useEffect, useMemo, type FormEvent } from 'react';
import {
  BarChart3,
  Compass,
  Disc3,
  ListMusic,
  Pause,
  Play,
  Search,
  Settings,
  SkipForward,
  Sliders,
  Wifi,
} from 'lucide-react';
import { findActiveLyricIndex } from '@shared/lyrics';
import { isDesktopElectron } from './api/mobileBridge';
import { AccountsView } from './components/AccountsView';
import { AppLogo } from './components/AppLogo';
import { CreatePlaylistDialog } from './components/CreatePlaylistDialog';
import { DiscoverView } from './components/DiscoverView';
import { EqDialog } from './components/EqDialog';
import { HistoryStatsView } from './components/HistoryStatsView';
import { LocalMusicView } from './components/LocalMusicView';
import { LoginDialog } from './components/LoginDialog';
import { LyricSearchDialog } from './components/LyricSearchDialog';
import { MiniPlayer } from './components/MiniPlayer';
import { MobileConnectDialog } from './components/MobileConnectDialog';
import { MobilePlaylistsView } from './components/MobilePlaylistsView';
import { NowPlayingOverlay } from './components/NowPlayingOverlay';
import { PlayerBar } from './components/PlayerBar';
import { PlaylistView } from './components/PlaylistView';
import { QueueDrawer } from './components/QueueDrawer';
import { SearchView } from './components/SearchView';
import { SettingsView } from './components/SettingsView';
import { Sidebar } from './components/Sidebar';
import { SkinStoreView } from './components/SkinStoreView';
import { SleepTimerDialog } from './components/SleepTimerDialog';
import { TitleBar } from './components/TitleBar';
import { UpdateDialog } from './components/UpdateDialog';
import { useAppStore, type NavTab } from './store/useAppStore';

const MOBILE_NAV: Array<{ id: NavTab; label: string; icon: typeof Compass }> = [
  { id: 'discover', label: '发现', icon: Compass },
  { id: 'search', label: '搜歌', icon: Search },
  { id: 'mobile-library', label: '歌单', icon: ListMusic },
  { id: 'history', label: '历史', icon: BarChart3 },
  { id: 'settings', label: '设置', icon: Settings },
];

export default function App() {
  const {
    activeTab,
    setActiveTab,
    miniMode,
    toasts,
    bootstrap,
    currentTrack,
    isPlaying,
    currentTime,
    lyrics,
    config,
    customPlaylists,
    loginModalSource,
    createPlaylistOpen,
    eqModalOpen,
    sleepTimerOpen,
    lyricSearchOpen,
    mobileConnectOpen,
    updateModalOpen,
    sleepTimerRemainingSec,
    searchQuery,
    setSearchQuery,
    runSearch,
    togglePlay,
    playNext,
    setNowPlayingOpen,
    setQueueOpen,
    queueOpen,
    setEqModalOpen,
    setMobileConnectOpen,
  } = useAppStore();

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      if (
        loginModalSource ||
        createPlaylistOpen ||
        eqModalOpen ||
        sleepTimerOpen ||
        lyricSearchOpen ||
        mobileConnectOpen ||
        updateModalOpen
      ) {
        return;
      }
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (
        tag === 'input' ||
        tag === 'textarea' ||
        tag === 'select' ||
        tag === 'button' ||
        target?.isContentEditable
      ) {
        return;
      }
      e.preventDefault();
      void togglePlay();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    loginModalSource,
    createPlaylistOpen,
    eqModalOpen,
    sleepTimerOpen,
    lyricSearchOpen,
    mobileConnectOpen,
    updateModalOpen,
    togglePlay,
  ]);

  const lyricOffsetSec = currentTrack ? config?.lyricOffsets?.[currentTrack.uid] ?? 0 : 0;

  const activeLyric = useMemo(() => {
    const idx = findActiveLyricIndex(lyrics, currentTime, lyricOffsetSec);
    return idx >= 0 ? lyrics[idx] : undefined;
  }, [lyrics, currentTime, lyricOffsetSec]);

  const isFavorite = useMemo(() => {
    if (!currentTrack) return false;
    const fav = customPlaylists.find((p) => p.uid === 'mix:favorites');
    return Boolean(fav?.tracks?.some((t) => t.uid === currentTrack.uid));
  }, [currentTrack, customPlaylists]);

  const lyricText = activeLyric?.text ?? '';
  const lyricTranslation = activeLyric?.translation ?? '';

  useEffect(() => {
    window.unitune.syncPlaybackState({
      title: currentTrack?.title ?? '合声 UniTune',
      artist: currentTrack?.artists.join(' / ') ?? '',
      source: currentTrack?.source,
      coverUrl: currentTrack?.coverUrl,
      isPlaying,
      isFavorite,
      playMode: config?.playMode ?? 'sequence',
      volume: config?.volume ?? 0.78,
      lyricText: lyricText || (currentTrack ? `${currentTrack.title} - ${currentTrack.artists.join(' / ')}` : '合声 UniTune · 桌面歌词'),
      lyricTranslation: lyricTranslation || undefined,
      desktopLyricVisible: false,
      desktopLyricConfig: config?.desktopLyric,
      sleepTimerRemainingSec,
      theme: config?.theme ?? 'shelf-dark',
    });
  }, [
    currentTrack?.uid,
    currentTrack?.title,
    currentTrack?.coverUrl,
    isPlaying,
    isFavorite,
    config?.playMode,
    config?.volume,
    config?.theme,
    config?.desktopLyric,
    sleepTimerRemainingSec,
    lyricText,
    lyricTranslation,
  ]);

  if (miniMode) {
    return <MiniPlayer />;
  }

  const handleMobileSearch = (e: FormEvent) => {
    e.preventDefault();
    void runSearch();
  };

  return (
    <div className="w-full h-full flex flex-col app-ambient-backdrop relative">
      <TitleBar />

      {/* 手机端顶部搜索与连接栏 */}
      <header
        className="md:hidden safe-top px-3 py-2.5 flex items-center gap-2 border-b shrink-0"
        style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-sidebar)' }}
      >
        <AppLogo className="w-7 h-7 rounded-lg shrink-0" />
        <form onSubmit={handleMobileSearch} className="flex-1 min-w-0">
          <div
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full border"
            style={{ background: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}
          >
            <Search className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="跨平台搜歌..."
              className="w-full bg-transparent outline-none text-xs"
              style={{ color: 'var(--text-primary)' }}
            />
          </div>
        </form>
        <button
          type="button"
          onClick={() => setEqModalOpen(true)}
          className="p-2 rounded-xl border shrink-0 cursor-pointer"
          style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
          aria-label="打开均衡器"
        >
          <Sliders className="w-4 h-4" />
        </button>
        {!isDesktopElectron() && (
          <button
            type="button"
            onClick={() => setMobileConnectOpen(true)}
            className="p-2 rounded-xl border shrink-0 cursor-pointer"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--accent)' }}
            aria-label="服务端连接设置"
          >
            <Wifi className="w-4 h-4" />
          </button>
        )}
      </header>

      <div className="flex-1 min-h-0 flex">
        <Sidebar />

        <main className="flex-1 min-w-0 overflow-y-auto scroller p-4 md:p-6">
          {activeTab === 'discover' && <DiscoverView />}
          {activeTab === 'search' && <SearchView />}
          {activeTab === 'mobile-library' && <MobilePlaylistsView />}
          {activeTab === 'playlist' && <PlaylistView />}
          {activeTab === 'accounts' && <AccountsView />}
          {activeTab === 'local' && <LocalMusicView />}
          {activeTab === 'history' && <HistoryStatsView />}
          {activeTab === 'skins' && <SkinStoreView />}
          {activeTab === 'settings' && <SettingsView />}
        </main>

        <QueueDrawer />
      </div>

      {/* 手机端吸底迷你播控条 */}
      {currentTrack && (
        <div
          onClick={() => setNowPlayingOpen(true)}
          className="md:hidden mx-3 mb-1.5 px-3 py-2 rounded-2xl border flex items-center gap-3 backdrop-blur-xl shadow-lg shrink-0 cursor-pointer"
          style={{ background: 'var(--bg-player)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="w-10 h-10 rounded-xl overflow-hidden cover-placeholder shrink-0 flex items-center justify-center">
            {currentTrack.coverUrl ? (
              <img src={currentTrack.coverUrl} alt={currentTrack.title} className="w-full h-full object-cover" />
            ) : (
              <Disc3 className="w-5 h-5" style={{ color: 'var(--text-muted)' }} />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold truncate">{currentTrack.title}</div>
            <div className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
              {currentTrack.artists.join(' / ')}
            </div>
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              void togglePlay();
            }}
            className="w-8 h-8 rounded-full flex items-center justify-center text-white shrink-0 cursor-pointer"
            style={{ background: 'var(--accent)' }}
            aria-label={isPlaying ? '暂停' : '播放'}
          >
            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              void playNext(false);
            }}
            className="p-1.5 rounded-lg shrink-0 cursor-pointer"
            style={{ color: 'var(--text-primary)' }}
            aria-label="下一首"
          >
            <SkipForward className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setQueueOpen(!queueOpen);
            }}
            className="p-1.5 rounded-lg shrink-0 cursor-pointer"
            style={{ color: 'var(--text-secondary)' }}
            aria-label="播放队列"
          >
            <ListMusic className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 手机端底部 5 格导航栏 */}
      <nav
        className="md:hidden safe-bottom border-t grid grid-cols-5 px-1 py-1.5 shrink-0 backdrop-blur-xl"
        style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-sidebar)' }}
      >
        {MOBILE_NAV.map((item) => {
          const Icon = item.icon;
          const active =
            activeTab === item.id ||
            (item.id === 'mobile-library' &&
              (activeTab === 'playlist' ||
                activeTab === 'accounts' ||
                activeTab === 'local' ||
                activeTab === 'skins'));
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className="flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl text-[11px] font-medium cursor-pointer"
              style={{ color: active ? 'var(--accent)' : 'var(--text-muted)' }}
            >
              <Icon className="w-4 h-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <PlayerBar />

      <NowPlayingOverlay />
      <LoginDialog />
      <CreatePlaylistDialog />
      <EqDialog />
      <SleepTimerDialog />
      <LyricSearchDialog />
      <MobileConnectDialog />
      <UpdateDialog />

      {/* 轻量通知气泡 */}
      <div className="fixed top-16 right-5 z-[60] space-y-2 pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className="px-4 py-2.5 rounded-xl text-xs font-medium shadow-2xl border backdrop-blur-xl"
            style={{
              background: 'var(--bg-player)',
              borderColor: 'var(--border-subtle)',
              color:
                t.tone === 'error'
                  ? '#e11d48'
                  : t.tone === 'warning'
                    ? 'var(--status-warning-text)'
                    : t.tone === 'success'
                      ? 'var(--status-success-text)'
                      : 'var(--text-primary)',
            }}
          >
            {t.text}
          </div>
        ))}
      </div>
    </div>
  );
}
