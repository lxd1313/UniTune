import { contextBridge, ipcRenderer } from 'electron';
import type {
  AppConfig,
  MobileServerConfig,
  NasServerConfig,
  PlaybackSessionState,
  PlaybackSnapshot,
  Playlist,
  QrLoginMode,
  ShortcutConfig,
  SourceId,
  Track,
  TrayCommand,
  UniTuneApi,
  UpdateCheckResult,
  UpdateDownloadProgress,
} from '../shared/types';

declare global {
  interface Window {
    unitune: UniTuneApi;
  }
}

const api: UniTuneApi = {
  getSources: () => ipcRenderer.invoke('sources:list'),
  getConfig: () => ipcRenderer.invoke('config:get'),
  updateConfig: (patch: Partial<AppConfig>) => ipcRenderer.invoke('config:update', patch),
  search: (query: string, sources?: SourceId[]) =>
    ipcRenderer.invoke('music:search', query, sources),
  getDiscover: () => ipcRenderer.invoke('music:discover'),
  getPlayableStream: (track: Track, allowFallback = true) =>
    ipcRenderer.invoke('music:stream', track, allowFallback),
  findReplacementStream: (track: Track) =>
    ipcRenderer.invoke('music:replaceStream', track),
  getLyrics: (track: Track) => ipcRenderer.invoke('music:lyrics', track),
  searchLyricCandidates: (query: string) =>
    ipcRenderer.invoke('music:searchLyrics', query),
  fetchLyricsByTrack: (track: Track) =>
    ipcRenderer.invoke('music:fetchLyricsByTrack', track),

  getAccounts: () => ipcRenderer.invoke('auth:accounts'),
  refreshAccount: (source: SourceId) => ipcRenderer.invoke('auth:refresh', source),
  createQrLogin: (source: SourceId, mode?: QrLoginMode) =>
    ipcRenderer.invoke('auth:qrCreate', source, mode),
  pollQrLogin: (source: SourceId, qrId: string) =>
    ipcRenderer.invoke('auth:qrPoll', source, qrId),
  openOfficialLogin: (source: SourceId) => ipcRenderer.invoke('auth:officialLogin', source),
  logoutSource: (source: SourceId) => ipcRenderer.invoke('auth:logout', source),

  getRemotePlaylists: (source?: SourceId) =>
    ipcRenderer.invoke('playlist:remoteList', source),
  syncRemotePlaylists: (source?: SourceId) =>
    ipcRenderer.invoke('playlist:remoteSync', source),
  getPlaylistTracks: (playlist: Playlist) =>
    ipcRenderer.invoke('playlist:tracks', playlist),
  importPlaylistByUrl: (source: SourceId, urlOrId: string) =>
    ipcRenderer.invoke('playlist:import', source, urlOrId),

  getCustomPlaylists: () => ipcRenderer.invoke('playlist:customList'),
  createCustomPlaylist: (name: string, description?: string) =>
    ipcRenderer.invoke('playlist:customCreate', name, description),
  deleteCustomPlaylist: (uid: string) =>
    ipcRenderer.invoke('playlist:customDelete', uid),
  updateCustomPlaylist: (
    uid: string,
    patch: { name?: string; description?: string; coverUrl?: string }
  ) => ipcRenderer.invoke('playlist:customUpdate', uid, patch),
  addTrackToCustomPlaylist: (playlistUid: string, track: Track) =>
    ipcRenderer.invoke('playlist:customAddTrack', playlistUid, track),
  removeTrackFromCustomPlaylist: (playlistUid: string, trackUid: string) =>
    ipcRenderer.invoke('playlist:customRemoveTrack', playlistUid, trackUid),
  replaceTrackInCustomPlaylist: (
    playlistUid: string,
    oldTrackUid: string,
    newTrack: Track
  ) => ipcRenderer.invoke('playlist:customReplaceTrack', playlistUid, oldTrackUid, newTrack),
  reorderCustomPlaylistTracks: (uid: string, fromIndex: number, toIndex: number) =>
    ipcRenderer.invoke('playlist:customReorder', uid, fromIndex, toIndex),
  deduplicateCustomPlaylist: (uid: string) =>
    ipcRenderer.invoke('playlist:customDeduplicate', uid),
  batchReplaceCustomPlaylist: (uid: string) =>
    ipcRenderer.invoke('playlist:customBatchReplace', uid),
  importM3u8Playlist: (name: string, content: string) =>
    ipcRenderer.invoke('playlist:importM3u8', name, content),
  exportPlaylistM3u8: (playlistName: string, tracks: Track[]) =>
    ipcRenderer.invoke('playlist:exportM3u8', playlistName, tracks),

  getPlayHistory: () => ipcRenderer.invoke('history:list'),
  recordPlayHistory: (track: Track, listenedSec = 0) =>
    ipcRenderer.invoke('history:record', track, listenedSec),
  clearPlayHistory: () => ipcRenderer.invoke('history:clear'),
  getPlaybackSession: () => ipcRenderer.invoke('session:get'),
  savePlaybackSession: (session: PlaybackSessionState) =>
    ipcRenderer.invoke('session:save', session),

  addSearchHistory: (query: string) => ipcRenderer.invoke('searchHistory:add', query),
  clearSearchHistory: () => ipcRenderer.invoke('searchHistory:clear'),

  getAudioCacheStats: () => ipcRenderer.invoke('cache:stats'),
  clearAudioCache: () => ipcRenderer.invoke('cache:clear'),

  testNasServer: (server: NasServerConfig, password?: string) =>
    ipcRenderer.invoke('nas:test', server, password),
  saveNasServer: (server: NasServerConfig, password?: string) =>
    ipcRenderer.invoke('nas:save', server, password),
  deleteNasServer: (id: string) => ipcRenderer.invoke('nas:delete', id),
  getNasServerSecretFlags: () => ipcRenderer.invoke('nas:secretFlags'),
  listNasTracks: (serverId?: string) => ipcRenderer.invoke('nas:tracks', serverId),
  listNasPlaylists: () => ipcRenderer.invoke('nas:playlists'),

  pickLocalFolder: () => ipcRenderer.invoke('local:pickFolder'),
  scanLocalTracks: () => ipcRenderer.invoke('local:scan'),
  enrichLocalTracks: (tracks: Track[]) => ipcRenderer.invoke('local:enrich', tracks),
  onLocalTracksUpdated: (callback) => {
    const handler = () => callback();
    ipcRenderer.on('local:updated', handler);
    return () => ipcRenderer.removeListener('local:updated', handler);
  },

  saveCloudSyncSecret: (provider: 'webdav' | 'gist', secret: string) =>
    ipcRenderer.invoke('sync:saveSecret', provider, secret),
  getCloudSyncSecretFlags: () => ipcRenderer.invoke('sync:secretFlags'),
  testCloudSync: () => ipcRenderer.invoke('sync:test'),
  pushCloudSync: () => ipcRenderer.invoke('sync:push'),
  pullCloudSync: () => ipcRenderer.invoke('sync:pull'),

  exportBackup: () => ipcRenderer.invoke('backup:export'),
  importBackup: (jsonText: string) => ipcRenderer.invoke('backup:import', jsonText),
  fetchRemoteSkin: (url: string) => ipcRenderer.invoke('skins:fetchRemote', url),

  windowControl: (action) => ipcRenderer.invoke('window:control', action),
  onMediaShortcut: (callback) => {
    const handler = (
      _event: Electron.IpcRendererEvent,
      action: 'play-pause' | 'next' | 'prev'
    ) => callback(action);
    ipcRenderer.on('media:shortcut', handler);
    return () => ipcRenderer.removeListener('media:shortcut', handler);
  },
  updateShortcuts: (shortcuts: ShortcutConfig) =>
    ipcRenderer.invoke('shortcuts:update', shortcuts),
  resetDesktopLyricBounds: () => ipcRenderer.invoke('desktopLyric:resetBounds'),
  onBossKeyTrigger: (callback) => {
    const handler = (_event: Electron.IpcRendererEvent, hidden: boolean) => callback(hidden);
    ipcRenderer.on('bosskey:trigger', handler);
    return () => ipcRenderer.removeListener('bosskey:trigger', handler);
  },

  syncPlaybackState: (snapshot: PlaybackSnapshot) =>
    ipcRenderer.send('playback:sync', snapshot),
  getPlaybackState: () => ipcRenderer.invoke('playback:get'),
  onPlaybackState: (callback) => {
    const handler = (
      _event: Electron.IpcRendererEvent,
      snapshot: PlaybackSnapshot
    ) => callback(snapshot);
    ipcRenderer.on('playback:state', handler);
    return () => ipcRenderer.removeListener('playback:state', handler);
  },
  sendTrayCommand: (cmd: TrayCommand) => ipcRenderer.invoke('tray:command', cmd),
  onTrayCommand: (callback) => {
    const handler = (_event: Electron.IpcRendererEvent, cmd: TrayCommand) =>
      callback(cmd);
    ipcRenderer.on('tray:command', handler);
    return () => ipcRenderer.removeListener('tray:command', handler);
  },
  setDesktopLyricLocked: (locked: boolean) =>
    ipcRenderer.invoke('desktopLyric:setLocked', locked),

  getAppVersion: () => ipcRenderer.invoke('app:version'),
  checkForUpdates: () => ipcRenderer.invoke('update:check'),
  downloadUpdateAsset: (downloadUrl: string, assetName?: string, expectedSize?: number) =>
    ipcRenderer.invoke('update:download', downloadUrl, assetName, expectedSize),
  installDownloadedUpdate: (filePath: string) =>
    ipcRenderer.invoke('update:install', filePath),
  openReleasePage: (url?: string) => ipcRenderer.invoke('update:openRelease', url),
  onUpdateStatus: (callback) => {
    const handler = (_event: Electron.IpcRendererEvent, result: UpdateCheckResult) =>
      callback(result);
    ipcRenderer.on('update:status', handler);
    return () => ipcRenderer.removeListener('update:status', handler);
  },
  onUpdateProgress: (callback) => {
    const handler = (_event: Electron.IpcRendererEvent, progress: UpdateDownloadProgress) =>
      callback(progress);
    ipcRenderer.on('update:progress', handler);
    return () => ipcRenderer.removeListener('update:progress', handler);
  },

  getMobileServerStatus: () => ipcRenderer.invoke('mobileServer:status'),
  startMobileServer: (patch?: Partial<MobileServerConfig>) =>
    ipcRenderer.invoke('mobileServer:start', patch),
  stopMobileServer: () => ipcRenderer.invoke('mobileServer:stop'),
  rotateMobileServerToken: () => ipcRenderer.invoke('mobileServer:rotateToken'),
};

contextBridge.exposeInMainWorld('unitune', api);
