import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { exportTracksToM3u8, parseM3u8ToTracks } from '../../shared/m3u8';
import type {
  AppConfig,
  MobileServerStatus,
  NasServerConfig,
  PlaybackSessionState,
  Playlist,
  QrLoginMode,
  SourceId,
  Track,
} from '../../shared/types';
import type { AudioProxyServer } from '../proxy/audioProxy';
import { assertSafePublicUrl } from '../sources/base';
import type { SourceRegistry } from '../sources/registry';
import type { AppStore } from '../storage/appStore';
import type { SecretStore } from '../storage/secretStore';
import type { CloudSyncService } from '../sync/cloudSync';
import { checkGithubUpdates } from '../updater/updateChecker';

const require = createRequire(import.meta.url);

const MIME_BY_EXT: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

export interface MobileBridgeOptions {
  appStore: AppStore;
  secretStore: SecretStore;
  audioProxy: AudioProxyServer;
  registry: SourceRegistry;
  cloudSync: CloudSyncService;
  distDir: string;
  appVersion: string;
}

function getLanIpv4Addresses(): string[] {
  const nets = os.networkInterfaces();
  const preferred: string[] = [];
  const others: string[] = [];

  for (const iface of Object.values(nets)) {
    if (!iface) continue;
    for (const addr of iface) {
      if (addr.family !== 'IPv4' || addr.internal) continue;
      if (addr.address.startsWith('169.254.')) continue;
      if (
        addr.address.startsWith('192.168.') ||
        addr.address.startsWith('10.') ||
        /^172\.(1[6-9]|2\d|3[01])\./.test(addr.address)
      ) {
        preferred.push(addr.address);
      } else {
        others.push(addr.address);
      }
    }
  }
  return [...preferred, ...others];
}

function timingSafeEqualStr(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length || bufA.length === 0) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

async function readJsonBody(req: http.IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > 2_097_152) {
      throw new Error('请求体过大');
    }
    chunks.push(buf);
  }
  const text = Buffer.concat(chunks).toString('utf8').trim();
  if (!text) return {};
  return JSON.parse(text) as Record<string, unknown>;
}

/**
 * 手机端伴侣/独立 HTTP 桥接服务：
 * 提供带口令鉴权的 /api/rpc、音频/封面流反向代理及移动端 PWA 静态站点托管
 */
export class MobileBridgeServer {
  private readonly opts: MobileBridgeOptions;
  private server: http.Server | null = null;
  private boundPort = 0;
  private lastError: string | undefined;

  constructor(opts: MobileBridgeOptions) {
    this.opts = opts;
  }

  private ensureMobileConfig() {
    const cfg = this.opts.appStore.getConfig();
    const cur = cfg.mobileServer ?? {
      enabled: false,
      port: 37921,
      token: '',
      allowLan: true,
    };
    if (!cur.token) {
      const generated = crypto.randomBytes(8).toString('hex');
      const next = { ...cur, token: generated };
      this.opts.appStore.updateConfig({ mobileServer: next });
      return next;
    }
    return cur;
  }

  async start(overridePort?: number): Promise<MobileServerStatus> {
    if (this.server && this.boundPort > 0) {
      return await this.getStatus();
    }

    const mobileCfg = this.ensureMobileConfig();
    const targetPort = overridePort !== undefined ? overridePort : mobileCfg.port || 37921;
    const host = mobileCfg.allowLan ? '0.0.0.0' : '127.0.0.1';
    this.lastError = undefined;

    const srv = http.createServer((req, res) => {
      void this.handleRequest(req, res);
    });

    try {
      await new Promise<void>((resolve, reject) => {
        srv.once('error', reject);
        srv.listen(targetPort, host, () => {
          const addr = srv.address();
          if (addr && typeof addr === 'object') {
            this.boundPort = addr.port;
            resolve();
          } else {
            reject(new Error('无法获取手机服务端监听端口'));
          }
        });
      });
      this.server = srv;
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : '启动手机服务端失败';
      this.server = null;
      this.boundPort = 0;
    }

    return await this.getStatus();
  }

  async stop(): Promise<MobileServerStatus> {
    if (this.server) {
      await new Promise<void>((resolve) => {
        this.server!.close(() => resolve());
      });
      this.server = null;
      this.boundPort = 0;
    }
    return await this.getStatus();
  }

  async rotateToken(): Promise<MobileServerStatus> {
    const cur = this.ensureMobileConfig();
    const nextToken = crypto.randomBytes(8).toString('hex');
    this.opts.appStore.updateConfig({
      mobileServer: { ...cur, token: nextToken },
    });
    return await this.getStatus();
  }

  async getStatus(): Promise<MobileServerStatus> {
    const cfg = this.ensureMobileConfig();
    const running = Boolean(this.server && this.boundPort > 0);
    const port = running ? this.boundPort : cfg.port || 37921;
    const ips = cfg.allowLan ? getLanIpv4Addresses() : ['127.0.0.1'];
    const hosts = ips.length > 0 ? ips : ['127.0.0.1'];
    const urls = hosts.map((ip) => `http://${ip}:${port}/?token=${encodeURIComponent(cfg.token)}`);

    let qrDataUrl: string | undefined;
    if (urls[0]) {
      try {
        const QRCode = require('qrcode') as {
          toDataURL: (text: string, opts?: Record<string, unknown>) => Promise<string>;
        };
        qrDataUrl = await QRCode.toDataURL(urls[0], { margin: 1, width: 220 });
      } catch {
        // 忽略二维码生成失败
      }
    }

    return {
      running,
      port,
      token: cfg.token,
      urls,
      qrDataUrl,
      error: this.lastError,
    };
  }

  private applyCors(res: http.ServerResponse): void {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, Range');
    res.setHeader(
      'Access-Control-Expose-Headers',
      'Content-Range, Accept-Ranges, Content-Length, Content-Type'
    );
  }

  private isAuthorized(req: http.IncomingMessage, reqUrl: URL): boolean {
    const expected = this.ensureMobileConfig().token;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
      const provided = authHeader.slice(7).trim();
      if (timingSafeEqualStr(provided, expected)) return true;
    }
    const queryToken = reqUrl.searchParams.get('token') ?? '';
    return timingSafeEqualStr(queryToken, expected);
  }

  private rewriteLocalProxyUrls<T>(value: T, token: string): T {
    const port = this.opts.audioProxy.getPort();
    if (!port) return value;
    const prefix = `http://127.0.0.1:${port}`;

    const walk = (node: unknown): unknown => {
      if (typeof node === 'string') {
        if (node.startsWith(prefix)) {
          const rest = node.slice(prefix.length);
          const sep = rest.includes('?') ? '&' : '?';
          return `${rest}${sep}token=${encodeURIComponent(token)}`;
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

  private async handleRequest(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
    this.applyCors(res);

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    const reqUrl = new URL(req.url ?? '/', 'http://127.0.0.1');

    if (reqUrl.pathname === '/api/health') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(
        JSON.stringify({
          ok: true,
          name: '合声 UniTune',
          version: this.opts.appVersion,
        })
      );
      return;
    }

    if (
      reqUrl.pathname.startsWith('/stream/') ||
      reqUrl.pathname.startsWith('/cover/')
    ) {
      if (!this.isAuthorized(req, reqUrl)) {
        res.writeHead(401, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Unauthorized');
        return;
      }
      await this.proxyToAudioServer(req, res, reqUrl.pathname);
      return;
    }

    if (reqUrl.pathname === '/api/rpc' && req.method === 'POST') {
      if (!this.isAuthorized(req, reqUrl)) {
        res.writeHead(401, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, error: '访问口令无效或已过期' }));
        return;
      }

      try {
        const body = await readJsonBody(req);
        const method = typeof body.method === 'string' ? body.method : '';
        const args = Array.isArray(body.args) ? body.args : [];
        const result = await this.dispatchRpc(method, args);
        const token = this.ensureMobileConfig().token;
        const rewritten = this.rewriteLocalProxyUrls(result, token);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: true, result: rewritten ?? null }));
      } catch (err) {
        res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(
          JSON.stringify({
            ok: false,
            error: err instanceof Error ? err.message : 'RPC 执行失败',
          })
        );
      }
      return;
    }

    this.serveStaticFile(reqUrl.pathname, req, res);
  }

  private async proxyToAudioServer(
    req: http.IncomingMessage,
    res: http.ServerResponse,
    pathname: string
  ): Promise<void> {
    const proxyPort = this.opts.audioProxy.getPort();
    if (!proxyPort) {
      res.writeHead(503);
      res.end('Audio proxy unavailable');
      return;
    }

    const controller = new AbortController();
    req.on('close', () => controller.abort());
    res.on('close', () => controller.abort());

    const headers: Record<string, string> = {};
    if (req.headers.range) headers.Range = req.headers.range;

    try {
      const upstream = await fetch(`http://127.0.0.1:${proxyPort}${pathname}`, {
        method: req.method === 'HEAD' ? 'HEAD' : 'GET',
        headers,
        signal: controller.signal,
      });

      const outHeaders: Record<string, string> = {};
      for (const h of [
        'content-type',
        'content-length',
        'content-range',
        'accept-ranges',
        'cache-control',
      ]) {
        const val = upstream.headers.get(h);
        if (val) outHeaders[h] = val;
      }

      res.writeHead(upstream.status, outHeaders);
      if (req.method === 'HEAD' || !upstream.body) {
        res.end();
        return;
      }

      const nodeStream = Readable.fromWeb(upstream.body as never);
      req.on('close', () => nodeStream.destroy());
      res.on('close', () => nodeStream.destroy());
      nodeStream.on('error', () => {
        if (!res.destroyed) res.end();
      });
      nodeStream.pipe(res);
    } catch {
      if (!res.headersSent) {
        res.writeHead(502);
        res.end('Proxy stream error');
      } else if (!res.destroyed) {
        res.end();
      }
    }
  }

  private serveStaticFile(
    rawPathname: string,
    req: http.IncomingMessage,
    res: http.ServerResponse
  ): void {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405);
      res.end('Method not allowed');
      return;
    }

    let decodedPath = '/';
    try {
      decodedPath = decodeURIComponent(rawPathname);
    } catch {
      res.writeHead(400);
      res.end('Invalid path');
      return;
    }

    const rootDir = path.resolve(this.opts.distDir);
    const rel = decodedPath === '/' ? 'index.html' : decodedPath.replace(/^\/+/, '');
    const candidate = path.resolve(rootDir, rel);

    if (candidate !== rootDir && !candidate.startsWith(`${rootDir}${path.sep}`)) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }

    let targetFile = candidate;
    if (!fs.existsSync(targetFile) || fs.statSync(targetFile).isDirectory()) {
      const indexFile = path.join(rootDir, 'index.html');
      if (rel.includes('..') || !fs.existsSync(indexFile)) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      targetFile = indexFile;
    }

    const ext = path.extname(targetFile).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_BY_EXT[ext] ?? 'application/octet-stream',
      'Cache-Control': ext === '.html' || targetFile.endsWith('sw.js') ? 'no-cache' : 'public, max-age=3600',
    });

    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    const stream = fs.createReadStream(targetFile);
    stream.pipe(res);
    req.on('close', () => stream.destroy());
  }

  private async dispatchRpc(method: string, args: unknown[]): Promise<unknown> {
    const { appStore, secretStore, audioProxy, registry, cloudSync } = this.opts;

    switch (method) {
      case 'getSources':
        return registry.getDescriptors();
      case 'getConfig':
        return appStore.getConfig();
      case 'updateConfig':
        return appStore.updateConfig((args[0] ?? {}) as Partial<AppConfig>);
      case 'search':
        return await registry.search(String(args[0] ?? ''), args[1] as SourceId[] | undefined);
      case 'getDiscover':
        return await registry.getDiscover();
      case 'getPlayableStream':
        return await registry.getPlayableStream(
          args[0] as Track,
          args[1] !== undefined ? Boolean(args[1]) : true
        );
      case 'findReplacementStream':
        return await registry.findReplacementStream(args[0] as Track);
      case 'getLyrics':
        return await registry.getLyrics(args[0] as Track);
      case 'searchLyricCandidates':
        return await registry.searchLyricCandidates(String(args[0] ?? ''));
      case 'fetchLyricsByTrack':
        return await registry.fetchLyricsByTrack(args[0] as Track);

      case 'getAccounts':
        return await registry.getAllAccounts();
      case 'refreshAccount':
        return await registry.getAdapter(args[0] as SourceId).getAccountInfo();
      case 'createQrLogin':
        return await registry.createQrLogin(args[0] as SourceId, args[1] as QrLoginMode | undefined);
      case 'pollQrLogin':
        return await registry.pollQrLogin(args[0] as SourceId, String(args[1] ?? ''));
      case 'logoutSource':
        return await registry.getAdapter(args[0] as SourceId).logout();

      case 'getRemotePlaylists':
        return appStore.getRemotePlaylistsCache(args[0] as SourceId | undefined);
      case 'syncRemotePlaylists':
        return await registry.syncRemotePlaylists(args[0] as SourceId | undefined);
      case 'getPlaylistTracks':
        return await registry.getPlaylistTracks(args[0] as Playlist);
      case 'importPlaylistByUrl': {
        const adapter = registry.getAdapter(args[0] as SourceId);
        if (!adapter.importPlaylistByUrl) {
          throw new Error(`${adapter.descriptor.name} 暂不支持按链接导入歌单`);
        }
        return await adapter.importPlaylistByUrl(String(args[1] ?? ''));
      }

      case 'getCustomPlaylists':
        return appStore.getCustomPlaylists();
      case 'createCustomPlaylist':
        return appStore.createCustomPlaylist(
          String(args[0] ?? ''),
          args[1] ? String(args[1]) : undefined
        );
      case 'deleteCustomPlaylist':
        appStore.deleteCustomPlaylist(String(args[0] ?? ''));
        return null;
      case 'updateCustomPlaylist':
        return appStore.updateCustomPlaylist(
          String(args[0] ?? ''),
          (args[1] ?? {}) as { name?: string; description?: string; coverUrl?: string }
        );
      case 'addTrackToCustomPlaylist':
        return appStore.addTrackToCustomPlaylist(String(args[0] ?? ''), args[1] as Track);
      case 'removeTrackFromCustomPlaylist':
        return appStore.removeTrackFromCustomPlaylist(
          String(args[0] ?? ''),
          String(args[1] ?? '')
        );
      case 'replaceTrackInCustomPlaylist':
        return appStore.replaceTrackInCustomPlaylist(
          String(args[0] ?? ''),
          String(args[1] ?? ''),
          args[2] as Track
        );
      case 'reorderCustomPlaylistTracks':
        return appStore.reorderCustomPlaylistTracks(
          String(args[0] ?? ''),
          Number(args[1]),
          Number(args[2])
        );
      case 'deduplicateCustomPlaylist':
        return appStore.deduplicateCustomPlaylist(String(args[0] ?? ''));
      case 'batchReplaceCustomPlaylist':
        return await registry.batchReplaceCustomPlaylist(String(args[0] ?? ''));
      case 'importM3u8Playlist': {
        const tracks = parseM3u8ToTracks(String(args[1] ?? ''));
        const created = appStore.createCustomPlaylist(
          String(args[0] ?? 'M3U8 歌单'),
          `从 M3U8 导入（${tracks.length} 首）`
        );
        let latest = created;
        for (const t of tracks.slice().reverse()) {
          latest = appStore.addTrackToCustomPlaylist(created.uid, t);
        }
        return latest;
      }
      case 'exportPlaylistM3u8':
        return exportTracksToM3u8(String(args[0] ?? '歌单'), (args[1] as Track[]) ?? []);

      case 'getPlayHistory':
        return appStore.getPlayHistory();
      case 'recordPlayHistory':
        return appStore.recordPlayHistory(args[0] as Track, Number(args[1] ?? 0));
      case 'clearPlayHistory':
        appStore.clearPlayHistory();
        return null;
      case 'getPlaybackSession':
        return appStore.getPlaybackSession();
      case 'savePlaybackSession':
        appStore.savePlaybackSession(args[0] as PlaybackSessionState);
        return null;

      case 'addSearchHistory':
        return appStore.addSearchHistory(String(args[0] ?? ''));
      case 'clearSearchHistory':
        return appStore.clearSearchHistory();

      case 'getAudioCacheStats':
        return audioProxy.getCacheStats();
      case 'clearAudioCache':
        return audioProxy.clearCache();

      case 'testNasServer':
        return await registry
          .getNasAdapter()
          .testServer(args[0] as NasServerConfig, args[1] as string | undefined);
      case 'saveNasServer': {
        const server = args[0] as NasServerConfig;
        const password = args[1] as string | undefined;
        const current = appStore.getConfig().nasServers ?? [];
        const idx = current.findIndex((s) => s.id === server.id);
        const next =
          idx >= 0 ? current.map((s) => (s.id === server.id ? server : s)) : [...current, server];
        appStore.updateConfig({ nasServers: next });
        if (typeof password === 'string' && password.length > 0) {
          secretStore.setSecret(`nas:${server.id}`, password);
        }
        return next;
      }
      case 'deleteNasServer': {
        const id = String(args[0] ?? '');
        const next = (appStore.getConfig().nasServers ?? []).filter((s) => s.id !== id);
        appStore.updateConfig({ nasServers: next });
        secretStore.deleteSecret(`nas:${id}`);
        return next;
      }
      case 'getNasServerSecretFlags': {
        const flags: Record<string, boolean> = {};
        for (const s of appStore.getConfig().nasServers ?? []) {
          flags[s.id] = secretStore.hasSecret(`nas:${s.id}`);
        }
        return flags;
      }
      case 'listNasTracks':
        return await registry.getNasAdapter().listTracks(args[0] as string | undefined);
      case 'listNasPlaylists':
        return await registry.getNasAdapter().listPlaylists();

      case 'scanLocalTracks':
        return await registry.scanLocalTracks();
      case 'enrichLocalTracks':
        return await registry.enrichLocalTracks((args[0] as Track[]) ?? []);

      case 'saveCloudSyncSecret':
        secretStore.setSecret(`sync:${String(args[0] ?? '')}`, String(args[1] ?? ''));
        return true;
      case 'getCloudSyncSecretFlags':
        return {
          webdav: secretStore.hasSecret('sync:webdav'),
          gist: secretStore.hasSecret('sync:gist'),
        };
      case 'testCloudSync': {
        const cfg = appStore.getConfig().cloudSync;
        if (!cfg) return { ok: false, message: '未配置云同步' };
        const secret =
          cfg.provider === 'webdav' || cfg.provider === 'gist'
            ? secretStore.getSecret(`sync:${cfg.provider}`) ?? ''
            : '';
        return await cloudSync.testConnection(cfg, secret);
      }
      case 'pushCloudSync': {
        const cfg = appStore.getConfig().cloudSync;
        if (!cfg) return { ok: false, message: '未配置云同步' };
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
      }
      case 'pullCloudSync': {
        const cfg = appStore.getConfig().cloudSync;
        if (!cfg) return { ok: false, message: '未配置云同步' };
        const secret =
          cfg.provider === 'webdav' || cfg.provider === 'gist'
            ? secretStore.getSecret(`sync:${cfg.provider}`) ?? ''
            : '';
        const res = await cloudSync.pullBackup(cfg, secret);
        if (res.ok && res.jsonText) {
          const ok = appStore.importBackup(res.jsonText);
          if (!ok) return { ok: false, message: '远端备份 JSON 格式无效' };
          appStore.updateConfig({
            cloudSync: {
              ...cfg,
              lastSyncedAt: res.syncedAt,
              lastSyncStatus: res.message,
            },
          });
        }
        return { ok: res.ok, message: res.message, syncedAt: res.syncedAt };
      }

      case 'exportBackup':
        return appStore.exportBackup();
      case 'importBackup':
        return appStore.importBackup(String(args[0] ?? ''));
      case 'fetchRemoteSkin': {
        const parsed = assertSafePublicUrl(String(args[0] ?? ''));
        const res = await fetch(parsed.toString(), {
          signal: AbortSignal.timeout(8000),
          headers: { Accept: 'application/json, text/plain, */*' },
        });
        if (!res.ok) throw new Error(`拉取皮肤失败 (HTTP ${res.status})`);
        const text = await res.text();
        if (Buffer.byteLength(text, 'utf8') > 131_072) {
          throw new Error('远程皮肤配置文件超过 128KB 安全限制');
        }
        return text;
      }

      case 'getAppVersion':
        return this.opts.appVersion;
      case 'checkForUpdates':
        return await checkGithubUpdates(this.opts.appVersion);
      case 'getMobileServerStatus':
        return await this.getStatus();

      default:
        throw new Error(`移动端暂不支持接口: ${method}`);
    }
  }
}
