import type {
  AccountInfo,
  LyricLine,
  PlayableStream,
  Playlist,
  SourceDescriptor,
  Track,
} from '../../shared/types';
import { cleanHttpsUrl, makeTrackUid, type MusicSourceAdapter, type SourceContext } from './base';

interface AudiusTrackRaw {
  id: string;
  title: string;
  duration?: number;
  user?: { name?: string };
  artwork?: { '150x150'?: string; '480x480'?: string };
}

interface AudiusPlaylistRaw {
  id: string;
  playlist_name: string;
  description?: string;
  user?: { name?: string };
  artwork?: { '150x150'?: string; '480x480'?: string };
  total_play_count?: number;
  playlist_contents?: Array<{ track_id: string }>;
}

const APP_NAME = 'UniTuneMusicPlayer';

export class AudiusSource implements MusicSourceAdapter {
  readonly descriptor: SourceDescriptor = {
    id: 'audius',
    name: 'Audius 开源曲库',
    badge: 'Audius',
    badgeColor: '#cc0fe0',
    supportsLogin: false,
    supportsQrLogin: false,
    isFreePublic: true,
    description: '全球去中心化免费开源音乐网络，免登录即可畅听完整独立流行/电音曲目',
  };

  private readonly ctx: SourceContext;
  private hostCache = '';

  constructor(ctx: SourceContext) {
    this.ctx = ctx;
    if (process.env.NODE_ENV !== 'test' && !process.env.VITEST) {
      void this.getApiHost().catch(() => {});
    }
  }

  private async getApiHost(): Promise<string> {
    if (this.hostCache) return this.hostCache;
    try {
      const res = await fetch('https://api.audius.co', {
        signal: AbortSignal.timeout(2500),
      });
      const json = (await res.json()) as { data?: string[] };
      if (json?.data?.[0]) {
        this.hostCache = json.data[0].replace(/\/+$/, '');
        return this.hostCache;
      }
    } catch {
      // 回退常用公开节点
    }
    this.hostCache = 'https://discoveryprovider.audius.co';
    return this.hostCache;
  }

  private mapTrack(item: AudiusTrackRaw): Track {
    return {
      uid: makeTrackUid('audius', item.id),
      source: 'audius',
      sourceTrackId: item.id,
      title: item.title,
      artists: [item.user?.name || 'Independent Artist'],
      album: 'Audius Open Music',
      durationSec: item.duration ?? 0,
      coverUrl: cleanHttpsUrl(item.artwork?.['480x480'] ?? item.artwork?.['150x150']),
      playable: true,
    };
  }

  async search(query: string, limit = 15): Promise<Track[]> {
    const host = await this.getApiHost();
    const res = await fetch(
      `${host}/v1/tracks/search?query=${encodeURIComponent(query)}&app_name=${APP_NAME}&limit=${limit}`
    );
    const json = (await res.json()) as { data?: AudiusTrackRaw[] };
    return (json?.data ?? []).slice(0, limit).map((t) => this.mapTrack(t));
  }

  async getDiscoverTracks(): Promise<Track[]> {
    const host = await this.getApiHost();
    const res = await fetch(`${host}/v1/tracks/trending?app_name=${APP_NAME}&limit=16`);
    const json = (await res.json()) as { data?: AudiusTrackRaw[] };
    return (json?.data ?? []).map((t) => this.mapTrack(t));
  }

  async getDiscoverPlaylists(): Promise<Playlist[]> {
    const host = await this.getApiHost();
    const res = await fetch(`${host}/v1/playlists/trending?app_name=${APP_NAME}&limit=8`);
    const json = (await res.json()) as { data?: AudiusPlaylistRaw[] };
    return (json?.data ?? []).map((p) => ({
      uid: `audius:${p.id}`,
      source: 'audius',
      sourcePlaylistId: p.id,
      name: p.playlist_name,
      description: p.description,
      coverUrl: cleanHttpsUrl(p.artwork?.['480x480'] ?? p.artwork?.['150x150']),
      creatorName: p.user?.name,
      trackCount: p.playlist_contents?.length ?? 0,
    }));
  }

  async getPlaylistTracks(playlist: Playlist): Promise<Track[]> {
    const host = await this.getApiHost();
    const res = await fetch(
      `${host}/v1/playlists/${encodeURIComponent(playlist.sourcePlaylistId)}/tracks?app_name=${APP_NAME}`
    );
    const json = (await res.json()) as { data?: AudiusTrackRaw[] };
    return (json?.data ?? []).map((t) => this.mapTrack(t));
  }

  async getPlayableUrl(track: Track): Promise<PlayableStream> {
    const host = await this.getApiHost();
    const rawStreamUrl = `${host}/v1/tracks/${encodeURIComponent(
      track.sourceTrackId
    )}/stream?app_name=${APP_NAME}`;
    const proxied = this.ctx.audioProxy.registerStream({
      type: 'remote',
      url: rawStreamUrl,
      mimeType: 'audio/mpeg',
    });
    return {
      url: proxied,
      source: 'audius',
      qualityLabel: 'Audius 免费直链 320k',
    };
  }

  async getLyrics(): Promise<LyricLine[]> {
    return [];
  }

  async getAccountInfo(): Promise<AccountInfo> {
    return {
      source: 'audius',
      loggedIn: true,
      nickname: '公开曲库已就绪',
      statusMessage: '免登录直接收听',
    };
  }

  async logout(): Promise<AccountInfo> {
    return await this.getAccountInfo();
  }
}
