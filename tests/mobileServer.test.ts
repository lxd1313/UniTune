import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { AudioProxyServer } from '../src/electron/proxy/audioProxy';
import { MobileBridgeServer } from '../src/electron/server/mobileServer';
import type { MusicSourceAdapter } from '../src/electron/sources/base';
import { SourceRegistry } from '../src/electron/sources/registry';
import { AppStore } from '../src/electron/storage/appStore';
import { SecretStore } from '../src/electron/storage/secretStore';
import { CloudSyncService } from '../src/electron/sync/cloudSync';
import type { SourceId } from '../src/shared/types';

function makeStub(id: SourceId, overrides: Partial<MusicSourceAdapter>): MusicSourceAdapter {
  return {
    descriptor: {
      id,
      name: id,
      badge: id,
      badgeColor: '#000',
      supportsLogin: false,
      supportsQrLogin: false,
      isFreePublic: true,
      description: '',
    },
    search: async () => [],
    getPlayableUrl: async () => ({ url: '', source: id, qualityLabel: '' }),
    getLyrics: async () => [],
    getAccountInfo: async () => ({ source: id, loggedIn: true }),
    logout: async () => ({ source: id, loggedIn: false }),
    ...overrides,
  };
}

describe('MobileBridgeServer 伴侣与独立服务端测试', () => {
  const dirs: string[] = [];
  const proxies: AudioProxyServer[] = [];
  const mobiles: MobileBridgeServer[] = [];

  afterEach(async () => {
    for (const m of mobiles) await m.stop();
    mobiles.length = 0;
    for (const p of proxies) await p.stop();
    proxies.length = 0;
    for (const d of dirs) fs.rmSync(d, { recursive: true, force: true });
    dirs.length = 0;
  });

  async function setup() {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'unitune-mobile-'));
    const distDir = path.join(dir, 'dist');
    fs.mkdirSync(distDir, { recursive: true });
    fs.writeFileSync(path.join(distDir, 'index.html'), '<html><body>UniTune</body></html>', 'utf8');
    fs.writeFileSync(path.join(dir, 'secret.txt'), 'TOP_SECRET', 'utf8');
    dirs.push(dir);

    const appStore = new AppStore(dir);
    const secretStore = new SecretStore(dir, {
      isAvailable: () => true,
      encryptString: (s) => Buffer.from(s, 'utf8'),
      decryptString: (b) => b.toString('utf8'),
    });
    const audioProxy = new AudioProxyServer();
    await audioProxy.start();
    proxies.push(audioProxy);

    const sampleAudio = path.join(dir, 'track.mp3');
    fs.writeFileSync(sampleAudio, Buffer.from('0123456789ABCDEF'));

    const qq = makeStub('qq', {
      search: async (q) => [
        {
          uid: 'qq:1',
          source: 'qq',
          sourceTrackId: '1',
          title: q,
          artists: ['测试歌手'],
          album: '专辑',
          durationSec: 180,
        },
      ],
      getPlayableUrl: async () => ({
        url: audioProxy.registerStream({ type: 'file', filePath: sampleAudio }),
        source: 'qq',
        qualityLabel: 'QQ 320',
      }),
    });

    const registry = new SourceRegistry({ appStore, secretStore, audioProxy }, [qq]);
    const cloudSync = new CloudSyncService();
    const mobile = new MobileBridgeServer({
      appStore,
      secretStore,
      audioProxy,
      registry,
      cloudSync,
      distDir,
      appVersion: '1.1.0',
    });
    mobiles.push(mobile);
    const status = await mobile.start(0);
    return { status, mobile };
  }

  it('1. /api/health 免鉴权放行，/api/rpc 强制校验 Bearer token 且拦截错误口令', async () => {
    const { status } = await setup();
    const base = `http://127.0.0.1:${status.port}`;

    expect(status.running).toBe(true);
    expect(status.token.length).toBeGreaterThanOrEqual(8);
    expect(status.qrDataUrl).toContain('data:image/png;base64,');

    const health = await fetch(`${base}/api/health`);
    expect(health.status).toBe(200);
    expect(await health.json()).toMatchObject({ ok: true, version: '1.1.0' });

    const noAuth = await fetch(`${base}/api/rpc`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ method: 'getConfig', args: [] }),
    });
    expect(noAuth.status).toBe(401);

    const badAuth = await fetch(`${base}/api/rpc`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer wrong-token',
      },
      body: JSON.stringify({ method: 'getConfig', args: [] }),
    });
    expect(badAuth.status).toBe(401);

    const okRes = await fetch(`${base}/api/rpc`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${status.token}`,
      },
      body: JSON.stringify({ method: 'search', args: ['晴天'] }),
    });
    expect(okRes.status).toBe(200);
    const payload = (await okRes.json()) as { ok: boolean; result: { tracks: Array<{ title: string }> } };
    expect(payload.ok).toBe(true);
    expect(payload.result.tracks[0].title).toBe('晴天');
  });

  it('2. getPlayableStream 重写为服务端相对路径，且 /stream 完整透传 Range 206；静态服务防路径穿越', async () => {
    const { status } = await setup();
    const base = `http://127.0.0.1:${status.port}`;

    const streamRpc = await fetch(`${base}/api/rpc`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${status.token}`,
      },
      body: JSON.stringify({
        method: 'getPlayableStream',
        args: [
          {
            uid: 'qq:1',
            source: 'qq',
            sourceTrackId: '1',
            title: '晴天',
            artists: ['周杰伦'],
            album: '叶惠美',
            durationSec: 269,
          },
          false,
        ],
      }),
    });
    const streamJson = (await streamRpc.json()) as {
      ok: boolean;
      result: { url: string };
    };
    expect(streamJson.ok).toBe(true);
    expect(streamJson.result.url).toMatch(/^\/stream\/[a-f0-9]+\?token=/);

    const unauthStream = await fetch(`${base}${streamJson.result.url.split('?')[0]}`);
    expect(unauthStream.status).toBe(401);

    const rangeRes = await fetch(`${base}${streamJson.result.url}`, {
      headers: { Range: 'bytes=2-6' },
    });
    expect(rangeRes.status).toBe(206);
    expect(rangeRes.headers.get('content-range')).toBe('bytes 2-6/16');
    expect(await rangeRes.text()).toBe('23456');

    const traversal = await fetch(`${base}/..%2Fsecret.txt`);
    expect([403, 404]).toContain(traversal.status);
    expect(await traversal.text()).not.toContain('TOP_SECRET');
  });
});
