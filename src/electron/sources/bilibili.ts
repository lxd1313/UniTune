import type {
  AccountInfo,
  LyricLine,
  PlayableStream,
  Playlist,
  SourceDescriptor,
  Track,
} from '../../shared/types';
import {
  cleanHttpsUrl,
  makeTrackUid,
  sanitizeDisplayName,
  type MusicSourceAdapter,
  type SourceContext,
} from './base';

const BILI_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36';

function stripHtmlTags(text: string): string {
  return text.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"');
}

function parseDurationText(dur: string | number): number {
  if (typeof dur === 'number') return dur;
  const parts = String(dur)
    .split(':')
    .map((p) => Number.parseInt(p, 10));
  if (parts.length === 2 && !Number.isNaN(parts[0]) && !Number.isNaN(parts[1])) {
    return parts[0] * 60 + parts[1];
  }
  if (parts.length === 3) {
    return (parts[0] || 0) * 3600 + (parts[1] || 0) * 60 + (parts[2] || 0);
  }
  return 0;
}

export class BilibiliSource implements MusicSourceAdapter {
  readonly descriptor: SourceDescriptor = {
    id: 'bilibili',
    name: '哔哩哔哩音乐',
    badge: 'B站',
    badgeColor: '#fb7299',
    supportsLogin: true,
    supportsQrLogin: false,
    isFreePublic: true,
    description: '免登录畅听 B 站音乐区音频、现场 Live 与翻唱；登录后可同步个人收藏夹',
  };

  private readonly ctx: SourceContext;
  private cachedBuvid = '';

  constructor(ctx: SourceContext) {
    this.ctx = ctx;
  }

  private async ensureCookieHeader(): Promise<string> {
    const saved = this.ctx.secretStore.get('bilibili')?.cookie;
    if (saved) return saved;
    if (this.cachedBuvid) return this.cachedBuvid;

    try {
      const res = await fetch('https://api.bilibili.com/x/frontend/finger/spi', {
        headers: { 'User-Agent': BILI_UA, Referer: 'https://www.bilibili.com/' },
      });
      const json = (await res.json()) as { data?: { b_3?: string; b_4?: string } };
      if (json?.data?.b_3) {
        this.cachedBuvid = `buvid3=${json.data.b_3}; buvid4=${json.data.b_4 ?? ''}`;
        return this.cachedBuvid;
      }
    } catch {
      // 忽略 SPI 失败，使用兜底标记
    }
    return 'buvid3=unitune-guest-buvid3';
  }

  private async biliFetch<T>(url: string): Promise<T> {
    const cookie = await this.ensureCookieHeader();
    const res = await fetch(url, {
      headers: {
        'User-Agent': BILI_UA,
        Referer: 'https://www.bilibili.com/',
        Cookie: cookie,
      },
    });
    return (await res.json()) as T;
  }

  async search(query: string, limit = 15): Promise<Track[]> {
    const url = `https://api.bilibili.com/x/web-interface/search/type?search_type=video&keyword=${encodeURIComponent(
      query
    )}&tids=3&page_size=${limit}`;
    const json = await this.biliFetch<{
      code: number;
      data?: {
        result?: Array<{
          bvid: string;
          aid: number;
          title: string;
          author: string;
          pic: string;
          duration: string;
        }>;
      };
    }>(url);

    const list = json?.data?.result ?? [];
    return list.map((item) => ({
      uid: makeTrackUid('bilibili', item.bvid),
      source: 'bilibili',
      sourceTrackId: item.bvid,
      bvid: item.bvid,
      title: stripHtmlTags(item.title),
      artists: [item.author || 'UP主'],
      album: 'Bilibili 音乐区',
      durationSec: parseDurationText(item.duration),
      coverUrl: cleanHttpsUrl(item.pic),
      playable: true,
    }));
  }

  async getDiscoverTracks(): Promise<Track[]> {
    const json = await this.biliFetch<{
      code: number;
      data?: {
        list?: Array<{
          bvid: string;
          title: string;
          owner?: { name?: string };
          pic: string;
          duration: number;
        }>;
      };
    }>('https://api.bilibili.com/x/web-interface/ranking/v2?rid=3&type=all');

    return (json?.data?.list ?? []).slice(0, 16).map((item) => ({
      uid: makeTrackUid('bilibili', item.bvid),
      source: 'bilibili',
      sourceTrackId: item.bvid,
      bvid: item.bvid,
      title: item.title,
      artists: [item.owner?.name ?? 'UP主'],
      album: 'B站音乐热门榜',
      durationSec: item.duration ?? 0,
      coverUrl: cleanHttpsUrl(item.pic),
      playable: true,
    }));
  }

  async getPlayableUrl(track: Track): Promise<PlayableStream> {
    const bvid = track.bvid || track.sourceTrackId;
    let cid = track.cid;

    if (!cid) {
      const pageRes = await this.biliFetch<{
        data?: Array<{ cid: number }>;
      }>(`https://api.bilibili.com/x/player/pagelist?bvid=${encodeURIComponent(bvid)}`);
      cid = pageRes?.data?.[0]?.cid ? String(pageRes.data[0].cid) : '';
    }

    if (!cid) {
      return {
        url: '',
        source: 'bilibili',
        qualityLabel: '不可用',
        errorReason: '未能获取到 B 站视频分P信息',
      };
    }

    const playRes = await this.biliFetch<{
      data?: {
        dash?: {
          audio?: Array<{ baseUrl?: string; base_url?: string; bandwidth?: number }>;
        };
        durl?: Array<{ url?: string }>;
      };
    }>(
      `https://api.bilibili.com/x/player/playurl?bvid=${encodeURIComponent(
        bvid
      )}&cid=${encodeURIComponent(cid)}&fnval=16`
    );

    const audios = [...(playRes?.data?.dash?.audio ?? [])].sort(
      (a, b) => (b.bandwidth ?? 0) - (a.bandwidth ?? 0)
    );
    const rawUrl = audios[0]?.baseUrl ?? audios[0]?.base_url ?? playRes?.data?.durl?.[0]?.url;

    if (!rawUrl) {
      return {
        url: '',
        source: 'bilibili',
        qualityLabel: '不可用',
        errorReason: 'B 站未返回可播音频流',
      };
    }

    const cookie = await this.ensureCookieHeader();
    const proxied = this.ctx.audioProxy.registerStream({
      type: 'remote',
      url: rawUrl,
      headers: {
        Referer: `https://www.bilibili.com/video/${bvid}`,
        Origin: 'https://www.bilibili.com',
        Cookie: cookie,
      },
      mimeType: audios.length > 0 ? 'audio/mp4' : undefined,
    });

    return {
      url: proxied,
      source: 'bilibili',
      qualityLabel: audios.length > 0 ? 'B站高音质音频流' : 'B站流媒体',
    };
  }

  async getLyrics(): Promise<LyricLine[]> {
    return [];
  }

  getOfficialLoginConfig() {
    return {
      title: '哔哩哔哩',
      loginUrl: 'https://passport.bilibili.com/login',
      cookieUrl: 'https://www.bilibili.com/',
      requiredCookieNames: ['SESSDATA', 'DedeUserID'],
    };
  }

  async saveCookieLogin(cookie: string): Promise<AccountInfo> {
    this.ctx.secretStore.set('bilibili', { cookie, updatedAt: Date.now() });
    return await this.getAccountInfo();
  }

  async getAccountInfo(): Promise<AccountInfo> {
    const saved = this.ctx.secretStore.get('bilibili');
    if (!saved?.cookie) {
      return {
        source: 'bilibili',
        loggedIn: false,
        statusMessage: '未登录（公开音乐无需登录即可播放）',
      };
    }

    try {
      const res = await this.biliFetch<{
        code: number;
        data?: { isLogin: boolean; mid?: number; uname?: string; face?: string };
      }>('https://api.bilibili.com/x/web-interface/nav');

      if (res?.data?.isLogin) {
        const info: AccountInfo = {
          source: 'bilibili',
          loggedIn: true,
          userId: String(res.data.mid ?? ''),
          nickname: sanitizeDisplayName(res.data.uname, 'B站用户'),
          avatarUrl: cleanHttpsUrl(res.data.face),
          lastCheckedAt: Date.now(),
          statusMessage: '已连接，可同步个人收藏夹',
        };
        this.ctx.secretStore.set('bilibili', {
          ...saved,
          userId: info.userId,
          nickname: info.nickname,
          avatarUrl: info.avatarUrl,
          updatedAt: Date.now(),
        });
        return info;
      }
    } catch {
      return {
        source: 'bilibili',
        loggedIn: true,
        userId: saved.userId,
        nickname: sanitizeDisplayName(saved.nickname, 'B站用户'),
        avatarUrl: saved.avatarUrl,
        lastCheckedAt: saved.updatedAt,
        statusMessage: '使用本地加密登录态（网络波动，稍后自动复核）',
      };
    }

    return {
      source: 'bilibili',
      loggedIn: false,
      statusMessage: '登录态已过期，请重新登录',
    };
  }

  async logout(): Promise<AccountInfo> {
    this.ctx.secretStore.delete('bilibili');
    this.ctx.appStore.clearRemotePlaylistsCache('bilibili');
    return { source: 'bilibili', loggedIn: false, statusMessage: '已退出登录' };
  }

  async getUserPlaylists(): Promise<Playlist[]> {
    const account = await this.getAccountInfo();
    if (!account.loggedIn || !account.userId) return [];

    const res = await this.biliFetch<{
      data?: {
        list?: Array<{ id: number; title: string; media_count: number }>;
      };
    }>(
      `https://api.bilibili.com/x/v3/fav/folder/created/list-all?up_mid=${encodeURIComponent(
        account.userId
      )}`
    );

    const playlists: Playlist[] = (res?.data?.list ?? []).map((f) => ({
      uid: `bilibili:${f.id}`,
      source: 'bilibili',
      sourcePlaylistId: String(f.id),
      name: `B站收藏 · ${f.title}`,
      trackCount: f.media_count ?? 0,
      isUserOwned: true,
      updatedAt: Date.now(),
    }));

    this.ctx.appStore.setRemotePlaylistsCache('bilibili', playlists);
    return playlists;
  }

  async getPlaylistTracks(playlist: Playlist): Promise<Track[]> {
    const res = await this.biliFetch<{
      data?: {
        medias?: Array<{
          bvid: string;
          title: string;
          cover: string;
          duration: number;
          upper?: { name?: string };
        }>;
      };
    }>(
      `https://api.bilibili.com/x/v3/fav/resource/list?media_id=${encodeURIComponent(
        playlist.sourcePlaylistId
      )}&pn=1&ps=40`
    );

    return (res?.data?.medias ?? []).map((m) => ({
      uid: makeTrackUid('bilibili', m.bvid),
      source: 'bilibili',
      sourceTrackId: m.bvid,
      bvid: m.bvid,
      title: m.title,
      artists: [m.upper?.name ?? 'UP主'],
      album: playlist.name,
      durationSec: m.duration ?? 0,
      coverUrl: cleanHttpsUrl(m.cover),
      playable: true,
    }));
  }
}
