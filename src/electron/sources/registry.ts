import { pickBestReplacement } from '../../shared/matcher';
import type {
  AccountInfo,
  BatchReplaceResult,
  DiscoverBundle,
  LyricLine,
  LyricSearchCandidate,
  PlayableStream,
  Playlist,
  QrLoginMode,
  QrLoginSession,
  QrPollResult,
  SearchResult,
  SourceDescriptor,
  SourceId,
  Track,
} from '../../shared/types';
import { sanitizeDisplayName, type MusicSourceAdapter, type SourceContext } from './base';
import { AudiusSource } from './audius';
import { BilibiliSource } from './bilibili';
import { CustomSource } from './custom';
import { KugouSource } from './kugou';
import { KuwoSource } from './kuwo';
import { LocalSource } from './local';
import { NasSource } from './nas';
import { NeteaseSource } from './netease';
import { QqMusicSource } from './qqmusic';
import { RadioSource } from './radio';

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_resolve, reject) => {
      setTimeout(() => reject(new Error(`${label} 请求超时`)), ms);
    }),
  ]);
}

const LYRIC_FALLBACK_SOURCES: SourceId[] = ['netease', 'qq', 'kuwo', 'kugou'];

export class SourceRegistry {
  private readonly adapters = new Map<SourceId, MusicSourceAdapter>();
  private readonly ctx: SourceContext;
  private readonly localAdapter: LocalSource;
  private readonly nasAdapter: NasSource;

  constructor(ctx: SourceContext, customAdapters?: MusicSourceAdapter[]) {
    this.ctx = ctx;
    this.localAdapter = new LocalSource(ctx);
    this.nasAdapter = new NasSource(ctx);
    const list: MusicSourceAdapter[] = customAdapters ?? [
      new NeteaseSource(ctx),
      new QqMusicSource(ctx),
      new BilibiliSource(ctx),
      new KugouSource(ctx),
      new KuwoSource(ctx),
      new AudiusSource(ctx),
      new RadioSource(ctx),
      this.localAdapter,
      this.nasAdapter,
      new CustomSource(ctx),
    ];
    for (const adapter of list) {
      this.adapters.set(adapter.descriptor.id, adapter);
    }
  }

  getDescriptors(): SourceDescriptor[] {
    return [...this.adapters.values()].map((a) => a.descriptor);
  }

  getAdapter(source: SourceId): MusicSourceAdapter {
    const adapter = this.adapters.get(source);
    if (!adapter) throw new Error(`未知音源: ${source}`);
    return adapter;
  }

  getLocalAdapter(): LocalSource {
    return this.localAdapter;
  }

  getNasAdapter(): NasSource {
    return this.nasAdapter;
  }

  private getEnabledSourceIds(filter?: SourceId[]): SourceId[] {
    const settings = this.ctx.appStore.getConfig().sourceSettings;
    const priority = settings.sourcePriority;
    const all = priority.filter((id) => this.adapters.has(id) && settings.enabledSources[id]);
    if (filter && filter.length > 0) {
      return all.filter((id) => filter.includes(id));
    }
    return all;
  }

  /**
   * 并发统一搜歌：任一平台失败或超时不会影响其余平台返回结果，并交错穿插排序以展示跨平台结果
   */
  async search(query: string, filter?: SourceId[]): Promise<SearchResult> {
    const targetIds = this.getEnabledSourceIds(filter);
    const errors: Partial<Record<SourceId, string>> = {};
    const buckets: Track[][] = [];

    await Promise.all(
      targetIds.map(async (id) => {
        const adapter = this.adapters.get(id)!;
        try {
          const list = await withTimeout(adapter.search(query, 12), 8000, adapter.descriptor.name);
          if (list.length > 0) buckets.push(list);
        } catch (err) {
          errors[id] = err instanceof Error ? err.message : '搜索失败';
        }
      })
    );

    const interleaved: Track[] = [];
    const maxLen = buckets.reduce((m, b) => Math.max(m, b.length), 0);
    for (let i = 0; i < maxLen; i++) {
      for (const b of buckets) {
        if (b[i]) interleaved.push(b[i]);
      }
    }

    return { tracks: interleaved, errors };
  }

  async getDiscover(): Promise<DiscoverBundle> {
    const enabled = this.getEnabledSourceIds();
    const playlists: Playlist[] = [];
    const featuredTracks: Track[] = [];

    await Promise.all(
      enabled.map(async (id) => {
        const adapter = this.adapters.get(id)!;
        try {
          if (adapter.getDiscoverPlaylists) {
            const ps = await withTimeout(adapter.getDiscoverPlaylists(), 7000, id);
            playlists.push(...ps);
          }
          if (adapter.getDiscoverTracks) {
            const ts = await withTimeout(adapter.getDiscoverTracks(), 7000, id);
            featuredTracks.push(...ts.slice(0, 6));
          }
        } catch {
          // 单个发现源失败不影响展示
        }
      })
    );

    return { playlists, featuredTracks };
  }

  private buildCacheKey(track: Track, quality: string): string | null {
    if (track.source === 'local' || track.source === 'radio') return null;
    return `${track.source}:${track.sourceTrackId}:${quality}`;
  }

  /**
   * 获取可播放音频流；优先命中本地边听边存缓存，在线获取后挂接缓存键，失败或试听时自动跨平台匹配替补
   */
  async getPlayableStream(track: Track, allowFallback = true): Promise<PlayableStream> {
    const quality = this.ctx.appStore.getConfig().sourceSettings.preferredQuality;
    const primaryCacheKey = this.buildCacheKey(track, quality);
    if (primaryCacheKey && this.ctx.audioProxy.hasCachedAudio(primaryCacheKey)) {
      const cachedUrl = this.ctx.audioProxy.registerCachedStream(primaryCacheKey);
      if (cachedUrl) {
        return {
          url: cachedUrl,
          source: track.source,
          qualityLabel: '本地缓存',
          isTrial: false,
        };
      }
    }

    const primary = this.adapters.get(track.source);
    let trialFallback: PlayableStream | null = null;

    if (primary) {
      try {
        const direct = await withTimeout(primary.getPlayableUrl(track, quality), 9000, track.source);
        if (direct.url && !direct.isTrial) {
          if (primaryCacheKey) {
            this.ctx.audioProxy.attachCacheKey(direct.url, primaryCacheKey);
          }
          return direct;
        }
        if (direct.url && direct.isTrial) {
          if (!allowFallback) return direct;
          trialFallback = direct;
        } else if (!allowFallback) {
          return direct;
        }
      } catch (err) {
        if (!allowFallback) {
          return {
            url: '',
            source: track.source,
            qualityLabel: '不可用',
            errorReason: err instanceof Error ? err.message : '播放解析失败',
          };
        }
      }
    }

    const replacement = await this.findReplacementStream(track);
    if (replacement.url && (!replacement.isTrial || !trialFallback)) {
      return replacement;
    }
    if (trialFallback) return trialFallback;
    return replacement;
  }

  async findReplacementStream(track: Track): Promise<PlayableStream> {
    const quality = this.ctx.appStore.getConfig().sourceSettings.preferredQuality;
    const otherIds = this.getEnabledSourceIds().filter(
      (id) => id !== track.source && id !== 'radio'
    );
    const searchKey = `${track.title} ${track.artists[0] ?? ''}`.trim();
    const candidates: Track[] = [];

    await Promise.all(
      otherIds.map(async (id) => {
        const adapter = this.adapters.get(id)!;
        try {
          const found = await withTimeout(adapter.search(searchKey, 6), 6000, id);
          candidates.push(...found);
        } catch {
          // 忽略替补搜索失败的源
        }
      })
    );

    const tried = new Set<string>();
    let trialBackup: PlayableStream | null = null;
    for (let i = 0; i < 5; i++) {
      const remaining = candidates.filter((c) => !tried.has(c.uid));
      const best = pickBestReplacement(track, remaining);
      if (!best) break;
      tried.add(best.uid);

      const cacheKey = this.buildCacheKey(best, quality);
      if (cacheKey && this.ctx.audioProxy.hasCachedAudio(cacheKey)) {
        const cachedUrl = this.ctx.audioProxy.registerCachedStream(cacheKey);
        if (cachedUrl) {
          return {
            url: cachedUrl,
            source: best.source,
            qualityLabel: '本地缓存',
            isTrial: false,
            replacedFrom: track.source,
            replacedTrack: best,
          };
        }
      }

      const adapter = this.adapters.get(best.source);
      if (!adapter) continue;
      try {
        const stream = await withTimeout(adapter.getPlayableUrl(best, quality), 8000, best.source);
        if (stream.url && !stream.isTrial) {
          if (cacheKey) {
            this.ctx.audioProxy.attachCacheKey(stream.url, cacheKey);
          }
          return {
            ...stream,
            replacedFrom: track.source,
            replacedTrack: best,
          };
        }
        if (stream.url && stream.isTrial && !trialBackup) {
          trialBackup = {
            ...stream,
            replacedFrom: track.source,
            replacedTrack: best,
          };
        }
      } catch {
        // 继续尝试下一个候选
      }
    }

    if (trialBackup) return trialBackup;

    return {
      url: '',
      source: track.source,
      qualityLabel: '不可用',
      errorReason: '原平台暂不可播放，且其他启用音源未找到可播替补版本',
    };
  }

  /**
   * 获取歌词：原平台无歌词时自动跨平台匹配并补齐
   */
  async getLyrics(track: Track): Promise<LyricLine[]> {
    const adapter = this.adapters.get(track.source);
    if (adapter) {
      try {
        const direct = await withTimeout(adapter.getLyrics(track), 6000, track.source);
        if (direct.length > 0) return direct;
      } catch {
        // 原源获取失败时继续走跨源补词
      }
    }

    if (track.source === 'radio') return [];

    const enabled = new Set(this.getEnabledSourceIds());
    const fallbackIds = LYRIC_FALLBACK_SOURCES.filter(
      (id) => id !== track.source && enabled.has(id) && this.adapters.has(id)
    );
    if (fallbackIds.length === 0) return [];

    const query = `${track.title} ${track.artists[0] ?? ''}`.trim();
    if (!query) return [];

    const candidates: Track[] = [];
    await Promise.all(
      fallbackIds.map(async (id) => {
        try {
          const found = await withTimeout(this.adapters.get(id)!.search(query, 4), 5000, id);
          candidates.push(...found);
        } catch {
          // 忽略单源搜词失败
        }
      })
    );

    const best = pickBestReplacement(track, candidates, 60);
    if (!best) return [];
    try {
      return await withTimeout(this.adapters.get(best.source)!.getLyrics(best), 5000, best.source);
    } catch {
      return [];
    }
  }

  async searchLyricCandidates(query: string): Promise<LyricSearchCandidate[]> {
    const enabled = new Set(this.getEnabledSourceIds());
    const targets = LYRIC_FALLBACK_SOURCES.filter((id) => enabled.has(id) && this.adapters.has(id));
    const list: LyricSearchCandidate[] = [];
    await Promise.all(
      targets.map(async (id) => {
        try {
          const tracks = await withTimeout(this.adapters.get(id)!.search(query, 6), 6000, id);
          for (const t of tracks) {
            list.push({
              id: t.uid,
              title: t.title,
              artists: t.artists,
              album: t.album,
              source: t.source,
              track: t,
            });
          }
        } catch {
          // 忽略单源搜索异常
        }
      })
    );
    return list;
  }

  async fetchLyricsByTrack(track: Track): Promise<LyricLine[]> {
    const adapter = this.adapters.get(track.source);
    if (!adapter) return [];
    try {
      return await withTimeout(adapter.getLyrics(track), 6000, track.source);
    } catch {
      return [];
    }
  }

  async batchReplaceCustomPlaylist(playlistUid: string): Promise<BatchReplaceResult> {
    const playlists = this.ctx.appStore.getCustomPlaylists();
    const target = playlists.find((p) => p.uid === playlistUid);
    if (!target) throw new Error('歌单不存在');

    const tracks = target.tracks ?? [];
    const quality = this.ctx.appStore.getConfig().sourceSettings.preferredQuality;
    let checked = 0;
    let replaced = 0;
    let failed = 0;

    const concurrency = 3;
    let cursor = 0;
    const worker = async () => {
      while (cursor < tracks.length) {
        const idx = cursor++;
        const track = tracks[idx];
        checked += 1;

        let needReplace = track.playable === false;
        if (!needReplace) {
          const adapter = this.adapters.get(track.source);
          if (!adapter) {
            needReplace = true;
          } else {
            try {
              const direct = await withTimeout(
                adapter.getPlayableUrl(track, quality),
                7000,
                track.source
              );
              if (!direct.url || direct.isTrial) {
                needReplace = true;
              }
            } catch {
              needReplace = true;
            }
          }
        }

        if (!needReplace) continue;

        const rep = await this.findReplacementStream(track);
        if (rep.url && !rep.isTrial && rep.replacedTrack) {
          this.ctx.appStore.replaceTrackInCustomPlaylist(
            playlistUid,
            track.uid,
            rep.replacedTrack
          );
          replaced += 1;
        } else {
          failed += 1;
        }
      }
    };

    await Promise.all(Array.from({ length: Math.min(concurrency, tracks.length || 1) }, worker));
    const updatedPlaylist =
      this.ctx.appStore.getCustomPlaylists().find((p) => p.uid === playlistUid) ?? target;

    return {
      total: tracks.length,
      checked,
      replaced,
      failed,
      updatedPlaylist,
    };
  }

  async enrichLocalTracks(
    tracks: Track[]
  ): Promise<{ updatedCount: number; tracks: Track[] }> {
    const missing = tracks.filter((t) => t.source === 'local' && !t.coverUrl);
    if (missing.length === 0) {
      return { updatedCount: 0, tracks };
    }
    const enabled = new Set(this.getEnabledSourceIds());
    const searchSources = LYRIC_FALLBACK_SOURCES.filter(
      (id) => enabled.has(id) && this.adapters.has(id)
    );
    let updatedCount = 0;

    for (const track of missing.slice(0, 30)) {
      const q = `${track.title} ${track.artists[0] === '本地音乐' ? '' : track.artists[0] ?? ''}`.trim();
      if (!q) continue;
      const candidates: Track[] = [];
      await Promise.all(
        searchSources.map(async (id) => {
          try {
            const found = await withTimeout(this.adapters.get(id)!.search(q, 4), 5000, id);
            candidates.push(...found);
          } catch {
            // 忽略单源搜索异常
          }
        })
      );
      const best = pickBestReplacement(track, candidates, 60);
      if (best?.coverUrl) {
        this.ctx.appStore.setLocalEnrichment(track.uid, { coverUrl: best.coverUrl });
        updatedCount += 1;
      }
    }

    const refreshed = await this.localAdapter.scanAll();
    return { updatedCount, tracks: refreshed };
  }

  async getAllAccounts(): Promise<AccountInfo[]> {
    const list = [...this.adapters.values()];
    return await Promise.all(
      list.map(async (a) => {
        try {
          return await withTimeout(a.getAccountInfo(), 7000, a.descriptor.id);
        } catch {
          const saved = this.ctx.secretStore.get(a.descriptor.id);
          if (saved?.cookie) {
            return {
              source: a.descriptor.id,
              loggedIn: true,
              userId: saved.userId,
              nickname: sanitizeDisplayName(saved.nickname, a.descriptor.name),
              avatarUrl: saved.avatarUrl,
              vipLabel: saved.vipLabel,
              lastCheckedAt: saved.updatedAt,
              statusMessage: '使用本地加密登录态（网络检测超时，稍后自动复核）',
            };
          }
          return {
            source: a.descriptor.id,
            loggedIn: false,
            statusMessage: '状态检测超时',
          };
        }
      })
    );
  }

  async createQrLogin(source: SourceId, mode?: QrLoginMode): Promise<QrLoginSession> {
    const adapter = this.getAdapter(source);
    if (!adapter.createQrLogin) throw new Error(`${adapter.descriptor.name} 不支持扫码登录`);
    return await adapter.createQrLogin(mode);
  }

  async pollQrLogin(source: SourceId, qrId: string): Promise<QrPollResult> {
    const adapter = this.getAdapter(source);
    if (!adapter.pollQrLogin) throw new Error(`${adapter.descriptor.name} 不支持扫码轮询`);
    return await adapter.pollQrLogin(qrId);
  }

  async syncRemotePlaylists(source?: SourceId): Promise<Playlist[]> {
    const targets = source
      ? [this.getAdapter(source)]
      : [...this.adapters.values()].filter((a) => Boolean(a.getUserPlaylists));

    await Promise.all(
      targets.map(async (adapter) => {
        if (!adapter.getUserPlaylists) return;
        try {
          await withTimeout(adapter.getUserPlaylists(), 9000, adapter.descriptor.id);
        } catch {
          // 单平台歌单同步失败不影响其他平台
        }
      })
    );

    return this.ctx.appStore.getRemotePlaylistsCache();
  }

  async getPlaylistTracks(playlist: Playlist): Promise<Track[]> {
    if (playlist.isCustomMix || playlist.source === 'local-mix') {
      return playlist.tracks ?? [];
    }
    const adapter = this.getAdapter(playlist.source);
    if (!adapter.getPlaylistTracks) return playlist.tracks ?? [];
    return await adapter.getPlaylistTracks(playlist);
  }

  async scanLocalTracks(): Promise<Track[]> {
    return await this.localAdapter.scanAll();
  }
}
