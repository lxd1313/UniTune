import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';

export type ProxyTarget =
  | {
      type: 'remote';
      url: string;
      headers?: Record<string, string>;
      mimeType?: string;
    }
  | {
      type: 'file';
      filePath: string;
      mimeType?: string;
    };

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

/**
 * 本地 HTTP 流式音频代理，解决平台 Referer/Cookie 防盗链、Range 拖动与 Web Audio CORS 限制
 */
export class AudioProxyServer {
  private server: http.Server | null = null;
  private port = 0;
  private readonly registry = new Map<string, ProxyTarget>();
  private readonly coverDir = path.join(os.tmpdir(), 'unitune-covers');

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

      const responseHeaders: Record<string, string> = {
        'Content-Type':
          target.mimeType ?? upstream.headers.get('content-type') ?? 'audio/mpeg',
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

      const nodeStream = Readable.fromWeb(upstream.body as never);
      const destroyStream = () => nodeStream.destroy();
      req.on('close', destroyStream);
      res.on('close', destroyStream);
      nodeStream.on('error', () => {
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
