import type {
  AccountInfo,
  AppConfig,
  AudioCacheStats,
  DesktopLyricConfig,
  MobileServerStatus,
  NasServerConfig,
  PlaybackSessionState,
  PlaybackSnapshot,
  Playlist,
  QrLoginMode,
  ShortcutConfig,
  ShortcutRegistrationStatus,
  SourceDescriptor,
  SourceId,
  Track,
  UniTuneApi,
  UpdateCheckResult,
} from '@shared/types';

const LS_SERVER_URL = 'unitune_mobile_server_url';
const LS_TOKEN = 'unitune_mobile_server_token';

let nativeElectronMode = false;

export function isDesktopElectron(): boolean {
  return nativeElectronMode;
}

export function isCapacitorShell(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } };
  if (w.Capacitor?.isNativePlatform?.()) return true;
  return (
    window.location.protocol === 'capacitor:' ||
    window.location.protocol === 'file:'
  );
}

export function getMobileServerConnection(): { serverUrl: string; token: string } {
  if (typeof window === 'undefined') return { serverUrl: '', token: '' };
  let serverUrl = (localStorage.getItem(LS_SERVER_URL) || '').trim().replace(/\/+$/, '');
  const token = (localStorage.getItem(LS_TOKEN) || '').trim();

  if (
    !serverUrl &&
    !isCapacitorShell() &&
    (window.location.protocol === 'http:' || window.location.protocol === 'https:') &&
    window.location.port !== '5173'
  ) {
    serverUrl = window.location.origin;
  }

  return { serverUrl, token };
}

export function saveMobileServerConnection(serverUrl: string, token: string): void {
  const cleanUrl = serverUrl.trim().replace(/\/+$/, '');
  if (cleanUrl) {
    localStorage.setItem(LS_SERVER_URL, cleanUrl);
  } else {
    localStorage.removeItem(LS_SERVER_URL);
  }
  const cleanToken = token.trim();
  if (cleanToken) {
    localStorage.setItem(LS_TOKEN, cleanToken);
  } else {
    localStorage.removeItem(LS_TOKEN);
  }
}

export function parsePairingInput(raw: string): { serverUrl: string; token: string } | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    const token = parsed.searchParams.get('token') ?? '';
    return {
      serverUrl: `${parsed.protocol}//${parsed.host}`,
      token,
    };
  } catch {
    return null;
  }
}

export async function testMobileServerHealth(
  serverUrl: string
): Promise<{ ok: boolean; version?: string; error?: string }> {
  const base = serverUrl.trim().replace(/\/+$/, '');
  if (!base) return { ok: false, error: '请填写服务端地址' };
  try {
    const res = await fetch(`${base}/api/health`, {
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
    const data = (await res.json()) as { ok?: boolean; version?: string };
    return { ok: Boolean(data.ok), version: data.version };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : '无法连接至服务端，请检查同一局域网与防火墙',
    };
  }
}

function absolutizeServerUrls<T>(value: T, baseUrl: string): T {
  if (!baseUrl) return value;
  const walk = (node: unknown): unknown => {
    if (typeof node === 'string') {
      if (node.startsWith('/stream/') || node.startsWith('/cover/')) {
        return `${baseUrl}${node}`;
      }
      return node;
    }
    if (Array.isArray(node)) {
      return node.map(walk);
    }
    if (node && typeof node === 'object') {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
        out[k] = walk(v);
      }
      return out;
    }
    return node;
  };
  return walk(value) as T;
}

async function callRpc<T>(method: string, args: unknown[] = []): Promise<T> {
  const { serverUrl, token } = getMobileServerConnection();
  if (!serverUrl) {
    throw new Error('请先连接电脑端或独立服务端地址');
  }

  const res = await fetch(`${serverUrl}/api/rpc`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ method, args }),
  });

  const json = (await res.json()) as { ok?: boolean; result?: T; error?: string };
  if (!res.ok || !json.ok) {
    throw new Error(json.error || `请求失败 (HTTP ${res.status})`);
  }
  return absolutizeServerUrls(json.result as T, serverUrl);
}

function noopUnsub(): () => void {
  return () => {};
}

export function initPlatformBridge(): void {
  if (typeof window === 'undefined') return;
  if (window.unitune) {
    nativeElectronMode = true;
    return;
  }

  nativeElectronMode = false;

  // 解析配对链接参数并立即从地址栏抹除口令防截屏泄露
  const params = new URLSearchParams(window.location.search);
  const queryToken = params.get('token');
  const queryServer = params.get('server');
  if (queryServer) {
    localStorage.setItem(LS_SERVER_URL, queryServer.trim().replace(/\/+$/, ''));
  }
  if (queryToken) {
    localStorage.setItem(LS_TOKEN, queryToken.trim());
    params.delete('token');
    params.delete('server');
    const rest = params.toString();
    const nextUrl = `${window.location.pathname}${rest ? `?${rest}` : ''}${window.location.hash}`;
    window.history.replaceState({}, '', nextUrl);
  }

  const emptyCacheStats: AudioCacheStats = {
    fileCount: 0,
    totalBytes: 0,
    maxSizeMb: 512,
    cacheDir: '',
  };

  const defaultDesktopLyric: DesktopLyricConfig = {
    fontSize: 28,
    colorStart: '#6ee7b7',
    colorEnd: '#a78bfa',
    opacity: 0.92,
    showTranslation: true,
  };

  const defaultServerStatus: MobileServerStatus = {
    running: false,
    port: 37921,
    token: '',
    urls: [],
  };

  const mobileApi: UniTuneApi = {
    getSources: () => callRpc<SourceDescriptor[]>('getSources'),
    getConfig: () => callRpc<AppConfig>('getConfig'),
    updateConfig: (patch) => callRpc<AppConfig>('updateConfig', [patch]),
    search: (query, sources) => callRpc('search', [query, sources]),
    getDiscover: () => callRpc('getDiscover'),
    getPlayableStream: (track, allowFallback = true) =>
      callRpc('getPlayableStream', [track, allowFallback]),
    findReplacementStream: (track) => callRpc('findReplacementStream', [track]),
    getLyrics: (track) => callRpc('getLyrics', [track]),
    searchLyricCandidates: (query) => callRpc('searchLyricCandidates', [query]),
    fetchLyricsByTrack: (track) => callRpc('fetchLyricsByTrack', [track]),

    getAccounts: () => callRpc<AccountInfo[]>('getAccounts'),
    refreshAccount: (source) => callRpc<AccountInfo>('refreshAccount', [source]),
    createQrLogin: (source: SourceId, mode?: QrLoginMode) =>
      callRpc('createQrLogin', [source, mode]),
    pollQrLogin: (source, qrId) => callRpc('pollQrLogin', [source, qrId]),
    openOfficialLogin: (source) => callRpc<AccountInfo>('refreshAccount', [source]),
    logoutSource: (source) => callRpc<AccountInfo>('logoutSource', [source]),

    getRemotePlaylists: (source) => callRpc<Playlist[]>('getRemotePlaylists', [source]),
    syncRemotePlaylists: (source) => callRpc<Playlist[]>('syncRemotePlaylists', [source]),
    getPlaylistTracks: (playlist) => callRpc<Track[]>('getPlaylistTracks', [playlist]),
    importPlaylistByUrl: (source, urlOrId) =>
      callRpc<Playlist>('importPlaylistByUrl', [source, urlOrId]),

    getCustomPlaylists: () => callRpc<Playlist[]>('getCustomPlaylists'),
    createCustomPlaylist: (name, description) =>
      callRpc<Playlist>('createCustomPlaylist', [name, description]),
    deleteCustomPlaylist: (uid) => callRpc<void>('deleteCustomPlaylist', [uid]),
    updateCustomPlaylist: (uid, patch) =>
      callRpc<Playlist>('updateCustomPlaylist', [uid, patch]),
    addTrackToCustomPlaylist: (playlistUid, track) =>
      callRpc<Playlist>('addTrackToCustomPlaylist', [playlistUid, track]),
    removeTrackFromCustomPlaylist: (playlistUid, trackUid) =>
      callRpc<Playlist>('removeTrackFromCustomPlaylist', [playlistUid, trackUid]),
    replaceTrackInCustomPlaylist: (playlistUid, oldTrackUid, newTrack) =>
      callRpc<Playlist>('replaceTrackInCustomPlaylist', [
        playlistUid,
        oldTrackUid,
        newTrack,
      ]),
    reorderCustomPlaylistTracks: (uid, fromIndex, toIndex) =>
      callRpc<Playlist>('reorderCustomPlaylistTracks', [uid, fromIndex, toIndex]),
    deduplicateCustomPlaylist: (uid) => callRpc('deduplicateCustomPlaylist', [uid]),
    batchReplaceCustomPlaylist: (uid) => callRpc('batchReplaceCustomPlaylist', [uid]),
    importM3u8Playlist: (name, content) =>
      callRpc<Playlist>('importM3u8Playlist', [name, content]),
    exportPlaylistM3u8: (playlistName, tracks) =>
      callRpc<string>('exportPlaylistM3u8', [playlistName, tracks]),

    getPlayHistory: () => callRpc('getPlayHistory'),
    recordPlayHistory: (track, listenedSec = 0) =>
      callRpc('recordPlayHistory', [track, listenedSec]),
    clearPlayHistory: () => callRpc('clearPlayHistory'),
    getPlaybackSession: () => callRpc<PlaybackSessionState | null>('getPlaybackSession'),
    savePlaybackSession: (session) => callRpc('savePlaybackSession', [session]),

    addSearchHistory: (query) => callRpc<string[]>('addSearchHistory', [query]),
    clearSearchHistory: () => callRpc<string[]>('clearSearchHistory'),

    getAudioCacheStats: () =>
      callRpc<AudioCacheStats>('getAudioCacheStats').catch(() => emptyCacheStats),
    clearAudioCache: () => callRpc<AudioCacheStats>('clearAudioCache'),

    testNasServer: (server: NasServerConfig, password?: string) =>
      callRpc('testNasServer', [server, password]),
    saveNasServer: (server: NasServerConfig, password?: string) =>
      callRpc('saveNasServer', [server, password]),
    deleteNasServer: (id) => callRpc('deleteNasServer', [id]),
    getNasServerSecretFlags: () => callRpc('getNasServerSecretFlags'),
    listNasTracks: (serverId) => callRpc('listNasTracks', [serverId]),
    listNasPlaylists: () => callRpc('listNasPlaylists'),

    pickLocalFolder: async () => [],
    scanLocalTracks: () => callRpc<Track[]>('scanLocalTracks'),
    enrichLocalTracks: (tracks) => callRpc('enrichLocalTracks', [tracks]),
    onLocalTracksUpdated: () => noopUnsub,

    saveCloudSyncSecret: (provider, secret) =>
      callRpc<boolean>('saveCloudSyncSecret', [provider, secret]),
    getCloudSyncSecretFlags: () => callRpc('getCloudSyncSecretFlags'),
    testCloudSync: () => callRpc('testCloudSync'),
    pushCloudSync: () => callRpc('pushCloudSync'),
    pullCloudSync: () => callRpc('pullCloudSync'),

    exportBackup: () => callRpc<string>('exportBackup'),
    importBackup: (jsonText) => callRpc<boolean>('importBackup', [jsonText]),
    fetchRemoteSkin: (url) => callRpc<string>('fetchRemoteSkin', [url]),

    windowControl: async () => {},
    onMediaShortcut: () => noopUnsub,
    updateShortcuts: async (shortcuts: ShortcutConfig): Promise<ShortcutRegistrationStatus> => ({
      playPause: Boolean(shortcuts.playPause),
      next: Boolean(shortcuts.next),
      prev: Boolean(shortcuts.prev),
      bossKey: Boolean(shortcuts.bossKey),
      toggleDesktopLyric: Boolean(shortcuts.toggleDesktopLyric),
    }),
    resetDesktopLyricBounds: async () => defaultDesktopLyric,
    onBossKeyTrigger: () => noopUnsub,

    syncPlaybackState: (_snapshot: PlaybackSnapshot) => {},
    getPlaybackState: async () => ({
      title: '合声 UniTune',
      artist: '',
      isPlaying: false,
      isFavorite: false,
      playMode: 'sequence',
      volume: 0.78,
      lyricText: '合声 UniTune',
      desktopLyricVisible: false,
      theme: 'shelf-dark',
    }),
    onPlaybackState: () => noopUnsub,
    sendTrayCommand: async () => {},
    onTrayCommand: () => noopUnsub,
    setDesktopLyricLocked: async () => {},

    getAppVersion: () => callRpc<string>('getAppVersion').catch(() => '1.1.0'),
    checkForUpdates: () => callRpc<UpdateCheckResult>('checkForUpdates'),
    downloadUpdateAsset: async () => ({ ok: false, error: '请在电脑端或发布页下载更新' }),
    installDownloadedUpdate: async () => ({ ok: false, error: '移动端不支持直接安装桌面包' }),
    openReleasePage: async (url) => {
      window.open(url || 'https://github.com/lxd1313/UniTune/releases', '_blank', 'noopener');
    },
    onUpdateStatus: () => noopUnsub,
    onUpdateProgress: () => noopUnsub,

    getMobileServerStatus: () =>
      callRpc<MobileServerStatus>('getMobileServerStatus').catch(() => defaultServerStatus),
    startMobileServer: async () => defaultServerStatus,
    stopMobileServer: async () => defaultServerStatus,
    rotateMobileServerToken: async () => defaultServerStatus,
  };

  window.unitune = mobileApi;
}
