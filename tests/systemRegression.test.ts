import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { AudioProxyServer } from '../src/electron/proxy/audioProxy';
import { sanitizeDisplayName, type MusicSourceAdapter } from '../src/electron/sources/base';
import { SourceRegistry } from '../src/electron/sources/registry';
import { AppStore } from '../src/electron/storage/appStore';
import { SecretStore } from '../src/electron/storage/secretStore';
import {
  BUILTIN_SKINS,
  SKIN_TEMPLATE_JSON,
  parseCustomSkinJson,
} from '../src/renderer/skins/catalog';
import type { SourceId } from '../src/shared/types';

function makeStubAdapter(
  id: SourceId,
  overrides: Partial<MusicSourceAdapter>
): MusicSourceAdapter {
  return {
    descriptor: {
      id,
      name: id === 'qq' ? 'QQ 音乐' : id === 'netease' ? '网易云音乐' : id,
      badge: id,
      badgeColor: '#000',
      supportsLogin: true,
      supportsQrLogin: true,
      isFreePublic: false,
      description: '',
    },
    search: async () => [],
    getPlayableUrl: async () => ({ url: '', source: id, qualityLabel: '' }),
    getLyrics: async () => [],
    getAccountInfo: async () => ({ source: id, loggedIn: false }),
    logout: async () => ({ source: id, loggedIn: false }),
    ...overrides,
  };
}

describe('系统级回归测试', () => {
  const dirs: string[] = [];
  const proxies: AudioProxyServer[] = [];

  afterEach(async () => {
    for (const p of proxies) await p.stop();
    proxies.length = 0;
    for (const d of dirs) fs.rmSync(d, { recursive: true, force: true });
    dirs.length = 0;
  });

  function setup() {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'unitune-sysreg-'));
    dirs.push(dir);
    const appStore = new AppStore(dir);
    const secretStore = new SecretStore(dir, {
      isAvailable: () => true,
      encryptString: (s) => Buffer.from(s, 'utf8'),
      decryptString: (b) => b.toString('utf8'),
    });
    const audioProxy = new AudioProxyServer();
    return { dir, appStore, secretStore, audioProxy };
  }

  it('1. 单平台同步歌单不会覆盖其余已登录平台歌单缓存', async () => {
    const ctx = setup();
    const qqPlaylists = [
      {
        uid: 'qq:101',
        source: 'qq' as const,
        sourcePlaylistId: '101',
        name: 'QQ 我喜欢',
        trackCount: 18,
      },
    ];
    const neteasePlaylists = [
      {
        uid: 'netease:202',
        source: 'netease' as const,
        sourcePlaylistId: '202',
        name: '网易云红心',
        trackCount: 25,
      },
    ];

    ctx.appStore.setRemotePlaylistsCache('qq', qqPlaylists);

    const qq = makeStubAdapter('qq', {
      getUserPlaylists: async () => qqPlaylists,
    });
    const netease = makeStubAdapter('netease', {
      getUserPlaylists: async () => {
        ctx.appStore.setRemotePlaylistsCache('netease', neteasePlaylists);
        return neteasePlaylists;
      },
    });

    const registry = new SourceRegistry(ctx, [qq, netease]);
    const merged = await registry.syncRemotePlaylists('netease');

    expect(merged.map((p) => p.uid)).toEqual(['qq:101', 'netease:202']);
  });

  it('2. 状态检测超时或抛错时保留本地已加密登录态不误判掉线', async () => {
    const ctx = setup();
    ctx.secretStore.set('qq', {
      cookie: 'uin=123456; qm_keyst=valid-token',
      userId: '123456',
      nickname: '我的QQ昵称',
      vipLabel: '绿钻 VIP',
      updatedAt: 1700000000000,
    });
    ctx.secretStore.set('netease', {
      cookie: 'MUSIC_U=valid-ncm',
      userId: '9988',
      nickname: '示例乐迷',
      vipLabel: '黑胶 VIP',
      updatedAt: 1700000000000,
    });

    const qq = makeStubAdapter('qq', {
      getAccountInfo: async () => {
        throw new Error('模拟接口异常');
      },
    });
    const netease = makeStubAdapter('netease', {
      getAccountInfo: async () => ({
        source: 'netease',
        loggedIn: true,
        userId: '9988',
        nickname: '示例乐迷',
      }),
    });

    const registry = new SourceRegistry(ctx, [qq, netease]);
    const accounts = await registry.getAllAccounts();

    expect(accounts.find((a) => a.source === 'qq')?.loggedIn).toBe(true);
    expect(accounts.find((a) => a.source === 'qq')?.nickname).toBe('我的QQ昵称');
    expect(accounts.find((a) => a.source === 'netease')?.loggedIn).toBe(true);
  });

  it('3. sanitizeDisplayName 正确兜底不可见空白昵称并保留正常中英文', () => {
    expect(sanitizeDisplayName('', 'QQ音乐用户')).toBe('QQ音乐用户');
    expect(sanitizeDisplayName('   　 ', 'QQ音乐用户')).toBe('QQ音乐用户');
    expect(sanitizeDisplayName('\u200B\uFEFF\u3164', 'QQ用户_1234')).toBe('QQ用户_1234');
    expect(sanitizeDisplayName('  示例乐迷  ', '网易云用户')).toBe('示例乐迷');
    expect(sanitizeDisplayName('Jay Chou', 'QQ音乐用户')).toBe('Jay Chou');
  });

  it('4. 皮肤目录不少于 12 套，且 parseCustomSkinJson 能安全解析并拦截 CSS 注入', () => {
    expect(BUILTIN_SKINS.length).toBeGreaterThanOrEqual(12);

    const parsed = parseCustomSkinJson(SKIN_TEMPLATE_JSON);
    expect(parsed.isCustom).toBe(true);
    expect(parsed.id).toBe('custom-my-custom-ocean');
    expect(parsed.vars.accent).toBe('#22d3ee');

    expect(() =>
      parseCustomSkinJson(
        JSON.stringify({
          name: '恶意皮肤',
          vars: { bgApp: '#000; background-image: url(https://evil.test/x)' },
        })
      )
    ).toThrow();

    expect(() => parseCustomSkinJson('{not-valid-json')).toThrow();
  });

  it('5. AppStore 正确持久化 skinId、customSkins 与备份导出导入往返', () => {
    const { dir, appStore } = setup();
    const customSkin = parseCustomSkinJson(SKIN_TEMPLATE_JSON);
    appStore.updateConfig({
      skinId: customSkin.id,
      customSkins: [customSkin],
    });

    const backupJson = appStore.exportBackup();
    const store2 = new AppStore(dir);
    expect(store2.getConfig().skinId).toBe(customSkin.id);
    expect(store2.getConfig().customSkins?.length).toBe(1);

    const dir2 = fs.mkdtempSync(path.join(os.tmpdir(), 'unitune-restore-'));
    dirs.push(dir2);
    const store3 = new AppStore(dir2);
    expect(store3.importBackup(backupJson)).toBe(true);
    expect(store3.getConfig().skinId).toBe(customSkin.id);
  });

  it('6. AudioProxyServer 对本地文件发起 HEAD + Range 请求返回 206 且无响应体', async () => {
    const { dir, audioProxy } = setup();
    proxies.push(audioProxy);
    const port = await audioProxy.start();

    const sampleFile = path.join(dir, 'sample.mp3');
    fs.writeFileSync(sampleFile, Buffer.from('0123456789ABCDEF'));
    const streamUrl = audioProxy.registerStream({
      type: 'file',
      filePath: sampleFile,
    });

    expect(port).toBeGreaterThan(0);
    const headRes = await fetch(streamUrl, {
      method: 'HEAD',
      headers: { Range: 'bytes=0-4' },
    });
    expect(headRes.status).toBe(206);
    expect(headRes.headers.get('content-range')).toBe('bytes 0-4/16');
    expect(await headRes.text()).toBe('');
  });
});
