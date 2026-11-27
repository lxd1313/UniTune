import type {
  AccountInfo,
  LyricLine,
  PlayableStream,
  Playlist,
  SourceDescriptor,
  Track,
} from '../../shared/types';
import { parseLyrics } from '../../shared/lyrics';
import {
  cleanHttpsUrl,
  decodeHtmlEntities,
  makeTrackUid,
  probeRemoteAudioValidity,
  type MusicSourceAdapter,
  type SourceContext,
} from './base';

export class KugouSource implements MusicSourceAdapter {
  readonly descriptor: SourceDescriptor = {
    id: 'kugou',
    name: '酷狗音乐',
    badge: '酷狗',
    badgeColor: '#0091ff',
    supportsLogin: true,
    supportsQrLogin: false,
    isFreePublic: false,
    description: '公开搜索与免费曲目试听播放，支持网页会话登录保留状态',
  };

  private readonly ctx: SourceContext;

  constructor(ctx: SourceContext) {
    this.ctx = ctx;
  }

  async search(query: string, limit = 15): Promise<Track[]> {
    try {
      const url = `https://songsearch.kugou.com/song_search_v2?keyword=${encodeURIComponent(
        query
      )}&page=1&pagesize=${limit}&platform=WebFilter`;
      const res = await fetch(url, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/134.0.0.0 Safari/537.36',
          Referer: 'https://www.kugou.com/',
        },
      });
      const json = (await res.json()) as {
        data?: {
          lists?: Array<{
            FileHash: string;
            AlbumID?: string;
            SongName: string;
            SingerName: string;
            AlbumName: string;
            Duration: number;
            Privilege?: number;
          }>;
        };
      };

      return (json?.data?.lists ?? []).map((item) => ({
        uid: makeTrackUid('kugou', item.FileHash),
        source: 'kugou',
        sourceTrackId: item.FileHash,
        title: decodeHtmlEntities(item.SongName.replace(/<[^>]+>/g, '')) || '未知歌曲',
        artists: item.SingerName
          ? decodeHtmlEntities(item.SingerName.replace(/<[^>]+>/g, ''))
              .split(/[、,\/]/)
              .map((s) => s.trim())
              .filter(Boolean)
          : ['未知歌手'],
        album: decodeHtmlEntities(item.AlbumName || '酷狗曲库') || '酷狗曲库',
        durationSec: item.Duration ?? 0,
        playable: true,
        vip: (item.Privilege ?? 0) >= 10,
        extra: { albumId: item.AlbumID ?? '' },
      }));
    } catch {
      return [];
    }
  }

  async getPlayableUrl(track: Track): Promise<PlayableStream> {
    const cookie = this.ctx.secretStore.get('kugou')?.cookie ?? '';
    const albumId = String(track.extra?.albumId ?? '');
    try {
      const url = `https://wwwapi.kugou.com/yy/index.php?r=play/getdata&hash=${encodeURIComponent(
        track.sourceTrackId
      )}&album_id=${encodeURIComponent(albumId)}&mid=unitune1234567890`;
      const res = await fetch(url, {
        headers: {
          Referer: 'https://www.kugou.com/',
          Cookie: cookie || 'kg_mid=unitune1234567890',
        },
      });
      const json = (await res.json()) as {
        data?: { play_url?: string; img?: string; lyrics?: string };
      };
      const playUrl = cleanHttpsUrl(json?.data?.play_url);
      if (!playUrl) {
        return {
          url: '',
          source: 'kugou',
          qualityLabel: '无直链',
          errorReason: '酷狗该曲目暂无公开试听或需要会员登录态',
        };
      }

      const streamHeaders: Record<string, string> = {
        Referer: 'https://www.kugou.com/',
        ...(cookie ? { Cookie: cookie } : {}),
      };
      const probe = await probeRemoteAudioValidity(playUrl, streamHeaders, track.durationSec);
      if (!probe.ok) {
        return {
          url: '',
          source: 'kugou',
          qualityLabel: '已下线/不可播',
          errorReason: probe.reason || '酷狗该曲目暂无可播直链',
        };
      }

      const proxied = this.ctx.audioProxy.registerStream({
        type: 'remote',
        url: playUrl,
        headers: streamHeaders,
      });
      return {
        url: proxied,
        source: 'kugou',
        qualityLabel: '酷狗标准音质',
      };
    } catch (err) {
      return {
        url: '',
        source: 'kugou',
        qualityLabel: '失败',
        errorReason: err instanceof Error ? err.message : '酷狗音频获取失败',
      };
    }
  }

  async getLyrics(track: Track): Promise<LyricLine[]> {
    try {
      const albumId = String(track.extra?.albumId ?? '');
      const url = `https://wwwapi.kugou.com/yy/index.php?r=play/getdata&hash=${encodeURIComponent(
        track.sourceTrackId
      )}&album_id=${encodeURIComponent(albumId)}&mid=unitune1234567890`;
      const res = await fetch(url, {
        headers: {
          Referer: 'https://www.kugou.com/',
          Cookie: 'kg_mid=unitune1234567890',
        },
      });
      const json = (await res.json()) as { data?: { lyrics?: string } };
      return json?.data?.lyrics ? parseLyrics(json.data.lyrics) : [];
    } catch {
      return [];
    }
  }

  getOfficialLoginConfig() {
    return {
      title: '酷狗音乐',
      loginUrl: 'https://www.kugou.com/',
      cookieUrl: 'https://www.kugou.com/',
      requiredCookieNames: ['KuGoo', 'KugooID', 't'],
    };
  }

  async saveCookieLogin(cookie: string): Promise<AccountInfo> {
    this.ctx.secretStore.set('kugou', { cookie, nickname: '酷狗会话已保存', updatedAt: Date.now() });
    return await this.getAccountInfo();
  }

  async getAccountInfo(): Promise<AccountInfo> {
    const saved = this.ctx.secretStore.get('kugou');
    if (saved?.cookie) {
      return {
        source: 'kugou',
        loggedIn: true,
        nickname: saved.nickname ?? '酷狗账号已连接',
        lastCheckedAt: saved.updatedAt,
        statusMessage: '网页会话已加密保留',
      };
    }
    return { source: 'kugou', loggedIn: false, statusMessage: '未登录（可使用公开搜索）' };
  }

  async logout(): Promise<AccountInfo> {
    this.ctx.secretStore.delete('kugou');
    return { source: 'kugou', loggedIn: false, statusMessage: '已清除登录态' };
  }

  async importPlaylistByUrl(urlOrId: string): Promise<Playlist> {
    const idMatch = urlOrId.match(/special\/single\/(\d+)|plist\/list\/(\d+)|(\d{4,})/);
    const pid = idMatch?.[1] ?? idMatch?.[2] ?? idMatch?.[3] ?? urlOrId.trim();
    if (!pid) {
      throw new Error('请输入有效的酷狗歌单链接或数字 ID');
    }

    const res = await fetch(
      `https://m.kugou.com/plist/list/${encodeURIComponent(pid)}?json=true`,
      {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) AppleWebKit/605.1.15',
          Referer: 'https://m.kugou.com/',
        },
        signal: AbortSignal.timeout(6000),
      }
    );
    if (!res.ok) {
      throw new Error(`酷狗歌单接口请求失败 (HTTP ${res.status})`);
    }
    const json = (await res.json()) as {
      info?: { list?: { specialname?: string; imgurl?: string; intro?: string } };
      list?: {
        list?: {
          info?: Array<{
            hash?: string;
            album_id?: string;
            filename?: string;
            duration?: number;
            privilege?: number;
            trans_param?: { union_cover?: string };
          }>;
        };
      };
    };

    const rawItems = json?.list?.list?.info ?? [];
    const tracks: Track[] = [];
    for (const item of rawItems) {
      if (!item.hash) continue;
      const full = decodeHtmlEntities(item.filename || '');
      const sep = full.indexOf(' - ');
      const artistPart = sep > 0 ? full.slice(0, sep).trim() : '';
      const titlePart = sep > 0 ? full.slice(sep + 3).trim() : full;
      const cover = item.trans_param?.union_cover
        ? cleanHttpsUrl(item.trans_param.union_cover.replace('{size}', '400'))
        : undefined;
      tracks.push({
        uid: makeTrackUid('kugou', item.hash),
        source: 'kugou',
        sourceTrackId: item.hash,
        title: titlePart || '未知歌曲',
        artists: artistPart
          ? artistPart.split(/[、,\/]/).map((s) => s.trim()).filter(Boolean)
          : ['未知歌手'],
        album: '酷狗歌单',
        durationSec: item.duration ?? 0,
        coverUrl: cover,
        playable: true,
        vip: (item.privilege ?? 0) >= 10,
        extra: { albumId: item.album_id ?? '' },
      });
    }

    if (tracks.length === 0) {
      throw new Error('未能从酷狗获取到公开歌单曲目，请核对歌单 ID 是否有效');
    }

    const meta = json?.info?.list;
    return {
      uid: `kugou:${pid}`,
      source: 'kugou',
      sourcePlaylistId: pid,
      name: decodeHtmlEntities(meta?.specialname || '') || `酷狗歌单 #${pid}`,
      description: meta?.intro ? decodeHtmlEntities(meta.intro) : undefined,
      coverUrl: meta?.imgurl
        ? cleanHttpsUrl(meta.imgurl.replace('{size}', '400'))
        : tracks[0]?.coverUrl,
      trackCount: tracks.length,
      tracks,
    };
  }
}
