import { execFile } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { AudioProxyServer } from '../src/electron/proxy/audioProxy';
import { CustomSource } from '../src/electron/sources/custom';
import { KugouSource } from '../src/electron/sources/kugou';
import { KuwoSource } from '../src/electron/sources/kuwo';
import { LocalSource } from '../src/electron/sources/local';
import { NeteaseSource } from '../src/electron/sources/netease';
import { QqMusicSource } from '../src/electron/sources/qqmusic';
import { BilibiliSource } from '../src/electron/sources/bilibili';
import { AudiusSource } from '../src/electron/sources/audius';
import { RadioSource } from '../src/electron/sources/radio';
import { AppStore } from '../src/electron/storage/appStore';
import { SecretStore } from '../src/electron/storage/secretStore';
import { parseLyrics } from '../src/shared/lyrics';
import { normalizeTitle, scoreTrackMatch } from '../src/shared/matcher';
import { parseCustomSkinJson } from '../src/renderer/skins/catalog';
import type { Track } from '../src/shared/types';

const execFileAsync = promisify(execFile);

function createSilentWav(durationSec = 1, sampleRate = 44100): Buffer {
  const numSamples = durationSec * sampleRate;
  const dataSize = numSamples * 2;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); // PCM
  buf.writeUInt16LE(1, 22); // Mono
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);
  return buf;
}

function walkFiles(dir: string, exts: string[]): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full, exts));
    else if (exts.some((e) => entry.name.endsWith(e))) out.push(full);
  }
  return out;
}

async function runAudit() {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'unitune-qa-audit-'));
  const report: Record<string, unknown> = {
    startedAt: new Date().toISOString(),
  };

  try {
    // 1. 存储容灾与写入性能
    {
      const storeDir = path.join(tempRoot, 'store-test');
      fs.mkdirSync(storeDir, { recursive: true });
      const corruptedStore = path.join(storeDir, 'store.json');
      const truncatedContent = '{"version":1,"customPlaylists":[{"uid":"mix:123"';
      fs.writeFileSync(corruptedStore, truncatedContent, 'utf8');
      new AppStore(storeDir);
      const afterLoad = fs.readFileSync(corruptedStore, 'utf8');
      const hasBackup = fs.existsSync(corruptedStore + '.bak');

      fs.writeFileSync(path.join(storeDir, 'secrets.enc.json'), '{broken-json', 'utf8');
      const secretStore = new SecretStore(storeDir, {
        isAvailable: () => true,
        encryptString: (s) => Buffer.from(s, 'utf8'),
        decryptString: (b) => b.toString('utf8'),
      });

      const appStore = new AppStore(path.join(tempRoot, 'perf-store'));
      const t0 = performance.now();
      for (let i = 0; i < 50; i++) {
        appStore.updateConfig({ volume: (i % 10) / 10 });
      }
      const write50Ms = Math.round(performance.now() - t0);

      report.storageResilience = {
        corruptedStoreOverwrittenWithoutBackup: afterLoad !== truncatedContent && !hasBackup,
        corruptedSecretStoreSurvived: secretStore.get('qq') === undefined,
        write50ConfigsMs: write50Ms,
      };
    }

    // 2. 音频代理压力、Range 边界与 200+ Token 淘汰
    {
      const proxy = new AudioProxyServer();
      await proxy.start();
      const wavFile = path.join(tempRoot, 'tone.wav');
      fs.writeFileSync(wavFile, createSilentWav(1));
      const url = proxy.registerStream({ type: 'file', filePath: wavFile });

      // 20 并发 Range 请求
      const t0 = performance.now();
      const concurrency = await Promise.all(
        Array.from({ length: 20 }, (_, i) =>
          fetch(url, { headers: { Range: `bytes=${i * 100}-${i * 100 + 99}` } }).then(
            async (r) => ({ status: r.status, len: (await r.arrayBuffer()).byteLength })
          )
        )
      );
      const concurrentMs = Math.round(performance.now() - t0);

      // 非法 Range 与无效路径
      const badRangeRes = await fetch(url, { headers: { Range: 'bytes=9999999-' } });
      const invalidRangeSyntax = await fetch(url, { headers: { Range: 'bytes=abc-def' } });
      const badPathRes = await fetch(`${url.split('/stream/')[0]}/unknown`);

      // 注册 505 个 Token 测试超过上限后最久未用的第 1 个是否被淘汰
      for (let i = 0; i < 505; i++) {
        proxy.registerStream({ type: 'file', filePath: wavFile });
      }
      const evictedRes = await fetch(url);
      await proxy.stop();

      report.audioProxy = {
        concurrent20All206And100B: concurrency.every((c) => c.status === 206 && c.len === 100),
        concurrent20Ms: concurrentMs,
        outOfBoundsRangeStatus: badRangeRes.status,
        invalidRangeSyntaxStatus: invalidRangeSyntax.status,
        unknownPathStatus: badPathRes.status,
        token1EvictedAfter505Registrations: evictedRes.status === 404,
      };
    }

    // 3. 本地音乐全链路（真实 WAV + 同名 LRC + 0 字节损坏 MP3）
    {
      const localDir = path.join(tempRoot, 'local-music');
      const nestedDir = path.join(localDir, 'nested');
      fs.mkdirSync(nestedDir, { recursive: true });
      const wavPath = path.join(nestedDir, '测试音频.wav');
      fs.writeFileSync(wavPath, createSilentWav(2));
      fs.writeFileSync(
        path.join(nestedDir, '测试音频.lrc'),
        '[00:00.50]第一句本地歌词\n[00:01.20]第二句本地歌词',
        'utf8'
      );
      fs.writeFileSync(path.join(localDir, '损坏文件.mp3'), Buffer.alloc(0));

      const appStore = new AppStore(path.join(tempRoot, 'local-store'));
      appStore.updateConfig({ localFolders: [localDir] });
      const secretStore = new SecretStore(path.join(tempRoot, 'local-store'), {
        isAvailable: () => true,
        encryptString: (s) => Buffer.from(s, 'utf8'),
        decryptString: (b) => b.toString('utf8'),
      });
      const proxy = new AudioProxyServer();
      await proxy.start();

      const localSrc = new LocalSource({ appStore, secretStore, audioProxy: proxy });
      const scanned = await localSrc.scanAll();
      const wavTrack = scanned.find((t) => t.filePath === wavPath);
      const stream = wavTrack ? await localSrc.getPlayableUrl(wavTrack) : null;
      const streamHead = stream?.url ? await fetch(stream.url, { method: 'HEAD' }) : null;
      const lyrics = wavTrack ? await localSrc.getLyrics(wavTrack) : [];
      await proxy.stop();

      report.localMusic = {
        scannedCount: scanned.length,
        corruptedMp3DidNotCrash: scanned.some((t) => t.title === '损坏文件'),
        wavDurationSec: wavTrack?.durationSec,
        proxiedStreamHttpStatus: streamHead?.status,
        lrcLinesCount: lyrics.length,
      };
    }

    // 4. 跨源匹配器、歌词边界与时长格式化探测
    {
      const shortTarget: Track = {
        uid: 'qq:1',
        source: 'qq',
        sourceTrackId: '1',
        title: '爱',
        artists: ['周杰伦'],
        album: '专辑',
        durationSec: 220,
      };
      const unrelatedSameArtist: Track = {
        uid: 'ncm:2',
        source: 'netease',
        sourceTrackId: '2',
        title: '可爱女人',
        artists: ['周杰伦'],
        album: 'Jay',
        durationSec: 238,
      };
      const shortSongMismatchScore = scoreTrackMatch(shortTarget, unrelatedSameArtist);
      const emptyLiveNorm = normalizeTitle('(Live)');
      const malformedXmlLyrics = parseLyrics('<QrcInfos><Lyric_1 LyricContent="[0,1000]测试&amp;转义"/></QrcInfos>');
      const plainLyricsFallback = parseLyrics('第一行无时间轴\n第二行无时间轴');

      report.algorithmsAndBoundaries = {
        shortTitleFalsePositiveScore: shortSongMismatchScore,
        shortTitleWouldFalseMatchAtThreshold65: shortSongMismatchScore >= 65,
        emptyLiveNormalized: emptyLiveNorm,
        malformedXmlParsedCount: malformedXmlLyrics.length,
        plainLyricsFallbackCount: plainLyricsFallback.length,
      };
    }

    // 5. 皮肤安全拦截与自定义音源 SSRF 探测
    {
      const payloads = [
        '#000; color: red',
        '#000 } body { display: none',
        'url(https://evil.test/x.png)',
        'javascript:alert(1)',
        'expression(alert(1))',
      ];
      let blockedCount = 0;
      for (const p of payloads) {
        try {
          parseCustomSkinJson(JSON.stringify({ name: 'test', vars: { bgApp: p } }));
        } catch {
          blockedCount++;
        }
      }

      // 启动本地一次性探测服务，验证 CustomSource 是否可直接访问 127.0.0.1（SSRF）
      let ssrfHit = false;
      const probeServer = http.createServer((_req, res) => {
        ssrfHit = true;
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ data: [] }));
      });
      await new Promise<void>((r) => probeServer.listen(0, '127.0.0.1', () => r()));
      const addr = probeServer.address() as { port: number };

      const ssrfStore = new AppStore(path.join(tempRoot, 'ssrf-store'));
      ssrfStore.updateConfig({
        customSources: [
          {
            id: 'ssrf-test',
            name: 'LocalProbe',
            enabled: true,
            searchUrlTemplate: `http://127.0.0.1:${addr.port}/probe?q={query}`,
          },
        ],
      });
      const ssrfSecret = new SecretStore(path.join(tempRoot, 'ssrf-store'), {
        isAvailable: () => true,
        encryptString: (s) => Buffer.from(s, 'utf8'),
        decryptString: (b) => b.toString('utf8'),
      });
      const ssrfProxy = new AudioProxyServer();
      const customSrc = new CustomSource({
        appStore: ssrfStore,
        secretStore: ssrfSecret,
        audioProxy: ssrfProxy,
      });
      await customSrc.search('test');
      await new Promise<void>((r) => probeServer.close(() => r()));

      report.securityProbes = {
        skinCssInjectionBlocked: `${blockedCount}/${payloads.length}`,
        customSourceAllowsLoopbackSsrf: ssrfHit,
      };
    }

    // 6. 公网真实音源与歌单导入探索性测试
    {
      const netStore = new AppStore(path.join(tempRoot, 'net-store'));
      const netSecret = new SecretStore(path.join(tempRoot, 'net-store'), {
        isAvailable: () => true,
        encryptString: (s) => Buffer.from(s, 'utf8'),
        decryptString: (b) => b.toString('utf8'),
      });
      const netProxy = new AudioProxyServer();
      await netProxy.start();
      const ctx = { appStore: netStore, secretStore: netSecret, audioProxy: netProxy };

      const kugou = new KugouSource(ctx);
      const kugouImport = await kugou.importPlaylistByUrl('125032');

      const kuwo = new KuwoSource(ctx);
      const netease = new NeteaseSource(ctx);
      const qq = new QqMusicSource(ctx);
      const bili = new BilibiliSource(ctx);
      const audius = new AudiusSource(ctx);
      const radio = new RadioSource(ctx);

      const timedSearch = async (label: string, fn: () => Promise<Track[]>) => {
        const s0 = performance.now();
        try {
          const list = await Promise.race([
            fn(),
            new Promise<Track[]>((_, rej) => setTimeout(() => rej(new Error('timeout')), 7000)),
          ]);
          return { label, count: list.length, ms: Math.round(performance.now() - s0), firstTitle: list[0]?.title };
        } catch (err) {
          return { label, count: -1, ms: Math.round(performance.now() - s0), error: (err as Error).message };
        }
      };

      const searchBench = await Promise.all([
        timedSearch('netease', () => netease.search('晴天', 5)),
        timedSearch('qq', () => qq.search('晴天', 5)),
        timedSearch('bilibili', () => bili.search('晴天', 5)),
        timedSearch('kugou', () => kugou.search('晴天', 5)),
        timedSearch('kuwo', () => kuwo.search('晴天', 5)),
        timedSearch('audius', () => audius.search('lofi', 5)),
        timedSearch('radio', () => radio.search('jazz', 5)),
      ]);

      const kuwoKchz = await kuwo.search('苦茶子 Starling8', 1);
      const kuwoStream = kuwoKchz[0] ? await kuwo.getPlayableUrl(kuwoKchz[0]) : null;
      const ncmKchz = await netease.search('苦茶子 Starling8', 1);
      const ncmStream = ncmKchz[0] ? await netease.getPlayableUrl(ncmKchz[0], 'high') : null;
      await netProxy.stop();

      report.liveSources = {
        kugouImportPlaylistReturnedTracks: kugouImport.tracks?.length ?? 0,
        searchBench,
        kuwoKuchaziBlockedUrl: kuwoStream?.url === '',
        kuwoKuchaziReason: kuwoStream?.errorReason,
        neteaseKuchaziPlayable: Boolean(ncmStream?.url),
        neteaseKuchaziQuality: ncmStream?.qualityLabel,
      };
    }

    // 7. 静态安全、浅色对比度样式与打包体积分析
    {
      const mainTs = fs.readFileSync(path.resolve('src/electron/main.ts'), 'utf8');
      const loginTs = fs.readFileSync(path.resolve('src/electron/auth/loginWindow.ts'), 'utf8');
      const rendererFiles = walkFiles(path.resolve('src/renderer'), ['.ts', '.tsx']);
      const lightThemeHazardMatches: Array<{ file: string; count: number }> = [];
      const darkStylePattern = /hover:bg-white\/10|text-amber-300|text-emerald-300|bg-slate-800|border-white\/10/g;

      for (const f of rendererFiles) {
        const content = fs.readFileSync(f, 'utf8');
        // 排除全屏黑底播放页和托盘/桌面歌词子窗口
        const rel = path.relative(process.cwd(), f).replace(/\\/g, '/');
        if (rel.includes('/visualizers/') || rel.includes('NowPlayingOverlay') || rel.includes('DesktopLyric')) continue;
        const m = content.match(darkStylePattern);
        if (m?.length) lightThemeHazardMatches.push({ file: rel, count: m.length });
      }

      // 统计 dist-electron 中的 sourcemap 与打包体积
      const distElectronFiles = fs.readdirSync(path.resolve('dist-electron')).map((name) => ({
        name,
        kb: Math.round(fs.statSync(path.resolve('dist-electron', name)).size / 1024),
      }));

      // 实测冷启动耗时
      const exePath = path.resolve('release/win-unpacked/合声 UniTune.exe');
      let coldStartMs = -1;
      let smokeOut = '';
      if (fs.existsSync(exePath)) {
        const s0 = performance.now();
        const { stdout } = await execFileAsync(exePath, ['--smoke-test'], { timeout: 15000 });
        coldStartMs = Math.round(performance.now() - s0);
        smokeOut = stdout.trim();
      }

      report.staticAndPackaging = {
        mainWindowSandboxFalse: mainTs.includes('sandbox: false'),
        mainHasSetWindowOpenHandler: mainTs.includes('setWindowOpenHandler'),
        mainHasWillNavigateGuard: mainTs.includes("on('will-navigate'"),
        loginWindowHasSandboxFalseOrOmitted: !loginTs.includes('sandbox: true'),
        mainFetchRemoteSkinBlocksPrivateIp:
          mainTs.includes('assertSafePublicUrl'),
        lightThemeHardcodedDarkUtilityFiles: lightThemeHazardMatches,
        distElectronFiles,
        coldStartWith1500msSmokeWaitMs: coldStartMs,
        smokeOut,
      };
    }

    console.log('QA_AUDIT_JSON_BEGIN');
    console.log(JSON.stringify(report, null, 2));
    console.log('QA_AUDIT_JSON_END');
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
}

runAudit().catch((err) => {
  console.error('QA_AUDIT_FATAL:', err);
  process.exit(1);
});
