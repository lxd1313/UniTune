import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  app,
  BrowserWindow,
  dialog,
  globalShortcut,
  ipcMain,
  nativeImage,
  Notification,
  safeStorage,
  screen,
  shell,
  Tray,
} from 'electron';
import { exportTracksToM3u8, parseM3u8ToTracks } from '../shared/m3u8';
import type {
  AppConfig,
  DesktopLyricConfig,
  MobileServerConfig,
  NasServerConfig,
  PlaybackSessionState,
  PlaybackSnapshot,
  Playlist,
  QrLoginMode,
  ShortcutConfig,
  ShortcutRegistrationStatus,
  SourceId,
  Track,
  TrayCommand,
  UpdateCheckResult,
} from '../shared/types';
import {
  clearOfficialLoginSession,
  openOfficialLoginWindow,
} from './auth/loginWindow';
import { AudioProxyServer } from './proxy/audioProxy';
import { MobileBridgeServer } from './server/mobileServer';
import { assertSafePublicUrl } from './sources/base';
import { SourceRegistry } from './sources/registry';
import { AppStore, DEFAULT_CONFIG } from './storage/appStore';
import { SecretStore } from './storage/secretStore';
import { CloudSyncService } from './sync/cloudSync';
import {
  checkGithubUpdates,
  isAllowedReleaseUrl,
  RELEASES_URL,
} from './updater/updateChecker';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const isSmokeTest = process.argv.includes('--smoke-test');
const TRAY_MENU_WIDTH = 256;
const TRAY_MENU_HEIGHT = 518;

let mainWindow: BrowserWindow | null = null;
let trayMenuWindow: BrowserWindow | null = null;
let desktopLyricWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let isQuitting = false;
let desktopLyricLocked = false;
let bossHidden = false;
let lastDownloadedUpdatePath: string | null = null;
let normalBounds: Electron.Rectangle = { x: 120, y: 80, width: 1280, height: 800 };

let latestSnapshot: PlaybackSnapshot = {
  title: '合声 UniTune',
  artist: '等待播放音乐',
  isPlaying: false,
  isFavorite: false,
  playMode: 'sequence',
  volume: 0.78,
  lyricText: '合声 UniTune · 桌面歌词',
  desktopLyricVisible: false,
  desktopLyricLocked: false,
  hasUpdate: false,
  theme: 'shelf-dark',
};

function resolveAssetPath(filename: string): string {
  const candidates = [
    path.join(process.resourcesPath || '', 'assets', filename),
    path.resolve(__dirname, '..', 'assets', filename),
    path.resolve(process.cwd(), 'assets', filename),
  ];
  for (const p of candidates) {
    if (p && fs.existsSync(p)) return p;
  }
  return candidates[1];
}

function loadRendererRoute(win: BrowserWindow, hash?: string): void {
  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    const url = hash ? `${devUrl.replace(/#.*$/, '')}#${hash}` : devUrl;
    void win.loadURL(url);
    return;
  }
  const htmlPath = path.resolve(__dirname, '..', 'dist', 'index.html');
  void win.loadFile(htmlPath, hash ? { hash } : undefined);
}

function sendMediaAction(action: 'play-pause' | 'next' | 'prev'): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('media:shortcut', action);
  }
}

function attachWindowSecurityGuards(win: BrowserWindow): void {
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event, navUrl) => {
    const devUrl = process.env.VITE_DEV_SERVER_URL;
    const isAllowedDev = devUrl && navUrl.startsWith(devUrl.replace(/#.*$/, ''));
    const isAllowedFile = navUrl.startsWith('file://');
    if (!isAllowedDev && !isAllowedFile) {
      event.preventDefault();
    }
  });
}

function showMainWindow(): void {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  bossHidden = false;
  if (!mainWindow.isVisible()) mainWindow.show();
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.focus();
}

function isBoundsInAnyDisplay(bounds: { x: number; y: number; width: number; height: number }): boolean {
  const displays = screen.getAllDisplays();
  const cx = bounds.x + bounds.width / 2;
  const cy = bounds.y + bounds.height / 2;
  return displays.some((d) => {
    const area = d.workArea;
    return (
      cx >= area.x &&
      cx <= area.x + area.width &&
      cy >= area.y &&
      cy <= area.y + area.height
    );
  });
}

async function bootstrapApp(): Promise<void> {
  const userDataDir = app.getPath('userData');
  const appStore = new AppStore(userDataDir);
  const secretStore = new SecretStore(userDataDir, {
    isAvailable: () => safeStorage.isEncryptionAvailable(),
    encryptString: (s) => safeStorage.encryptString(s),
    decryptString: (b) => safeStorage.decryptString(b),
  });

  const audioProxy = new AudioProxyServer({
    cacheDir: path.join(userDataDir, 'audio-cache'),
    getCacheConfig: () => appStore.getConfig().cache ?? { enabled: true, maxSizeMb: 512 },
  });
  const proxyPort = await audioProxy.start();

  const registry = new SourceRegistry({
    audioProxy,
    secretStore,
    appStore,
  });
  const cloudSync = new CloudSyncService();
  const mobileServer = new MobileBridgeServer({
    appStore,
    secretStore,
    audioProxy,
    registry,
    cloudSync,
    distDir: path.resolve(__dirname, '..', 'dist'),
    appVersion: app.getVersion(),
  });

  const broadcastSnapshot = () => {
    const snapshot: PlaybackSnapshot = {
      ...latestSnapshot,
      desktopLyricVisible: Boolean(
        desktopLyricWindow && !desktopLyricWindow.isDestroyed() && desktopLyricWindow.isVisible()
      ),
      desktopLyricLocked,
      desktopLyricConfig: appStore.getConfig().desktopLyric,
    };
    latestSnapshot = snapshot;

    for (const win of [trayMenuWindow, desktopLyricWindow]) {
      if (win && !win.isDestroyed()) {
        win.webContents.send('playback:state', snapshot);
      }
    }
  };

  const createMainWindow = (): BrowserWindow => {
    const iconPath = resolveAssetPath('icon.png');
    const preloadPath = path.resolve(__dirname, 'preload.cjs');

    const win = new BrowserWindow({
      width: 1280,
      height: 800,
      minWidth: 960,
      minHeight: 640,
      frame: false,
      titleBarStyle: 'hidden',
      backgroundColor: '#0c111a',
      icon: fs.existsSync(iconPath) ? iconPath : undefined,
      webPreferences: {
        preload: preloadPath,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });

    attachWindowSecurityGuards(win);

    win.on('close', (event) => {
      const closeAction = appStore.getConfig().closeAction ?? 'tray';
      if (!isQuitting && !isSmokeTest && tray && closeAction === 'tray') {
        event.preventDefault();
        win.hide();
      } else if (!isQuitting && !isSmokeTest && closeAction === 'quit') {
        event.preventDefault();
        quitAppCleanly();
      }
    });

    loadRendererRoute(win);
    return win;
  };

  const createTrayMenuWindow = (): BrowserWindow => {
    const preloadPath = path.resolve(__dirname, 'preload.cjs');
    const win = new BrowserWindow({
      width: TRAY_MENU_WIDTH,
      height: TRAY_MENU_HEIGHT,
      frame: false,
      transparent: true,
      resizable: false,
      movable: false,
      minimizable: false,
      maximizable: false,
      skipTaskbar: true,
      alwaysOnTop: true,
      show: false,
      hasShadow: false,
      backgroundColor: '#00000000',
      webPreferences: {
        preload: preloadPath,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });

    attachWindowSecurityGuards(win);
    win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    win.on('blur', () => {
      if (!win.isDestroyed() && win.isVisible()) {
        win.hide();
      }
    });
    win.on('close', (e) => {
      if (!isQuitting) {
        e.preventDefault();
        win.hide();
      }
    });

    loadRendererRoute(win, 'tray-menu');
    return win;
  };

  const ensureDesktopLyricWindow = (): BrowserWindow => {
    if (desktopLyricWindow && !desktopLyricWindow.isDestroyed()) {
      return desktopLyricWindow;
    }

    const preloadPath = path.resolve(__dirname, 'preload.cjs');
    const display = screen.getPrimaryDisplay();
    const work = display.workArea;
    const defaultWidth = 760;
    const defaultHeight = 112;
    const savedBounds = appStore.getConfig().desktopLyric?.bounds;
    const initialBounds =
      savedBounds && isBoundsInAnyDisplay(savedBounds)
        ? savedBounds
        : {
            x: Math.round(work.x + (work.width - defaultWidth) / 2),
            y: Math.round(work.y + work.height - defaultHeight - 24),
            width: defaultWidth,
            height: defaultHeight,
          };

    const win = new BrowserWindow({
      ...initialBounds,
      frame: false,
      transparent: true,
      resizable: false,
      minimizable: false,
      maximizable: false,
      skipTaskbar: true,
      alwaysOnTop: true,
      show: false,
      hasShadow: false,
      backgroundColor: '#00000000',
      webPreferences: {
        preload: preloadPath,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });

    attachWindowSecurityGuards(win);
    win.setAlwaysOnTop(true, 'screen-saver');
    win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });

    let moveSaveTimer: ReturnType<typeof setTimeout> | null = null;
    win.on('moved', () => {
      if (win.isDestroyed()) return;
      if (moveSaveTimer) clearTimeout(moveSaveTimer);
      moveSaveTimer = setTimeout(() => {
        if (win.isDestroyed()) return;
        const b = win.getBounds();
        const curLyric = appStore.getConfig().desktopLyric ?? DEFAULT_CONFIG.desktopLyric!;
        appStore.updateConfig({
          desktopLyric: {
            ...curLyric,
            bounds: { x: b.x, y: b.y, width: b.width, height: b.height },
          },
        });
      }, 400);
    });

    win.on('close', (e) => {
      if (!isQuitting) {
        e.preventDefault();
        win.hide();
        broadcastSnapshot();
      }
    });
    win.webContents.once('did-finish-load', () => {
      broadcastSnapshot();
    });

    loadRendererRoute(win, 'desktop-lyric');
    desktopLyricWindow = win;
    return win;
  };

  const toggleDesktopLyricWindow = () => {
    const win = ensureDesktopLyricWindow();
    if (win.isVisible()) {
      win.hide();
    } else {
      win.showInactive();
    }
    broadcastSnapshot();
  };

  const toggleBossKey = () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    bossHidden = !bossHidden;
    if (bossHidden) {
      if (mainWindow.isVisible()) mainWindow.hide();
      if (desktopLyricWindow && !desktopLyricWindow.isDestroyed() && desktopLyricWindow.isVisible()) {
        desktopLyricWindow.hide();
      }
      if (trayMenuWindow && !trayMenuWindow.isDestroyed() && trayMenuWindow.isVisible()) {
        trayMenuWindow.hide();
      }
    } else {
      showMainWindow();
    }
    if (!mainWindow.isDestroyed()) {
      mainWindow.webContents.send('bosskey:trigger', bossHidden);
    }
    broadcastSnapshot();
  };

  const applyGlobalShortcuts = (shortcuts: ShortcutConfig): ShortcutRegistrationStatus => {
    globalShortcut.unregisterAll();
    const mediaKeys: Array<[string, 'play-pause' | 'next' | 'prev']> = [
      ['MediaPlayPause', 'play-pause'],
      ['MediaNextTrack', 'next'],
      ['MediaPreviousTrack', 'prev'],
    ];
    for (const [acc, action] of mediaKeys) {
      try {
        globalShortcut.register(acc, () => sendMediaAction(action));
      } catch {
        // 忽略系统媒体键占用
      }
    }

    const status: ShortcutRegistrationStatus = {
      playPause: false,
      next: false,
      prev: false,
      bossKey: false,
      toggleDesktopLyric: false,
    };

    const registerOne = (acc: string, cb: () => void): boolean => {
      const clean = acc.trim();
      if (!clean) return false;
      try {
        return globalShortcut.register(clean, cb);
      } catch {
        return false;
      }
    };

    status.playPause = registerOne(shortcuts.playPause, () => sendMediaAction('play-pause'));
    status.next = registerOne(shortcuts.next, () => sendMediaAction('next'));
    status.prev = registerOne(shortcuts.prev, () => sendMediaAction('prev'));
    status.bossKey = registerOne(shortcuts.bossKey, () => toggleBossKey());
    status.toggleDesktopLyric = registerOne(shortcuts.toggleDesktopLyric, () =>
      toggleDesktopLyricWindow()
    );
    return status;
  };

  const applyAutoLaunch = (enabled: boolean) => {
    if (isSmokeTest) return;
    try {
      app.setLoginItemSettings({ openAtLogin: enabled });
    } catch {
      // 忽略部分环境下的开机自启权限异常
    }
  };

  const refreshLocalWatcher = () => {
    if (isSmokeTest) return;
    registry.getLocalAdapter().startWatching(() => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('local:updated');
      }
    });
  };

  const showTrayMenuAtCursor = () => {
    if (!trayMenuWindow || trayMenuWindow.isDestroyed()) {
      trayMenuWindow = createTrayMenuWindow();
    }
    const cursor = screen.getCursorScreenPoint();
    const display = screen.getDisplayNearestPoint(cursor);
    const work = display.workArea;

    const x = Math.max(
      work.x + 8,
      Math.min(cursor.x - Math.round(TRAY_MENU_WIDTH / 2), work.x + work.width - TRAY_MENU_WIDTH - 8)
    );
    const y = Math.max(
      work.y + 8,
      Math.min(cursor.y - TRAY_MENU_HEIGHT - 10, work.y + work.height - TRAY_MENU_HEIGHT - 8)
    );

    trayMenuWindow.setBounds(
      { x, y, width: TRAY_MENU_WIDTH, height: TRAY_MENU_HEIGHT },
      false
    );
    broadcastSnapshot();
    trayMenuWindow.show();
    trayMenuWindow.focus();
  };

  const createSystemTray = () => {
    const iconFile = resolveAssetPath('icon.png');
    const img = fs.existsSync(iconFile)
      ? nativeImage.createFromPath(iconFile).resize({ width: 16, height: 16 })
      : nativeImage.createEmpty();

    tray = new Tray(img);
    tray.setToolTip('合声 UniTune — 右键打开快捷控制面板');
    trayMenuWindow = createTrayMenuWindow();

    tray.on('right-click', () => showTrayMenuAtCursor());
    tray.on('click', () => showMainWindow());
    tray.on('double-click', () => showMainWindow());
  };

  const quitAppCleanly = () => {
    if (isQuitting) return;
    isQuitting = true;
    globalShortcut.unregisterAll();
    registry.getLocalAdapter().stopWatching();
    try {
      tray?.destroy();
      tray = null;
    } catch {
      // 忽略托盘已销毁异常
    }
    for (const win of BrowserWindow.getAllWindows()) {
      if (!win.isDestroyed()) {
        win.destroy();
      }
    }
    const forceTimer = setTimeout(() => app.exit(0), 800);
    forceTimer.unref();
    void Promise.allSettled([mobileServer.stop(), audioProxy.stop()]).finally(() => {
      clearTimeout(forceTimer);
      app.exit(0);
    });
  };

  // 基础音源与配置 IPC
  ipcMain.handle('sources:list', () => registry.getDescriptors());
  ipcMain.handle('config:get', () => appStore.getConfig());
  ipcMain.handle('config:update', (_e, patch: Partial<AppConfig>) => {
    const next = appStore.updateConfig(patch);
    if (patch.desktopLyric) {
      broadcastSnapshot();
    }
    if (typeof patch.autoLaunch === 'boolean') {
      applyAutoLaunch(patch.autoLaunch);
    }
    if (patch.localFolders) {
      refreshLocalWatcher();
    }
    return next;
  });

  ipcMain.handle('music:search', (_e, query: string, sources?: SourceId[]) =>
    registry.search(query, sources)
  );
  ipcMain.handle('music:discover', () => registry.getDiscover());
  ipcMain.handle('music:stream', (_e, track: Track, allowFallback = true) =>
    registry.getPlayableStream(track, allowFallback)
  );
  ipcMain.handle('music:replaceStream', (_e, track: Track) =>
    registry.findReplacementStream(track)
  );
  ipcMain.handle('music:lyrics', (_e, track: Track) => registry.getLyrics(track));
  ipcMain.handle('music:searchLyrics', (_e, query: string) =>
    registry.searchLyricCandidates(query)
  );
  ipcMain.handle('music:fetchLyricsByTrack', (_e, track: Track) =>
    registry.fetchLyricsByTrack(track)
  );

  // 账号与登录 IPC
  ipcMain.handle('auth:accounts', () => registry.getAllAccounts());
  ipcMain.handle('auth:refresh', (_e, source: SourceId) =>
    registry.getAdapter(source).getAccountInfo()
  );
  ipcMain.handle('auth:qrCreate', (_e, source: SourceId, mode?: QrLoginMode) =>
    registry.createQrLogin(source, mode)
  );
  ipcMain.handle('auth:qrPoll', (_e, source: SourceId, qrId: string) =>
    registry.pollQrLogin(source, qrId)
  );
  ipcMain.handle('auth:officialLogin', async (_e, source: SourceId) => {
    const adapter = registry.getAdapter(source);
    const cfg = adapter.getOfficialLoginConfig?.();
    if (!cfg || !adapter.saveCookieLogin) {
      return await adapter.getAccountInfo();
    }
    const cookieStr = await openOfficialLoginWindow({
      source,
      ...cfg,
      parent: mainWindow,
    });
    if (!cookieStr) {
      return await adapter.getAccountInfo();
    }
    return await adapter.saveCookieLogin(cookieStr);
  });
  ipcMain.handle('auth:logout', async (_e, source: SourceId) => {
    await clearOfficialLoginSession(source);
    return await registry.getAdapter(source).logout();
  });

  // 歌单 IPC
  ipcMain.handle('playlist:remoteList', (_e, source?: SourceId) =>
    appStore.getRemotePlaylistsCache(source)
  );
  ipcMain.handle('playlist:remoteSync', (_e, source?: SourceId) =>
    registry.syncRemotePlaylists(source)
  );
  ipcMain.handle('playlist:tracks', (_e, playlist: Playlist) =>
    registry.getPlaylistTracks(playlist)
  );
  ipcMain.handle('playlist:import', async (_e, source: SourceId, urlOrId: string) => {
    const adapter = registry.getAdapter(source);
    if (!adapter.importPlaylistByUrl) {
      throw new Error(`${adapter.descriptor.name} 暂不支持按链接导入歌单`);
    }
    return await adapter.importPlaylistByUrl(urlOrId);
  });

  ipcMain.handle('playlist:customList', () => appStore.getCustomPlaylists());
  ipcMain.handle('playlist:customCreate', (_e, name: string, description?: string) =>
    appStore.createCustomPlaylist(name, description)
  );
  ipcMain.handle('playlist:customDelete', (_e, uid: string) =>
    appStore.deleteCustomPlaylist(uid)
  );
  ipcMain.handle(
    'playlist:customUpdate',
    (_e, uid: string, patch: { name?: string; description?: string; coverUrl?: string }) =>
      appStore.updateCustomPlaylist(uid, patch)
  );
  ipcMain.handle('playlist:customAddTrack', (_e, playlistUid: string, track: Track) =>
    appStore.addTrackToCustomPlaylist(playlistUid, track)
  );
  ipcMain.handle(
    'playlist:customRemoveTrack',
    (_e, playlistUid: string, trackUid: string) =>
      appStore.removeTrackFromCustomPlaylist(playlistUid, trackUid)
  );
  ipcMain.handle(
    'playlist:customReplaceTrack',
    (_e, playlistUid: string, oldTrackUid: string, newTrack: Track) =>
      appStore.replaceTrackInCustomPlaylist(playlistUid, oldTrackUid, newTrack)
  );
  ipcMain.handle(
    'playlist:customReorder',
    (_e, uid: string, fromIndex: number, toIndex: number) =>
      appStore.reorderCustomPlaylistTracks(uid, fromIndex, toIndex)
  );
  ipcMain.handle('playlist:customDeduplicate', (_e, uid: string) =>
    appStore.deduplicateCustomPlaylist(uid)
  );
  ipcMain.handle('playlist:customBatchReplace', (_e, uid: string) =>
    registry.batchReplaceCustomPlaylist(uid)
  );
  ipcMain.handle('playlist:importM3u8', (_e, name: string, content: string) => {
    const tracks = parseM3u8ToTracks(content);
    const created = appStore.createCustomPlaylist(name, `从 M3U8 导入（${tracks.length} 首）`);
    let latest = created;
    for (const t of tracks.slice().reverse()) {
      latest = appStore.addTrackToCustomPlaylist(created.uid, t);
    }
    return latest;
  });
  ipcMain.handle('playlist:exportM3u8', (_e, playlistName: string, tracks: Track[]) =>
    exportTracksToM3u8(playlistName, tracks)
  );

  // 历史记录、断点续播与搜索历史
  ipcMain.handle('history:list', () => appStore.getPlayHistory());
  ipcMain.handle('history:record', (_e, track: Track, listenedSec = 0) =>
    appStore.recordPlayHistory(track, listenedSec)
  );
  ipcMain.handle('history:clear', () => appStore.clearPlayHistory());
  ipcMain.handle('session:get', () => appStore.getPlaybackSession());
  ipcMain.handle('session:save', (_e, session: PlaybackSessionState) =>
    appStore.savePlaybackSession(session)
  );
  ipcMain.handle('searchHistory:add', (_e, query: string) =>
    appStore.addSearchHistory(query)
  );
  ipcMain.handle('searchHistory:clear', () => appStore.clearSearchHistory());

  // 音频缓存管理
  ipcMain.handle('cache:stats', () => audioProxy.getCacheStats());
  ipcMain.handle('cache:clear', () => audioProxy.clearCache());

  // 手机版伴侣 HTTP 服务 IPC
  ipcMain.handle('mobileServer:status', () => mobileServer.getStatus());
  ipcMain.handle('mobileServer:start', async (_e, patch?: Partial<MobileServerConfig>) => {
    const cur = appStore.getConfig().mobileServer ?? DEFAULT_CONFIG.mobileServer!;
    const next = { ...cur, ...patch, enabled: true };
    const needRestart =
      patch !== undefined &&
      (patch.port !== undefined || patch.allowLan !== undefined);
    appStore.updateConfig({ mobileServer: next });
    if (needRestart) {
      await mobileServer.stop();
    }
    return await mobileServer.start();
  });
  ipcMain.handle('mobileServer:stop', async () => {
    const cur = appStore.getConfig().mobileServer ?? DEFAULT_CONFIG.mobileServer!;
    appStore.updateConfig({ mobileServer: { ...cur, enabled: false } });
    return await mobileServer.stop();
  });
  ipcMain.handle('mobileServer:rotateToken', () => mobileServer.rotateToken());

  // NAS 私有曲库 IPC
  ipcMain.handle(
    'nas:test',
    (_e, server: NasServerConfig, password?: string) =>
      registry.getNasAdapter().testServer(server, password)
  );
  ipcMain.handle('nas:save', (_e, server: NasServerConfig, password?: string) => {
    const current = appStore.getConfig().nasServers ?? [];
    const idx = current.findIndex((s) => s.id === server.id);
    const next = idx >= 0 ? current.map((s) => (s.id === server.id ? server : s)) : [...current, server];
    appStore.updateConfig({ nasServers: next });
    if (typeof password === 'string' && password.length > 0) {
      secretStore.setSecret(`nas:${server.id}`, password);
    }
    return next;
  });
  ipcMain.handle('nas:delete', (_e, id: string) => {
    const current = appStore.getConfig().nasServers ?? [];
    const next = current.filter((s) => s.id !== id);
    appStore.updateConfig({ nasServers: next });
    secretStore.deleteSecret(`nas:${id}`);
    return next;
  });
  ipcMain.handle('nas:secretFlags', () => {
    const servers = appStore.getConfig().nasServers ?? [];
    const flags: Record<string, boolean> = {};
    for (const s of servers) {
      flags[s.id] = secretStore.hasSecret(`nas:${s.id}`);
    }
    return flags;
  });
  ipcMain.handle('nas:tracks', (_e, serverId?: string) =>
    registry.getNasAdapter().listTracks(serverId)
  );
  ipcMain.handle('nas:playlists', () => registry.getNasAdapter().listPlaylists());

  // 本地音乐 IPC
  ipcMain.handle('local:pickFolder', async () => {
    const result = await dialog.showOpenDialog(mainWindow!, {
      title: '选择本地音乐文件夹',
      properties: ['openDirectory'],
    });
    if (result.canceled || result.filePaths.length === 0) {
      return appStore.getConfig().localFolders;
    }
    const current = appStore.getConfig().localFolders;
    const merged = [...new Set([...current, ...result.filePaths])];
    appStore.updateConfig({ localFolders: merged });
    refreshLocalWatcher();
    return merged;
  });
  ipcMain.handle('local:scan', () => registry.scanLocalTracks());
  ipcMain.handle('local:enrich', (_e, tracks: Track[]) =>
    registry.enrichLocalTracks(tracks)
  );

  // 云同步 IPC
  ipcMain.handle('sync:saveSecret', (_e, provider: 'webdav' | 'gist', secret: string) => {
    secretStore.setSecret(`sync:${provider}`, secret);
    return true;
  });
  ipcMain.handle('sync:secretFlags', () => ({
    webdav: secretStore.hasSecret('sync:webdav'),
    gist: secretStore.hasSecret('sync:gist'),
  }));
  ipcMain.handle('sync:test', async () => {
    const cfg = appStore.getConfig().cloudSync ?? DEFAULT_CONFIG.cloudSync!;
    const secret =
      cfg.provider === 'webdav' || cfg.provider === 'gist'
        ? secretStore.getSecret(`sync:${cfg.provider}`) ?? ''
        : '';
    return await cloudSync.testConnection(cfg, secret);
  });
  ipcMain.handle('sync:push', async () => {
    const cfg = appStore.getConfig().cloudSync ?? DEFAULT_CONFIG.cloudSync!;
    const secret =
      cfg.provider === 'webdav' || cfg.provider === 'gist'
        ? secretStore.getSecret(`sync:${cfg.provider}`) ?? ''
        : '';
    const res = await cloudSync.pushBackup(cfg, secret, appStore.exportBackup());
    if (res.ok) {
      appStore.updateConfig({
        cloudSync: {
          ...cfg,
          gistId: res.gistId ?? cfg.gistId,
          lastSyncedAt: res.syncedAt,
          lastSyncStatus: res.message,
        },
      });
    }
    return res;
  });
  ipcMain.handle('sync:pull', async () => {
    const cfg = appStore.getConfig().cloudSync ?? DEFAULT_CONFIG.cloudSync!;
    const secret =
      cfg.provider === 'webdav' || cfg.provider === 'gist'
        ? secretStore.getSecret(`sync:${cfg.provider}`) ?? ''
        : '';
    const res = await cloudSync.pullBackup(cfg, secret);
    if (res.ok && res.jsonText) {
      const ok = appStore.importBackup(res.jsonText);
      if (!ok) {
        return { ok: false, message: '远端备份 JSON 格式无效' };
      }
      const nextCfg = appStore.getConfig().cloudSync ?? cfg;
      appStore.updateConfig({
        cloudSync: {
          ...nextCfg,
          lastSyncedAt: res.syncedAt,
          lastSyncStatus: res.message,
        },
      });
      broadcastSnapshot();
    }
    return { ok: res.ok, message: res.message, syncedAt: res.syncedAt };
  });

  // 备份与皮肤
  ipcMain.handle('backup:export', () => appStore.exportBackup());
  ipcMain.handle('backup:import', (_e, jsonText: string) =>
    appStore.importBackup(jsonText)
  );
  ipcMain.handle('skins:fetchRemote', async (_e, rawUrl: string) => {
    const parsed = assertSafePublicUrl(rawUrl);
    const res = await fetch(parsed.toString(), {
      signal: AbortSignal.timeout(8000),
      headers: { Accept: 'application/json, text/plain, */*' },
    });
    if (!res.ok) {
      throw new Error(`拉取皮肤失败 (HTTP ${res.status})`);
    }
    const text = await res.text();
    if (Buffer.byteLength(text, 'utf8') > 131_072) {
      throw new Error('远程皮肤配置文件超过 128KB 安全限制');
    }
    return text;
  });

  // 窗口、快捷键与桌面歌词
  ipcMain.handle(
    'window:control',
    (_e, action: 'minimize' | 'maximize' | 'close' | 'mini' | 'restore') => {
      if (!mainWindow || mainWindow.isDestroyed()) return;
      if (action === 'minimize') mainWindow.minimize();
      else if (action === 'maximize') {
        if (mainWindow.isMaximized()) mainWindow.unmaximize();
        else mainWindow.maximize();
      } else if (action === 'close') {
        mainWindow.close();
      } else if (action === 'mini') {
        normalBounds = mainWindow.getBounds();
        mainWindow.setMinimumSize(340, 124);
        mainWindow.setAlwaysOnTop(true);
        mainWindow.setSize(372, 136);
      } else if (action === 'restore') {
        mainWindow.setAlwaysOnTop(false);
        mainWindow.setMinimumSize(960, 640);
        mainWindow.setBounds(normalBounds);
      }
    }
  );

  ipcMain.handle('shortcuts:update', (_e, shortcuts: ShortcutConfig) => {
    appStore.updateConfig({ shortcuts });
    return applyGlobalShortcuts(shortcuts);
  });

  ipcMain.handle('desktopLyric:resetBounds', (): DesktopLyricConfig => {
    const display = screen.getPrimaryDisplay();
    const work = display.workArea;
    const width = 760;
    const height = 112;
    const bounds = {
      x: Math.round(work.x + (work.width - width) / 2),
      y: Math.round(work.y + work.height - height - 24),
      width,
      height,
    };
    const cur = appStore.getConfig().desktopLyric ?? DEFAULT_CONFIG.desktopLyric!;
    const next: DesktopLyricConfig = { ...cur, bounds };
    appStore.updateConfig({ desktopLyric: next });
    if (desktopLyricWindow && !desktopLyricWindow.isDestroyed()) {
      desktopLyricWindow.setBounds(bounds);
    }
    broadcastSnapshot();
    return next;
  });

  ipcMain.on('playback:sync', (_e, snapshot: PlaybackSnapshot) => {
    latestSnapshot = {
      ...snapshot,
      desktopLyricVisible: Boolean(
        desktopLyricWindow && !desktopLyricWindow.isDestroyed() && desktopLyricWindow.isVisible()
      ),
    };
    broadcastSnapshot();
  });

  ipcMain.handle('playback:get', () => ({
    ...latestSnapshot,
    desktopLyricVisible: Boolean(
      desktopLyricWindow && !desktopLyricWindow.isDestroyed() && desktopLyricWindow.isVisible()
    ),
    desktopLyricConfig: appStore.getConfig().desktopLyric,
  }));

  // 自动更新与安装
  ipcMain.handle('app:version', () => app.getVersion());

  const runUpdateCheck = async (pushSystemNotice: boolean): Promise<UpdateCheckResult> => {
    const result = await checkGithubUpdates(app.getVersion());
    if (result.status === 'update-available') {
      latestSnapshot = {
        ...latestSnapshot,
        hasUpdate: true,
        latestVersion: result.latestVersion,
      };
      broadcastSnapshot();
      if (pushSystemNotice && Notification.isSupported()) {
        const notice = new Notification({
          title: `合声 UniTune 发现新版本 v${result.latestVersion}`,
          body: '点击查看更新内容并下载最新版',
        });
        notice.on('click', () => {
          showMainWindow();
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('update:status', result);
          }
        });
        notice.show();
      }
    }
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('update:status', result);
    }
    return result;
  };

  ipcMain.handle('update:check', () => runUpdateCheck(false));

  ipcMain.handle('update:openRelease', async (_e, targetUrl?: string) => {
    const url = targetUrl && isAllowedReleaseUrl(targetUrl) ? targetUrl : RELEASES_URL;
    await shell.openExternal(url);
  });

  ipcMain.handle(
    'update:download',
    async (_e, downloadUrl: string, assetName?: string, expectedSize?: number) => {
      if (!isAllowedReleaseUrl(downloadUrl)) {
        return { ok: false, error: '下载链接不在官方 GitHub Release 白名单内' };
      }
      const rawName = (assetName || 'UniTune-Update.exe').replace(/[\\/:*?"<>|]/g, '_');
      const safeName = path.basename(rawName) || 'UniTune-Update.exe';

      const sendProgress = (
        percent: number,
        transferredBytes: number,
        totalBytes: number,
        status: 'downloading' | 'done' | 'error',
        bytesPerSecond = 0
      ) => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('update:progress', {
            percent,
            transferredBytes,
            totalBytes,
            bytesPerSecond,
            assetName: safeName,
            status,
          });
        }
      };

      const savePath = path.join(app.getPath('downloads'), safeName);
      const partPath = `${savePath}.part`;
      const controller = new AbortController();
      let idleTimer: NodeJS.Timeout | null = null;
      const resetIdleTimer = () => {
        if (idleTimer) clearTimeout(idleTimer);
        idleTimer = setTimeout(() => controller.abort(new Error('下载超时（长时间无数据响应）')), 35_000);
      };

      try {
        const initialTotal = expectedSize && expectedSize > 0 ? expectedSize : 0;
        sendProgress(0, 0, initialTotal, 'downloading', 0);
        resetIdleTimer();

        const res = await fetch(downloadUrl, {
          headers: { 'User-Agent': 'UniTune-Updater/1.0' },
          redirect: 'follow',
          signal: controller.signal,
        });
        if (!res.ok || !res.body) {
          sendProgress(0, 0, initialTotal, 'error', 0);
          return { ok: false, error: `下载失败 (HTTP ${res.status})` };
        }

        const headerLen = Number.parseInt(res.headers.get('content-length') || '0', 10) || 0;
        const totalBytes = headerLen > 0 ? headerLen : initialTotal;
        let transferredBytes = 0;
        let lastReportAt = Date.now();
        let lastReportBytes = 0;
        let lastPercent = 0;
        let smoothedSpeed = 0;

        sendProgress(0, 0, totalBytes, 'downloading', 0);

        const ws = fs.createWriteStream(partPath);
        const reader = res.body.getReader();
        while (true) {
          resetIdleTimer();
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            ws.write(value);
            transferredBytes += value.byteLength;
            const now = Date.now();
            const elapsedMs = now - lastReportAt;
            const percent =
              totalBytes > 0 ? Math.min(99, Math.round((transferredBytes / totalBytes) * 100)) : 0;
            if (elapsedMs >= 120 || percent !== lastPercent) {
              const instantSpeed =
                elapsedMs > 0 ? ((transferredBytes - lastReportBytes) * 1000) / elapsedMs : smoothedSpeed;
              smoothedSpeed =
                smoothedSpeed > 0 ? Math.round(smoothedSpeed * 0.6 + instantSpeed * 0.4) : Math.round(instantSpeed);
              sendProgress(percent, transferredBytes, totalBytes, 'downloading', smoothedSpeed);
              lastReportAt = now;
              lastReportBytes = transferredBytes;
              lastPercent = percent;
            }
          }
        }
        if (idleTimer) clearTimeout(idleTimer);
        await new Promise<void>((resolve, reject) => {
          ws.on('finish', resolve);
          ws.on('error', reject);
          ws.end();
        });

        fs.renameSync(partPath, savePath);
        lastDownloadedUpdatePath = savePath;
        sendProgress(100, transferredBytes, totalBytes || transferredBytes, 'done', 0);
        shell.showItemInFolder(savePath);
        return { ok: true, savedPath: savePath };
      } catch (err) {
        if (idleTimer) clearTimeout(idleTimer);
        try {
          if (fs.existsSync(partPath)) fs.unlinkSync(partPath);
        } catch {
          // 忽略清理临时文件失败
        }
        sendProgress(0, 0, 0, 'error', 0);
        return {
          ok: false,
          error: err instanceof Error ? err.message : '下载更新文件失败',
        };
      }
    }
  );

  ipcMain.handle('update:install', async (_e, filePath: string) => {
    if (!lastDownloadedUpdatePath || path.resolve(filePath) !== path.resolve(lastDownloadedUpdatePath)) {
      return { ok: false, error: '仅允许安装本次下载的官方更新包' };
    }
    if (!fs.existsSync(filePath)) {
      return { ok: false, error: '安装文件不存在' };
    }
    if (/\.zip$/i.test(filePath)) {
      shell.showItemInFolder(filePath);
      return { ok: true };
    }
    const openErr = await shell.openPath(filePath);
    if (openErr) {
      return { ok: false, error: openErr };
    }
    setTimeout(() => quitAppCleanly(), 600);
    return { ok: true };
  });

  ipcMain.handle('desktopLyric:setLocked', (_e, locked: boolean) => {
    desktopLyricLocked = Boolean(locked);
    if (desktopLyricWindow && !desktopLyricWindow.isDestroyed()) {
      desktopLyricWindow.setIgnoreMouseEvents(desktopLyricLocked, { forward: true });
    }
    broadcastSnapshot();
  });

  ipcMain.handle('tray:command', (_e, cmd: TrayCommand) => {
    if (cmd.type === 'quit') {
      setImmediate(() => quitAppCleanly());
      return;
    }

    if (cmd.type === 'show-main') {
      trayMenuWindow?.hide();
      showMainWindow();
      return;
    }

    if (cmd.type === 'toggle-desktop-lyric') {
      toggleDesktopLyricWindow();
      trayMenuWindow?.hide();
      return;
    }

    if (cmd.type === 'toggle-desktop-lyric-lock') {
      const win = ensureDesktopLyricWindow();
      if (!win.isVisible()) {
        win.showInactive();
      }
      desktopLyricLocked = !desktopLyricLocked;
      win.setIgnoreMouseEvents(desktopLyricLocked, { forward: true });
      broadcastSnapshot();
      trayMenuWindow?.hide();
      return;
    }

    if (
      cmd.type === 'open-settings' ||
      cmd.type === 'open-skins' ||
      cmd.type === 'open-accounts' ||
      cmd.type === 'open-history' ||
      cmd.type === 'open-eq' ||
      cmd.type === 'open-sleep-timer' ||
      cmd.type === 'open-now-playing' ||
      cmd.type === 'check-update'
    ) {
      trayMenuWindow?.hide();
      showMainWindow();
    }

    if (cmd.type === 'toggle-mini') {
      trayMenuWindow?.hide();
    }

    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('tray:command', cmd);
    }
  });

  mainWindow = createMainWindow();
  if (!isSmokeTest) {
    createSystemTray();
    applyGlobalShortcuts(appStore.getConfig().shortcuts ?? DEFAULT_CONFIG.shortcuts!);
    applyAutoLaunch(Boolean(appStore.getConfig().autoLaunch));
    refreshLocalWatcher();
    if (appStore.getConfig().autoCheckUpdate !== false) {
      setTimeout(() => {
        void runUpdateCheck(true);
      }, 4500);
    }
    if (appStore.getConfig().mobileServer?.enabled) {
      void mobileServer.start();
    }
    const syncCfg = appStore.getConfig().cloudSync;
    if (syncCfg?.autoSyncOnStartup && syncCfg.provider !== 'none') {
      setTimeout(() => {
        const secret =
          syncCfg.provider === 'webdav' || syncCfg.provider === 'gist'
            ? secretStore.getSecret(`sync:${syncCfg.provider}`) ?? ''
            : '';
        if (secret) {
          void cloudSync.pullBackup(syncCfg, secret).then((res) => {
            if (res.ok && res.jsonText) {
              appStore.importBackup(res.jsonText);
            }
          });
        }
      }, 6000);
    }
  }

  app.on('before-quit', () => {
    isQuitting = true;
    globalShortcut.unregisterAll();
    registry.getLocalAdapter().stopWatching();
    if (trayMenuWindow && !trayMenuWindow.isDestroyed()) trayMenuWindow.destroy();
    if (desktopLyricWindow && !desktopLyricWindow.isDestroyed()) desktopLyricWindow.destroy();
    void mobileServer.stop();
    void audioProxy.stop();
  });

  if (isSmokeTest) {
    console.log(
      JSON.stringify({
        smokeTest: true,
        proxyPort,
        sourcesCount: registry.getDescriptors().length,
        safeStorageAvailable: safeStorage.isEncryptionAvailable(),
      })
    );
    setTimeout(() => {
      isQuitting = true;
      void audioProxy.stop().finally(() => app.exit(0));
    }, 1500);
  }
}

const gotLock = isSmokeTest ? true : app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    showMainWindow();
  });

  app.whenReady().then(() => {
    void bootstrapApp();
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin' && isQuitting) {
      app.quit();
    }
  });
}
