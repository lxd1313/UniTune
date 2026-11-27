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

export class KuwoSource implements MusicSourceAdapter {
  readonly descriptor: SourceDescriptor = {
    id: 'kuwo',
    name: '酷我音乐',
    badge: '酷我',
    badgeColor: '#f97316',
    supportsLogin: true,
    supportsQrLogin: false,
    isFreePublic: false,
    description: '公开搜索与网页端音频解析，支持官方网页会话登录与歌单 ID 导入',
  };

  private readonly ctx: SourceContext;

  constructor(ctx: SourceContext) {
    this.ctx = ctx;
  }

  async search(query: string, limit = 15): Promise<Track[]> {
    try {
      const url = `https://search.kuwo.cn/r.s?all=${encodeURIComponent(
        query
      )}&ft=music&itemset=web_2013&client=kt&pn=0&rn=${limit}&rformat=json&encoding=utf8`;
      const res = await fetch(url, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/134.0.0.0 Safari/537.36',
          Referer: 'https://www.kuwo.cn/',
        },
      });
      const text = await res.text();
      const normalized = text.replace(/'/g, '"');
      const json = JSON.parse(normalized) as {
        abslist?: Array<{
          MUSICRID?: string;
          SONGNAME?: string;
          ARTIST?: string;
          ALBUM?: string;
          DURATION?: string;
        }>;
      };

      return (json?.abslist ?? [])
        .map((item) => {
          const rid = (item.MUSICRID ?? '').replace('MUSIC_', '');
          if (!rid) return null;
          return {
            uid: makeTrackUid('kuwo', rid),
            source: 'kuwo' as const,
            sourceTrackId: rid,
            title: decodeHtmlEntities(item.SONGNAME ?? '未知歌曲') || '未知歌曲',
            artists: item.ARTIST
              ? decodeHtmlEntities(item.ARTIST).split('&').map((s) => s.trim()).filter(Boolean)
              : ['未知歌手'],
            album: decodeHtmlEntities(item.ALBUM || '酷我曲库') || '酷我曲库',
            durationSec: Number.parseInt(item.DURATION ?? '0', 10) || 0,
            playable: true,
          };
        })
        .filter((t): t is NonNullable<typeof t> => t !== null);
    } catch {
      return [];
    }
  }

  async getPlayableUrl(track: Track): Promise<PlayableStream> {
    const cookie = this.ctx.secretStore.get('kuwo')?.cookie ?? '';
    try {
      const url = `https://antiserver.kuwo.cn/anti.s?type=convert_url&rid=${encodeURIComponent(
        track.sourceTrackId
      )}&format=mp3&response=url`;
      const res = await fetch(url, {
        headers: {
          Referer: 'https://www.kuwo.cn/',
          ...(cookie ? { Cookie: cookie } : {}),
        },
      });
      const streamUrl = cleanHttpsUrl((await res.text()).trim());
      if (!streamUrl || !streamUrl.startsWith('http')) {
        return {
          url: '',
          source: 'kuwo',
          qualityLabel: '无直链',
          errorReason: '酷我该曲目暂无公开可播地址或需要登录授权',
        };
      }
      const streamHeaders: Record<string, string> = {
        Referer: 'https://www.kuwo.cn/',
        ...(cookie ? { Cookie: cookie } : {}),
      };
      const probe = await probeRemoteAudioValidity(streamUrl, streamHeaders, track.durationSec);
      if (!probe.ok) {
        return {
          url: '',
          source: 'kuwo',
          qualityLabel: '已下线/不可播',
          errorReason: probe.reason || '酷我该曲目当前不可播放',
        };
      }
      const proxied = this.ctx.audioProxy.registerStream({
        type: 'remote',
        url: streamUrl,
        headers: streamHeaders,
      });
      return {
        url: proxied,
        source: 'kuwo',
        qualityLabel: '酷我 MP3',
      };
    } catch (err) {
      return {
        url: '',
        source: 'kuwo',
        qualityLabel: '失败',
        errorReason: err instanceof Error ? err.message : '酷我解析失败',
      };
    }
  }

  async getLyrics(track: Track): Promise<LyricLine[]> {
    try {
      const url = `https://m.kuwo.cn/newh5/singles/songinfoandlrc?musicId=${encodeURIComponent(
        track.sourceTrackId
      )}`;
      const res = await fetch(url);
      const json = (await res.json()) as {
        data?: { lrclist?: Array<{ lineLyric: string; time: string }> };
      };
      const lines = json?.data?.lrclist ?? [];
      if (lines.length === 0) return [];
      const lrcText = lines
        .map((l) => {
          const sec = Number.parseFloat(l.time) || 0;
          const m = Math.floor(sec / 60);
          const s = (sec % 60).toFixed(2).padStart(5, '0');
          return `[${String(m).padStart(2, '0')}:${s}]${l.lineLyric}`;
        })
        .join('\n');
      return parseLyrics(lrcText);
    } catch {
      return [];
    }
  }

  getOfficialLoginConfig() {
    return {
      title: '酷我音乐',
      loginUrl: 'https://www.kuwo.cn/',
      cookieUrl: 'https://www.kuwo.cn/',
      requiredCookieNames: ['userid', 'websid', 'kw_token'],
    };
  }

  async saveCookieLogin(cookie: string): Promise<AccountInfo> {
    this.ctx.secretStore.set('kuwo', { cookie, nickname: '酷我会话已保存', updatedAt: Date.now() });
    return await this.getAccountInfo();
  }

  async getAccountInfo(): Promise<AccountInfo> {
    const saved = this.ctx.secretStore.get('kuwo');
    if (saved?.cookie) {
      return {
        source: 'kuwo',
        loggedIn: true,
        nickname: saved.nickname ?? '酷我账号已连接',
        lastCheckedAt: saved.updatedAt,
        statusMessage: '网页会话已加密保留',
      };
    }
    return { source: 'kuwo', loggedIn: false, statusMessage: '未登录（可使用公开搜索）' };
  }

  async logout(): Promise<AccountInfo> {
    this.ctx.secretStore.delete('kuwo');
    return { source: 'kuwo', loggedIn: false, statusMessage: '已清除登录态' };
  }

  async importPlaylistByUrl(urlOrId: string): Promise<Playlist> {
    const match = urlOrId.match(/(\d{5,})/);
    const pid = match?.[1] ?? urlOrId.trim();
    const res = await fetch(
      `https://nplserver.kuwo.cn/pl.svc?op=getlistinfo&pid=${encodeURIComponent(
        pid
      )}&pn=0&rn=100&encode=utf8&keyset=pl2012&identity=kuwo`
    );
    const json = (await res.json()) as {
      title?: string;
      pic?: string;
      musiclist?: Array<{
        id: string;
        name: string;
        artist: string;
        album: string;
        duration: string;
      }>;
    };
    const tracks: Track[] = (json?.musiclist ?? []).map((m) => ({
      uid: makeTrackUid('kuwo', m.id),
      source: 'kuwo',
      sourceTrackId: String(m.id),
      title: m.name,
      artists: m.artist ? m.artist.split('&').map((s) => s.trim()) : ['未知歌手'],
      album: m.album || '酷我歌单',
      durationSec: Number.parseInt(m.duration ?? '0', 10) || 0,
      playable: true,
    }));

    return {
      uid: `kuwo:${pid}`,
      source: 'kuwo',
      sourcePlaylistId: pid,
      name: json?.title || `酷我歌单 #${pid}`,
      coverUrl: cleanHttpsUrl(json?.pic),
      trackCount: tracks.length,
      tracks,
    };
  }
}
