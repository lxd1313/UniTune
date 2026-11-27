import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AudioProxyServer } from '../src/electron/proxy/audioProxy';
import {
  decodeHtmlEntities,
  probeRemoteAudioValidity,
  type MusicSourceAdapter,
} from '../src/electron/sources/base';
import { NeteaseSource } from '../src/electron/sources/netease';
import { SourceRegistry } from '../src/electron/sources/registry';
import { AppStore } from '../src/electron/storage/appStore';
import { SecretStore } from '../src/electron/storage/secretStore';
import type { SourceId, Track } from '../src/shared/types';

describe('网易云播放直链与下线语音拦截回归测试', () => {
  const dirs: string[] = [];
  const proxies: AudioProxyServer[] = [];

  afterEach(async () => {
    vi.unstubAllGlobals();
    for (const p of proxies) await p.stop();
    proxies.length = 0;
    for (const d of dirs) fs.rmSync(d, { recursive: true, force: true });
    dirs.length = 0;
  });

  async function setup() {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'unitune-playfix-'));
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
    return { appStore, secretStore, audioProxy };
  }

  const sampleTrack: Track = {
    uid: 'netease:1922888354',
    source: 'netease',
    sourceTrackId: '1922888354',
    title: '苦茶子',
    artists: ['Starling8'],
    album: '埋汰',
    durationSec: 171,
  };

  it('1. NeteaseSource 显式使用 weapi 获取完整直链，并在 weapi 失败时自动降级到 api / song_url', async () => {
    const ctx = await setup();
    const songUrlV1 = vi
      .fn()
      .mockRejectedValueOnce(new Error('weapi error'))
      .mockResolvedValueOnce({
        status: 200,
        body: {
          data: [
            {
              url: 'http://m701.music.126.net/full-audio.mp3',
              level: 'exhigh',
              size: 6_834_285,
              time: 170_796,
              freeTrialInfo: null,
            },
          ],
        },
      });

    const netease = new NeteaseSource(ctx, { song_url_v1: songUrlV1 });
    const stream = await netease.getPlayableUrl(sampleTrack, 'high');

    expect(songUrlV1).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ id: '1922888354', level: 'exhigh', crypto: 'weapi' })
    );
    expect(songUrlV1).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ id: '1922888354', level: 'exhigh', crypto: 'api' })
    );
    expect(stream.url).toContain('http://127.0.0.1:');
    expect(stream.isTrial).toBe(false);
    expect(stream.qualityLabel).toBe('网易云 exhigh');
  });

  it('2. 高品返回 freeTrialInfo 试听时继续向下探测低档完整版；全档仅试听时标 isTrial: true', async () => {
    const ctx = await setup();
    const songUrlV1 = vi.fn().mockImplementation(async (q) => {
      if (q?.crypto !== 'weapi') return { status: 200, body: { data: [] } };
      if (q.level === 'exhigh' || q.level === 'higher') {
        return {
          status: 200,
          body: {
            data: [
              {
                url: 'http://m701.music.126.net/trial-30s.mp3',
                level: q.level,
                size: 480_000,
                time: 30_000,
                freeTrialInfo: { start: 0, end: 30 },
              },
            ],
          },
        };
      }
      return {
        status: 200,
        body: {
          data: [
            {
              url: 'http://m701.music.126.net/standard-full.mp3',
              level: 'standard',
              size: 2_733_741,
              time: 170_796,
              freeTrialInfo: null,
            },
          ],
        },
      };
    });

    const netease = new NeteaseSource(ctx, { song_url_v1: songUrlV1 });
    const full = await netease.getPlayableUrl(sampleTrack, 'high');
    expect(full.isTrial).toBe(false);
    expect(full.qualityLabel).toBe('网易云 standard');

    const onlyTrialV1 = vi.fn().mockResolvedValue({
      status: 200,
      body: {
        data: [
          {
            url: 'http://m701.music.126.net/trial-only.mp3',
            level: 'standard',
            size: 480_000,
            time: 30_000,
            freeTrialInfo: { start: 0, end: 30 },
          },
        ],
      },
    });
    const neteaseTrialOnly = new NeteaseSource(ctx, { song_url_v1: onlyTrialV1 });
    const trialRes = await neteaseTrialOnly.getPlayableUrl(sampleTrack, 'standard');
    expect(trialRes.isTrial).toBe(true);
    expect(trialRes.qualityLabel).toContain('试听片段');
  });

  it('3. NeteaseSource 拦截 5 秒/80KB 的非试听异常短语音流', async () => {
    const ctx = await setup();
    const songUrlV1 = vi.fn().mockResolvedValue({
      status: 200,
      body: {
        data: [
          {
            url: 'http://m701.music.126.net/offline-notice.mp3',
            level: 'standard',
            size: 81_000,
            time: 5_000,
            freeTrialInfo: null,
          },
        ],
      },
    });
    const netease = new NeteaseSource(ctx, { song_url_v1: songUrlV1 });
    const res = await netease.getPlayableUrl(sampleTrack, 'standard');
    expect(res.url).toBe('');
  });

  it('4. probeRemoteAudioValidity 拦截酷我 81KB 版权下线语音与 HTML 错误页，放行正常音频和 405', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(null, {
          status: 200,
          headers: { 'content-type': 'audio/mpeg', 'content-length': '81629' },
        })
      )
      .mockResolvedValueOnce(
        new Response(null, {
          status: 200,
          headers: { 'content-type': 'text/html; charset=utf-8', 'content-length': '450000' },
        })
      )
      .mockResolvedValueOnce(
        new Response(null, {
          status: 200,
          headers: { 'content-type': 'audio/mpeg', 'content-length': '4200000' },
        })
      )
      .mockResolvedValueOnce(new Response(null, { status: 405 }));

    vi.stubGlobal('fetch', fetchMock);

    const shortOffline = await probeRemoteAudioValidity('https://kw.test/1.mp3', {}, 170);
    expect(shortOffline.ok).toBe(false);
    expect(shortOffline.reason).toContain('下线提示语音');

    const htmlErr = await probeRemoteAudioValidity('https://kw.test/2.mp3', {}, 170);
    expect(htmlErr.ok).toBe(false);

    const validAudio = await probeRemoteAudioValidity('https://kw.test/3.mp3', {}, 170);
    expect(validAudio.ok).toBe(true);

    const methodNotAllowed = await probeRemoteAudioValidity('https://kw.test/4.mp3', {}, 170);
    expect(methodNotAllowed.ok).toBe(true);
  });

  it('5. decodeHtmlEntities 正确清理酷我歌名中的 &nbsp; 等实体', () => {
    expect(decodeHtmlEntities('苦茶子&nbsp;-&nbsp;苦茶子&nbsp;-&nbsp;Starling8')).toBe(
      '苦茶子 - 苦茶子 - Starling8'
    );
    expect(decodeHtmlEntities('Rock &amp; Roll &quot;Live&quot;')).toBe(
      'Rock & Roll "Live"'
    );
  });

  it('6. 主平台仅返回试听片段时自动切到另一平台完整版；无完整版时兜底保留主平台试听', async () => {
    const ctx = await setup();
    const makeAdapter = (
      id: SourceId,
      overrides: Partial<MusicSourceAdapter>
    ): MusicSourceAdapter => ({
      descriptor: {
        id,
        name: id,
        badge: id,
        badgeColor: '#000',
        supportsLogin: false,
        supportsQrLogin: false,
        isFreePublic: false,
        description: '',
      },
      search: async () => [],
      getPlayableUrl: async () => ({ url: '', source: id, qualityLabel: '' }),
      getLyrics: async () => [],
      getAccountInfo: async () => ({ source: id, loggedIn: true }),
      logout: async () => ({ source: id, loggedIn: false }),
      ...overrides,
    });

    const neteaseTrial = makeAdapter('netease', {
      getPlayableUrl: async () => ({
        url: 'http://127.0.0.1:1/trial.mp3',
        source: 'netease',
        qualityLabel: '网易云 standard（试听片段）',
        isTrial: true,
      }),
    });
    const qqFull = makeAdapter('qq', {
      search: async () => [{ ...sampleTrack, uid: 'qq:999', source: 'qq', sourceTrackId: '999' }],
      getPlayableUrl: async () => ({
        url: 'http://127.0.0.1:1/qq-full.mp3',
        source: 'qq',
        qualityLabel: 'QQ 320',
        isTrial: false,
      }),
    });

    const reg1 = new SourceRegistry(ctx, [neteaseTrial, qqFull]);
    const res1 = await reg1.getPlayableStream(sampleTrack, true);
    expect(res1.source).toBe('qq');
    expect(res1.replacedFrom).toBe('netease');

    const qqEmpty = makeAdapter('qq', { search: async () => [] });
    const reg2 = new SourceRegistry(ctx, [neteaseTrial, qqEmpty]);
    const res2 = await reg2.getPlayableStream(sampleTrack, true);
    expect(res2.source).toBe('netease');
    expect(res2.isTrial).toBe(true);
  });
});
