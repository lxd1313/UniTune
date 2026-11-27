import { contextBridge, ipcRenderer } from 'electron';
import type {
  AppConfig,
  PlaybackSnapshot,
  Playlist,
  QrLoginMode,
  SourceId,
  Track,
  TrayCommand,
  UniTuneApi,
  UpdateCheckResult,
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
  addTrackToCustomPlaylist: (playlistUid: string, track: Track) =>
    ipcRenderer.invoke('playlist:customAddTrack', playlistUid, track),
  removeTrackFromCustomPlaylist: (playlistUid: string, trackUid: string) =>
    ipcRenderer.invoke('playlist:customRemoveTrack', playlistUid, trackUid),
  replaceTrackInCustomPlaylist: (
    playlistUid: string,
    oldTrackUid: string,
    newTrack: Track
  ) => ipcRenderer.invoke('playlist:customReplaceTrack', playlistUid, oldTrackUid, newTrack),

  pickLocalFolder: () => ipcRenderer.invoke('local:pickFolder'),
  scanLocalTracks: () => ipcRenderer.invoke('local:scan'),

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
  downloadUpdateAsset: (downloadUrl: string, assetName?: string) =>
    ipcRenderer.invoke('update:download', downloadUrl, assetName),
  openReleasePage: (url?: string) => ipcRenderer.invoke('update:openRelease', url),
  onUpdateStatus: (callback) => {
    const handler = (_event: Electron.IpcRendererEvent, result: UpdateCheckResult) =>
      callback(result);
    ipcRenderer.on('update:status', handler);
    return () => ipcRenderer.removeListener('update:status', handler);
  },
};

contextBridge.exposeInMainWorld('unitune', api);
