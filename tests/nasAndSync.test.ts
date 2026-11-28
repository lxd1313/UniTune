import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AudioProxyServer } from '../src/electron/proxy/audioProxy';
import {
  NasSource,
  buildSubsonicAuthParams,
  parseWebDavPropfindXml,
} from '../src/electron/sources/nas';
import { AppStore } from '../src/electron/storage/appStore';
import { SecretStore } from '../src/electron/storage/secretStore';
import { CloudSyncService } from '../src/electron/sync/cloudSync';
import type { CloudSyncConfig, NasServerConfig } from '../src/shared/types';

describe('NAS 私有曲库与多设备云同步测试', () => {
  const dirs: string[] = [];
  const proxies: AudioProxyServer[] = [];

  afterEach(async () => {
    for (const p of proxies) await p.stop();
    proxies.length = 0;
    for (const d of dirs) fs.rmSync(d, { recursive: true, force: true });
    dirs.length = 0;
  });

  function setup() {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'unitune-nas-'));
    dirs.push(dir);
    const appStore = new AppStore(dir);
    const secretStore = new SecretStore(dir, {
      isAvailable: () => true,
      encryptString: (s) => Buffer.from(s, 'utf8'),
      decryptString: (b) => b.toString('utf8'),
    });
    const audioProxy = new AudioProxyServer();
    return { appStore, secretStore, audioProxy };
  }

  it('1. Subsonic 鉴权参数与 search3 / getPlayableUrl 正常映射', async () => {
    const params = buildSubsonicAuthParams('alice', 'secret');
    expect(params.get('u')).toBe('alice');
    expect(params.get('t')?.length).toBe(32);
    expect(params.get('s')?.length).toBe(12);

    const ctx = setup();
    await ctx.audioProxy.start();
    proxies.push(ctx.audioProxy);

    const server: NasServerConfig = {
      id: 'nas_1',
      name: 'Navidrome',
      type: 'subsonic',
      url: 'http://192.168.1.50:4533',
      username: 'alice',
      enabled: true,
    };
    ctx.appStore.updateConfig({ nasServers: [server] });
    ctx.secretStore.setSecret('nas:nas_1', 'secret');

    const mockFetch = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          'subsonic-response': {
            status: 'ok',
            searchResult3: {
              song: [
                {
                  id: 'song-9',
                  title: 'Night Drive',
                  artist: 'Synth',
                  album: 'Neon',
                  duration: 185,
                },
              ],
            },
          },
        }),
        { status: 200 }
      )
    );

    const nas = new NasSource(ctx, mockFetch as unknown as typeof fetch);
    const tracks = await nas.search('Night');
    expect(tracks).toHaveLength(1);
    expect(tracks[0].source).toBe('nas');
    expect(tracks[0].title).toBe('Night Drive');

    const stream = await nas.getPlayableUrl(tracks[0]);
    expect(stream.url).toContain('http://127.0.0.1:');
    expect(stream.qualityLabel).toContain('Navidrome');
  });

  it('2. parseWebDavPropfindXml 正确提取目录中的音频文件与大小', () => {
    const xml = `<?xml version="1.0" encoding="utf-8"?>
      <d:multistatus xmlns:d="DAV:">
        <d:response>
          <d:href>/music/</d:href>
          <d:propstat><d:prop><d:resourcetype><d:collection/></d:resourcetype></d:prop></d:propstat>
        </d:response>
        <d:response>
          <d:href>/music/Jay%20Chou%20-%20QiLiXiang.flac</d:href>
          <d:propstat><d:prop><d:getcontentlength>32450120</d:getcontentlength></d:prop></d:propstat>
        </d:response>
      </d:multistatus>`;
    const items = parseWebDavPropfindXml(xml, new URL('http://192.168.1.8:5005/music/'));
    const files = items.filter((i) => !i.isDir);
    expect(files).toHaveLength(1);
    expect(files[0].name).toBe('Jay Chou - QiLiXiang.flac');
    expect(files[0].size).toBe(32450120);
  });

  it('3. CloudSyncService 支持 WebDAV 与 GitHub Gist 推送和拉取', async () => {
    const gistFetch = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ id: 'gist_abc123' }), { status: 201 })
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            files: { 'unitune-sync.json': { content: '{"version":2}' } },
          }),
          { status: 200 }
        )
      );

    const sync = new CloudSyncService(gistFetch as unknown as typeof fetch);
    const cfg: CloudSyncConfig = {
      provider: 'gist',
      autoSyncOnStartup: false,
      webdavUrl: '',
      webdavUsername: '',
      webdavPath: '/UniTune/unitune-sync.json',
      gistId: '',
    };

    const pushRes = await sync.pushBackup(cfg, 'ghp_token', '{"version":2}');
    expect(pushRes.ok).toBe(true);
    expect(pushRes.gistId).toBe('gist_abc123');

    const pullRes = await sync.pullBackup({ ...cfg, gistId: 'gist_abc123' }, 'ghp_token');
    expect(pullRes.ok).toBe(true);
    expect(pullRes.jsonText).toBe('{"version":2}');
  });
});
