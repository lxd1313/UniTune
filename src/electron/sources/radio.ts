import type {
  AccountInfo,
  LyricLine,
  PlayableStream,
  Playlist,
  SourceDescriptor,
  Track,
} from '../../shared/types';
import { cleanHttpsUrl, makeTrackUid, type MusicSourceAdapter, type SourceContext } from './base';

interface RadioStationRaw {
  stationuuid: string;
  name: string;
  url_resolved: string;
  favicon?: string;
  country?: string;
  tags?: string;
  bitrate?: number;
}

export class RadioSource implements MusicSourceAdapter {
  readonly descriptor: SourceDescriptor = {
    id: 'radio',
    name: '全球免费电台',
    badge: '电台',
    badgeColor: '#06b6d4',
    supportsLogin: false,
    supportsQrLogin: false,
    isFreePublic: true,
    description: '基于 Radio Browser 开放网络，免登录收听全球华语流行、Lo-Fi 与爵士电台',
  };

  private readonly ctx: SourceContext;

  constructor(ctx: SourceContext) {
    this.ctx = ctx;
  }

  private mapStation(s: RadioStationRaw): Track {
    return {
      uid: makeTrackUid('radio', s.stationuuid),
      source: 'radio',
      sourceTrackId: s.stationuuid,
      title: s.name.trim(),
      artists: [s.country || '全球广播电台'],
      album: s.tags?.split(',').slice(0, 2).join(' · ') || '24h 在线直播流',
      durationSec: 0,
      coverUrl: cleanHttpsUrl(s.favicon),
      streamUrl: s.url_resolved,
      playable: Boolean(s.url_resolved),
    };
  }

  async search(query: string, limit = 12): Promise<Track[]> {
    const url = `https://de1.api.radio-browser.info/json/stations/search?name=${encodeURIComponent(
      query
    )}&hidebroken=true&order=votes&reverse=true&limit=${limit}`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'UniTuneMusicPlayer/1.0' },
    });
    const list = (await res.json()) as RadioStationRaw[];
    return (Array.isArray(list) ? list : [])
      .filter((s) => Boolean(s.url_resolved))
      .map((s) => this.mapStation(s));
  }

  async getDiscoverTracks(): Promise<Track[]> {
    const url =
      'https://de1.api.radio-browser.info/json/stations/search?tag=lofi,pop,chill&hidebroken=true&order=clickcount&reverse=true&limit=12';
    const res = await fetch(url, {
      headers: { 'User-Agent': 'UniTuneMusicPlayer/1.0' },
    });
    const list = (await res.json()) as RadioStationRaw[];
    return (Array.isArray(list) ? list : [])
      .filter((s) => Boolean(s.url_resolved))
      .map((s) => this.mapStation(s));
  }

  async getDiscoverPlaylists(): Promise<Playlist[]> {
    return [
      {
        uid: 'radio:lofi',
        source: 'radio',
        sourcePlaylistId: 'lofi',
        name: '24h 免费 Lo-Fi 学习电台',
        description: '全球公开免费流，不用登录直接听',
        trackCount: 12,
      },
    ];
  }

  async getPlaylistTracks(): Promise<Track[]> {
    return await this.getDiscoverTracks();
  }

  async getPlayableUrl(track: Track): Promise<PlayableStream> {
    if (!track.streamUrl) {
      return {
        url: '',
        source: 'radio',
        qualityLabel: '不可用',
        errorReason: '电台流地址缺失',
      };
    }

    const proxied = this.ctx.audioProxy.registerStream({
      type: 'remote',
      url: track.streamUrl,
    });
    return {
      url: proxied,
      source: 'radio',
      qualityLabel: '公开电台直播流',
    };
  }

  async getLyrics(): Promise<LyricLine[]> {
    return [];
  }

  async getAccountInfo(): Promise<AccountInfo> {
    return {
      source: 'radio',
      loggedIn: true,
      nickname: '公开电台在线',
      statusMessage: '免登录直接收听',
    };
  }

  async logout(): Promise<AccountInfo> {
    return await this.getAccountInfo();
  }
}
