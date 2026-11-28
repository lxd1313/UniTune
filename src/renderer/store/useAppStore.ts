import { create } from 'zustand';
import { DEFAULT_EQ_CONFIG } from '@shared/eqPresets';
import type {
  AccountInfo,
  AppConfig,
  AudioCacheStats,
  EqConfig,
  LyricLine,
  MobileServerConfig,
  MobileServerStatus,
  NasServerConfig,
  PlayHistoryItem,
  Playlist,
  PlayMode,
  QrLoginMode,
  ShortcutConfig,
  ShortcutRegistrationStatus,
  SourceDescriptor,
  SourceId,
  ThemeId,
  Track,
  UpdateCheckResult,
  UpdateDownloadProgress,
  VisualizerMode,
} from '@shared/types';
import {
  getMobileServerConnection,
  isDesktopElectron,
} from '../api/mobileBridge';
import { audioEngine } from '../audio/audioEngine';
import { updateDynamicCoverPalette } from '../audio/colorExtract';
import {
  bindMediaSessionHandlers,
  updateMediaSessionMetadata,
  updateMediaSessionPlaybackState,
  updateMediaSessionPosition,
} from '../audio/mediaSession';
import { applySkinToDocument } from '../skins/applySkin';
import {
  parseCustomSkinJson,
  resolveActiveSkin,
} from '../skins/catalog';

export type NavTab =
  | 'discover'
  | 'search'
  | 'mobile-library'
  | 'playlist'
  | 'accounts'
  | 'local'
  | 'history'
  | 'skins'
  | 'settings';

export interface ToastNotice {
  id: number;
  text: string;
  tone: 'info' | 'success' | 'warning' | 'error';
}

interface AppState {
  initialized: boolean;
  activeTab: NavTab;
  selectedPlaylist: Playlist | null;
  selectedPlaylistTracks: Track[];
  loadingPlaylist: boolean;

  sources: SourceDescriptor[];
  config: AppConfig | null;
  accounts: AccountInfo[];
  customPlaylists: Playlist[];
  remotePlaylists: Playlist[];
  discoverPlaylists: Playlist[];
  discoverTracks: Track[];
  discoverLoading: boolean;
  localTracks: Track[];
  playHistory: PlayHistoryItem[];
  nasServers: NasServerConfig[];
  nasTracks: Track[];
  nasPlaylists: Playlist[];
  nasSecretFlags: Record<string, boolean>;
  cloudSyncSecretFlags: { webdav: boolean; gist: boolean };
  audioCacheStats: AudioCacheStats | null;

  searchQuery: string;
  searchFilter: SourceId | 'all';
  searchResults: Track[];
  searching: boolean;

  queue: Track[];
  currentIndex: number;
  currentTrack: Track | null;
  consecutiveFailCount: number;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  resumePositionSec: number | null;
  playbackRate: number;
  muted: boolean;
  lastNonZeroVolume: number;
  qualityLabel: string;
  replacedNotice: string;
  lyrics: LyricLine[];

  sleepTimerMode: 'off' | 'countdown' | 'after-track';
  sleepTimerRemainingSec: number | null;
  sleepTimerAction: 'pause' | 'quit';

  nowPlayingOpen: boolean;
  queueOpen: boolean;
  miniMode: boolean;
  loginModalSource: SourceId | null;
  loginModalQrMode: QrLoginMode | null;
  createPlaylistOpen: boolean;
  eqModalOpen: boolean;
  sleepTimerOpen: boolean;
  lyricSearchOpen: boolean;
  mobileConnectOpen: boolean;
  mobileServerStatus: MobileServerStatus | null;

  appVersion: string;
  updateInfo: UpdateCheckResult | null;
  checkingUpdate: boolean;
  downloadingUpdate: boolean;
  updateProgress: UpdateDownloadProgress | null;
  downloadedUpdatePath: string | null;
  updateModalOpen: boolean;
  toasts: ToastNotice[];

  bootstrap: () => Promise<void>;
  notify: (text: string, tone?: ToastNotice['tone']) => void;
  setActiveTab: (tab: NavTab) => void;
  openPlaylist: (playlist: Playlist) => Promise<void>;
  setSearchQuery: (q: string) => void;
  setSearchFilter: (f: SourceId | 'all') => void;
  runSearch: (q?: string) => Promise<void>;
  clearSearchHistory: () => Promise<void>;
  toggleSearchDeduplicate: () => Promise<void>;

  playTrack: (track: Track, list?: Track[], startAtSec?: number) => Promise<void>;
  togglePlay: () => Promise<void>;
  playNext: (auto?: boolean) => Promise<void>;
  playPrev: () => Promise<void>;
  seek: (sec: number) => void;
  setVolume: (vol: number) => Promise<void>;
  toggleMute: () => Promise<void>;
  cyclePlaybackRate: () => void;
  cyclePlayMode: () => Promise<void>;
  insertNextInQueue: (track: Track) => void;
  appendToQueue: (track: Track) => void;
  reorderQueue: (fromIndex: number, toIndex: number) => void;
  removeFromQueue: (uid: string) => void;
  clearQueue: () => void;
  tryManualReplace: (track: Track) => Promise<void>;
  refreshDiscover: () => Promise<void>;

  updateAudioConfig: (patch: Partial<EqConfig>) => Promise<void>;
  adjustLyricOffset: (deltaSec: number) => Promise<void>;
  resetLyricOffset: () => Promise<void>;
  toggleLyricTranslation: () => Promise<void>;
  applyManualLyrics: (candidateTrack: Track) => Promise<void>;

  startSleepTimer: (minutes: number, action: 'pause' | 'quit') => void;
  startSleepAfterTrack: (action: 'pause' | 'quit') => void;
  cancelSleepTimer: () => void;

  setTheme: (theme: ThemeId) => Promise<void>;
  applySkin: (skinId: string, visualizer?: VisualizerMode) => Promise<void>;
  resetDefaultAppearance: () => Promise<void>;
  importSkinFromUrl: (url: string) => Promise<boolean>;
  importSkinFromJson: (jsonText: string) => Promise<boolean>;
  deleteCustomSkin: (skinId: string) => Promise<void>;
  setVisualizer: (mode: VisualizerMode) => Promise<void>;
  updateConfig: (patch: Partial<AppConfig>) => Promise<void>;
  updateShortcuts: (shortcuts: ShortcutConfig) => Promise<ShortcutRegistrationStatus>;
  reloadAfterBackupImport: () => Promise<void>;

  setNowPlayingOpen: (open: boolean) => void;
  setQueueOpen: (open: boolean) => void;
  toggleMiniMode: () => Promise<void>;
  setLoginModalSource: (source: SourceId | null, qrMode?: QrLoginMode | null) => void;
  setCreatePlaylistOpen: (open: boolean) => void;
  setEqModalOpen: (open: boolean) => void;
  setSleepTimerOpen: (open: boolean) => void;
  setLyricSearchOpen: (open: boolean) => void;
  setMobileConnectOpen: (open: boolean) => void;
  refreshMobileServerStatus: () => Promise<void>;
  startMobileServer: (patch?: Partial<MobileServerConfig>) => Promise<void>;
  stopMobileServer: () => Promise<void>;
  rotateMobileServerToken: () => Promise<void>;
  reconnectMobileServer: () => Promise<void>;
  toggleFavoriteCurrent: () => Promise<void>;

  refreshAccounts: () => Promise<void>;
  syncRemotePlaylists: (source?: SourceId) => Promise<void>;
  openOfficialLogin: (source: SourceId) => Promise<void>;
  logoutSource: (source: SourceId) => Promise<void>;
  importPlaylistByUrl: (source: SourceId, urlOrId: string) => Promise<void>;

  createCustomPlaylist: (name: string, description?: string) => Promise<void>;
  deleteCustomPlaylist: (uid: string) => Promise<void>;
  updateCustomPlaylist: (
    uid: string,
    patch: { name?: string; description?: string; coverUrl?: string }
  ) => Promise<void>;
  addTrackToCustomPlaylist: (playlistUid: string, track: Track) => Promise<void>;
  removeTrackFromCustomPlaylist: (playlistUid: string, trackUid: string) => Promise<void>;
  reorderCustomPlaylistTracks: (
    uid: string,
    fromIndex: number,
    toIndex: number
  ) => Promise<void>;
  deduplicateCustomPlaylist: (uid: string) => Promise<void>;
  batchReplaceGrayTracks: (uid: string) => Promise<void>;
  importM3u8File: (name: string, content: string) => Promise<void>;

  clearPlayHistory: () => Promise<void>;

  pickLocalFolder: () => Promise<void>;
  scanLocalTracks: () => Promise<void>;
  enrichLocalTracks: () => Promise<void>;

  refreshNasData: () => Promise<void>;
  saveNasServer: (server: NasServerConfig, password?: string) => Promise<void>;
  deleteNasServer: (id: string) => Promise<void>;

  refreshAudioCacheStats: () => Promise<void>;
  clearAudioCache: () => Promise<void>;
  refreshCloudSyncFlags: () => Promise<void>;

  checkForUpdates: (openDialog?: boolean) => Promise<void>;
  downloadUpdate: () => Promise<void>;
  installUpdate: () => Promise<void>;
  openReleasePage: (url?: string) => Promise<void>;
  setUpdateModalOpen: (open: boolean) => void;
}

const api = () => window.unitune;
const PLAYBACK_RATES = [0.75, 1, 1.25, 1.5, 2];
let playRequestSeq = 0;
let volumeSaveTimer: ReturnType<typeof setTimeout> | null = null;
let audioConfigSaveTimer: ReturnType<typeof setTimeout> | null = null;
let sessionSaveTimer: ReturnType<typeof setTimeout> | null = null;
let sleepInterval: ReturnType<typeof setInterval> | null = null;
let lastTrackedUid: string | null = null;
let accumulatedListenSec = 0;
let lastTimeUpdateSec = 0;

function stopSleepInterval() {
  if (sleepInterval) {
    clearInterval(sleepInterval);
    sleepInterval = null;
  }
}

export const useAppStore = create<AppState>((set, get) => ({
  initialized: false,
  activeTab: 'discover',
  selectedPlaylist: null,
  selectedPlaylistTracks: [],
  loadingPlaylist: false,

  sources: [],
  config: null,
  accounts: [],
  customPlaylists: [],
  remotePlaylists: [],
  discoverPlaylists: [],
  discoverTracks: [],
  discoverLoading: false,
  localTracks: [],
  playHistory: [],
  nasServers: [],
  nasTracks: [],
  nasPlaylists: [],
  nasSecretFlags: {},
  cloudSyncSecretFlags: { webdav: false, gist: false },
  audioCacheStats: null,

  searchQuery: '',
  searchFilter: 'all',
  searchResults: [],
  searching: false,

  queue: [],
  currentIndex: -1,
  currentTrack: null,
  consecutiveFailCount: 0,
  isPlaying: false,
  currentTime: 0,
  duration: 0,
  resumePositionSec: null,
  playbackRate: 1,
  muted: false,
  lastNonZeroVolume: 0.78,
  qualityLabel: '',
  replacedNotice: '',
  lyrics: [],

  sleepTimerMode: 'off',
  sleepTimerRemainingSec: null,
  sleepTimerAction: 'pause',

  nowPlayingOpen: false,
  queueOpen: false,
  miniMode: false,
  loginModalSource: null,
  loginModalQrMode: null,
  createPlaylistOpen: false,
  eqModalOpen: false,
  sleepTimerOpen: false,
  lyricSearchOpen: false,
  mobileConnectOpen: false,
  mobileServerStatus: null,

  appVersion: '1.1.0',
  updateInfo: null,
  checkingUpdate: false,
  downloadingUpdate: false,
  updateProgress: null,
  downloadedUpdatePath: null,
  updateModalOpen: false,
  toasts: [],

  notify(text, tone = 'info') {
    const id = Date.now() + Math.random();
    set((s) => ({ toasts: [...s.toasts.slice(-3), { id, text, tone }] }));
    setTimeout(() => {
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
    }, 3600);
  },

  async bootstrap() {
    if (get().initialized) return;

    audioEngine.onTimeUpdate((currentTime, duration) => {
      set({ currentTime, duration });
      updateMediaSessionPosition(currentTime, duration, get().playbackRate);

      const cur = get().currentTrack;
      if (cur && get().isPlaying) {
        if (lastTrackedUid !== cur.uid) {
          lastTrackedUid = cur.uid;
          accumulatedListenSec = 0;
          lastTimeUpdateSec = currentTime;
        } else {
          const delta = currentTime - lastTimeUpdateSec;
          if (delta > 0 && delta < 5) {
            accumulatedListenSec += delta;
          }
          lastTimeUpdateSec = currentTime;
          if (accumulatedListenSec >= 15) {
            const flushSec = Math.round(accumulatedListenSec);
            accumulatedListenSec = 0;
            void api()
              .recordPlayHistory(cur, flushSec)
              .then((playHistory) => set({ playHistory }))
              .catch(() => {});
          }
        }
      }

      if (!sessionSaveTimer && cur) {
        sessionSaveTimer = setTimeout(() => {
          sessionSaveTimer = null;
          const s = get();
          if (s.currentTrack && s.queue.length > 0) {
            void api()
              .savePlaybackSession({
                queue: s.queue,
                currentIndex: s.currentIndex,
                currentTimeSec: s.currentTime,
                updatedAt: Date.now(),
              })
              .catch(() => {});
          }
        }, 8000);
      }
    });

    audioEngine.onPlayState((playing) => {
      set({ isPlaying: playing });
      updateMediaSessionPlaybackState(playing);
    });

    audioEngine.onEnded(() => {
      if (get().sleepTimerMode === 'after-track') {
        const action = get().sleepTimerAction;
        stopSleepInterval();
        set({ sleepTimerMode: 'off', sleepTimerRemainingSec: null });
        if (action === 'quit') {
          void api().sendTrayCommand({ type: 'quit' });
        } else {
          audioEngine.pause();
          get().notify('本曲播放完毕，已按睡眠定时暂停播放', 'info');
        }
        return;
      }
      void get().playNext(true);
    });

    audioEngine.onError((msg) => {
      get().notify(msg, 'warning');
    });

    bindMediaSessionHandlers({
      onPlay: () => void get().togglePlay(),
      onPause: () => audioEngine.pause(),
      onPrev: () => void get().playPrev(),
      onNext: () => void get().playNext(false),
      onSeek: (sec) => get().seek(sec),
    });

    api().onMediaShortcut((action) => {
      if (action === 'play-pause') void get().togglePlay();
      else if (action === 'next') void get().playNext(false);
      else if (action === 'prev') void get().playPrev();
    });

    api().onBossKeyTrigger((hidden) => {
      if (hidden && get().isPlaying) {
        audioEngine.pause();
      }
    });

    api().onLocalTracksUpdated(() => {
      void get().scanLocalTracks();
    });

    api().onTrayCommand((cmd) => {
      const restoreIfMini = () => {
        if (get().miniMode) {
          set({ miniMode: false });
          void api().windowControl('restore');
        }
      };

      if (cmd.type === 'play-pause') void get().togglePlay();
      else if (cmd.type === 'next') void get().playNext(false);
      else if (cmd.type === 'prev') void get().playPrev();
      else if (cmd.type === 'toggle-favorite') void get().toggleFavoriteCurrent();
      else if (cmd.type === 'cycle-mode') void get().cyclePlayMode();
      else if (cmd.type === 'set-volume') void get().setVolume(cmd.volume);
      else if (cmd.type === 'toggle-mini') void get().toggleMiniMode();
      else if (cmd.type === 'open-now-playing') {
        restoreIfMini();
        if (get().currentTrack) set({ nowPlayingOpen: true });
      } else if (cmd.type === 'open-skins') {
        restoreIfMini();
        set({ activeTab: 'skins', nowPlayingOpen: false });
      } else if (cmd.type === 'open-settings') {
        restoreIfMini();
        set({ activeTab: 'settings', nowPlayingOpen: false });
      } else if (cmd.type === 'open-accounts') {
        restoreIfMini();
        set({ activeTab: 'accounts', nowPlayingOpen: false });
      } else if (cmd.type === 'open-history') {
        restoreIfMini();
        set({ activeTab: 'history', nowPlayingOpen: false });
      } else if (cmd.type === 'open-eq') {
        restoreIfMini();
        set({ eqModalOpen: true });
      } else if (cmd.type === 'open-sleep-timer') {
        restoreIfMini();
        set({ sleepTimerOpen: true });
      } else if (cmd.type === 'check-update') {
        restoreIfMini();
        set({ nowPlayingOpen: false });
        void get().checkForUpdates(true);
      }
    });

    api().onUpdateStatus((result) => {
      set({ updateInfo: result });
      if (result.status === 'update-available') {
        get().notify(`发现新版本 v${result.latestVersion}，可点击右上角查看更新`, 'info');
      }
    });

    api().onUpdateProgress((progress) => {
      set({ updateProgress: progress });
    });

    if (!isDesktopElectron() && !getMobileServerConnection().serverUrl) {
      set({ initialized: true, mobileConnectOpen: true });
      return;
    }

    const [
      sources,
      config,
      accounts,
      customPlaylists,
      remotePlaylists,
      appVersion,
      playHistory,
      playbackSession,
      audioCacheStats,
      nasSecretFlags,
      cloudSyncSecretFlags,
      mobileServerStatus,
    ] = await Promise.all([
      api().getSources(),
      api().getConfig(),
      api().getAccounts(),
      api().getCustomPlaylists(),
      api().getRemotePlaylists(),
      api().getAppVersion().catch(() => '1.1.0'),
      api().getPlayHistory().catch(() => []),
      api().getPlaybackSession().catch(() => null),
      api().getAudioCacheStats().catch(() => null),
      api().getNasServerSecretFlags().catch(() => ({})),
      api().getCloudSyncSecretFlags().catch(() => ({ webdav: false, gist: false })),
      isDesktopElectron()
        ? api().getMobileServerStatus().catch(() => null)
        : Promise.resolve(null),
    ]);

    applySkinToDocument(
      resolveActiveSkin(config.skinId, config.theme, config.customSkins)
    );
    audioEngine.setVolume(config.volume);
    if (config.audio) {
      audioEngine.setEqConfig(config.audio);
      if (config.audio.outputDeviceId && config.audio.outputDeviceId !== 'default') {
        void audioEngine.setOutputDevice(config.audio.outputDeviceId);
      }
    }

    const restoredTrack =
      playbackSession &&
      playbackSession.queue.length > 0 &&
      playbackSession.currentIndex >= 0 &&
      playbackSession.currentIndex < playbackSession.queue.length
        ? playbackSession.queue[playbackSession.currentIndex]
        : null;

    if (restoredTrack) {
      updateDynamicCoverPalette(restoredTrack.coverUrl, restoredTrack.source);
      updateMediaSessionMetadata(restoredTrack);
    }

    set({
      initialized: true,
      sources,
      config,
      accounts,
      customPlaylists,
      remotePlaylists,
      appVersion,
      playHistory,
      nasServers: config.nasServers ?? [],
      nasSecretFlags,
      cloudSyncSecretFlags,
      mobileServerStatus,
      audioCacheStats,
      muted: config.volume <= 0,
      lastNonZeroVolume: config.volume > 0 ? config.volume : 0.78,
      ...(restoredTrack && playbackSession
        ? {
            queue: playbackSession.queue,
            currentIndex: playbackSession.currentIndex,
            currentTrack: restoredTrack,
            currentTime: playbackSession.currentTimeSec || 0,
            duration: restoredTrack.durationSec || 0,
            resumePositionSec: playbackSession.currentTimeSec || 0,
          }
        : {}),
    });

    void get().refreshDiscover();
    void get().refreshNasData();

    void api()
      .scanLocalTracks()
      .then((localTracks) => set({ localTracks }))
      .catch(() => {});

    const loginSourceIds = new Set(
      sources.filter((s) => s.supportsLogin).map((s) => s.id)
    );
    if (
      accounts.some((a) => loginSourceIds.has(a.source) && a.loggedIn) ||
      remotePlaylists.some((p) => p.name === 'QQ 歌单')
    ) {
      void api()
        .syncRemotePlaylists()
        .then((fresh) => set({ remotePlaylists: fresh }))
        .catch(() => {});
    }
  },

  setActiveTab(tab) {
    set({ activeTab: tab });
  },

  async openPlaylist(playlist) {
    set({
      activeTab: 'playlist',
      selectedPlaylist: playlist,
      loadingPlaylist: true,
    });
    try {
      const tracks = playlist.isCustomMix
        ? playlist.tracks ?? []
        : await api().getPlaylistTracks(playlist);
      set({ selectedPlaylistTracks: tracks, loadingPlaylist: false });
    } catch {
      set({ selectedPlaylistTracks: playlist.tracks ?? [], loadingPlaylist: false });
      get().notify('歌单歌曲加载失败，请检查网络或登录状态', 'warning');
    }
  },

  setSearchQuery(q) {
    set({ searchQuery: q });
  },

  setSearchFilter(f) {
    set({ searchFilter: f });
  },

  async runSearch(q) {
    const query = (q ?? get().searchQuery).trim();
    if (!query) return;
    set({ searching: true, activeTab: 'search', searchQuery: query });
    void api()
      .addSearchHistory(query)
      .then((searchHistory) => {
        const cfg = get().config;
        if (cfg) set({ config: { ...cfg, searchHistory } });
      })
      .catch(() => {});

    try {
      const res = await api().search(query);
      set({ searchResults: res.tracks, searching: false });
      if (res.tracks.length === 0) {
        get().notify('未找到匹配歌曲，可尝试更换关键词', 'info');
      }
    } catch {
      set({ searching: false });
      get().notify('跨平台搜索失败', 'error');
    }
  },

  async clearSearchHistory() {
    const searchHistory = await api().clearSearchHistory();
    const cfg = get().config;
    if (cfg) set({ config: { ...cfg, searchHistory } });
  },

  async toggleSearchDeduplicate() {
    const nextVal = !(get().config?.searchDeduplicate ?? false);
    await get().updateConfig({ searchDeduplicate: nextVal });
  },

  async playTrack(track, list, startAtSec = 0) {
    const state = get();
    let nextQueue = state.queue;
    let nextIndex = state.currentIndex;

    if (list && list.length > 0) {
      nextQueue = list;
      nextIndex = list.findIndex((t) => t.uid === track.uid);
      if (nextIndex < 0) nextIndex = 0;
    } else {
      const existing = state.queue.findIndex((t) => t.uid === track.uid);
      if (existing >= 0) {
        nextIndex = existing;
      } else {
        nextQueue = [track, ...state.queue];
        nextIndex = 0;
      }
    }

    const seq = ++playRequestSeq;
    lastTrackedUid = track.uid;
    accumulatedListenSec = 0;
    lastTimeUpdateSec = startAtSec;

    updateDynamicCoverPalette(track.coverUrl, track.source);
    updateMediaSessionMetadata(track);

    set({
      queue: nextQueue,
      currentIndex: nextIndex,
      currentTrack: track,
      currentTime: startAtSec,
      duration: track.durationSec || 0,
      resumePositionSec: null,
      replacedNotice: '',
      lyrics: [],
    });

    const allowFallback = state.config?.sourceSettings.autoFallback ?? true;
    const stream = await api().getPlayableStream(track, allowFallback);
    if (seq !== playRequestSeq) return;

    if (!stream.url) {
      const fails = get().consecutiveFailCount + 1;
      set({ isPlaying: false, qualityLabel: '不可播', consecutiveFailCount: fails });
      if (fails < 3 && nextQueue.length > 1) {
        get().notify(`${stream.errorReason || '当前曲目不可播'}，自动跳至下一首`, 'warning');
        void get().playNext(true);
      } else {
        set({ consecutiveFailCount: 0 });
        get().notify(stream.errorReason || '该歌曲暂时不可播放', 'warning');
      }
      return;
    }

    const activeTrack = stream.replacedTrack ?? track;
    if (stream.replacedFrom) {
      const badge =
        get().sources.find((s) => s.id === stream.source)?.badge ?? stream.source;
      const notice = `原平台暂不可播，已自动切换至「${badge}」可用音源`;
      set({ replacedNotice: notice });
      get().notify(notice, 'info');
    }

    set({ qualityLabel: stream.qualityLabel, consecutiveFailCount: 0 });
    try {
      await audioEngine.playUrl(stream.url, startAtSec);
    } catch {
      if (seq === playRequestSeq) {
        get().notify('音频解码播放失败，请尝试切换替补音源', 'error');
      }
      return;
    }
    if (seq !== playRequestSeq) return;

    void api()
      .recordPlayHistory(track, 0)
      .then((playHistory) => set({ playHistory }))
      .catch(() => {});

    void api()
      .savePlaybackSession({
        queue: nextQueue,
        currentIndex: nextIndex,
        currentTimeSec: startAtSec,
        updatedAt: Date.now(),
      })
      .catch(() => {});

    void api()
      .getAudioCacheStats()
      .then((audioCacheStats) => set({ audioCacheStats }))
      .catch(() => {});

    void api()
      .getLyrics(activeTrack)
      .then((lyrics) => {
        if (seq === playRequestSeq) set({ lyrics });
      })
      .catch(() => {});
  },

  async togglePlay() {
    const { currentTrack, resumePositionSec, queue, discoverTracks } = get();
    if (!currentTrack) {
      const first = discoverTracks[0] ?? queue[0];
      if (first) await get().playTrack(first, discoverTracks);
      return;
    }
    if (resumePositionSec !== null && resumePositionSec > 0) {
      await get().playTrack(currentTrack, queue, resumePositionSec);
      return;
    }
    try {
      await audioEngine.togglePlay();
    } catch {
      await get().playTrack(currentTrack, queue, get().currentTime);
    }
  },

  async playNext(auto = false) {
    const { queue, currentIndex, config } = get();
    if (queue.length === 0) return;

    const mode = config?.playMode ?? 'sequence';
    if (auto && mode === 'loop-one') {
      try {
        if (await audioEngine.replayFromStart()) return;
      } catch {
        // 复用失败时回退重新拉流
      }
      const cur = queue[currentIndex];
      if (cur) {
        await get().playTrack(cur);
        return;
      }
    }

    let nextIndex = 0;
    if (mode === 'shuffle' && queue.length > 1) {
      nextIndex = Math.floor(Math.random() * queue.length);
      if (nextIndex === currentIndex) {
        nextIndex = (currentIndex + 1) % queue.length;
      }
    } else {
      nextIndex = (currentIndex + 1) % queue.length;
    }

    const nextTrack = queue[nextIndex];
    if (nextTrack) await get().playTrack(nextTrack);
  },

  async playPrev() {
    const { queue, currentIndex } = get();
    if (queue.length === 0) return;
    const prevIndex = (currentIndex - 1 + queue.length) % queue.length;
    const prevTrack = queue[prevIndex];
    if (prevTrack) await get().playTrack(prevTrack);
  },

  seek(sec) {
    audioEngine.seek(sec);
    set({ currentTime: sec });
  },

  async setVolume(vol) {
    const clamped = Math.max(0, Math.min(1, vol));
    audioEngine.setVolume(clamped);
    const prevConfig = get().config;
    set({
      muted: clamped === 0,
      lastNonZeroVolume: clamped > 0 ? clamped : get().lastNonZeroVolume,
      config: prevConfig ? { ...prevConfig, volume: clamped } : prevConfig,
    });
    if (volumeSaveTimer) clearTimeout(volumeSaveTimer);
    volumeSaveTimer = setTimeout(() => {
      void api()
        .updateConfig({ volume: clamped })
        .then((next) => set({ config: next }))
        .catch(() => {});
    }, 250);
  },

  async toggleMute() {
    const cur = get().config?.volume ?? 0.78;
    if (get().muted || cur === 0) {
      const restore = get().lastNonZeroVolume > 0 ? get().lastNonZeroVolume : 0.78;
      await get().setVolume(restore);
    } else {
      set({ lastNonZeroVolume: cur });
      await get().setVolume(0);
    }
  },

  cyclePlaybackRate() {
    const cur = get().playbackRate;
    const idx = PLAYBACK_RATES.indexOf(cur);
    const next = PLAYBACK_RATES[(idx + 1) % PLAYBACK_RATES.length];
    audioEngine.setPlaybackRate(next);
    set({ playbackRate: next });
  },

  async cyclePlayMode() {
    const order: PlayMode[] = ['sequence', 'loop-one', 'shuffle'];
    const cur = get().config?.playMode ?? 'sequence';
    const next = order[(order.indexOf(cur) + 1) % order.length];
    await get().updateConfig({ playMode: next });
  },

  insertNextInQueue(track) {
    const { queue, currentIndex, currentTrack } = get();
    if (!currentTrack || queue.length === 0) {
      void get().playTrack(track, [track]);
      return;
    }
    const filtered = queue.filter((t) => t.uid !== track.uid);
    const curIdx = filtered.findIndex((t) => t.uid === currentTrack.uid);
    const insertAt = curIdx >= 0 ? curIdx + 1 : Math.max(0, currentIndex + 1);
    const nextQueue = [
      ...filtered.slice(0, insertAt),
      track,
      ...filtered.slice(insertAt),
    ];
    set({
      queue: nextQueue,
      currentIndex: curIdx >= 0 ? curIdx : currentIndex,
    });
    get().notify(`已将「${track.title}」设为下一首播放`, 'success');
  },

  appendToQueue(track) {
    const { queue } = get();
    if (queue.some((t) => t.uid === track.uid)) {
      get().notify(`「${track.title}」已在播放队列中`, 'info');
      return;
    }
    set({ queue: [...queue, track] });
    get().notify(`已加入播放队列：「${track.title}」`, 'success');
  },

  reorderQueue(fromIndex, toIndex) {
    const { queue, currentTrack } = get();
    if (
      fromIndex < 0 ||
      fromIndex >= queue.length ||
      toIndex < 0 ||
      toIndex >= queue.length ||
      fromIndex === toIndex
    ) {
      return;
    }
    const nextQueue = [...queue];
    const [moved] = nextQueue.splice(fromIndex, 1);
    nextQueue.splice(toIndex, 0, moved);
    const nextIdx = currentTrack
      ? nextQueue.findIndex((t) => t.uid === currentTrack.uid)
      : -1;
    set({ queue: nextQueue, currentIndex: nextIdx });
  },

  removeFromQueue(uid) {
    const { queue, currentIndex, currentTrack } = get();
    const idx = queue.findIndex((t) => t.uid === uid);
    if (idx < 0) return;
    const nextQueue = queue.filter((t) => t.uid !== uid);
    let nextIndex = currentIndex;
    if (idx < currentIndex) nextIndex = Math.max(0, currentIndex - 1);
    else if (currentTrack?.uid === uid) {
      nextIndex = nextQueue.length > 0 ? Math.min(idx, nextQueue.length - 1) : -1;
    }
    set({ queue: nextQueue, currentIndex: nextIndex });
  },

  clearQueue() {
    audioEngine.pause();
    updateMediaSessionMetadata(null);
    set({
      queue: [],
      currentIndex: -1,
      currentTrack: null,
      isPlaying: false,
      currentTime: 0,
      duration: 0,
      resumePositionSec: null,
      lyrics: [],
      qualityLabel: '',
    });
  },

  async tryManualReplace(track) {
    const seq = ++playRequestSeq;
    get().notify(`正在跨平台检索「${track.title}」可播音源...`, 'info');
    const stream = await api().findReplacementStream(track);
    if (seq !== playRequestSeq) return;
    if (!stream.url) {
      get().notify(stream.errorReason || '未在其他启用音源找到可播版本', 'warning');
      return;
    }
    set({
      qualityLabel: stream.qualityLabel,
      replacedNotice: `已替换为「${stream.source}」音源播放`,
    });
    await audioEngine.playUrl(stream.url);
    if (seq !== playRequestSeq) return;
    if (stream.replacedTrack) {
      void api()
        .getLyrics(stream.replacedTrack)
        .then((lyrics) => {
          if (seq === playRequestSeq) set({ lyrics });
        })
        .catch(() => {});
    }
  },

  async refreshDiscover() {
    set({ discoverLoading: true });
    try {
      const bundle = await api().getDiscover();
      set({
        discoverPlaylists: bundle.playlists,
        discoverTracks: bundle.featuredTracks,
        discoverLoading: false,
      });
    } catch {
      set({ discoverLoading: false });
    }
  },

  async updateAudioConfig(patch) {
    const cur = get().config?.audio ?? DEFAULT_EQ_CONFIG;
    const nextAudio: EqConfig = { ...cur, ...patch };
    audioEngine.setEqConfig(nextAudio);
    if (typeof patch.outputDeviceId === 'string') {
      void audioEngine.setOutputDevice(patch.outputDeviceId);
    }
    const cfg = get().config;
    if (cfg) {
      set({ config: { ...cfg, audio: nextAudio } });
    }
    if (audioConfigSaveTimer) clearTimeout(audioConfigSaveTimer);
    audioConfigSaveTimer = setTimeout(() => {
      void api()
        .updateConfig({ audio: nextAudio })
        .then((saved) => set({ config: saved }))
        .catch(() => {});
    }, 200);
  },

  async adjustLyricOffset(deltaSec) {
    const track = get().currentTrack;
    const cfg = get().config;
    if (!track || !cfg) return;
    const offsets = cfg.lyricOffsets ?? {};
    const cur = offsets[track.uid] ?? 0;
    const next = Math.round((cur + deltaSec) * 10) / 10;
    await get().updateConfig({
      lyricOffsets: { ...offsets, [track.uid]: next },
    });
  },

  async resetLyricOffset() {
    const track = get().currentTrack;
    const cfg = get().config;
    if (!track || !cfg) return;
    const offsets = { ...(cfg.lyricOffsets ?? {}) };
    delete offsets[track.uid];
    await get().updateConfig({ lyricOffsets: offsets });
  },

  async toggleLyricTranslation() {
    const cur = get().config?.lyricShowTranslation ?? true;
    await get().updateConfig({ lyricShowTranslation: !cur });
  },

  async applyManualLyrics(candidateTrack) {
    const lines = await api().fetchLyricsByTrack(candidateTrack);
    if (lines.length === 0) {
      get().notify('该候选曲目暂无可用滚动歌词', 'warning');
      return;
    }
    set({ lyrics: lines, lyricSearchOpen: false });
    get().notify(`已应用「${candidateTrack.title}」的歌词`, 'success');
  },

  startSleepTimer(minutes, action) {
    stopSleepInterval();
    const totalSec = Math.max(1, Math.round(minutes * 60));
    set({
      sleepTimerMode: 'countdown',
      sleepTimerRemainingSec: totalSec,
      sleepTimerAction: action,
      sleepTimerOpen: false,
    });
    sleepInterval = setInterval(() => {
      const rem = get().sleepTimerRemainingSec;
      if (rem === null || get().sleepTimerMode !== 'countdown') {
        stopSleepInterval();
        return;
      }
      if (rem <= 1) {
        stopSleepInterval();
        const act = get().sleepTimerAction;
        set({ sleepTimerMode: 'off', sleepTimerRemainingSec: null });
        if (act === 'quit') {
          void api().sendTrayCommand({ type: 'quit' });
        } else {
          audioEngine.pause();
          get().notify('睡眠定时已到，已自动暂停播放', 'info');
        }
      } else {
        set({ sleepTimerRemainingSec: rem - 1 });
      }
    }, 1000);
    get().notify(`已开启 ${minutes} 分钟睡眠定时`, 'success');
  },

  startSleepAfterTrack(action) {
    stopSleepInterval();
    set({
      sleepTimerMode: 'after-track',
      sleepTimerRemainingSec: null,
      sleepTimerAction: action,
      sleepTimerOpen: false,
    });
    get().notify('已设为「播完当前歌曲后停止」', 'success');
  },

  cancelSleepTimer() {
    stopSleepInterval();
    set({ sleepTimerMode: 'off', sleepTimerRemainingSec: null });
    get().notify('已取消睡眠定时', 'info');
  },

  async setTheme(theme) {
    await get().applySkin(theme);
  },

  async applySkin(skinId, visualizer) {
    const customSkins = get().config?.customSkins ?? [];
    const targetSkin = resolveActiveSkin(skinId, get().config?.theme, customSkins);
    applySkinToDocument(targetSkin);
    const patch: Partial<AppConfig> = {
      skinId: targetSkin.id,
      theme:
        targetSkin.vars.colorScheme === 'light'
          ? 'cider-light'
          : targetSkin.id === 'oled-geek'
            ? 'oled-geek'
            : targetSkin.vars.dynamicCoverAccent
              ? 'dynamic-glass'
              : 'shelf-dark',
      ...(visualizer ? { visualizer } : {}),
    };
    await get().updateConfig(patch);
  },

  async resetDefaultAppearance() {
    await get().applySkin('shelf-dark', 'fluid-lyrics');
    get().notify('已恢复默认外观与动效', 'success');
  },

  async importSkinFromUrl(url) {
    try {
      const text = await api().fetchRemoteSkin(url);
      return await get().importSkinFromJson(text);
    } catch (err) {
      get().notify(err instanceof Error ? err.message : '拉取网络皮肤失败', 'error');
      return false;
    }
  },

  async importSkinFromJson(jsonText) {
    try {
      const parsed = parseCustomSkinJson(jsonText);
      const existing = get().config?.customSkins ?? [];
      const nextCustom = [parsed, ...existing.filter((s) => s.id !== parsed.id)];
      await get().updateConfig({
        customSkins: nextCustom,
        skinId: parsed.id,
      });
      applySkinToDocument(parsed);
      get().notify(`已导入并应用皮肤「${parsed.name}」`, 'success');
      return true;
    } catch (err) {
      get().notify(err instanceof Error ? err.message : '皮肤配置格式无效', 'error');
      return false;
    }
  },

  async deleteCustomSkin(skinId) {
    const existing = get().config?.customSkins ?? [];
    const nextCustom = existing.filter((s) => s.id !== skinId);
    const isUsing = get().config?.skinId === skinId;
    await get().updateConfig({
      customSkins: nextCustom,
      ...(isUsing ? { skinId: 'shelf-dark', theme: 'shelf-dark' as ThemeId } : {}),
    });
    get().notify('已移除自定义皮肤', 'info');
  },

  async setVisualizer(visualizer) {
    await get().updateConfig({ visualizer });
  },

  async updateConfig(patch) {
    const next = await api().updateConfig(patch);
    applySkinToDocument(
      resolveActiveSkin(next.skinId, next.theme, next.customSkins)
    );
    set({ config: next, nasServers: next.nasServers ?? [] });
  },

  async updateShortcuts(shortcuts) {
    const res = await api().updateShortcuts(shortcuts);
    const next = await api().getConfig();
    set({ config: next });
    return res;
  },

  async reloadAfterBackupImport() {
    const [config, customPlaylists, playHistory] = await Promise.all([
      api().getConfig(),
      api().getCustomPlaylists(),
      api().getPlayHistory().catch(() => []),
    ]);
    applySkinToDocument(
      resolveActiveSkin(config.skinId, config.theme, config.customSkins)
    );
    audioEngine.setVolume(config.volume);
    if (config.audio) audioEngine.setEqConfig(config.audio);
    set({
      config,
      customPlaylists,
      playHistory,
      nasServers: config.nasServers ?? [],
      muted: config.volume <= 0,
      lastNonZeroVolume: config.volume > 0 ? config.volume : 0.78,
    });
  },

  setNowPlayingOpen(open) {
    set({ nowPlayingOpen: open });
  },

  setQueueOpen(open) {
    set({ queueOpen: open });
  },

  async toggleMiniMode() {
    const next = !get().miniMode;
    set({ miniMode: next, nowPlayingOpen: false });
    await api().windowControl(next ? 'mini' : 'restore');
  },

  setLoginModalSource(source, qrMode = null) {
    set({
      loginModalSource: source,
      loginModalQrMode: source ? qrMode : null,
    });
  },

  setCreatePlaylistOpen(open) {
    set({ createPlaylistOpen: open });
  },

  setEqModalOpen(open) {
    set({ eqModalOpen: open });
  },

  setSleepTimerOpen(open) {
    set({ sleepTimerOpen: open });
  },

  setLyricSearchOpen(open) {
    set({ lyricSearchOpen: open });
  },

  setMobileConnectOpen(open) {
    set({ mobileConnectOpen: open });
  },

  async refreshMobileServerStatus() {
    if (!isDesktopElectron()) return;
    const mobileServerStatus = await api().getMobileServerStatus().catch(() => null);
    set({ mobileServerStatus });
  },

  async startMobileServer(patch) {
    const mobileServerStatus = await api().startMobileServer(patch);
    set({ mobileServerStatus });
    if (mobileServerStatus.running) {
      get().notify(`手机端服务已启动（端口 ${mobileServerStatus.port}）`, 'success');
    } else if (mobileServerStatus.error) {
      get().notify(mobileServerStatus.error, 'error');
    }
  },

  async stopMobileServer() {
    const mobileServerStatus = await api().stopMobileServer();
    set({ mobileServerStatus });
    get().notify('手机端伴侣服务已停止', 'info');
  },

  async rotateMobileServerToken() {
    const mobileServerStatus = await api().rotateMobileServerToken();
    set({ mobileServerStatus });
    get().notify('已重置手机端访问口令，请重新扫码连接', 'success');
  },

  async reconnectMobileServer() {
    try {
      const [sources, config, accounts, customPlaylists, remotePlaylists, playHistory] =
        await Promise.all([
          api().getSources(),
          api().getConfig(),
          api().getAccounts(),
          api().getCustomPlaylists(),
          api().getRemotePlaylists(),
          api().getPlayHistory().catch(() => []),
        ]);
      applySkinToDocument(
        resolveActiveSkin(config.skinId, config.theme, config.customSkins)
      );
      audioEngine.setVolume(config.volume);
      if (config.audio) audioEngine.setEqConfig(config.audio);
      set({
        initialized: true,
        sources,
        config,
        accounts,
        customPlaylists,
        remotePlaylists,
        playHistory,
        nasServers: config.nasServers ?? [],
        mobileConnectOpen: false,
      });
      void get().refreshDiscover();
      void get().refreshNasData();
      get().notify('已成功连接到合声服务端', 'success');
    } catch (err) {
      get().notify(err instanceof Error ? err.message : '连接服务端失败', 'error');
    }
  },

  async toggleFavoriteCurrent() {
    const track = get().currentTrack;
    if (!track) return;
    const fav = get().customPlaylists.find((p) => p.uid === 'mix:favorites');
    const targetUid = fav?.uid ?? get().customPlaylists[0]?.uid;
    if (!targetUid) return;
    const exists = (fav?.tracks ?? []).some((t) => t.uid === track.uid);
    if (exists) {
      await get().removeTrackFromCustomPlaylist(targetUid, track.uid);
      get().notify(`已取消喜欢「${track.title}」`, 'info');
    } else {
      await get().addTrackToCustomPlaylist(targetUid, track);
    }
  },

  async refreshAccounts() {
    const accounts = await api().getAccounts();
    set({ accounts });
  },

  async syncRemotePlaylists(source) {
    const remotePlaylists = await api().syncRemotePlaylists(source);
    set({ remotePlaylists });
    get().notify('已同步各平台歌单与收藏', 'success');
  },

  async openOfficialLogin(source) {
    const account = await api().openOfficialLogin(source);
    await get().refreshAccounts();
    if (account.loggedIn) {
      get().notify(`已加密保存 ${account.nickname ?? source} 登录态`, 'success');
      void get().syncRemotePlaylists(source);
    } else {
      get().notify(account.statusMessage || '未完成登录', 'info');
    }
  },

  async logoutSource(source) {
    await api().logoutSource(source);
    await get().refreshAccounts();
    const remotePlaylists = await api().getRemotePlaylists();
    set({ remotePlaylists });
    get().notify('已退出并清理本地加密凭证', 'info');
  },

  async importPlaylistByUrl(source, urlOrId) {
    try {
      const playlist = await api().importPlaylistByUrl(source, urlOrId);
      const tracks = playlist.tracks ?? (await api().getPlaylistTracks(playlist));
      const mix = await api().createCustomPlaylist(
        playlist.name,
        `从 ${source} 导入同步`
      );
      let updated = mix;
      for (const t of tracks.slice().reverse()) {
        updated = await api().addTrackToCustomPlaylist(mix.uid, t);
      }
      const customPlaylists = await api().getCustomPlaylists();
      set({ customPlaylists });
      await get().openPlaylist(updated);
      get().notify(`已导入歌单「${updated.name}」（${updated.trackCount} 首）`, 'success');
    } catch {
      get().notify('歌单导入失败，请核对链接或歌单 ID', 'error');
    }
  },

  async createCustomPlaylist(name, description) {
    const created = await api().createCustomPlaylist(name, description);
    const customPlaylists = await api().getCustomPlaylists();
    set({ customPlaylists, createPlaylistOpen: false });
    await get().openPlaylist(created);
    get().notify(`已创建混合歌单「${created.name}」`, 'success');
  },

  async deleteCustomPlaylist(uid) {
    await api().deleteCustomPlaylist(uid);
    const customPlaylists = await api().getCustomPlaylists();
    set({
      customPlaylists,
      selectedPlaylist:
        get().selectedPlaylist?.uid === uid ? null : get().selectedPlaylist,
      activeTab: get().selectedPlaylist?.uid === uid ? 'discover' : get().activeTab,
    });
    get().notify('歌单已删除', 'info');
  },

  async updateCustomPlaylist(uid, patch) {
    const updated = await api().updateCustomPlaylist(uid, patch);
    const customPlaylists = await api().getCustomPlaylists();
    set({
      customPlaylists,
      selectedPlaylist:
        get().selectedPlaylist?.uid === uid ? updated : get().selectedPlaylist,
    });
    get().notify('歌单信息已更新', 'success');
  },

  async addTrackToCustomPlaylist(playlistUid, track) {
    const updated = await api().addTrackToCustomPlaylist(playlistUid, track);
    const customPlaylists = await api().getCustomPlaylists();
    set({
      customPlaylists,
      selectedPlaylist:
        get().selectedPlaylist?.uid === playlistUid
          ? updated
          : get().selectedPlaylist,
      selectedPlaylistTracks:
        get().selectedPlaylist?.uid === playlistUid
          ? updated.tracks ?? []
          : get().selectedPlaylistTracks,
    });
    get().notify(`已加入「${updated.name}」`, 'success');
  },

  async removeTrackFromCustomPlaylist(playlistUid, trackUid) {
    const updated = await api().removeTrackFromCustomPlaylist(playlistUid, trackUid);
    const customPlaylists = await api().getCustomPlaylists();
    set({
      customPlaylists,
      selectedPlaylist:
        get().selectedPlaylist?.uid === playlistUid
          ? updated
          : get().selectedPlaylist,
      selectedPlaylistTracks:
        get().selectedPlaylist?.uid === playlistUid
          ? updated.tracks ?? []
          : get().selectedPlaylistTracks,
    });
  },

  async reorderCustomPlaylistTracks(uid, fromIndex, toIndex) {
    const updated = await api().reorderCustomPlaylistTracks(uid, fromIndex, toIndex);
    const customPlaylists = await api().getCustomPlaylists();
    set({
      customPlaylists,
      selectedPlaylist:
        get().selectedPlaylist?.uid === uid ? updated : get().selectedPlaylist,
      selectedPlaylistTracks:
        get().selectedPlaylist?.uid === uid
          ? updated.tracks ?? []
          : get().selectedPlaylistTracks,
    });
  },

  async deduplicateCustomPlaylist(uid) {
    const { playlist, removedCount } = await api().deduplicateCustomPlaylist(uid);
    const customPlaylists = await api().getCustomPlaylists();
    set({
      customPlaylists,
      selectedPlaylist:
        get().selectedPlaylist?.uid === uid ? playlist : get().selectedPlaylist,
      selectedPlaylistTracks:
        get().selectedPlaylist?.uid === uid
          ? playlist.tracks ?? []
          : get().selectedPlaylistTracks,
    });
    get().notify(
      removedCount > 0 ? `已清理 ${removedCount} 首重复曲目` : '歌单内没有重复曲目',
      removedCount > 0 ? 'success' : 'info'
    );
  },

  async batchReplaceGrayTracks(uid) {
    get().notify('正在扫描歌单中的不可播/试听曲目并跨平台替补...', 'info');
    const res = await api().batchReplaceCustomPlaylist(uid);
    const customPlaylists = await api().getCustomPlaylists();
    set({
      customPlaylists,
      selectedPlaylist:
        get().selectedPlaylist?.uid === uid ? res.updatedPlaylist : get().selectedPlaylist,
      selectedPlaylistTracks:
        get().selectedPlaylist?.uid === uid
          ? res.updatedPlaylist.tracks ?? []
          : get().selectedPlaylistTracks,
    });
    get().notify(
      `扫描完成：共 ${res.checked} 首，成功替补 ${res.replaced} 首${res.failed > 0 ? `，${res.failed} 首暂无可用源` : ''}`,
      res.replaced > 0 ? 'success' : 'info'
    );
  },

  async importM3u8File(name, content) {
    const created = await api().importM3u8Playlist(name, content);
    const customPlaylists = await api().getCustomPlaylists();
    set({ customPlaylists });
    await get().openPlaylist(created);
    get().notify(`已导入 M3U8 歌单「${created.name}」（${created.trackCount} 首）`, 'success');
  },

  async clearPlayHistory() {
    await api().clearPlayHistory();
    set({ playHistory: [] });
    get().notify('已清空听歌历史记录', 'info');
  },

  async pickLocalFolder() {
    const folders = await api().pickLocalFolder();
    const config = await api().getConfig();
    set({ config: { ...config, localFolders: folders } });
    await get().scanLocalTracks();
  },

  async scanLocalTracks() {
    const localTracks = await api().scanLocalTracks();
    set({ localTracks });
  },

  async enrichLocalTracks() {
    const res = await api().enrichLocalTracks(get().localTracks);
    set({ localTracks: res.tracks });
    get().notify(
      res.updatedCount > 0
        ? `已自动补全 ${res.updatedCount} 首本地歌曲的专辑封面`
        : '所有本地歌曲已有封面或暂未匹配到新封面',
      res.updatedCount > 0 ? 'success' : 'info'
    );
  },

  async refreshNasData() {
    const [nasTracks, nasPlaylists, nasSecretFlags] = await Promise.all([
      api().listNasTracks().catch(() => []),
      api().listNasPlaylists().catch(() => []),
      api().getNasServerSecretFlags().catch(() => ({})),
    ]);
    set({ nasTracks, nasPlaylists, nasSecretFlags });
  },

  async saveNasServer(server, password) {
    const nasServers = await api().saveNasServer(server, password);
    const cfg = get().config;
    if (cfg) set({ config: { ...cfg, nasServers } });
    set({ nasServers });
    await get().refreshNasData();
    get().notify(`已保存私有服务器「${server.name}」`, 'success');
  },

  async deleteNasServer(id) {
    const nasServers = await api().deleteNasServer(id);
    const cfg = get().config;
    if (cfg) set({ config: { ...cfg, nasServers } });
    set({ nasServers });
    await get().refreshNasData();
    get().notify('已移除私有服务器', 'info');
  },

  async refreshAudioCacheStats() {
    const audioCacheStats = await api().getAudioCacheStats().catch(() => null);
    set({ audioCacheStats });
  },

  async clearAudioCache() {
    const audioCacheStats = await api().clearAudioCache();
    set({ audioCacheStats });
    get().notify('已清空本地音频缓存', 'info');
  },

  async refreshCloudSyncFlags() {
    const cloudSyncSecretFlags = await api().getCloudSyncSecretFlags().catch(() => ({
      webdav: false,
      gist: false,
    }));
    set({ cloudSyncSecretFlags });
  },

  async checkForUpdates(openDialog = false) {
    set({ checkingUpdate: true });
    if (openDialog) set({ updateModalOpen: true });
    try {
      const result = await api().checkForUpdates();
      set({ updateInfo: result, checkingUpdate: false });
      if (result.status === 'up-to-date' && !openDialog) {
        get().notify(`当前已是最新版本 v${result.currentVersion}`, 'success');
      } else if (result.status === 'error' && !openDialog) {
        get().notify(result.errorMessage || '检查更新失败', 'warning');
      }
    } catch {
      set({ checkingUpdate: false });
      get().notify('检查更新失败，请稍后重试', 'error');
    }
  },

  async downloadUpdate() {
    const info = get().updateInfo;
    if (!info?.downloadUrl) return;
    set({
      downloadingUpdate: true,
      downloadedUpdatePath: null,
      updateProgress: {
        percent: 0,
        transferredBytes: 0,
        totalBytes: info.assetSize || 0,
        bytesPerSecond: 0,
        assetName: info.assetName,
        status: 'downloading',
      },
    });
    try {
      const res = await api().downloadUpdateAsset(info.downloadUrl, info.assetName, info.assetSize);
      if (res.ok && res.savedPath) {
        set({ downloadedUpdatePath: res.savedPath });
        get().notify(`新版已下载完成：${res.savedPath}`, 'success');
      } else {
        get().notify(res.error || '下载更新失败', 'error');
      }
    } finally {
      set({ downloadingUpdate: false });
    }
  },

  async installUpdate() {
    const pathStr = get().downloadedUpdatePath;
    if (!pathStr) return;
    const res = await api().installDownloadedUpdate(pathStr);
    if (!res.ok) {
      get().notify(res.error || '启动安装程序失败', 'error');
    }
  },

  async openReleasePage(url) {
    await api().openReleasePage(url || get().updateInfo?.releaseUrl);
  },

  setUpdateModalOpen(open) {
    set({ updateModalOpen: open });
  },
}));
