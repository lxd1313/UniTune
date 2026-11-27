import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { AudioProxyServer } from '../src/electron/proxy/audioProxy';
import type { MusicSourceAdapter } from '../src/electron/sources/base';
import { SourceRegistry } from '../src/electron/sources/registry';
import { AppStore } from '../src/electron/storage/appStore';
import { SecretStore } from '../src/electron/storage/secretStore';
import type { SourceId, Track } from '../src/shared/types';

function makeFakeAdapter(
  id: SourceId,
  overrides: Partial<MusicSourceAdapter>
): MusicSourceAdapter {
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
    getPlayableUrl: async () => ({ url: '', source: id, qualityLabel: '不可用' }),
    getLyrics: async () => [],
    getAccountInfo: async () => ({ source: id, loggedIn: true }),
    logout: async () => ({ source: id, loggedIn: false }),
    ...overrides,
  };
}

describe('SourceRegistry', () => {
  const dirs: string[] = [];

  afterEach(() => {
    for (const d of dirs) fs.rmSync(d, { recursive: true, force: true });
    dirs.length = 0;
  });

  function setup() {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'unitune-reg-'));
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

  it('并发搜歌时单源抛错不影响其他音源返回结果，且过滤禁用音源', async () => {
    const ctx = setup();
    ctx.appStore.updateConfig({
      sourceSettings: {
        ...ctx.appStore.getConfig().sourceSettings,
        enabledSources: {
          ...ctx.appStore.getConfig().sourceSettings.enabledSources,
          kugou: false,
        },
      },
    });

    const netease = makeFakeAdapter('netease', {
      search: async () => {
        throw new Error('网络抖动');
      },
    });
    const qq = makeFakeAdapter('qq', {
      search: async () => [
        {
          uid: 'qq:1',
          source: 'qq',
          sourceTrackId: '1',
          title: '稻香',
          artists: ['周杰伦'],
          album: '魔杰座',
          durationSec: 223,
        },
      ],
    });
    const kugou = makeFakeAdapter('kugou', {
      search: async () => [
        {
          uid: 'kugou:2',
          source: 'kugou',
          sourceTrackId: '2',
          title: '不应出现的禁用意源结果',
          artists: ['测试'],
          album: '',
          durationSec: 100,
        },
      ],
    });

    const registry = new SourceRegistry(ctx, [netease, qq, kugou]);
    const res = await registry.search('稻香');
    expect(res.tracks.map((t) => t.uid)).toEqual(['qq:1']);
    expect(res.errors.netease).toContain('网络抖动');
  });

  it('原音源无播放直链时自动跨平台匹配并切到替补音源', async () => {
    const ctx = setup();
    const vipTrack: Track = {
      uid: 'netease:77',
      source: 'netease',
      sourceTrackId: '77',
      title: '七里香',
      artists: ['周杰伦'],
      album: '七里香',
      durationSec: 299,
    };

    const netease = makeFakeAdapter('netease', {
      getPlayableUrl: async () => ({
        url: '',
        source: 'netease',
        qualityLabel: '需VIP',
        errorReason: '无版权',
      }),
    });
    const qq = makeFakeAdapter('qq', {
      search: async () => [
        {
          uid: 'qq:88',
          source: 'qq',
          sourceTrackId: '88',
          title: '七里香',
          artists: ['周杰伦'],
          album: '七里香',
          durationSec: 300,
          playable: true,
        },
      ],
      getPlayableUrl: async () => ({
        url: 'http://127.0.0.1:9999/stream/abc',
        source: 'qq',
        qualityLabel: 'QQ 320',
      }),
    });

    const registry = new SourceRegistry(ctx, [netease, qq]);
    const stream = await registry.getPlayableStream(vipTrack, true);

    expect(stream.url).toBe('http://127.0.0.1:9999/stream/abc');
    expect(stream.source).toBe('qq');
    expect(stream.replacedFrom).toBe('netease');
    expect(stream.replacedTrack?.uid).toBe('qq:88');
  });
});
