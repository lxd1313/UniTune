import crypto from 'node:crypto';
import type {
  AccountInfo,
  LyricLine,
  NasServerConfig,
  PlayableStream,
  Playlist,
  SourceDescriptor,
  Track,
} from '../../shared/types';
import {
  assertValidServerUrl,
  decodeHtmlEntities,
  makeTrackUid,
  type MusicSourceAdapter,
  type SourceContext,
} from './base';

const AUDIO_EXT_REGEX = /\.(mp3|flac|wav|ogg|m4a|aac|opus|webm)$/i;

export function buildSubsonicAuthParams(username: string, password: string): URLSearchParams {
  const salt = crypto.randomBytes(6).toString('hex');
  const token = crypto
    .createHash('md5')
    .update(`${password}${salt}`)
    .digest('hex');
  const params = new URLSearchParams({
    u: username,
    t: token,
    s: salt,
    v: '1.16.1',
    c: 'UniTune',
    f: 'json',
  });
  return params;
}

export function parseWebDavPropfindXml(
  xml: string,
  baseServerUrl: URL
): Array<{ href: string; name: string; isDir: boolean; size?: number }> {
  const results: Array<{ href: string; name: string; isDir: boolean; size?: number }> = [];
  const responseRegex = /<(?:[a-z0-9]+:)?response\b[^>]*>([\s\S]*?)<\/(?:[a-z0-9]+:)?response>/gi;
  let match: RegExpExecArray | null;
  while ((match = responseRegex.exec(xml)) !== null) {
    const block = match[1];
    const hrefMatch = block.match(/<(?:[a-z0-9]+:)?href\b[^>]*>([\s\S]*?)<\/(?:[a-z0-9]+:)?href>/i);
    if (!hrefMatch) continue;
    const rawHref = decodeHtmlEntities(hrefMatch[1]);
    let resolvedUrl: URL;
    try {
      resolvedUrl = new URL(rawHref, baseServerUrl);
    } catch {
      continue;
    }
    const isDir = /<(?:[a-z0-9]+:)?collection\b/i.test(block) || rawHref.endsWith('/');
    const sizeMatch = block.match(
      /<(?:[a-z0-9]+:)?getcontentlength\b[^>]*>(\d+)<\/(?:[a-z0-9]+:)?getcontentlength>/i
    );
    const decodedPath = decodeURIComponent(resolvedUrl.pathname).replace(/\/+$/, '');
    const name = decodedPath.split('/').pop() || '';
    if (!name) continue;
    results.push({
      href: resolvedUrl.toString(),
      name,
      isDir,
      size: sizeMatch ? Number.parseInt(sizeMatch[1], 10) : undefined,
    });
  }
  return results;
}

interface SubsonicSong {
  id: string;
  title?: string;
  artist?: string;
  album?: string;
  duration?: number;
  coverArt?: string;
  contentType?: string;
  suffix?: string;
}

interface SubsonicPlaylist {
  id: string;
  name?: string;
  comment?: string;
  songCount?: number;
  coverArt?: string;
  owner?: string;
}

/**
 * 私有曲库适配器：支持 Navidrome / Subsonic API 与 WebDAV 目录
 */
export class NasSource implements MusicSourceAdapter {
  readonly descriptor: SourceDescriptor = {
    id: 'nas',
    name: 'NAS 私有曲库',
    badge: 'NAS',
    badgeColor: '#14b8a6',
    supportsLogin: false,
    supportsQrLogin: false,
    isFreePublic: true,
    description: '接入 Navidrome / Subsonic 或 WebDAV 个人音乐服务器，加密留存服务器凭据',
  };

  private readonly ctx: SourceContext;
  private readonly fetchImpl: typeof fetch;

  constructor(ctx: SourceContext, fetchImpl: typeof fetch = fetch) {
    this.ctx = ctx;
    this.fetchImpl = fetchImpl;
  }

  private getEnabledServers(serverId?: string): NasServerConfig[] {
    const all = this.ctx.appStore.getConfig().nasServers ?? [];
    return all.filter((s) => s.enabled && (!serverId || s.id === serverId));
  }

  private getServerPassword(serverId: string): string {
    return this.ctx.secretStore.getSecret(`nas:${serverId}`) ?? '';
  }

  private buildSubsonicUrl(
    server: NasServerConfig,
    password: string,
    endpoint: string,
    extra: Record<string, string> = {}
  ): string {
    const base = assertValidServerUrl(server.url);
    const cleanPath = base.pathname.replace(/\/+$/, '');
    const params = buildSubsonicAuthParams(server.username, password);
    for (const [k, v] of Object.entries(extra)) {
      params.set(k, v);
    }
    return `${base.origin}${cleanPath}/rest/${endpoint}?${params.toString()}`;
  }

  private mapSubsonicSong(server: NasServerConfig, password: string, song: SubsonicSong): Track {
    const coverUrl = song.coverArt
      ? this.buildSubsonicUrl(server, password, 'getCoverArt.view', {
          id: song.coverArt,
          size: '400',
        })
      : undefined;
    return {
      uid: makeTrackUid('nas', `${server.id}:subsonic:${song.id}`),
      source: 'nas',
      sourceTrackId: `${server.id}::subsonic::${song.id}`,
      title: song.title || '未命名曲目',
      artists: song.artist ? [song.artist] : [server.name],
      album: song.album || server.name,
      durationSec: Number(song.duration) || 0,
      coverUrl,
      playable: true,
      extra: {
        serverId: server.id,
        protocol: 'subsonic',
        remoteId: song.id,
        mimeType: song.contentType || '',
      },
    };
  }

  async testServer(
    server: NasServerConfig,
    passwordOverride?: string
  ): Promise<{ ok: boolean; message: string }> {
    const password = passwordOverride ?? this.getServerPassword(server.id);
    try {
      const base = assertValidServerUrl(server.url);
      if (server.type === 'subsonic') {
        const url = this.buildSubsonicUrl(server, password, 'ping.view');
        const res = await this.fetchImpl(url, { signal: AbortSignal.timeout(6000) });
        if (!res.ok) return { ok: false, message: `HTTP ${res.status}` };
        const json = (await res.json()) as {
          'subsonic-response'?: { status?: string; error?: { message?: string } };
        };
        const sr = json['subsonic-response'];
        if (sr?.status === 'ok') {
          return { ok: true, message: 'Navidrome / Subsonic 连接成功' };
        }
        return { ok: false, message: sr?.error?.message || 'Subsonic 认证失败' };
      }

      const target = server.rootPath
        ? new URL(server.rootPath.replace(/^\/+/, ''), `${base.toString().replace(/\/+$/, '')}/`)
        : base;
      const authHeader = `Basic ${Buffer.from(`${server.username}:${password}`).toString('base64')}`;
      const res = await this.fetchImpl(target.toString(), {
        method: 'PROPFIND',
        headers: {
          Authorization: authHeader,
          Depth: '0',
        },
        signal: AbortSignal.timeout(6000),
      });
      if (res.status === 207 || res.ok) {
        return { ok: true, message: 'WebDAV 服务器连接成功' };
      }
      return { ok: false, message: `WebDAV 返回 HTTP ${res.status}` };
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : '连接私有服务器失败',
      };
    }
  }

  async search(query: string, limit = 20): Promise<Track[]> {
    const servers = this.getEnabledServers();
    if (servers.length === 0) return [];
    const results: Track[] = [];
    const lower = query.trim().toLowerCase();

    await Promise.all(
      servers.map(async (server) => {
        const password = this.getServerPassword(server.id);
        try {
          if (server.type === 'subsonic') {
            const url = this.buildSubsonicUrl(server, password, 'search3.view', {
              query,
              songCount: String(limit),
              artistCount: '0',
              albumCount: '0',
            });
            const res = await this.fetchImpl(url, { signal: AbortSignal.timeout(6000) });
            if (!res.ok) return;
            const json = (await res.json()) as {
              'subsonic-response'?: { searchResult3?: { song?: SubsonicSong[] } };
            };
            const songs = json['subsonic-response']?.searchResult3?.song ?? [];
            for (const s of songs) {
              results.push(this.mapSubsonicSong(server, password, s));
            }
          } else {
            const all = await this.listWebDavTracks(server, password);
            const matched = lower
              ? all.filter(
                  (t) =>
                    t.title.toLowerCase().includes(lower) ||
                    t.artists.some((a) => a.toLowerCase().includes(lower))
                )
              : all;
            results.push(...matched.slice(0, limit));
          }
        } catch {
          // 单台 NAS 离线不影响其他源
        }
      })
    );

    return results;
  }

  private async listWebDavTracks(server: NasServerConfig, password: string): Promise<Track[]> {
    const base = assertValidServerUrl(server.url);
    const rootUrl = server.rootPath
      ? new URL(server.rootPath.replace(/^\/+/, ''), `${base.toString().replace(/\/+$/, '')}/`)
      : base;
    const authHeader = `Basic ${Buffer.from(`${server.username}:${password}`).toString('base64')}`;
    const res = await this.fetchImpl(rootUrl.toString(), {
      method: 'PROPFIND',
      headers: {
        Authorization: authHeader,
        Depth: '1',
      },
      signal: AbortSignal.timeout(7000),
    });
    if (!res.ok && res.status !== 207) return [];
    const xml = await res.text();
    const items = parseWebDavPropfindXml(xml, rootUrl);
    const tracks: Track[] = [];
    for (const item of items) {
      if (item.isDir || !AUDIO_EXT_REGEX.test(item.name)) continue;
      const cleanName = item.name.replace(AUDIO_EXT_REGEX, '');
      const sepIdx = cleanName.indexOf(' - ');
      const artist = sepIdx > 0 ? cleanName.slice(0, sepIdx).trim() : server.name;
      const title = sepIdx > 0 ? cleanName.slice(sepIdx + 3).trim() : cleanName;
      tracks.push({
        uid: makeTrackUid('nas', `${server.id}:webdav:${item.href}`),
        source: 'nas',
        sourceTrackId: `${server.id}::webdav::${item.href}`,
        title,
        artists: [artist],
        album: server.name,
        durationSec: 0,
        streamUrl: item.href,
        playable: true,
        extra: {
          serverId: server.id,
          protocol: 'webdav',
        },
      });
    }
    return tracks;
  }

  async listTracks(serverId?: string): Promise<Track[]> {
    const servers = this.getEnabledServers(serverId);
    const out: Track[] = [];
    for (const server of servers) {
      const password = this.getServerPassword(server.id);
      try {
        if (server.type === 'subsonic') {
          const url = this.buildSubsonicUrl(server, password, 'getRandomSongs.view', {
            size: '60',
          });
          const res = await this.fetchImpl(url, { signal: AbortSignal.timeout(7000) });
          if (!res.ok) continue;
          const json = (await res.json()) as {
            'subsonic-response'?: { randomSongs?: { song?: SubsonicSong[] } };
          };
          const songs = json['subsonic-response']?.randomSongs?.song ?? [];
          for (const s of songs) {
            out.push(this.mapSubsonicSong(server, password, s));
          }
        } else {
          out.push(...(await this.listWebDavTracks(server, password)));
        }
      } catch {
        // 忽略单台服务器异常
      }
    }
    return out;
  }

  async listPlaylists(): Promise<Playlist[]> {
    const servers = this.getEnabledServers().filter((s) => s.type === 'subsonic');
    const out: Playlist[] = [];
    for (const server of servers) {
      const password = this.getServerPassword(server.id);
      try {
        const url = this.buildSubsonicUrl(server, password, 'getPlaylists.view');
        const res = await this.fetchImpl(url, { signal: AbortSignal.timeout(6000) });
        if (!res.ok) continue;
        const json = (await res.json()) as {
          'subsonic-response'?: { playlists?: { playlist?: SubsonicPlaylist[] } };
        };
        const list = json['subsonic-response']?.playlists?.playlist ?? [];
        for (const pl of list) {
          out.push({
            uid: `nas:${server.id}:${pl.id}`,
            source: 'nas',
            sourcePlaylistId: `${server.id}::${pl.id}`,
            name: pl.name || '私有歌单',
            description: pl.comment,
            coverUrl: pl.coverArt
              ? this.buildSubsonicUrl(server, password, 'getCoverArt.view', {
                  id: pl.coverArt,
                  size: '400',
                })
              : undefined,
            trackCount: Number(pl.songCount) || 0,
            creatorName: pl.owner || server.name,
          });
        }
      } catch {
        // 忽略单个服务器错误
      }
    }
    return out;
  }

  async getPlaylistTracks(playlist: Playlist): Promise<Track[]> {
    const [serverId, playlistId] = playlist.sourcePlaylistId.split('::');
    const server = this.getEnabledServers(serverId)[0];
    if (!server || server.type !== 'subsonic' || !playlistId) return [];
    const password = this.getServerPassword(server.id);
    const url = this.buildSubsonicUrl(server, password, 'getPlaylist.view', {
      id: playlistId,
    });
    const res = await this.fetchImpl(url, { signal: AbortSignal.timeout(7000) });
    if (!res.ok) return [];
    const json = (await res.json()) as {
      'subsonic-response'?: { playlist?: { entry?: SubsonicSong[] } };
    };
    const songs = json['subsonic-response']?.playlist?.entry ?? [];
    return songs.map((s) => this.mapSubsonicSong(server, password, s));
  }

  async getPlayableUrl(track: Track): Promise<PlayableStream> {
    const parts = track.sourceTrackId.split('::');
    const serverId = (track.extra?.serverId as string | undefined) || parts[0];
    const protocol = (track.extra?.protocol as string | undefined) || parts[1];
    const remoteId = (track.extra?.remoteId as string | undefined) || parts.slice(2).join('::');

    const server = this.getEnabledServers(serverId)[0];
    if (!server) {
      return {
        url: '',
        source: 'nas',
        qualityLabel: '不可用',
        errorReason: '对应的私有服务器已删除或未启用',
      };
    }

    const password = this.getServerPassword(server.id);
    if (protocol === 'subsonic') {
      const streamUrl = this.buildSubsonicUrl(server, password, 'stream.view', {
        id: remoteId,
      });
      return {
        url: this.ctx.audioProxy.registerStream({
          type: 'remote',
          url: streamUrl,
          mimeType: (track.extra?.mimeType as string | undefined) || undefined,
        }),
        source: 'nas',
        qualityLabel: `${server.name} 直连`,
      };
    }

    const targetUrl = track.streamUrl || remoteId;
    const safeUrl = assertValidServerUrl(targetUrl);
    const authHeader = `Basic ${Buffer.from(`${server.username}:${password}`).toString('base64')}`;
    return {
      url: this.ctx.audioProxy.registerStream({
        type: 'remote',
        url: safeUrl.toString(),
        headers: { Authorization: authHeader },
      }),
      source: 'nas',
      qualityLabel: `${server.name} WebDAV`,
    };
  }

  async getLyrics(track: Track): Promise<LyricLine[]> {
    const parts = track.sourceTrackId.split('::');
    const serverId = (track.extra?.serverId as string | undefined) || parts[0];
    const protocol = (track.extra?.protocol as string | undefined) || parts[1];
    const remoteId = (track.extra?.remoteId as string | undefined) || parts.slice(2).join('::');
    if (protocol !== 'subsonic') return [];

    const server = this.getEnabledServers(serverId)[0];
    if (!server) return [];
    const password = this.getServerPassword(server.id);
    try {
      const url = this.buildSubsonicUrl(server, password, 'getLyricsBySongId.view', {
        id: remoteId,
      });
      const res = await this.fetchImpl(url, { signal: AbortSignal.timeout(5000) });
      if (!res.ok) return [];
      const json = (await res.json()) as {
        'subsonic-response'?: {
          lyricsList?: {
            structuredLyrics?: Array<{
              line?: Array<{ start?: number; value?: string }>;
            }>;
          };
        };
      };
      const lines = json['subsonic-response']?.lyricsList?.structuredLyrics?.[0]?.line;
      if (Array.isArray(lines) && lines.length > 0) {
        return lines
          .filter((l) => typeof l.value === 'string' && l.value.trim())
          .map((l) => ({
            timeSec: (Number(l.start) || 0) / 1000,
            text: l.value!.trim(),
          }));
      }
    } catch {
      // 忽略歌词查询异常，交给跨源补歌词兜底
    }
    return [];
  }

  async getAccountInfo(): Promise<AccountInfo> {
    const count = this.getEnabledServers().length;
    return {
      source: 'nas',
      loggedIn: count > 0,
      nickname: count > 0 ? `已接入 ${count} 台服务器` : '未配置私有曲库',
      statusMessage: '支持 Navidrome / Subsonic 与 WebDAV',
    };
  }

  async logout(): Promise<AccountInfo> {
    return await this.getAccountInfo();
  }
}
