import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { AudioProxyServer } from '../src/electron/proxy/audioProxy';

describe('AudioProxyServer', () => {
  const cleanups: Array<() => Promise<void> | void> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      await cleanups.pop()?.();
    }
  });

  it('本地文件流支持 Range 分片与 CORS 响应头，非法 token 返回 404', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'unitune-proxy-'));
    cleanups.push(() => fs.rmSync(dir, { recursive: true, force: true }));

    const filePath = path.join(dir, 'demo.mp3');
    fs.writeFileSync(filePath, '0123456789ABCDEF');

    const proxy = new AudioProxyServer();
    const port = await proxy.start();
    cleanups.push(() => proxy.stop());

    const streamUrl = proxy.registerStream({ type: 'file', filePath });
    const res = await fetch(streamUrl, {
      headers: { Range: 'bytes=4-9' },
    });

    expect(res.status).toBe(206);
    expect(res.headers.get('access-control-allow-origin')).toBe('*');
    expect(res.headers.get('content-range')).toBe('bytes 4-9/16');
    expect(await res.text()).toBe('456789');

    const missing = await fetch(`http://127.0.0.1:${port}/stream/deadbeef`);
    expect(missing.status).toBe(404);
  });

  it('远程音频流透传自定义 Referer 与 Range 响应', async () => {
    let seenReferer = '';
    const upstream = http.createServer((req, res) => {
      seenReferer = String(req.headers.referer ?? '');
      const body = Buffer.from('AUDIO_STREAM_PAYLOAD');
      if (req.headers.range === 'bytes=0-4') {
        res.writeHead(206, {
          'Content-Type': 'audio/mpeg',
          'Content-Range': `bytes 0-4/${body.length}`,
          'Content-Length': '5',
        });
        res.end(body.subarray(0, 5));
        return;
      }
      res.writeHead(200, { 'Content-Type': 'audio/mpeg' });
      res.end(body);
    });

    await new Promise<void>((resolve) => upstream.listen(0, '127.0.0.1', resolve));
    const addr = upstream.address() as { port: number };
    cleanups.push(() => new Promise<void>((resolve) => upstream.close(() => resolve())));

    const proxy = new AudioProxyServer();
    await proxy.start();
    cleanups.push(() => proxy.stop());

    const proxiedUrl = proxy.registerStream({
      type: 'remote',
      url: `http://127.0.0.1:${addr.port}/song.mp3`,
      headers: { Referer: 'https://y.qq.com/' },
    });

    const res = await fetch(proxiedUrl, { headers: { Range: 'bytes=0-4' } });
    expect(res.status).toBe(206);
    expect(seenReferer).toBe('https://y.qq.com/');
    expect(await res.text()).toBe('AUDIO');
  });
});
