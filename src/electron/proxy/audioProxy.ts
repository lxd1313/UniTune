import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import type { AudioCacheStats, CacheConfig } from '../../shared/types';

export type ProxyTarget =
  | {
      type: 'remote';
      url: string;
      headers?: Record<string, string>;
      mimeType?: string;
      cacheKey?: string;
    }
  | {
      type: 'file';
      filePath: string;
      mimeType?: string;
    };

export interface AudioProxyOptions {
  cacheDir?: string;
  getCacheConfig?: () => CacheConfig;
  minCacheBytes?: number;
}

interface CacheMeta {
  mimeType: string;
  size: number;
  lastAccessAt: number;
}

const MIME_BY_EXT: Record<string, string> = {
  '.mp3': 'audio/mpeg',
  '.flac': 'audio/flac',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.opus': 'audio/opus',
  '.webm': 'audio/webm',
};

const MAX_TOKENS = 500;
const DEFAULT_MIN_CACHE_BYTES = 65_536;

function applyCorsHeaders(res: http.ServerResponse): void {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Range, Content-Type');
  res.setHeader(
    'Access-Control-Expose-Headers',
    'Content-Range, Accept-Ranges, Content-Length, Content-Type'
  );
}

function guessMime(filePath: string, fallback?: string): string {
  if (fallback) return fallback;
  const ext = path.extname(filePath).toLowerCase();
  return MIME_BY_EXT[ext] ?? 'application/octet-stream';
}

function hashCacheKey(cacheKey: string): string {
  return crypto.createHash('sha1').update(cacheKey).digest('hex');
}

/**
 * 本地 HTTP 流式音频代理，解决平台 Referer/Cookie 防盗链、Range 拖动、Web Audio CORS 限制与边听边存离线缓存
 */
export class AudioProxyServer {
  private server: http.Server | null = null;
  private port = 0;
  private readonly registry = new Map<string, ProxyTarget>();
  private readonly coverDir = path.join(os.tmpdir(), 'unitune-covers');
  private readonly cacheDir?: string;
  private readonly getCacheConfig: () => CacheConfig;
  private readonly minCacheBytes: number;

  constructor(options?: AudioProxyOptions) {
    this.cacheDir = options?.cacheDir;
    this.getCacheConfig =
      options?.getCacheConfig ?? (() => ({ enabled: false, maxSizeMb: 512 }));
    this.minCacheBytes = options?.minCacheBytes ?? DEFAULT_MIN_CACHE_BYTES;
  }

  async start(): Promise<number> {
    if (this.server && this.port > 0) return this.port;

    this.server = http.createServer((req, res) => {
      void this.handleRequest(req, res);
    });

    await new Promise<void>((resolve, reject) => {
      this.server!.once('error', reject);
      this.server!.listen(0, '127.0.0.1', () => {
        const address = this.server!.address();
        if (address && typeof address === 'object') {
          this.port = address.port;
          resolve();
        } else {
          reject(new Error('无法获取本地音频代理监听端口'));
        }
      });
    });

    return this.port;
  }

  async stop(): Promise<void> {
    if (!this.server) return;
    await new Promise<void>((resolve) => {
      this.server!.close(() => resolve());
    });
    this.server = null;
    this.port = 0;
    this.registry.clear();
  }

  getPort(): number {
    return this.port;
  }

  registerStream(target: ProxyTarget): string {
    if (this.port <= 0) {
      throw new Error('音频代理服务尚未启动');
    }
    const token = crypto.randomBytes(16).toString('hex');
    this.registry.set(token, target);

    // 限制缓存上限，防止长期运行内存膨胀
    if (this.registry.size > MAX_TOKENS) {
      const oldestKey = this.registry.keys().next().value;
      if (oldestKey) this.registry.delete(oldestKey);
    }

    return `http://127.0.0.1:${this.port}/stream/${token}`;
  }

  attachCacheKey(proxyUrl: string, cacheKey: string): void {
    const match = proxyUrl.match(/\/stream\/([a-f0-9]+)$/);
    if (!match) return;
    const target = this.registry.get(match[1]);
    if (target && target.type === 'remote') {
      target.cacheKey = cacheKey;
    }
  }

  getCachePaths(cacheKey: string): { filePath: string; metaPath: string } | null {
    if (!this.cacheDir) return null;
    const id = hashCacheKey(cacheKey);
    return {
      filePath: path.join(this.cacheDir, `${id}.cache`),
      metaPath: path.join(this.cacheDir, `${id}.meta.json`),
    };
  }

  hasCachedAudio(cacheKey: string): boolean {
    if (!this.getCacheConfig().enabled) return false;
    const paths = this.getCachePaths(cacheKey);
    if (!paths) return false;
    return fs.existsSync(paths.filePath) && fs.existsSync(paths.metaPath);
  }

  registerCachedStream(cacheKey: string): string | null {
    if (!this.hasCachedAudio(cacheKey)) return null;
    const paths = this.getCachePaths(cacheKey)!;
    let mimeType: string | undefined;
    try {
      const meta = JSON.parse(fs.readFileSync(paths.metaPath, 'utf8')) as CacheMeta;
      mimeType = meta.mimeType;
      meta.lastAccessAt = Date.now();
      fs.writeFileSync(paths.metaPath, JSON.stringify(meta), 'utf8');
    } catch {
      // 忽略元数据更新失败
    }
    return this.registerStream({
      type: 'file',
      filePath: paths.filePath,
      mimeType,
    });
  }

  getCacheStats(): AudioCacheStats {
    const cfg = this.getCacheConfig();
    const dir = this.cacheDir ?? '';
    if (!dir || !fs.existsSync(dir)) {
      return { fileCount: 0, totalBytes: 0, maxSizeMb: cfg.maxSizeMb, cacheDir: dir };
    }
    let fileCount = 0;
    let totalBytes = 0;
    for (const name of fs.readdirSync(dir)) {
      if (!name.endsWith('.cache')) continue;
      try {
        const stat = fs.statSync(path.join(dir, name));
        if (stat.isFile()) {
          fileCount += 1;
          totalBytes += stat.size;
        }
      } catch {
        // 忽略并发删除
      }
    }
    return { fileCount, totalBytes, maxSizeMb: cfg.maxSizeMb, cacheDir: dir };
  }

  clearCache(): AudioCacheStats {
    if (this.cacheDir && fs.existsSync(this.cacheDir)) {
      for (const name of fs.readdirSync(this.cacheDir)) {
        try {
          fs.unlinkSync(path.join(this.cacheDir, name));
        } catch {
          // 忽略占用文件
        }
      }
    }
    return this.getCacheStats();
  }

  private pruneCacheIfNeeded(): void {
    if (!this.cacheDir || !fs.existsSync(this.cacheDir)) return;
    const maxBytes = Math.max(16, this.getCacheConfig().maxSizeMb) * 1024 * 1024;
    const entries: Array<{ id: string; size: number; lastAccessAt: number }> = [];
    let totalBytes = 0;

    for (const name of fs.readdirSync(this.cacheDir)) {
      if (!name.endsWith('.cache')) continue;
      const id = name.slice(0, -'.cache'.length);
      const filePath = path.join(this.cacheDir, name);
      const metaPath = path.join(this.cacheDir, `${id}.meta.json`);
      try {
        const stat = fs.statSync(filePath);
        let lastAccessAt = stat.mtimeMs;
        if (fs.existsSync(metaPath)) {
          const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as Partial<CacheMeta>;
          if (typeof meta.lastAccessAt === 'number') {
            lastAccessAt = meta.lastAccessAt;
          }
        }
        totalBytes += stat.size;
        entries.push({ id, size: stat.size, lastAccessAt });
      } catch {
        // 忽略单条损坏
      }
    }

    if (totalBytes <= maxBytes) return;
    entries.sort((a, b) => a.lastAccessAt - b.lastAccessAt);

    for (const item of entries) {
      if (totalBytes <= maxBytes) break;
      try {
        fs.unlinkSync(path.join(this.cacheDir, `${item.id}.cache`));
        const mp = path.join(this.cacheDir, `${item.id}.meta.json`);
        if (fs.existsSync(mp)) fs.unlinkSync(mp);
        totalBytes -= item.size;
      } catch {
        // 忽略清理异常
      }
    }
  }

  registerCoverBuffer(key: string, data: Uint8Array, mimeType?: string): string {
    if (this.port <= 0) {
      throw new Error('音频代理服务尚未启动');
    }
    const ext =
      mimeType?.includes('png')
        ? 'png'
        : mimeType?.includes('webp')
          ? 'webp'
          : 'jpg';
    const hash = crypto.createHash('sha1').update(key).digest('hex').slice(0, 20);
    const fileName = `${hash}.${ext}`;
    fs.mkdirSync(this.coverDir, { recursive: true });
    const fullPath = path.join(this.coverDir, fileName);
    if (!fs.existsSync(fullPath)) {
      fs.writeFileSync(fullPath, data);
    }
    return `http://127.0.0.1:${this.port}/cover/${fileName}`;
  }

  private async handleRequest(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
    applyCorsHeaders(res);

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    const reqUrl = new URL(req.url ?? '/', 'http://127.0.0.1');

    const coverMatch = reqUrl.pathname.match(/^\/cover\/([a-f0-9]+\.(?:png|webp|jpg))$/);
    if (coverMatch) {
      const coverPath = path.join(this.coverDir, coverMatch[1]);
      if (!fs.existsSync(coverPath)) {
        res.writeHead(404);
        res.end('Cover not found');
        return;
      }
      const ext = path.extname(coverPath).toLowerCase();
      const ct = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
      res.writeHead(200, {
        'Content-Type': ct,
        'Cache-Control': 'public, max-age=86400',
      });
      if (req.method === 'HEAD') {
        res.end();
        return;
      }
      const stream = fs.createReadStream(coverPath);
      stream.pipe(res);
      req.on('close', () => stream.destroy());
      return;
    }

    const match = reqUrl.pathname.match(/^\/stream\/([a-f0-9]+)$/);
    if (!match) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }

    const token = match[1];
    const target = this.registry.get(token);
    if (!target) {
      res.writeHead(404);
      res.end('Stream token expired');
      return;
    }
    // LRU 续期：命中的活跃流移至 Map 末尾，防止在长列表挂载期间被淘汰
    this.registry.delete(token);
    this.registry.set(token, target);

    if (target.type === 'file') {
      this.serveFile(target.filePath, target.mimeType, req, res);
      return;
    }

    await this.serveRemote(target, req, res);
  }

  private serveFile(
    filePath: string,
    mimeType: string | undefined,
    req: http.IncomingMessage,
    res: http.ServerResponse
  ): void {
    if (!fs.existsSync(filePath)) {
      res.writeHead(404);
      res.end('File not found');
      return;
    }

    const stat = fs.statSync(filePath);
    const total = stat.size;
    const contentType = guessMime(filePath, mimeType);
    const rangeHeader = req.headers.range;

    if (rangeHeader) {
      const rangeMatch = rangeHeader.match(/bytes=(\d*)-(\d*)/);
      if (!rangeMatch) {
        res.writeHead(416, { 'Content-Range': `bytes */${total}` });
        res.end();
        return;
      }

      const start = rangeMatch[1] ? Number.parseInt(rangeMatch[1], 10) : 0;
      const end = rangeMatch[2]
        ? Math.min(Number.parseInt(rangeMatch[2], 10), total - 1)
        : total - 1;

      if (start > end || start >= total) {
        res.writeHead(416, { 'Content-Range': `bytes */${total}` });
        res.end();
        return;
      }

      res.writeHead(206, {
        'Content-Type': contentType,
        'Content-Range': `bytes ${start}-${end}/${total}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': String(end - start + 1),
      });

      if (req.method === 'HEAD') {
        res.end();
        return;
      }

      const stream = fs.createReadStream(filePath, { start, end });
      stream.pipe(res);
      req.on('close', () => stream.destroy());
      return;
    }

    res.writeHead(200, {
      'Content-Type': contentType,
      'Content-Length': String(total),
      'Accept-Ranges': 'bytes',
    });

    if (req.method === 'HEAD') {
      res.end();
      return;
    }

    const stream = fs.createReadStream(filePath);
    stream.pipe(res);
    req.on('close', () => stream.destroy());
  }

  private async serveRemote(
    target: Extract<ProxyTarget, { type: 'remote' }>,
    req: http.IncomingMessage,
    res: http.ServerResponse
  ): Promise<void> {
    const cacheCfg = this.getCacheConfig();
    if (cacheCfg.enabled && target.cacheKey && this.hasCachedAudio(target.cacheKey)) {
      const paths = this.getCachePaths(target.cacheKey)!;
      let mimeType = target.mimeType;
      try {
        const meta = JSON.parse(fs.readFileSync(paths.metaPath, 'utf8')) as CacheMeta;
        mimeType = meta.mimeType || mimeType;
        meta.lastAccessAt = Date.now();
        fs.writeFileSync(paths.metaPath, JSON.stringify(meta), 'utf8');
      } catch {
        // 忽略读取异常
      }
      this.serveFile(paths.filePath, mimeType, req, res);
      return;
    }

    const controller = new AbortController();
    const abortUpstream = () => controller.abort();
    req.on('close', abortUpstream);
    res.on('close', abortUpstream);

    const upstreamHeaders: Record<string, string> = {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36',
      ...(target.headers ?? {}),
    };

    if (req.headers.range) {
      upstreamHeaders.Range = req.headers.range;
    }

    try {
      const upstream = await fetch(target.url, {
        method: req.method === 'HEAD' ? 'HEAD' : 'GET',
        headers: upstreamHeaders,
        redirect: 'follow',
        signal: controller.signal,
      });

      const resolvedContentType =
        target.mimeType ?? upstream.headers.get('content-type') ?? 'audio/mpeg';

      const responseHeaders: Record<string, string> = {
        'Content-Type': resolvedContentType,
        'Accept-Ranges': upstream.headers.get('accept-ranges') ?? 'bytes',
      };

      const contentLength = upstream.headers.get('content-length');
      if (contentLength) responseHeaders['Content-Length'] = contentLength;

      const contentRange = upstream.headers.get('content-range');
      if (contentRange) responseHeaders['Content-Range'] = contentRange;

      res.writeHead(upstream.status, responseHeaders);

      if (req.method === 'HEAD' || !upstream.body) {
        res.end();
        return;
      }

      const rangeHeader = (req.headers.range || '').trim().toLowerCase();
      const isFullStartRequest = !rangeHeader || rangeHeader === 'bytes=0-';
      const isAudioType =
        !resolvedContentType.toLowerCase().startsWith('text/') &&
        !resolvedContentType.toLowerCase().includes('application/json');
      const canCache =
        Boolean(this.cacheDir) &&
        cacheCfg.enabled &&
        Boolean(target.cacheKey) &&
        req.method === 'GET' &&
        isFullStartRequest &&
        (upstream.status === 200 || (upstream.status === 206 && Boolean(contentRange?.startsWith('bytes 0-')))) &&
        isAudioType;

      let cachePartPath: string | null = null;
      let cacheWriteStream: fs.WriteStream | null = null;
      let cacheFinalPaths: { filePath: string; metaPath: string } | null = null;
      let bytesWritten = 0;
      let streamAborted = false;

      if (canCache && target.cacheKey) {
        cacheFinalPaths = this.getCachePaths(target.cacheKey);
        if (cacheFinalPaths && this.cacheDir) {
          fs.mkdirSync(this.cacheDir, { recursive: true });
          cachePartPath = `${cacheFinalPaths.filePath}.${crypto.randomBytes(4).toString('hex')}.part`;
          cacheWriteStream = fs.createWriteStream(cachePartPath);
        }
      }

      const cleanupPart = () => {
        streamAborted = true;
        if (cacheWriteStream) {
          cacheWriteStream.destroy();
          cacheWriteStream = null;
        }
        if (cachePartPath && fs.existsSync(cachePartPath)) {
          try {
            fs.unlinkSync(cachePartPath);
          } catch {
            // 忽略临时文件删除失败
          }
        }
      };

      const nodeStream = Readable.fromWeb(upstream.body as never);
      const destroyStream = () => {
        if (!nodeStream.readableEnded) {
          cleanupPart();
        }
        nodeStream.destroy();
      };
      req.on('close', destroyStream);
      res.on('close', destroyStream);

      if (cacheWriteStream) {
        nodeStream.on('data', (chunk: Buffer) => {
          bytesWritten += chunk.length;
          cacheWriteStream?.write(chunk);
        });
      }

      nodeStream.on('end', () => {
        if (cacheWriteStream && cachePartPath && cacheFinalPaths && !streamAborted) {
          const expectedLen = contentLength ? Number.parseInt(contentLength, 10) : 0;
          const lengthOk = expectedLen > 0 ? bytesWritten >= expectedLen : true;
          const sizeOk = bytesWritten >= this.minCacheBytes;
          cacheWriteStream.end(() => {
            if (lengthOk && sizeOk && fs.existsSync(cachePartPath!)) {
              try {
                fs.renameSync(cachePartPath!, cacheFinalPaths!.filePath);
                const meta: CacheMeta = {
                  mimeType: resolvedContentType,
                  size: bytesWritten,
                  lastAccessAt: Date.now(),
                };
                fs.writeFileSync(cacheFinalPaths!.metaPath, JSON.stringify(meta), 'utf8');
                this.pruneCacheIfNeeded();
              } catch {
                if (fs.existsSync(cachePartPath!)) {
                  try {
                    fs.unlinkSync(cachePartPath!);
                  } catch {
                    // ignore
                  }
                }
              }
            } else if (fs.existsSync(cachePartPath!)) {
              try {
                fs.unlinkSync(cachePartPath!);
              } catch {
                // ignore
              }
            }
          });
        }
      });

      nodeStream.on('error', () => {
        cleanupPart();
        if (!res.destroyed) res.end();
      });
      nodeStream.pipe(res);
    } catch {
      if (!res.headersSent) {
        res.writeHead(502);
        res.end('Upstream audio error');
      } else if (!res.destroyed) {
        res.end();
      }
    }
  }
}
