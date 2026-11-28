import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { AudioProxyServer } from '../src/electron/proxy/audioProxy';
import type { MusicSourceAdapter } from '../src/electron/sources/base';
import { SourceRegistry } from '../src/electron/sources/registry';
import { AppStore } from '../src/electron/storage/appStore';
import { SecretStore } from '../src/electron/storage/secretStore';
import { clampEqGain, EQ_FREQUENCIES } from '../src/shared/eqPresets';
import { findActiveLyricIndex } from '../src/shared/lyrics';
import { exportTracksToM3u8, parseM3u8ToTracks } from '../src/shared/m3u8';
import { groupSearchResults } from '../src/shared/searchGroup';
import type { SourceId, Track } from '../src/shared/types';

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

describe('歌词跨源补词、批量替补、M3U8、搜索折叠与 EQ 预设测试', () => {
  const dirs: string[] = [];

  afterEach(() => {
    for (const d of dirs) fs.rmSync(d, { recursive: true, force: true });
    dirs.length = 0;
  });

  function setup() {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'unitune-v2-reg-'));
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

  it('1. 原源无歌词时自动跨平台匹配并补齐歌词', async () => {
    const ctx = setup();
    const localTrack: Track = {
      uid: 'local:1',
      source: 'local',
      sourceTrackId: '1',
      title: '晴天',
      artists: ['周杰伦'],
      album: '叶惠美',
      durationSec: 269,
    };

    const local = makeStub('local', { getLyrics: async () => [] });
    const netease = makeStub('netease', {
      search: async () => [{ ...localTrack, uid: 'netease:186016', source: 'netease', sourceTrackId: '186016' }],
      getLyrics: async () => [{ timeSec: 12, text: '故事的小黄花' }],
    });

    const registry = new SourceRegistry(ctx, [local, netease]);
    const lyrics = await registry.getLyrics(localTrack);
    expect(lyrics).toHaveLength(1);
    expect(lyrics[0].text).toBe('故事的小黄花');
  });

  it('2. batchReplaceCustomPlaylist 批量替补歌单中的不可播曲目', async () => {
    const ctx = setup();
    const mix = ctx.appStore.createCustomPlaylist('待修复歌单');
    const badTrack: Track = {
      uid: 'netease:555',
      source: 'netease',
      sourceTrackId: '555',
      title: '七里香',
      artists: ['周杰伦'],
      album: '七里香',
      durationSec: 299,
      playable: false,
    };
    ctx.appStore.addTrackToCustomPlaylist(mix.uid, badTrack);

    const netease = makeStub('netease', {});
    const qq = makeStub('qq', {
      search: async () => [
        {
          uid: 'qq:888',
          source: 'qq',
          sourceTrackId: '888',
          title: '七里香',
          artists: ['周杰伦'],
          album: '七里香',
          durationSec: 299,
          playable: true,
        },
      ],
      getPlayableUrl: async () => ({
        url: 'http://127.0.0.1:9999/stream/ok',
        source: 'qq',
        qualityLabel: 'QQ 320',
        isTrial: false,
      }),
    });

    const registry = new SourceRegistry(ctx, [netease, qq]);
    const res = await registry.batchReplaceCustomPlaylist(mix.uid);
    expect(res.checked).toBe(1);
    expect(res.replaced).toBe(1);
    expect(res.updatedPlaylist.tracks?.[0].uid).toBe('qq:888');
  });

  it('3. M3U8 导出与导入往返（含普通路径兼容）', () => {
    const tracks: Track[] = [
      {
        uid: 'qq:1',
        source: 'qq',
        sourceTrackId: '1',
        title: '夜曲',
        artists: ['周杰伦'],
        album: '十一月的萧邦',
        durationSec: 226,
      },
    ];
    const m3u8 = exportTracksToM3u8('我的歌单', tracks);
    const parsed = parseM3u8ToTracks(m3u8);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].uid).toBe('qq:1');
    expect(parsed[0].title).toBe('夜曲');

    const plain = '#EXTM3U\n#EXTINF:200,歌手 - 歌名\nD:\\Music\\song.mp3\n';
    const plainParsed = parseM3u8ToTracks(plain);
    expect(plainParsed[0].source).toBe('local');
    expect(plainParsed[0].title).toBe('歌名');
  });

  it('4. findActiveLyricIndex 偏移计算、groupSearchResults 折叠与 EQ 限幅', () => {
    const lines = [
      { timeSec: 10, text: 'A' },
      { timeSec: 20, text: 'B' },
    ];
    expect(findActiveLyricIndex(lines, 18, 0)).toBe(0);
    expect(findActiveLyricIndex(lines, 18, 3)).toBe(1);

    const groups = groupSearchResults(
      [
        { uid: 'kugou:1', source: 'kugou', sourceTrackId: '1', title: '晴天', artists: ['周杰伦'], album: '', durationSec: 269 },
        { uid: 'qq:2', source: 'qq', sourceTrackId: '2', title: '晴天 (Live)', artists: ['周杰伦'], album: '', durationSec: 269 },
      ],
      ['qq', 'kugou']
    );
    expect(groups).toHaveLength(1);
    expect(groups[0].primary.source).toBe('qq');
    expect(groups[0].alternatives).toHaveLength(1);

    expect(EQ_FREQUENCIES).toHaveLength(10);
    expect(clampEqGain(20)).toBe(12);
    expect(clampEqGain(-15)).toBe(-12);
  });
});
