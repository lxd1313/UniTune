export type SourceId =
  | 'netease'
  | 'qq'
  | 'bilibili'
  | 'kugou'
  | 'kuwo'
  | 'audius'
  | 'radio'
  | 'local'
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
}

export interface PlaybackSnapshot {
  title: string;
  artist: string;
  source?: SourceId;
  isPlaying: boolean;
  isFavorite: boolean;
  playMode: PlayMode;
  volume: number;
  lyricText: string;
  lyricTranslation?: string;
  desktopLyricVisible: boolean;
  desktopLyricLocked?: boolean;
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
  addTrackToCustomPlaylist: (playlistUid: string, track: Track) => Promise<Playlist>;
  removeTrackFromCustomPlaylist: (playlistUid: string, trackUid: string) => Promise<Playlist>;
  replaceTrackInCustomPlaylist: (
    playlistUid: string,
    oldTrackUid: string,
    newTrack: Track
  ) => Promise<Playlist>;

  pickLocalFolder: () => Promise<string[]>;
  scanLocalTracks: () => Promise<Track[]>;

  exportBackup: () => Promise<string>;
  importBackup: (jsonText: string) => Promise<boolean>;
  fetchRemoteSkin: (url: string) => Promise<string>;

  windowControl: (action: 'minimize' | 'maximize' | 'close' | 'mini' | 'restore') => Promise<void>;
  onMediaShortcut: (callback: (action: 'play-pause' | 'next' | 'prev') => void) => () => void;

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
    assetName?: string
  ) => Promise<{ ok: boolean; savedPath?: string; error?: string }>;
  openReleasePage: (url?: string) => Promise<void>;
  onUpdateStatus: (callback: (result: UpdateCheckResult) => void) => () => void;
}
