import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AppConfig,
  BackupPayload,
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
      'custom',
    ],
    autoFallback: true,
    preferredQuality: 'high',
  },
  customSources: [],
};

interface PersistedShape {
  version: number;
  config: AppConfig;
  customPlaylists: Playlist[];
  remotePlaylistsCache: Partial<Record<SourceId, Playlist[]>>;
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
      sourcePriority:
        incoming.sourceSettings?.sourcePriority ?? base.sourceSettings.sourcePriority,
    },
  };
}

/**
 * 持久化跨平台混合歌单、同步歌单缓存及主题/音源配置
 */
export class AppStore {
  private readonly filePath: string;
  private state: PersistedShape;

  constructor(userDataDir: string) {
    this.filePath = path.join(userDataDir, 'store.json');
    this.state = {
      version: 1,
      config: structuredClone(DEFAULT_CONFIG),
      customPlaylists: createDefaultPlaylists(),
      remotePlaylistsCache: {},
    };
    this.load();
  }

  private load(): void {
    if (!fs.existsSync(this.filePath)) {
      this.save();
      return;
    }

    try {
      const raw = fs.readFileSync(this.filePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedShape>;
      this.state = {
        version: 1,
        config: mergeConfig(DEFAULT_CONFIG, parsed.config),
        customPlaylists:
          Array.isArray(parsed.customPlaylists) && parsed.customPlaylists.length > 0
            ? parsed.customPlaylists
            : createDefaultPlaylists(),
        remotePlaylistsCache: parsed.remotePlaylistsCache ?? {},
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

  exportBackup(): string {
    const payload: BackupPayload = {
      version: 1,
      exportedAt: Date.now(),
      config: this.getConfig(),
      customPlaylists: this.getCustomPlaylists(),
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
      this.save();
      return true;
    } catch {
      return false;
    }
  }
}
