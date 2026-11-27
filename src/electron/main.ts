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
import type {
  AppConfig,
  PlaybackSnapshot,
  Playlist,
  QrLoginMode,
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
import { assertSafePublicUrl } from './sources/base';
import { SourceRegistry } from './sources/registry';
import { AppStore } from './storage/appStore';
import { SecretStore } from './storage/secretStore';
import {
  checkGithubUpdates,
  isAllowedReleaseUrl,
  RELEASES_URL,
} from './updater/updateChecker';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const isSmokeTest = process.argv.includes('--smoke-test');
const TRAY_MENU_WIDTH = 256;
const TRAY_MENU_HEIGHT = 486;

let mainWindow: BrowserWindow | null = null;
let trayMenuWindow: BrowserWindow | null = null;
let desktopLyricWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let isQuitting = false;
let desktopLyricLocked = false;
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

function broadcastSnapshot(): void {
  const snapshot: PlaybackSnapshot = {
    ...latestSnapshot,
    desktopLyricVisible: Boolean(
      desktopLyricWindow && !desktopLyricWindow.isDestroyed() && desktopLyricWindow.isVisible()
    ),
    desktopLyricLocked,
  };
  latestSnapshot = snapshot;

  for (const win of [trayMenuWindow, desktopLyricWindow]) {
    if (win && !win.isDestroyed()) {
      win.webContents.send('playback:state', snapshot);
    }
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

function createMainWindow(): BrowserWindow {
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
    if (!isQuitting && !isSmokeTest && tray) {
      event.preventDefault();
      win.hide();
    }
  });

  loadRendererRoute(win);
  return win;
}

function createTrayMenuWindow(): BrowserWindow {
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
}

function ensureDesktopLyricWindow(): BrowserWindow {
  if (desktopLyricWindow && !desktopLyricWindow.isDestroyed()) {
    return desktopLyricWindow;
  }

  const preloadPath = path.resolve(__dirname, 'preload.cjs');
  const display = screen.getPrimaryDisplay();
  const work = display.workArea;
  const width = 760;
  const height = 112;

  const win = new BrowserWindow({
    width,
    height,
    x: Math.round(work.x + (work.width - width) / 2),
    y: Math.round(work.y + work.height - height - 24),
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
}

function showTrayMenuAtCursor(): void {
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
}

function showMainWindow(): void {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (!mainWindow.isVisible()) mainWindow.show();
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.focus();
}

function createSystemTray(): void {
  const iconFile = resolveAssetPath('icon.png');
  const img = fs.existsSync(iconFile)
    ? nativeImage.createFromPath(iconFile).resize({ width: 16, height: 16 })
    : nativeImage.createEmpty();

  tray = new Tray(img);
  tray.setToolTip('合声 UniTune — 右键打开快捷控制面板');

  trayMenuWindow = createTrayMenuWindow();

  tray.on('right-click', () => {
    showTrayMenuAtCursor();
  });

  tray.on('click', () => {
    showMainWindow();
  });

  tray.on('double-click', () => {
    showMainWindow();
  });
}

function registerShortcuts(): void {
  const bindings: Array<[string, 'play-pause' | 'next' | 'prev']> = [
    ['MediaPlayPause', 'play-pause'],
    ['MediaNextTrack', 'next'],
    ['MediaPreviousTrack', 'prev'],
    ['CommandOrControl+Alt+Space', 'play-pause'],
    ['CommandOrControl+Alt+Right', 'next'],
    ['CommandOrControl+Alt+Left', 'prev'],
  ];

  for (const [acc, action] of bindings) {
    try {
      globalShortcut.register(acc, () => sendMediaAction(action));
    } catch {
      // 忽略被系统占用快捷键的注册失败
    }
  }
}

async function bootstrapApp(): Promise<void> {
  const userDataDir = app.getPath('userData');
  const appStore = new AppStore(userDataDir);
  const secretStore = new SecretStore(userDataDir, {
    isAvailable: () => safeStorage.isEncryptionAvailable(),
    encryptString: (s) => safeStorage.encryptString(s),
    decryptString: (b) => safeStorage.decryptString(b),
  });

  const audioProxy = new AudioProxyServer();
  const proxyPort = await audioProxy.start();

  const registry = new SourceRegistry({
    audioProxy,
    secretStore,
    appStore,
  });

  // 全部强类型 IPC 路由
  ipcMain.handle('sources:list', () => registry.getDescriptors());
  ipcMain.handle('config:get', () => appStore.getConfig());
  ipcMain.handle('config:update', (_e, patch: Partial<AppConfig>) =>
    appStore.updateConfig(patch)
  );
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
    return merged;
  });
  ipcMain.handle('local:scan', () => registry.scanLocalTracks());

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
  }));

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
    async (_e, downloadUrl: string, assetName?: string) => {
      if (!isAllowedReleaseUrl(downloadUrl)) {
        return { ok: false, error: '下载链接不在官方 GitHub Release 白名单内' };
      }
      try {
        const res = await fetch(downloadUrl, {
          headers: { 'User-Agent': 'UniTune-Updater/1.0' },
          redirect: 'follow',
          signal: AbortSignal.timeout(60_000),
        });
        if (!res.ok) {
          return { ok: false, error: `下载失败 (HTTP ${res.status})` };
        }
        const rawName = (assetName || 'UniTune-Update.zip').replace(/[\\/:*?"<>|]/g, '_');
        const safeName = path.basename(rawName) || 'UniTune-Update.zip';
        const savePath = path.join(app.getPath('downloads'), safeName);
        const buf = Buffer.from(await res.arrayBuffer());
        fs.writeFileSync(savePath, buf);
        shell.showItemInFolder(savePath);
        return { ok: true, savedPath: savePath };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : '下载更新文件失败',
        };
      }
    }
  );

  ipcMain.handle('desktopLyric:setLocked', (_e, locked: boolean) => {
    desktopLyricLocked = Boolean(locked);
    if (desktopLyricWindow && !desktopLyricWindow.isDestroyed()) {
      desktopLyricWindow.setIgnoreMouseEvents(desktopLyricLocked, { forward: true });
    }
    broadcastSnapshot();
  });

  const quitAppCleanly = () => {
    if (isQuitting) return;
    isQuitting = true;
    globalShortcut.unregisterAll();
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
    void audioProxy.stop().finally(() => {
      clearTimeout(forceTimer);
      app.exit(0);
    });
  };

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
      const win = ensureDesktopLyricWindow();
      if (win.isVisible()) {
        win.hide();
      } else {
        win.showInactive();
      }
      broadcastSnapshot();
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
    registerShortcuts();
    if (appStore.getConfig().autoCheckUpdate !== false) {
      setTimeout(() => {
        void runUpdateCheck(true);
      }, 4500);
    }
  }

  app.on('before-quit', () => {
    isQuitting = true;
    globalShortcut.unregisterAll();
    if (trayMenuWindow && !trayMenuWindow.isDestroyed()) trayMenuWindow.destroy();
    if (desktopLyricWindow && !desktopLyricWindow.isDestroyed()) desktopLyricWindow.destroy();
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
