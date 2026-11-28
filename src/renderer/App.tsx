import { useEffect, useMemo } from 'react';
import { findActiveLyricIndex } from '@shared/lyrics';
import { AccountsView } from './components/AccountsView';
import { CreatePlaylistDialog } from './components/CreatePlaylistDialog';
import { DiscoverView } from './components/DiscoverView';
import { EqDialog } from './components/EqDialog';
import { HistoryStatsView } from './components/HistoryStatsView';
import { LocalMusicView } from './components/LocalMusicView';
import { LoginDialog } from './components/LoginDialog';
import { LyricSearchDialog } from './components/LyricSearchDialog';
import { MiniPlayer } from './components/MiniPlayer';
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
import { useAppStore } from './store/useAppStore';

export default function App() {
  const {
    activeTab,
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
    updateModalOpen,
    sleepTimerRemainingSec,
    togglePlay,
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

  return (
    <div className="w-full h-full flex flex-col app-ambient-backdrop relative">
      <TitleBar />

      <div className="flex-1 min-h-0 flex">
        <Sidebar />

        <main className="flex-1 min-w-0 overflow-y-auto scroller p-6">
          {activeTab === 'discover' && <DiscoverView />}
          {activeTab === 'search' && <SearchView />}
          {activeTab === 'playlist' && <PlaylistView />}
          {activeTab === 'accounts' && <AccountsView />}
          {activeTab === 'local' && <LocalMusicView />}
          {activeTab === 'history' && <HistoryStatsView />}
          {activeTab === 'skins' && <SkinStoreView />}
          {activeTab === 'settings' && <SettingsView />}
        </main>

        <QueueDrawer />
      </div>

      <PlayerBar />

      <NowPlayingOverlay />
      <LoginDialog />
      <CreatePlaylistDialog />
      <EqDialog />
      <SleepTimerDialog />
      <LyricSearchDialog />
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
