import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { AudioProxyServer } from '../src/electron/proxy/audioProxy';
import { assertSafePublicUrl } from '../src/electron/sources/base';
import { AppStore } from '../src/electron/storage/appStore';
import { formatTime } from '../src/shared/format';
import { scoreTrackMatch } from '../src/shared/matcher';
import type { Track } from '../src/shared/types';

describe('QA 修复回归测试（安全/匹配/容灾/代理/时长）', () => {
  const dirs: string[] = [];
  const proxies: AudioProxyServer[] = [];

  afterEach(async () => {
    for (const p of proxies) await p.stop();
    proxies.length = 0;
    for (const d of dirs) fs.rmSync(d, { recursive: true, force: true });
    dirs.length = 0;
  });

  it('1. assertSafePublicUrl 放行公网地址并拦截所有内网/回环/非法协议', () => {
    expect(assertSafePublicUrl('https://music.163.com/api').hostname).toBe('music.163.com');

    const blocked = [
      'http://127.0.0.1:8080/a',
      'http://localhost/test',
      'http://192.168.1.1/skin.json',
      'http://10.0.0.1/api',
      'http://172.16.5.4/api',
      'http://169.254.169.254/latest/meta-data',
      'http://[::1]/test',
      'file:///C:/Windows/System32/drivers/etc/hosts',
      'https://user:pass@example.com/a',
    ];
    for (const u of blocked) {
      expect(() => assertSafePublicUrl(u)).toThrow();
    }
  });

  it('2. scoreTrackMatch 阻止短歌名《爱》误匹配《可爱女人》，并对 DJ 版降权', () => {
    const base: Track = {
      uid: 'qq:1',
      source: 'qq',
      sourceTrackId: '1',
      title: '爱',
      artists: ['周杰伦'],
      album: '',
      durationSec: 220,
    };
    const falseCand: Track = {
      uid: 'ncm:2',
      source: 'netease',
      sourceTrackId: '2',
      title: '可爱女人',
      artists: ['周杰伦'],
      album: '',
      durationSec: 238,
    };
    expect(scoreTrackMatch(base, falseCand)).toBe(0);

    const exactCand: Track = { ...falseCand, title: '爱', durationSec: 221 };
    expect(scoreTrackMatch(base, exactCand)).toBe(100);

    const djCand: Track = { ...falseCand, title: '晴天 (DJ版)', durationSec: 269 };
    const origTarget: Track = { ...base, title: '晴天', durationSec: 269 };
    expect(scoreTrackMatch(origTarget, djCand)).toBeLessThan(
      scoreTrackMatch(origTarget, { ...origTarget, uid: 'ncm:9', source: 'netease' })
    );
  });

  it('3. AppStore 损坏时保留 .bak 备份并通过原子重命名写盘', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'unitune-bak-'));
    dirs.push(dir);
    const storePath = path.join(dir, 'store.json');
    const broken = '{"version":1,"customPlaylists":[broken';
    fs.writeFileSync(storePath, broken, 'utf8');

    const store = new AppStore(dir);
    expect(fs.existsSync(`${storePath}.bak`)).toBe(true);
    expect(fs.readFileSync(`${storePath}.bak`, 'utf8')).toBe(broken);

    store.updateConfig({ volume: 0.55 });
    expect(fs.existsSync(`${storePath}.tmp`)).toBe(false);
    expect(new AppStore(dir).getConfig().volume).toBe(0.55);
  });

  it('4. AudioProxyServer LRU 续期保护活跃流且 /cover 路由正常服务并防穿越', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'unitune-lru-'));
    dirs.push(dir);
    const sample = path.join(dir, 'a.mp3');
    fs.writeFileSync(sample, Buffer.from('AUDIO_DATA'));

    const proxy = new AudioProxyServer();
    proxies.push(proxy);
    await proxy.start();

    const activeUrl = proxy.registerStream({ type: 'file', filePath: sample });
    for (let i = 0; i < 505; i++) {
      // 每隔 250 次访问一次活跃流，验证 LRU 续期
      if (i % 250 === 0) {
        const hit = await fetch(activeUrl, { method: 'HEAD' });
        expect(hit.status).toBe(200);
      }
      proxy.registerStream({ type: 'file', filePath: sample });
    }
    const stillAlive = await fetch(activeUrl);
    expect(stillAlive.status).toBe(200);

    const coverUrl = proxy.registerCoverBuffer('track-1', Uint8Array.from([0x89, 0x50, 0x4e, 0x47]), 'image/png');
    const coverRes = await fetch(coverUrl);
    expect(coverRes.status).toBe(200);
    expect(coverRes.headers.get('content-type')).toBe('image/png');

    const traversal = await fetch(`${coverUrl.split('/cover/')[0]}/cover/..%2Fstore.json`);
    expect(traversal.status).toBe(404);
  });

  it('5. formatTime 支持超过 1 小时的 HH:MM:SS 格式', () => {
    expect(formatTime(125)).toBe('02:05');
    expect(formatTime(3665)).toBe('01:01:05');
  });
});
