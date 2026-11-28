import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { AudioProxyServer } from '../src/electron/proxy/audioProxy';

describe('AudioProxyServer 边听边存本地缓存测试', () => {
  const dirs: string[] = [];
  const proxies: AudioProxyServer[] = [];
  const servers: http.Server[] = [];

  afterEach(async () => {
    for (const p of proxies) await p.stop();
    proxies.length = 0;
    for (const s of servers) {
      await new Promise<void>((resolve) => s.close(() => resolve()));
    }
    servers.length = 0;
    for (const d of dirs) fs.rmSync(d, { recursive: true, force: true });
    dirs.length = 0;
  });

  async function startUpstream(payload: Buffer) {
    let hitCount = 0;
    const srv = http.createServer((req, res) => {
      hitCount += 1;
      res.writeHead(200, {
        'Content-Type': 'audio/mpeg',
        'Content-Length': String(payload.length),
      });
      if (req.method !== 'HEAD') {
        res.end(payload);
      } else {
        res.end();
      }
    });
    await new Promise<void>((resolve) => srv.listen(0, '127.0.0.1', () => resolve()));
    servers.push(srv);
    const addr = srv.address() as { port: number };
    return {
      url: `http://127.0.0.1:${addr.port}/song.mp3`,
      getHits: () => hitCount,
    };
  }

  it('1. 首次请求自动落盘缓存，断网/关闭上游后依然可命中缓存并支持 Range 206', async () => {
    const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), 'unitune-cache-'));
    dirs.push(cacheDir);

    const payload = Buffer.from('ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789');
    const upstream = await startUpstream(payload);

    const proxy = new AudioProxyServer({
      cacheDir,
      getCacheConfig: () => ({ enabled: true, maxSizeMb: 128 }),
      minCacheBytes: 10,
    });
    proxies.push(proxy);
    await proxy.start();

    const streamUrl = proxy.registerStream({
      type: 'remote',
      url: upstream.url,
    });
    proxy.attachCacheKey(streamUrl, 'qq:1001:high');

    const firstRes = await fetch(streamUrl);
    expect(firstRes.status).toBe(200);
    expect(await firstRes.text()).toBe(payload.toString());
    expect(upstream.getHits()).toBe(1);

    // 等待异步写盘完成
    await new Promise((r) => setTimeout(r, 80));
    expect(proxy.hasCachedAudio('qq:1001:high')).toBe(true);
    expect(proxy.getCacheStats().fileCount).toBe(1);

    // 关闭上游服务器模拟断网
    const srv = servers.pop()!;
    await new Promise<void>((resolve) => srv.close(() => resolve()));

    const rangeRes = await fetch(streamUrl, {
      headers: { Range: 'bytes=0-4' },
    });
    expect(rangeRes.status).toBe(206);
    expect(rangeRes.headers.get('content-range')).toBe(`bytes 0-4/${payload.length}`);
    expect(await rangeRes.text()).toBe('ABCDE');

    const cleared = proxy.clearCache();
    expect(cleared.fileCount).toBe(0);
    expect(cleared.totalBytes).toBe(0);
  });
});
