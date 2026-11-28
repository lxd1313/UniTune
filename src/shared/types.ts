export type SourceId =
  | 'netease'
  | 'qq'
  | 'bilibili'
  | 'kugou'
  | 'kuwo'
  | 'audius'
  | 'radio'
  | 'local'
  | 'nas'
  | 'custom';

export type ThemeId =
  | 'shelf-dark'
  | 'cider-light'
  | 'oled-geek'
  | 'dynamic-glass';

export type SkinCategory = 'dark' | 'light' | 'dynamic' | 'retro';

export interface SkinVars {
  colorScheme: 'dark' | 'light';
  bgApp: string;
  bgSidebar: string;
  bgPanel: string;
  bgCard: string;
  bgCardHover: string;
  bgPlayer: string;
  borderSubtle: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  accent: string;
  accent2: string;
  accentSoft: string;
  scrollbarThumb: string;
  backdropMode?: 'ambient' | 'solid' | 'gradient';
  bgGradient?: string;
  dynamicCoverAccent?: boolean;
}

export interface SkinPreset {
  id: string;
  name: string;
  subtitle: string;
  inspiration: string;
  category: SkinCategory;
  tags: string[];
  previewColors: [string, string, string];
  recommendedVisualizer: VisualizerMode;
  vars: SkinVars;
  isCustom?: boolean;
}

export type VisualizerMode =
  | 'fluid-lyrics'
  | 'vinyl-ring'
  | 'cassette-tape'
  | 'particle-focus';

export type PlayMode = 'sequence' | 'loop-one' | 'shuffle';

export type QrLoginMode = 'default' | 'qq' | 'wx';

export interface QrLoginModeOption {
  id: QrLoginMode;
  label: string;
  hint: string;
}

export interface SourceDescriptor {
  id: SourceId;
  name: string;
  badge: string;
  badgeColor: string;
  supportsLogin: boolean;
  supportsQrLogin: boolean;
  qrLoginModes?: QrLoginModeOption[];
  isFreePublic: boolean;
  description: string;
}

export interface Track {
  uid: string;
  source: SourceId;
  sourceTrackId: string;
  title: string;
  artists: string[];
  album: string;
  durationSec: number;
  coverUrl?: string;
  playable?: boolean;
  vip?: boolean;
  bvid?: string;
  cid?: string;
  filePath?: string;
  streamUrl?: string;
  extra?: Record<string, string | number | boolean>;
}

export interface Playlist {
  uid: string;
  source: SourceId | 'local-mix';
  sourcePlaylistId: string;
  name: string;
  description?: string;
  coverUrl?: string;
  trackCount: number;
  creatorName?: string;
  isUserOwned?: boolean;
  isCustomMix?: boolean;
  tracks?: Track[];
  updatedAt?: number;
}

export interface AccountInfo {
  source: SourceId;
  loggedIn: boolean;
  nickname?: string;
  avatarUrl?: string;
  userId?: string;
  vipLabel?: string;
  lastCheckedAt?: number;
  statusMessage?: string;
}

export interface QrLoginSession {
  source: SourceId;
  mode?: QrLoginMode;
  qrId: string;
  qrImageDataUrl: string;
  qrUrl?: string;
  expiresAt: number;
  pollIntervalMs?: number;
}

export type QrPollStatus = 'waiting' | 'scanned' | 'success' | 'expired' | 'error';

export interface QrPollResult {
  status: QrPollStatus;
  message: string;
  account?: AccountInfo;
}

export interface LyricLine {
  timeSec: number;
  text: string;
  translation?: string;
}

export interface PlayableStream {
  url: string;
  source: SourceId;
  qualityLabel: string;
  isTrial?: boolean;
  replacedFrom?: SourceId;
  replacedTrack?: Track;
  mimeType?: string;
  errorReason?: string;
}

export interface CustomSourceConfig {
  id: string;
  name: string;
  enabled: boolean;
  searchUrlTemplate: string;
  streamUrlTemplate?: string;
}

export interface SourceSettings {
  enabledSources: Record<SourceId, boolean>;
  sourcePriority: SourceId[];
  autoFallback: boolean;
  preferredQuality: 'standard' | 'high' | 'lossless';
}

export type EqPresetId =
  | 'flat'
  | 'pop'
  | 'rock'
  | 'vocal'
  | 'bass'
  | 'jazz'
  | 'classical'
  | 'electronic'
  | 'custom';

export interface EqConfig {
  enabled: boolean;
  preset: EqPresetId;
  bands: number[];
  loudnessNormalization: boolean;
  crossfadeSec: number;
  outputDeviceId: string;
}

export interface DesktopLyricConfig {
  fontSize: number;
  colorStart: string;
  colorEnd: string;
  opacity: number;
  showTranslation: boolean;
  bounds?: { x: number; y: number; width: number; height: number };
}

export interface ShortcutConfig {
  playPause: string;
  next: string;
  prev: string;
  bossKey: string;
  toggleDesktopLyric: string;
}

export type ShortcutRegistrationStatus = Record<keyof ShortcutConfig, boolean>;

export interface CacheConfig {
  enabled: boolean;
  maxSizeMb: number;
}

export interface CloudSyncConfig {
  provider: 'none' | 'webdav' | 'gist';
  autoSyncOnStartup: boolean;
  webdavUrl: string;
  webdavUsername: string;
  webdavPath: string;
  gistId: string;
  lastSyncedAt?: number;
  lastSyncStatus?: string;
}

export interface MobileServerConfig {
  enabled: boolean;
  port: number;
  token: string;
  allowLan: boolean;
}

export interface MobileServerStatus {
  running: boolean;
  port: number;
  token: string;
  urls: string[];
  qrDataUrl?: string;
  error?: string;
}

export interface NasServerConfig {
  id: string;
  name: string;
  type: 'subsonic' | 'webdav';
  url: string;
  username: string;
  enabled: boolean;
  rootPath?: string;
}

export interface PlayHistoryItem {
  track: Track;
  playedAt: number;
  playCount: number;
  totalListenedSec: number;
}

export interface PlaybackSessionState {
  queue: Track[];
  currentIndex: number;
  currentTimeSec: number;
  updatedAt: number;
}

export interface AudioCacheStats {
  fileCount: number;
  totalBytes: number;
  maxSizeMb: number;
  cacheDir: string;
}

export interface LyricSearchCandidate {
  id: string;
  title: string;
  artists: string[];
  album: string;
  source: SourceId;
  track: Track;
}

export interface UpdateDownloadProgress {
  percent: number;
  transferredBytes: number;
  totalBytes: number;
  bytesPerSecond?: number;
  assetName?: string;
  status: 'downloading' | 'done' | 'error';
}

export interface BatchReplaceResult {
  total: number;
  checked: number;
  replaced: number;
  failed: number;
  updatedPlaylist: Playlist;
}

export interface AppConfig {
  theme: ThemeId;
  skinId?: string;
  customSkins?: SkinPreset[];
  visualizer: VisualizerMode;
  playMode: PlayMode;
  volume: number;
  autoCheckUpdate?: boolean;
  localFolders: string[];
  sourceSettings: SourceSettings;
  customSources: CustomSourceConfig[];
  audio?: EqConfig;
  desktopLyric?: DesktopLyricConfig;
  shortcuts?: ShortcutConfig;
  closeAction?: 'tray' | 'quit';
  autoLaunch?: boolean;
  cache?: CacheConfig;
  cloudSync?: CloudSyncConfig;
  mobileServer?: MobileServerConfig;
  nasServers?: NasServerConfig[];
  lyricShowTranslation?: boolean;
  lyricOffsets?: Record<string, number>;
  searchHistory?: string[];
  searchDeduplicate?: boolean;
}

export interface UpdateCheckResult {
  status: 'up-to-date' | 'update-available' | 'error';
  currentVersion: string;
  latestVersion: string;
  releaseName?: string;
  releaseNotes?: string;
  releaseUrl: string;
  downloadUrl?: string;
  assetName?: string;
  assetSize?: number;
  publishedAt?: string;
  checkedAt: number;
  errorMessage?: string;
}

export interface SearchResult {
  tracks: Track[];
  errors: Partial<Record<SourceId, string>>;
}

export interface DiscoverBundle {
  playlists: Playlist[];
  featuredTracks: Track[];
}

export interface BackupPayload {
  version: number;
  exportedAt: number;
  config: AppConfig;
  customPlaylists: Playlist[];
  playHistory?: PlayHistoryItem[];
}

export interface PlaybackSnapshot {
  title: string;
  artist: string;
  source?: SourceId;
  coverUrl?: string;
  isPlaying: boolean;
  isFavorite: boolean;
  playMode: PlayMode;
  volume: number;
  lyricText: string;
  lyricTranslation?: string;
  desktopLyricVisible: boolean;
  desktopLyricLocked?: boolean;
  desktopLyricConfig?: DesktopLyricConfig;
  sleepTimerRemainingSec?: number | null;
  hasUpdate?: boolean;
  latestVersion?: string;
  theme: ThemeId;
}

export type TrayCommand =
  | {
      type:
        | 'play-pause'
        | 'prev'
        | 'next'
        | 'toggle-favorite'
        | 'cycle-mode'
        | 'toggle-desktop-lyric'
        | 'toggle-desktop-lyric-lock'
        | 'toggle-mini'
        | 'open-now-playing'
        | 'open-skins'
        | 'open-settings'
        | 'open-accounts'
        | 'open-history'
        | 'open-eq'
        | 'open-sleep-timer'
        | 'check-update'
        | 'show-main'
        | 'quit';
    }
  | { type: 'set-volume'; volume: number };

export interface UniTuneApi {
  getSources: () => Promise<SourceDescriptor[]>;
  getConfig: () => Promise<AppConfig>;
  updateConfig: (patch: Partial<AppConfig>) => Promise<AppConfig>;
  search: (query: string, sources?: SourceId[]) => Promise<SearchResult>;
  getDiscover: () => Promise<DiscoverBundle>;
  getPlayableStream: (track: Track, allowFallback?: boolean) => Promise<PlayableStream>;
  findReplacementStream: (track: Track) => Promise<PlayableStream>;
  getLyrics: (track: Track) => Promise<LyricLine[]>;
  searchLyricCandidates: (query: string) => Promise<LyricSearchCandidate[]>;
  fetchLyricsByTrack: (track: Track) => Promise<LyricLine[]>;

  getAccounts: () => Promise<AccountInfo[]>;
  refreshAccount: (source: SourceId) => Promise<AccountInfo>;
  createQrLogin: (source: SourceId, mode?: QrLoginMode) => Promise<QrLoginSession>;
  pollQrLogin: (source: SourceId, qrId: string) => Promise<QrPollResult>;
  openOfficialLogin: (source: SourceId) => Promise<AccountInfo>;
  logoutSource: (source: SourceId) => Promise<AccountInfo>;

  getRemotePlaylists: (source?: SourceId) => Promise<Playlist[]>;
  syncRemotePlaylists: (source?: SourceId) => Promise<Playlist[]>;
  getPlaylistTracks: (playlist: Playlist) => Promise<Track[]>;
  importPlaylistByUrl: (source: SourceId, urlOrId: string) => Promise<Playlist>;

  getCustomPlaylists: () => Promise<Playlist[]>;
  createCustomPlaylist: (name: string, description?: string) => Promise<Playlist>;
  deleteCustomPlaylist: (uid: string) => Promise<void>;
  updateCustomPlaylist: (
    uid: string,
    patch: { name?: string; description?: string; coverUrl?: string }
  ) => Promise<Playlist>;
  addTrackToCustomPlaylist: (playlistUid: string, track: Track) => Promise<Playlist>;
  removeTrackFromCustomPlaylist: (playlistUid: string, trackUid: string) => Promise<Playlist>;
  replaceTrackInCustomPlaylist: (
    playlistUid: string,
    oldTrackUid: string,
    newTrack: Track
  ) => Promise<Playlist>;
  reorderCustomPlaylistTracks: (
    uid: string,
    fromIndex: number,
    toIndex: number
  ) => Promise<Playlist>;
  deduplicateCustomPlaylist: (
    uid: string
  ) => Promise<{ playlist: Playlist; removedCount: number }>;
  batchReplaceCustomPlaylist: (uid: string) => Promise<BatchReplaceResult>;
  importM3u8Playlist: (name: string, content: string) => Promise<Playlist>;
  exportPlaylistM3u8: (playlistName: string, tracks: Track[]) => Promise<string>;

  getPlayHistory: () => Promise<PlayHistoryItem[]>;
  recordPlayHistory: (track: Track, listenedSec?: number) => Promise<PlayHistoryItem[]>;
  clearPlayHistory: () => Promise<void>;
  getPlaybackSession: () => Promise<PlaybackSessionState | null>;
  savePlaybackSession: (session: PlaybackSessionState) => Promise<void>;

  addSearchHistory: (query: string) => Promise<string[]>;
  clearSearchHistory: () => Promise<string[]>;

  getAudioCacheStats: () => Promise<AudioCacheStats>;
  clearAudioCache: () => Promise<AudioCacheStats>;

  testNasServer: (
    server: NasServerConfig,
    password?: string
  ) => Promise<{ ok: boolean; message: string }>;
  saveNasServer: (
    server: NasServerConfig,
    password?: string
  ) => Promise<NasServerConfig[]>;
  deleteNasServer: (id: string) => Promise<NasServerConfig[]>;
  getNasServerSecretFlags: () => Promise<Record<string, boolean>>;
  listNasTracks: (serverId?: string) => Promise<Track[]>;
  listNasPlaylists: () => Promise<Playlist[]>;

  pickLocalFolder: () => Promise<string[]>;
  scanLocalTracks: () => Promise<Track[]>;
  enrichLocalTracks: (tracks: Track[]) => Promise<{ updatedCount: number; tracks: Track[] }>;
  onLocalTracksUpdated: (callback: () => void) => () => void;

  saveCloudSyncSecret: (provider: 'webdav' | 'gist', secret: string) => Promise<boolean>;
  getCloudSyncSecretFlags: () => Promise<{ webdav: boolean; gist: boolean }>;
  testCloudSync: () => Promise<{ ok: boolean; message: string }>;
  pushCloudSync: () => Promise<{
    ok: boolean;
    message: string;
    gistId?: string;
    syncedAt?: number;
  }>;
  pullCloudSync: () => Promise<{
    ok: boolean;
    message: string;
    syncedAt?: number;
  }>;

  exportBackup: () => Promise<string>;
  importBackup: (jsonText: string) => Promise<boolean>;
  fetchRemoteSkin: (url: string) => Promise<string>;

  windowControl: (action: 'minimize' | 'maximize' | 'close' | 'mini' | 'restore') => Promise<void>;
  onMediaShortcut: (callback: (action: 'play-pause' | 'next' | 'prev') => void) => () => void;
  updateShortcuts: (shortcuts: ShortcutConfig) => Promise<ShortcutRegistrationStatus>;
  resetDesktopLyricBounds: () => Promise<DesktopLyricConfig>;
  onBossKeyTrigger: (callback: (hidden: boolean) => void) => () => void;

  syncPlaybackState: (snapshot: PlaybackSnapshot) => void;
  getPlaybackState: () => Promise<PlaybackSnapshot>;
  onPlaybackState: (callback: (snapshot: PlaybackSnapshot) => void) => () => void;
  sendTrayCommand: (cmd: TrayCommand) => Promise<void>;
  onTrayCommand: (callback: (cmd: TrayCommand) => void) => () => void;
  setDesktopLyricLocked: (locked: boolean) => Promise<void>;

  getAppVersion: () => Promise<string>;
  checkForUpdates: () => Promise<UpdateCheckResult>;
  downloadUpdateAsset: (
    downloadUrl: string,
    assetName?: string,
    expectedSize?: number
  ) => Promise<{ ok: boolean; savedPath?: string; error?: string }>;
  installDownloadedUpdate: (filePath: string) => Promise<{ ok: boolean; error?: string }>;
  openReleasePage: (url?: string) => Promise<void>;
  onUpdateStatus: (callback: (result: UpdateCheckResult) => void) => () => void;
  onUpdateProgress: (callback: (progress: UpdateDownloadProgress) => void) => () => void;

  getMobileServerStatus: () => Promise<MobileServerStatus>;
  startMobileServer: (patch?: Partial<MobileServerConfig>) => Promise<MobileServerStatus>;
  stopMobileServer: () => Promise<MobileServerStatus>;
  rotateMobileServerToken: () => Promise<MobileServerStatus>;
}
