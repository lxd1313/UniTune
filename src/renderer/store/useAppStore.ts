import { create } from 'zustand';
import type {
  AccountInfo,
  AppConfig,
  LyricLine,
  Playlist,
  PlayMode,
  QrLoginMode,
  SourceDescriptor,
  SourceId,
  ThemeId,
  Track,
  UpdateCheckResult,
  VisualizerMode,
} from '@shared/types';
import { audioEngine } from '../audio/audioEngine';
import { updateDynamicCoverPalette } from '../audio/colorExtract';
import { applySkinToDocument } from '../skins/applySkin';
import {
  parseCustomSkinJson,
  resolveActiveSkin,
} from '../skins/catalog';

export type NavTab =
  | 'discover'
  | 'search'
  | 'playlist'
  | 'accounts'
  | 'local'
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
  playbackRate: number;
  muted: boolean;
  lastNonZeroVolume: number;
  qualityLabel: string;
  replacedNotice: string;
  lyrics: LyricLine[];

  nowPlayingOpen: boolean;
  queueOpen: boolean;
  miniMode: boolean;
  loginModalSource: SourceId | null;
  loginModalQrMode: QrLoginMode | null;
  createPlaylistOpen: boolean;
  appVersion: string;
  updateInfo: UpdateCheckResult | null;
  checkingUpdate: boolean;
  downloadingUpdate: boolean;
  updateModalOpen: boolean;
  toasts: ToastNotice[];

  bootstrap: () => Promise<void>;
  notify: (text: string, tone?: ToastNotice['tone']) => void;
  setActiveTab: (tab: NavTab) => void;
  openPlaylist: (playlist: Playlist) => Promise<void>;
  setSearchQuery: (q: string) => void;
  setSearchFilter: (f: SourceId | 'all') => void;
  runSearch: (q?: string) => Promise<void>;

  playTrack: (track: Track, list?: Track[]) => Promise<void>;
  togglePlay: () => Promise<void>;
  playNext: (auto?: boolean) => Promise<void>;
  playPrev: () => Promise<void>;
  seek: (sec: number) => void;
  setVolume: (vol: number) => Promise<void>;
  toggleMute: () => Promise<void>;
  cyclePlaybackRate: () => void;
  cyclePlayMode: () => Promise<void>;
  removeFromQueue: (uid: string) => void;
  clearQueue: () => void;
  tryManualReplace: (track: Track) => Promise<void>;
  refreshDiscover: () => Promise<void>;

  setTheme: (theme: ThemeId) => Promise<void>;
  applySkin: (skinId: string, visualizer?: VisualizerMode) => Promise<void>;
  resetDefaultAppearance: () => Promise<void>;
  importSkinFromUrl: (url: string) => Promise<boolean>;
  importSkinFromJson: (jsonText: string) => Promise<boolean>;
  deleteCustomSkin: (skinId: string) => Promise<void>;
  setVisualizer: (mode: VisualizerMode) => Promise<void>;
  updateConfig: (patch: Partial<AppConfig>) => Promise<void>;
  reloadAfterBackupImport: () => Promise<void>;

  setNowPlayingOpen: (open: boolean) => void;
  setQueueOpen: (open: boolean) => void;
  toggleMiniMode: () => Promise<void>;
  setLoginModalSource: (source: SourceId | null, qrMode?: QrLoginMode | null) => void;
  setCreatePlaylistOpen: (open: boolean) => void;
  toggleFavoriteCurrent: () => Promise<void>;

  refreshAccounts: () => Promise<void>;
  syncRemotePlaylists: (source?: SourceId) => Promise<void>;
  openOfficialLogin: (source: SourceId) => Promise<void>;
  logoutSource: (source: SourceId) => Promise<void>;
  importPlaylistByUrl: (source: SourceId, urlOrId: string) => Promise<void>;

  createCustomPlaylist: (name: string, description?: string) => Promise<void>;
  deleteCustomPlaylist: (uid: string) => Promise<void>;
  addTrackToCustomPlaylist: (playlistUid: string, track: Track) => Promise<void>;
  removeTrackFromCustomPlaylist: (playlistUid: string, trackUid: string) => Promise<void>;

  pickLocalFolder: () => Promise<void>;
  scanLocalTracks: () => Promise<void>;

  checkForUpdates: (openDialog?: boolean) => Promise<void>;
  downloadUpdate: () => Promise<void>;
  openReleasePage: (url?: string) => Promise<void>;
  setUpdateModalOpen: (open: boolean) => void;
}

const api = () => window.unitune;
const PLAYBACK_RATES = [0.75, 1, 1.25, 1.5, 2];
let playRequestSeq = 0;
let volumeSaveTimer: ReturnType<typeof setTimeout> | null = null;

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
  playbackRate: 1,
  muted: false,
  lastNonZeroVolume: 0.78,
  qualityLabel: '',
  replacedNotice: '',
  lyrics: [],

  nowPlayingOpen: false,
  queueOpen: false,
  miniMode: false,
  loginModalSource: null,
  loginModalQrMode: null,
  createPlaylistOpen: false,
  appVersion: '1.1.0',
  updateInfo: null,
  checkingUpdate: false,
  downloadingUpdate: false,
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
    });
    audioEngine.onPlayState((playing) => {
      set({ isPlaying: playing });
    });
    audioEngine.onEnded(() => {
      void get().playNext(true);
    });
    audioEngine.onError((msg) => {
      get().notify(msg, 'warning');
    });

    api().onMediaShortcut((action) => {
      if (action === 'play-pause') void get().togglePlay();
      else if (action === 'next') void get().playNext(false);
      else if (action === 'prev') void get().playPrev();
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

    const [sources, config, accounts, customPlaylists, remotePlaylists, appVersion] =
      await Promise.all([
        api().getSources(),
        api().getConfig(),
        api().getAccounts(),
        api().getCustomPlaylists(),
        api().getRemotePlaylists(),
        api().getAppVersion().catch(() => '1.1.0'),
      ]);

    applySkinToDocument(
      resolveActiveSkin(config.skinId, config.theme, config.customSkins)
    );
    audioEngine.setVolume(config.volume);

    set({
      initialized: true,
      sources,
      config,
      accounts,
      customPlaylists,
      remotePlaylists,
      appVersion,
      muted: config.volume <= 0,
      lastNonZeroVolume: config.volume > 0 ? config.volume : 0.78,
    });

    void get().refreshDiscover();

    void api()
      .scanLocalTracks()
      .then((localTracks) => set({ localTracks }))
      .catch(() => {});

    // 启动时若有已登录账号或存在旧版占位名歌单缓存，后台静默刷新一次同步歌单真名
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

  async playTrack(track, list) {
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
    updateDynamicCoverPalette(track.coverUrl, track.source);
    set({
      queue: nextQueue,
      currentIndex: nextIndex,
      currentTrack: track,
      currentTime: 0,
      duration: track.durationSec || 0,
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
      await audioEngine.playUrl(stream.url);
    } catch {
      if (seq === playRequestSeq) {
        get().notify('音频解码播放失败，请尝试切换替补音源', 'error');
      }
      return;
    }
    if (seq !== playRequestSeq) return;

    void api()
      .getLyrics(activeTrack)
      .then((lyrics) => {
        if (seq === playRequestSeq) set({ lyrics });
      })
      .catch(() => {});
  },

  async togglePlay() {
    if (!get().currentTrack) {
      const first = get().discoverTracks[0] ?? get().queue[0];
      if (first) await get().playTrack(first, get().discoverTracks);
      return;
    }
    await audioEngine.togglePlay();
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
    set({
      queue: [],
      currentIndex: -1,
      currentTrack: null,
      isPlaying: false,
      currentTime: 0,
      duration: 0,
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
    set({ config: next });
  },

  async reloadAfterBackupImport() {
    const [config, customPlaylists] = await Promise.all([
      api().getConfig(),
      api().getCustomPlaylists(),
    ]);
    applySkinToDocument(
      resolveActiveSkin(config.skinId, config.theme, config.customSkins)
    );
    audioEngine.setVolume(config.volume);
    set({
      config,
      customPlaylists,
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
    set({ downloadingUpdate: true });
    try {
      const res = await api().downloadUpdateAsset(info.downloadUrl, info.assetName);
      if (res.ok) {
        get().notify(`新版已保存至下载目录：${res.savedPath}`, 'success');
      } else {
        get().notify(res.error || '下载更新失败', 'error');
      }
    } finally {
      set({ downloadingUpdate: false });
    }
  },

  async openReleasePage(url) {
    await api().openReleasePage(url || get().updateInfo?.releaseUrl);
  },

  setUpdateModalOpen(open) {
    set({ updateModalOpen: open });
  },
}));
