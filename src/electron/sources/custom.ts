import type {
  AccountInfo,
  LyricLine,
  PlayableStream,
  SourceDescriptor,
  Track,
} from '../../shared/types';
import {
  assertSafePublicUrl,
  cleanHttpsUrl,
  makeTrackUid,
  type MusicSourceAdapter,
  type SourceContext,
} from './base';

export class CustomSource implements MusicSourceAdapter {
  readonly descriptor: SourceDescriptor = {
    id: 'custom',
    name: '自定义公开音源',
    badge: '扩展',
    badgeColor: '#8b5cf6',
    supportsLogin: false,
    supportsQrLogin: false,
    isFreePublic: true,
    description: '标准化自定义 HTTP/JSON 公开音源插槽（参考 MusicFree 插件配置思路）',
  };

  private readonly ctx: SourceContext;

  constructor(ctx: SourceContext) {
    this.ctx = ctx;
  }

  async search(query: string): Promise<Track[]> {
    const configs = this.ctx.appStore.getConfig().customSources.filter((s) => s.enabled);
    if (configs.length === 0) return [];

    const results: Track[] = [];
    for (const cfg of configs) {
      try {
        const endpoint = cfg.searchUrlTemplate.replace('{query}', encodeURIComponent(query));
        const safeUrl = assertSafePublicUrl(endpoint);
        const res = await fetch(safeUrl.toString(), { signal: AbortSignal.timeout(6000) });
        const json = (await res.json()) as {
          data?: Array<{
            id?: string | number;
            title?: string;
            name?: string;
            artist?: string;
            artists?: string[];
            album?: string;
            duration?: number;
            cover?: string;
            url?: string;
          }>;
        };
        const items = Array.isArray(json?.data) ? json.data : [];
        for (const item of items) {
          const id = String(item.id ?? item.url ?? Math.random());
          const streamUrl =
            item.url ??
            (cfg.streamUrlTemplate
              ? cfg.streamUrlTemplate.replace('{id}', encodeURIComponent(id))
              : '');
          results.push({
            uid: makeTrackUid('custom', `${cfg.id}:${id}`),
            source: 'custom',
            sourceTrackId: id,
            title: item.title ?? item.name ?? '未命名曲目',
            artists: item.artists ?? (item.artist ? [item.artist] : [cfg.name]),
            album: item.album ?? cfg.name,
            durationSec: item.duration ?? 0,
            coverUrl: cleanHttpsUrl(item.cover),
            streamUrl,
            playable: Boolean(streamUrl),
          });
        }
      } catch {
        // 单个自定义源出错不影响其他源
      }
    }
    return results;
  }

  async getPlayableUrl(track: Track): Promise<PlayableStream> {
    if (!track.streamUrl) {
      return {
        url: '',
        source: 'custom',
        qualityLabel: '不可用',
        errorReason: '自定义音源未返回音频直链',
      };
    }
    try {
      const safeUrl = assertSafePublicUrl(track.streamUrl);
      return {
        url: this.ctx.audioProxy.registerStream({ type: 'remote', url: safeUrl.toString() }),
        source: 'custom',
        qualityLabel: '自定义音源流',
      };
    } catch (err) {
      return {
        url: '',
        source: 'custom',
        qualityLabel: '已拦截',
        errorReason: err instanceof Error ? err.message : '音频链接不符合安全策略',
      };
    }
  }

  async getLyrics(): Promise<LyricLine[]> {
    return [];
  }

  async getAccountInfo(): Promise<AccountInfo> {
    const enabledCount = this.ctx.appStore
      .getConfig()
      .customSources.filter((s) => s.enabled).length;
    return {
      source: 'custom',
      loggedIn: enabledCount > 0,
      nickname: enabledCount > 0 ? `已启用 ${enabledCount} 个扩展源` : '未配置扩展源',
      statusMessage: '可在设置中添加公开 JSON 音源模板',
    };
  }

  async logout(): Promise<AccountInfo> {
    return await this.getAccountInfo();
  }
}
