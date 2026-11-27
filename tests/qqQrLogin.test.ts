import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mockQqApi = vi.hoisted(() => ({
  login_qr_create: vi.fn(),
  login_qr_check: vi.fn(),
  login_status: vi.fn(),
  login_refresh: vi.fn(),
}));

vi.mock('qqmusic-api-enhanced', () => ({
  default: mockQqApi,
}));

import { AudioProxyServer } from '../src/electron/proxy/audioProxy';
import { QqMusicSource } from '../src/electron/sources/qqmusic';
import { SourceRegistry } from '../src/electron/sources/registry';
import { AppStore } from '../src/electron/storage/appStore';
import { SecretStore } from '../src/electron/storage/secretStore';

describe('QqMusicSource 双渠道扫码登录', () => {
  const dirs: string[] = [];

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    for (const d of dirs) fs.rmSync(d, { recursive: true, force: true });
    dirs.length = 0;
  });

  function setup() {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'unitune-qqqr-'));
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

  it('QQ 扫码保存 qrsig/ptqrtoken/guid 并在轮询时完整传递', async () => {
    const ctx = setup();
    const source = new QqMusicSource(ctx);

    mockQqApi.login_qr_create.mockResolvedValueOnce({
      status: 200,
      body: {
        code: 200,
        type: 'qq',
        qrsig: 'qrsig-abc',
        ptqrtoken: 123456,
        qrimg: 'data:image/png;base64,QQIMG',
        url: 'https://ssl.ptlogin2.qq.com/ptqrshow',
        guid: 'guid-qq-1',
      },
    });
    mockQqApi.login_qr_check.mockResolvedValueOnce({
      status: 200,
      body: { code: 801, message: '等待玩家扫码' },
    });

    const session = await source.createQrLogin('qq');
    expect(session.mode).toBe('qq');
    expect(session.qrImageDataUrl).toBe('data:image/png;base64,QQIMG');
    expect(session.pollIntervalMs).toBe(2000);

    const pollRes = await source.pollQrLogin(session.qrId);
    expect(pollRes.status).toBe('waiting');
    expect(mockQqApi.login_qr_check).toHaveBeenCalledWith({
      type: 'qq',
      qrsig: 'qrsig-abc',
      ptqrtoken: 123456,
      uuid: undefined,
      guid: 'guid-qq-1',
    });
  });

  it('微信扫码代抓二维码图片转为 Data URL 并在轮询时传递 uuid 与 guid', async () => {
    const ctx = setup();
    const source = new QqMusicSource(ctx);

    const fakeJpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0]);
    const fetchMock = vi.fn().mockResolvedValueOnce({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'image/jpeg' }),
      arrayBuffer: async () =>
        fakeJpeg.buffer.slice(fakeJpeg.byteOffset, fakeJpeg.byteOffset + fakeJpeg.byteLength),
    });
    vi.stubGlobal('fetch', fetchMock);

    mockQqApi.login_qr_create.mockResolvedValueOnce({
      status: 200,
      body: {
        code: 200,
        type: 'wx',
        uuid: 'wx-uuid-999',
        qrurl: 'https://open.weixin.qq.com/connect/qrcode/wx-uuid-999',
        guid: 'guid-wx-1',
      },
    });
    mockQqApi.login_qr_check.mockResolvedValueOnce({
      status: 200,
      body: { code: 802, message: '微信已扫码，等待确认' },
    });

    const session = await source.createQrLogin('wx');
    expect(session.mode).toBe('wx');
    expect(session.pollIntervalMs).toBe(300);
    expect(session.qrImageDataUrl).toBe(`data:image/jpeg;base64,${fakeJpeg.toString('base64')}`);
    expect(fetchMock).toHaveBeenCalledWith(
      'https://open.weixin.qq.com/connect/qrcode/wx-uuid-999',
      expect.objectContaining({
        headers: expect.objectContaining({ Referer: 'https://open.weixin.qq.com/' }),
      })
    );

    const pollRes = await source.pollQrLogin(session.qrId);
    expect(pollRes.status).toBe('scanned');
    expect(mockQqApi.login_qr_check).toHaveBeenCalledWith({
      type: 'wx',
      qrsig: undefined,
      ptqrtoken: undefined,
      uuid: 'wx-uuid-999',
      guid: 'guid-wx-1',
    });
  });

  it('正确映射 801/802/803/800/200 状态并在成功时写入 secretStore', async () => {
    const ctx = setup();
    const source = new QqMusicSource(ctx);

    mockQqApi.login_qr_create.mockResolvedValue({
      status: 200,
      body: {
        code: 200,
        type: 'qq',
        qrsig: 'q1',
        ptqrtoken: 111,
        qrimg: 'data:image/png;base64,AAA',
        guid: 'g1',
      },
    });
    mockQqApi.login_status.mockResolvedValue({
      status: 200,
      body: {
        isLogin: true,
        uin: '10001',
        nickname: '测试乐迷',
        vip: { vipStatus: 'vip' },
      },
    });

    const s1 = await source.createQrLogin('qq');
    mockQqApi.login_qr_check.mockResolvedValueOnce({ status: 200, body: { code: 801 } });
    expect((await source.pollQrLogin(s1.qrId)).status).toBe('waiting');

    mockQqApi.login_qr_check.mockResolvedValueOnce({ status: 200, body: { code: 802 } });
    expect((await source.pollQrLogin(s1.qrId)).status).toBe('scanned');

    mockQqApi.login_qr_check.mockResolvedValueOnce({ status: 200, body: { code: 803 } });
    expect((await source.pollQrLogin(s1.qrId)).status).toBe('expired');
    expect((await source.pollQrLogin(s1.qrId)).status).toBe('expired');

    const s2 = await source.createQrLogin('qq');
    mockQqApi.login_qr_check.mockResolvedValueOnce({ status: 200, body: { code: 800 } });
    expect((await source.pollQrLogin(s2.qrId)).status).toBe('expired');

    const s3 = await source.createQrLogin('qq');
    mockQqApi.login_qr_check.mockResolvedValueOnce({
      status: 200,
      body: { code: 200, cookieStr: 'uin=10001; qm_keyst=secret-key' },
    });
    const successRes = await source.pollQrLogin(s3.qrId);
    expect(successRes.status).toBe('success');
    expect(successRes.account?.loggedIn).toBe(true);
    expect(ctx.secretStore.get('qq')?.cookie).toContain('qm_keyst=secret-key');
  });

  it('切换扫码渠道后旧二维码的延迟 200 回调不会覆盖 secretStore', async () => {
    const ctx = setup();
    const source = new QqMusicSource(ctx);

    const fakePng = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'image/png' }),
        arrayBuffer: async () =>
          fakePng.buffer.slice(fakePng.byteOffset, fakePng.byteOffset + fakePng.byteLength),
      })
    );

    mockQqApi.login_qr_create
      .mockResolvedValueOnce({
        status: 200,
        body: {
          code: 200,
          type: 'qq',
          qrsig: 'old-qq',
          ptqrtoken: 222,
          qrimg: 'data:image/png;base64,OLD',
          guid: 'g-old',
        },
      })
      .mockResolvedValueOnce({
        status: 200,
        body: {
          code: 200,
          type: 'wx',
          uuid: 'new-wx',
          qrurl: 'https://open.weixin.qq.com/connect/qrcode/new-wx',
          guid: 'g-new',
        },
      });

    let resolveCheck!: (val: { status: number; body: Record<string, unknown> }) => void;
    mockQqApi.login_qr_check.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveCheck = resolve;
        })
    );

    const oldSession = await source.createQrLogin('qq');
    const pendingOldPoll = source.pollQrLogin(oldSession.qrId);

    // 用户切到微信扫码，旧会话被清理
    await source.createQrLogin('wx');

    // 旧扫码请求此时迟到返回成功
    resolveCheck({
      status: 200,
      body: { code: 200, cookieStr: 'uin=old; qm_keyst=stale-token' },
    });

    const lateResult = await pendingOldPoll;
    expect(lateResult.status).toBe('expired');
    expect(ctx.secretStore.get('qq')).toBeUndefined();
  });

  it('同一 qrId 并发轮询只触发一次 login_qr_check（单飞去重）', async () => {
    const ctx = setup();
    const source = new QqMusicSource(ctx);

    mockQqApi.login_qr_create.mockResolvedValueOnce({
      status: 200,
      body: {
        code: 200,
        type: 'qq',
        qrsig: 'single-flight',
        ptqrtoken: 333,
        qrimg: 'data:image/png;base64,SF',
        guid: 'g-sf',
      },
    });

    let resolveCheck!: (val: { status: number; body: Record<string, unknown> }) => void;
    mockQqApi.login_qr_check.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveCheck = resolve;
        })
    );

    const session = await source.createQrLogin('qq');
    const p1 = source.pollQrLogin(session.qrId);
    const p2 = source.pollQrLogin(session.qrId);

    expect(mockQqApi.login_qr_check).toHaveBeenCalledTimes(1);
    resolveCheck({ status: 200, body: { code: 801, message: '等待扫码' } });

    const [r1, r2] = await Promise.all([p1, p2]);
    expect(r1).toEqual(r2);
    expect(r1.status).toBe('waiting');
  });

  it('SourceRegistry.createQrLogin 正确将 wx 模式透传给适配器', async () => {
    const ctx = setup();
    const spyCreate = vi.fn().mockResolvedValue({
      source: 'qq',
      mode: 'wx',
      qrId: 'qr-wx-1',
      qrImageDataUrl: 'data:image/jpeg;base64,WX',
      expiresAt: Date.now() + 60_000,
      pollIntervalMs: 300,
    });
    const fakeQq = {
      descriptor: {
        id: 'qq' as const,
        name: 'QQ 音乐',
        badge: 'QQ',
        badgeColor: '#10b981',
        supportsLogin: true,
        supportsQrLogin: true,
        isFreePublic: false,
        description: '',
      },
      search: async () => [],
      getPlayableUrl: async () => ({ url: '', source: 'qq' as const, qualityLabel: '' }),
      getLyrics: async () => [],
      getAccountInfo: async () => ({ source: 'qq' as const, loggedIn: false }),
      logout: async () => ({ source: 'qq' as const, loggedIn: false }),
      createQrLogin: spyCreate,
    };

    const registry = new SourceRegistry(ctx, [fakeQq]);
    const session = await registry.createQrLogin('qq', 'wx');
    expect(spyCreate).toHaveBeenCalledWith('wx');
    expect(session.mode).toBe('wx');
  });
});
