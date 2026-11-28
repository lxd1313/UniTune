import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_EQ_CONFIG } from '../../shared/eqPresets';
import type {
  AppConfig,
  BackupPayload,
  PlaybackSessionState,
  PlayHistoryItem,
  Playlist,
  SourceId,
  Track,
} from '../../shared/types';

export const DEFAULT_CONFIG: AppConfig = {
  theme: 'shelf-dark',
  skinId: 'shelf-dark',
  customSkins: [],
  visualizer: 'fluid-lyrics',
  playMode: 'sequence',
  volume: 0.78,
  autoCheckUpdate: true,
  localFolders: [],
  sourceSettings: {
    enabledSources: {
      netease: true,
      qq: true,
      bilibili: true,
      kugou: true,
      kuwo: true,
      audius: true,
      radio: true,
      local: true,
      nas: true,
      custom: true,
    },
    sourcePriority: [
      'netease',
      'qq',
      'bilibili',
      'kugou',
      'kuwo',
      'audius',
      'radio',
      'local',
      'nas',
      'custom',
    ],
    autoFallback: true,
    preferredQuality: 'high',
  },
  customSources: [],
  audio: { ...DEFAULT_EQ_CONFIG },
  desktopLyric: {
    fontSize: 28,
    colorStart: '#6ee7b7',
    colorEnd: '#a78bfa',
    opacity: 0.92,
    showTranslation: true,
  },
  shortcuts: {
    playPause: 'CommandOrControl+Alt+Space',
    next: 'CommandOrControl+Alt+Right',
    prev: 'CommandOrControl+Alt+Left',
    bossKey: 'CommandOrControl+Alt+H',
    toggleDesktopLyric: 'CommandOrControl+Alt+L',
  },
  closeAction: 'tray',
  autoLaunch: false,
  cache: {
    enabled: true,
    maxSizeMb: 512,
  },
  cloudSync: {
    provider: 'none',
    autoSyncOnStartup: false,
    webdavUrl: '',
    webdavUsername: '',
    webdavPath: '/UniTune/unitune-sync.json',
    gistId: '',
  },
  mobileServer: {
    enabled: false,
    port: 37921,
    token: '',
    allowLan: true,
  },
  nasServers: [],
  lyricShowTranslation: true,
  lyricOffsets: {},
  searchHistory: [],
  searchDeduplicate: false,
};

interface PersistedShape {
  version: number;
  config: AppConfig;
  customPlaylists: Playlist[];
  remotePlaylistsCache: Partial<Record<SourceId, Playlist[]>>;
  playHistory: PlayHistoryItem[];
  playbackSession?: PlaybackSessionState;
  localEnrichments?: Record<string, { coverUrl?: string }>;
}

function createDefaultPlaylists(): Playlist[] {
  return [
    {
      uid: 'mix:favorites',
      source: 'local-mix',
      sourcePlaylistId: 'favorites',
      name: '跨平台红心收藏',
      description: 'QQ 音乐、网易云与免费音源的精选混排歌单',
      trackCount: 0,
      isUserOwned: true,
      isCustomMix: true,
      tracks: [],
      updatedAt: Date.now(),
    },
  ];
}

function mergeSourcePriority(basePriority: SourceId[], incoming?: SourceId[]): SourceId[] {
  if (!Array.isArray(incoming) || incoming.length === 0) {
    return [...basePriority];
  }
  const validSet = new Set(basePriority);
  const result: SourceId[] = [];
  for (const id of incoming) {
    if (validSet.has(id) && !result.includes(id)) {
      result.push(id);
    }
  }
  for (const id of basePriority) {
    if (!result.includes(id)) {
      result.push(id);
    }
  }
  return result;
}

function mergeConfig(base: AppConfig, incoming?: Partial<AppConfig>): AppConfig {
  if (!incoming) return structuredClone(base);
  return {
    ...base,
    ...incoming,
    skinId: incoming.skinId ?? incoming.theme ?? base.skinId ?? base.theme,
    customSkins: incoming.customSkins ?? base.customSkins ?? [],
    autoCheckUpdate: incoming.autoCheckUpdate ?? base.autoCheckUpdate ?? true,
    localFolders: incoming.localFolders ?? base.localFolders,
    customSources: incoming.customSources ?? base.customSources,
    sourceSettings: {
      ...base.sourceSettings,
      ...(incoming.sourceSettings ?? {}),
      enabledSources: {
        ...base.sourceSettings.enabledSources,
        ...(incoming.sourceSettings?.enabledSources ?? {}),
      },
      sourcePriority: mergeSourcePriority(
        base.sourceSettings.sourcePriority,
        incoming.sourceSettings?.sourcePriority
      ),
    },
    audio: {
      ...(base.audio ?? DEFAULT_EQ_CONFIG),
      ...(incoming.audio ?? {}),
      bands:
        Array.isArray(incoming.audio?.bands) && incoming.audio.bands.length === 10
          ? [...incoming.audio.bands]
          : [...(base.audio?.bands ?? DEFAULT_EQ_CONFIG.bands)],
    },
    desktopLyric: {
      ...(base.desktopLyric ?? DEFAULT_CONFIG.desktopLyric!),
      ...(incoming.desktopLyric ?? {}),
    },
    shortcuts: {
      ...(base.shortcuts ?? DEFAULT_CONFIG.shortcuts!),
      ...(incoming.shortcuts ?? {}),
    },
    closeAction: incoming.closeAction ?? base.closeAction ?? 'tray',
    autoLaunch: incoming.autoLaunch ?? base.autoLaunch ?? false,
    cache: {
      ...(base.cache ?? DEFAULT_CONFIG.cache!),
      ...(incoming.cache ?? {}),
    },
    cloudSync: {
      ...(base.cloudSync ?? DEFAULT_CONFIG.cloudSync!),
      ...(incoming.cloudSync ?? {}),
    },
    mobileServer: {
      ...(base.mobileServer ?? DEFAULT_CONFIG.mobileServer!),
      ...(incoming.mobileServer ?? {}),
      token:
        incoming.mobileServer?.token ||
        base.mobileServer?.token ||
        crypto.randomBytes(8).toString('hex'),
    },
    nasServers: incoming.nasServers ?? base.nasServers ?? [],
    lyricShowTranslation: incoming.lyricShowTranslation ?? base.lyricShowTranslation ?? true,
    lyricOffsets: {
      ...(base.lyricOffsets ?? {}),
      ...(incoming.lyricOffsets ?? {}),
    },
    searchHistory: incoming.searchHistory ?? base.searchHistory ?? [],
    searchDeduplicate: incoming.searchDeduplicate ?? base.searchDeduplicate ?? false,
  };
}

/**
 * 持久化跨平台混合歌单、同步歌单缓存、听歌历史、断点续播及全部应用配置
 */
export class AppStore {
  private readonly filePath: string;
  private state: PersistedShape;

  constructor(userDataDir: string) {
    this.filePath = path.join(userDataDir, 'store.json');
    this.state = {
      version: 2,
      config: structuredClone(DEFAULT_CONFIG),
      customPlaylists: createDefaultPlaylists(),
      remotePlaylistsCache: {},
      playHistory: [],
      localEnrichments: {},
    };
    this.load();
  }

  private load(): void {
    if (!fs.existsSync(this.filePath)) {
      this.state.config.mobileServer = {
        ...DEFAULT_CONFIG.mobileServer!,
        token: crypto.randomBytes(8).toString('hex'),
      };
      this.save();
      return;
    }

    try {
      const raw = fs.readFileSync(this.filePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedShape>;
      const merged = mergeConfig(DEFAULT_CONFIG, parsed.config);
      if (!merged.mobileServer?.token) {
        merged.mobileServer = {
          ...(merged.mobileServer ?? DEFAULT_CONFIG.mobileServer!),
          token: crypto.randomBytes(8).toString('hex'),
        };
      }
      this.state = {
        version: 2,
        config: merged,
        customPlaylists:
          Array.isArray(parsed.customPlaylists) && parsed.customPlaylists.length > 0
            ? parsed.customPlaylists
            : createDefaultPlaylists(),
        remotePlaylistsCache: parsed.remotePlaylistsCache ?? {},
        playHistory: Array.isArray(parsed.playHistory) ? parsed.playHistory : [],
        playbackSession: parsed.playbackSession,
        localEnrichments: parsed.localEnrichments ?? {},
      };
    } catch {
      try {
        fs.copyFileSync(this.filePath, `${this.filePath}.bak`);
      } catch {
        // 忽略备份失败
      }
      this.save();
    }
  }

  private save(): void {
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    const tmpPath = `${this.filePath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(this.state, null, 2), 'utf8');
    fs.renameSync(tmpPath, this.filePath);
  }

  getConfig(): AppConfig {
    return structuredClone(this.state.config);
  }

  updateConfig(patch: Partial<AppConfig>): AppConfig {
    this.state.config = mergeConfig(this.state.config, patch);
    this.save();
    return this.getConfig();
  }

  getCustomPlaylists(): Playlist[] {
    return structuredClone(this.state.customPlaylists);
  }

  createCustomPlaylist(name: string, description?: string): Playlist {
    const id = crypto.randomUUID().slice(0, 8);
    const playlist: Playlist = {
      uid: `mix:${id}`,
      source: 'local-mix',
      sourcePlaylistId: id,
      name: name.trim() || '新建跨平台歌单',
      description: description?.trim() ?? '',
      trackCount: 0,
      isUserOwned: true,
      isCustomMix: true,
      tracks: [],
      updatedAt: Date.now(),
    };
    this.state.customPlaylists.push(playlist);
    this.save();
    return structuredClone(playlist);
  }

  deleteCustomPlaylist(uid: string): void {
    this.state.customPlaylists = this.state.customPlaylists.filter((p) => p.uid !== uid);
    this.save();
  }

  updateCustomPlaylist(
    uid: string,
    patch: { name?: string; description?: string; coverUrl?: string }
  ): Playlist {
    const playlist = this.state.customPlaylists.find((p) => p.uid === uid);
    if (!playlist) throw new Error('歌单不存在');
    if (typeof patch.name === 'string' && patch.name.trim()) {
      playlist.name = patch.name.trim();
    }
    if (typeof patch.description === 'string') {
      playlist.description = patch.description.trim();
    }
    if (typeof patch.coverUrl === 'string') {
      playlist.coverUrl = patch.coverUrl.trim() || playlist.tracks?.[0]?.coverUrl;
    }
    playlist.updatedAt = Date.now();
    this.save();
    return structuredClone(playlist);
  }

  addTrackToCustomPlaylist(playlistUid: string, track: Track): Playlist {
    const playlist = this.state.customPlaylists.find((p) => p.uid === playlistUid);
    if (!playlist) throw new Error('歌单不存在');
    const tracks = playlist.tracks ?? [];
    if (!tracks.some((t) => t.uid === track.uid)) {
      tracks.unshift(track);
    }
    playlist.tracks = tracks;
    playlist.trackCount = tracks.length;
    playlist.coverUrl = tracks[0]?.coverUrl ?? playlist.coverUrl;
    playlist.updatedAt = Date.now();
    this.save();
    return structuredClone(playlist);
  }

  removeTrackFromCustomPlaylist(playlistUid: string, trackUid: string): Playlist {
    const playlist = this.state.customPlaylists.find((p) => p.uid === playlistUid);
    if (!playlist) throw new Error('歌单不存在');
    const tracks = (playlist.tracks ?? []).filter((t) => t.uid !== trackUid);
    playlist.tracks = tracks;
    playlist.trackCount = tracks.length;
    playlist.coverUrl = tracks[0]?.coverUrl;
    playlist.updatedAt = Date.now();
    this.save();
    return structuredClone(playlist);
  }

  replaceTrackInCustomPlaylist(
    playlistUid: string,
    oldTrackUid: string,
    newTrack: Track
  ): Playlist {
    const playlist = this.state.customPlaylists.find((p) => p.uid === playlistUid);
    if (!playlist) throw new Error('歌单不存在');
    const tracks = (playlist.tracks ?? []).map((t) => (t.uid === oldTrackUid ? newTrack : t));
    playlist.tracks = tracks;
    playlist.trackCount = tracks.length;
    playlist.coverUrl = tracks[0]?.coverUrl ?? playlist.coverUrl;
    playlist.updatedAt = Date.now();
    this.save();
    return structuredClone(playlist);
  }

  reorderCustomPlaylistTracks(
    playlistUid: string,
    fromIndex: number,
    toIndex: number
  ): Playlist {
    const playlist = this.state.customPlaylists.find((p) => p.uid === playlistUid);
    if (!playlist) throw new Error('歌单不存在');
    const tracks = [...(playlist.tracks ?? [])];
    if (
      fromIndex < 0 ||
      fromIndex >= tracks.length ||
      toIndex < 0 ||
      toIndex >= tracks.length ||
      fromIndex === toIndex
    ) {
      return structuredClone(playlist);
    }
    const [moved] = tracks.splice(fromIndex, 1);
    tracks.splice(toIndex, 0, moved);
    playlist.tracks = tracks;
    playlist.coverUrl = tracks[0]?.coverUrl ?? playlist.coverUrl;
    playlist.updatedAt = Date.now();
    this.save();
    return structuredClone(playlist);
  }

  deduplicateCustomPlaylist(
    playlistUid: string
  ): { playlist: Playlist; removedCount: number } {
    const playlist = this.state.customPlaylists.find((p) => p.uid === playlistUid);
    if (!playlist) throw new Error('歌单不存在');
    const tracks = playlist.tracks ?? [];
    const seen = new Set<string>();
    const deduped: Track[] = [];
    for (const t of tracks) {
      const key = `${t.title.trim().toLowerCase()}::${(t.artists[0] ?? '').trim().toLowerCase()}`;
      if (seen.has(t.uid) || seen.has(key)) continue;
      seen.add(t.uid);
      seen.add(key);
      deduped.push(t);
    }
    const removedCount = tracks.length - deduped.length;
    if (removedCount > 0) {
      playlist.tracks = deduped;
      playlist.trackCount = deduped.length;
      playlist.coverUrl = deduped[0]?.coverUrl ?? playlist.coverUrl;
      playlist.updatedAt = Date.now();
      this.save();
    }
    return { playlist: structuredClone(playlist), removedCount };
  }

  getRemotePlaylistsCache(source?: SourceId): Playlist[] {
    if (source) {
      return structuredClone(this.state.remotePlaylistsCache[source] ?? []);
    }
    const all: Playlist[] = [];
    for (const list of Object.values(this.state.remotePlaylistsCache)) {
      if (Array.isArray(list)) all.push(...list);
    }
    return structuredClone(all);
  }

  setRemotePlaylistsCache(source: SourceId, playlists: Playlist[]): void {
    this.state.remotePlaylistsCache[source] = structuredClone(playlists);
    this.save();
  }

  clearRemotePlaylistsCache(source: SourceId): void {
    delete this.state.remotePlaylistsCache[source];
    this.save();
  }

  getPlayHistory(): PlayHistoryItem[] {
    return structuredClone(this.state.playHistory);
  }

  recordPlayHistory(track: Track, listenedSec = 0): PlayHistoryItem[] {
    const now = Date.now();
    const idx = this.state.playHistory.findIndex((item) => item.track.uid === track.uid);
    const incCount = listenedSec > 0 ? 0 : 1;
    if (idx >= 0) {
      const existing = this.state.playHistory[idx];
      const updated: PlayHistoryItem = {
        track: structuredClone(track),
        playedAt: now,
        playCount: existing.playCount + (incCount || (existing.playCount === 0 ? 1 : 0)),
        totalListenedSec: existing.totalListenedSec + Math.max(0, Math.round(listenedSec)),
      };
      this.state.playHistory.splice(idx, 1);
      this.state.playHistory.unshift(updated);
    } else {
      this.state.playHistory.unshift({
        track: structuredClone(track),
        playedAt: now,
        playCount: 1,
        totalListenedSec: Math.max(0, Math.round(listenedSec)),
      });
    }
    if (this.state.playHistory.length > 500) {
      this.state.playHistory = this.state.playHistory.slice(0, 500);
    }
    this.save();
    return this.getPlayHistory();
  }

  clearPlayHistory(): void {
    this.state.playHistory = [];
    this.save();
  }

  getPlaybackSession(): PlaybackSessionState | null {
    return this.state.playbackSession
      ? structuredClone(this.state.playbackSession)
      : null;
  }

  savePlaybackSession(session: PlaybackSessionState): void {
    this.state.playbackSession = {
      queue: structuredClone(session.queue.slice(0, 200)),
      currentIndex: session.currentIndex,
      currentTimeSec: Math.max(0, session.currentTimeSec),
      updatedAt: session.updatedAt || Date.now(),
    };
    this.save();
  }

  addSearchHistory(query: string): string[] {
    const clean = query.trim();
    const list = this.state.config.searchHistory ?? [];
    if (!clean) return [...list];
    const next = [clean, ...list.filter((item) => item !== clean)].slice(0, 12);
    this.state.config.searchHistory = next;
    this.save();
    return [...next];
  }

  clearSearchHistory(): string[] {
    this.state.config.searchHistory = [];
    this.save();
    return [];
  }

  getLocalEnrichment(trackUid: string): { coverUrl?: string } | undefined {
    return this.state.localEnrichments?.[trackUid];
  }

  setLocalEnrichment(trackUid: string, patch: { coverUrl?: string }): void {
    if (!this.state.localEnrichments) {
      this.state.localEnrichments = {};
    }
    this.state.localEnrichments[trackUid] = {
      ...this.state.localEnrichments[trackUid],
      ...patch,
    };
    this.save();
  }

  exportBackup(): string {
    const payload: BackupPayload = {
      version: 2,
      exportedAt: Date.now(),
      config: this.getConfig(),
      customPlaylists: this.getCustomPlaylists(),
      playHistory: this.getPlayHistory(),
    };
    return JSON.stringify(payload, null, 2);
  }

  importBackup(jsonText: string): boolean {
    try {
      const parsed = JSON.parse(jsonText) as Partial<BackupPayload>;
      if (!parsed || typeof parsed !== 'object') return false;
      if (parsed.config) {
        this.state.config = mergeConfig(DEFAULT_CONFIG, parsed.config);
      }
      if (Array.isArray(parsed.customPlaylists)) {
        this.state.customPlaylists = parsed.customPlaylists;
      }
      if (Array.isArray(parsed.playHistory)) {
        this.state.playHistory = parsed.playHistory.slice(0, 500);
      }
      this.save();
      return true;
    } catch {
      return false;
    }
  }
}
