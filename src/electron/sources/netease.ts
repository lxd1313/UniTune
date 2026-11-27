import { createRequire } from 'node:module';
import type {
  AccountInfo,
  LyricLine,
  PlayableStream,
  Playlist,
  QrLoginSession,
  QrPollResult,
  SourceDescriptor,
  Track,
} from '../../shared/types';
import { parseLyrics } from '../../shared/lyrics';
import {
  cleanHttpsUrl,
  makeTrackUid,
  sanitizeDisplayName,
  type MusicSourceAdapter,
  type SourceContext,
} from './base';

type NcmClient = Record<
  string,
  (query?: Record<string, unknown>) => Promise<{
    status: number;
    body: Record<string, unknown>;
    cookie?: string[];
  }>
>;

const require = createRequire(import.meta.url);
// @neteasecloudmusicapienhanced/api 为 CJS 动态模块加载
const defaultNcm = require('@neteasecloudmusicapienhanced/api') as NcmClient;

const LEVEL_TO_BR: Record<string, number> = {
  lossless: 999000,
  exhigh: 320000,
  higher: 192000,
  standard: 128000,
};

interface NcmUrlItem {
  url?: string;
  level?: string;
  br?: number;
  time?: number;
  size?: number;
  freeTrialInfo?: unknown;
}

interface NcmSongRaw {
  id: number;
  name: string;
  dt?: number;
  duration?: number;
  ar?: Array<{ name: string }>;
  artists?: Array<{ name: string }>;
  al?: { name?: string; picUrl?: string };
  album?: { name?: string; picUrl?: string };
  fee?: number;
}

function mapNcmSong(song: NcmSongRaw): Track {
  const artists = (song.ar ?? song.artists ?? []).map((a) => a.name).filter(Boolean);
  return {
    uid: makeTrackUid('netease', song.id),
    source: 'netease',
    sourceTrackId: String(song.id),
    title: song.name,
    artists: artists.length > 0 ? artists : ['未知歌手'],
    album: song.al?.name ?? song.album?.name ?? '网易云音乐',
    durationSec: Math.round((song.dt ?? song.duration ?? 0) / 1000),
    coverUrl: cleanHttpsUrl(song.al?.picUrl ?? song.album?.picUrl),
    playable: true,
    vip: song.fee === 1,
  };
}

export class NeteaseSource implements MusicSourceAdapter {
  readonly descriptor: SourceDescriptor = {
    id: 'netease',
    name: '网易云音乐',
    badge: '网易云',
    badgeColor: '#e11d48',
    supportsLogin: true,
    supportsQrLogin: true,
    isFreePublic: false,
    description: '支持扫码/网页登录并加密保留状态，同步我喜欢的音乐、歌单与逐行双语歌词',
  };

  private readonly ctx: SourceContext;
  private readonly client: NcmClient;

  constructor(ctx: SourceContext, clientOverride?: NcmClient) {
    this.ctx = ctx;
    this.client = clientOverride ?? defaultNcm;
  }

  private cookie(): string {
    return this.ctx.secretStore.get('netease')?.cookie ?? '';
  }

  async search(query: string, limit = 15): Promise<Track[]> {
    const res = await this.client.cloudsearch({
      keywords: query,
      type: 1,
      limit,
      cookie: this.cookie(),
    });
    const result = (res.body?.result as { songs?: NcmSongRaw[] } | undefined) ?? {};
    return (result.songs ?? []).map(mapNcmSong);
  }

  async getDiscoverPlaylists(): Promise<Playlist[]> {
    try {
      const res = await this.client.personalized({ limit: 8, cookie: this.cookie() });
      const list = (res.body?.result as Array<{
        id: number;
        name: string;
        picUrl?: string;
        trackCount?: number;
      }>) ?? [];
      return list.map((p) => ({
        uid: `netease:${p.id}`,
        source: 'netease',
        sourcePlaylistId: String(p.id),
        name: p.name,
        coverUrl: cleanHttpsUrl(p.picUrl),
        trackCount: p.trackCount ?? 0,
      }));
    } catch {
      return [];
    }
  }

  async getDiscoverTracks(): Promise<Track[]> {
    const cookie = this.cookie();
    if (cookie) {
      try {
        const res = await this.client.recommend_songs({ cookie });
        const daily = (res.body?.data as { dailySongs?: NcmSongRaw[] } | undefined)?.dailySongs;
        if (daily?.length) return daily.slice(0, 15).map(mapNcmSong);
      } catch {
        // 未登录或接口失败回退新歌速递
      }
    }
    try {
      const res = await this.client.personalized_newsong({ limit: 12 });
      const items = (res.body?.result as Array<{ song?: NcmSongRaw; picUrl?: string }>) ?? [];
      return items
        .filter((i) => i.song)
        .map((i) => ({
          ...mapNcmSong(i.song!),
          coverUrl: cleanHttpsUrl(i.picUrl ?? i.song?.al?.picUrl),
        }));
    } catch {
      return [];
    }
  }

  private async fetchSongUrlCandidate(
    trackId: string,
    level: string,
    cookie: string,
    allowLegacyFallback: boolean
  ): Promise<NcmUrlItem | null> {
    // song_url_v1 默认走失效的 xeapi，显式使用 weapi 与 api 确保拿到完整音频直链
    for (const crypto of ['weapi', 'api']) {
      try {
        const res = await this.client.song_url_v1({
          id: trackId,
          level,
          cookie,
          crypto,
        });
        const items = (res.body?.data as NcmUrlItem[] | undefined) ?? [];
        if (items[0]?.url) return items[0];
      } catch {
        // 尝试下一加密协议
      }
    }

    if (allowLegacyFallback && this.client.song_url) {
      try {
        const res = await this.client.song_url({
          id: trackId,
          br: LEVEL_TO_BR[level] ?? 320000,
          cookie,
        });
        const items = (res.body?.data as NcmUrlItem[] | undefined) ?? [];
        if (items[0]?.url) return items[0];
      } catch {
        // 忽略旧版接口失败
      }
    }

    return null;
  }

  async getPlayableUrl(
    track: Track,
    preferredQuality: 'standard' | 'high' | 'lossless'
  ): Promise<PlayableStream> {
    const levels =
      preferredQuality === 'lossless'
        ? ['lossless', 'exhigh', 'higher', 'standard']
        : preferredQuality === 'high'
          ? ['exhigh', 'higher', 'standard']
          : ['standard'];

    const cookie = this.cookie();
    let trialCandidate: { item: NcmUrlItem; level: string } | null = null;

    for (let idx = 0; idx < levels.length; idx++) {
      const level = levels[idx];
      const allowLegacyFallback = idx === 0 || level === 'standard';
      const first = await this.fetchSongUrlCandidate(
        track.sourceTrackId,
        level,
        cookie,
        allowLegacyFallback
      );
      if (!first?.url) continue;

      const isTrial = Boolean(first.freeTrialInfo);
      // 拦截非试听的极短异常语音流（<=15秒或 <150KB）
      if (track.durationSec >= 45 && !isTrial) {
        const tooShort =
          typeof first.time === 'number' && first.time > 0 && first.time <= 15_000;
        const tooSmall =
          typeof first.size === 'number' && first.size > 0 && first.size < 150_000;
        if (tooShort || tooSmall) continue;
      }

      if (isTrial) {
        if (!trialCandidate) {
          trialCandidate = { item: first, level };
        }
        // 高品仅限试听时继续向下探测，部分歌曲标准音质可播完整版
        continue;
      }

      const cleanUrl = first.url.replace(/^http:\/\//i, 'https://');
      const proxied = this.ctx.audioProxy.registerStream({
        type: 'remote',
        url: cleanUrl,
        headers: {
          Referer: 'https://music.163.com/',
          ...(cookie ? { Cookie: cookie } : {}),
        },
      });
      return {
        url: proxied,
        source: 'netease',
        qualityLabel: `网易云 ${first.level || level}`,
        isTrial: false,
      };
    }

    if (trialCandidate?.item.url) {
      const cleanUrl = trialCandidate.item.url.replace(/^http:\/\//i, 'https://');
      const proxied = this.ctx.audioProxy.registerStream({
        type: 'remote',
        url: cleanUrl,
        headers: {
          Referer: 'https://music.163.com/',
          ...(cookie ? { Cookie: cookie } : {}),
        },
      });
      return {
        url: proxied,
        source: 'netease',
        qualityLabel: `网易云 ${trialCandidate.item.level || trialCandidate.level}（试听片段）`,
        isTrial: true,
      };
    }

    return {
      url: '',
      source: 'netease',
      qualityLabel: '无版权/需会员',
      errorReason: '网易云该曲目暂无可播音源（可能需要对应账号 VIP 或版权下架）',
    };
  }

  async getLyrics(track: Track): Promise<LyricLine[]> {
    try {
      const res = await this.client.lyric({ id: track.sourceTrackId, cookie: this.cookie() });
      const lrc = (res.body?.lrc as { lyric?: string } | undefined)?.lyric ?? '';
      const trans = (res.body?.tlyric as { lyric?: string } | undefined)?.lyric ?? '';
      return parseLyrics(lrc, trans);
    } catch {
      return [];
    }
  }

  async createQrLogin(): Promise<QrLoginSession> {
    const keyRes = await this.client.login_qr_key({ timestamp: Date.now() });
    const unikey = (keyRes.body?.data as { unikey?: string } | undefined)?.unikey ?? '';
    if (!unikey) throw new Error('未能获取网易云登录二维码 Key');

    const imgRes = await this.client.login_qr_create({
      key: unikey,
      qrimg: 1,
      timestamp: Date.now(),
    });
    const qrimg = (imgRes.body?.data as { qrimg?: string } | undefined)?.qrimg ?? '';
    const qrurl = (imgRes.body?.data as { qrurl?: string } | undefined)?.qrurl ?? '';

    return {
      source: 'netease',
      qrId: unikey,
      qrImageDataUrl: qrimg,
      qrUrl: qrurl,
      expiresAt: Date.now() + 180_000,
    };
  }

  async pollQrLogin(qrId: string): Promise<QrPollResult> {
    const res = await this.client.login_qr_check({
      key: qrId,
      timestamp: Date.now(),
      noCookie: true,
    });
    const code = Number(res.body?.code ?? 0);
    if (code === 800) {
      return { status: 'expired', message: '二维码已过期，请刷新重试' };
    }
    if (code === 801) {
      return { status: 'waiting', message: '请使用网易云音乐 App 扫码' };
    }
    if (code === 802) {
      return { status: 'scanned', message: '已扫码，请在手机上确认登录' };
    }
    if (code === 803) {
      const cookie = String(res.body?.cookie ?? '');
      const account = await this.saveCookieLogin(cookie);
      return { status: 'success', message: '登录成功，已加密保存状态', account };
    }
    return { status: 'error', message: String(res.body?.message ?? '扫码状态异常') };
  }

  getOfficialLoginConfig() {
    return {
      title: '网易云音乐',
      loginUrl: 'https://music.163.com/#/login',
      cookieUrl: 'https://music.163.com/',
      requiredCookieNames: ['MUSIC_U'],
    };
  }

  async saveCookieLogin(cookie: string): Promise<AccountInfo> {
    this.ctx.secretStore.set('netease', { cookie, updatedAt: Date.now() });
    return await this.getAccountInfo();
  }

  async getAccountInfo(): Promise<AccountInfo> {
    const saved = this.ctx.secretStore.get('netease');
    if (!saved?.cookie) {
      return { source: 'netease', loggedIn: false, statusMessage: '未登录' };
    }

    try {
      const res = await this.client.login_status({ cookie: saved.cookie, timestamp: Date.now() });
      const data = (res.body?.data as {
        account?: { id?: number; vipType?: number };
        profile?: { userId?: number; nickname?: string; avatarUrl?: string };
      }) ?? {};
      const uid = data.profile?.userId ?? data.account?.id;
      if (uid) {
        const vipType = data.account?.vipType ?? 0;
        const info: AccountInfo = {
          source: 'netease',
          loggedIn: true,
          userId: String(uid),
          nickname: sanitizeDisplayName(data.profile?.nickname, `网易云用户_${uid}`),
          avatarUrl: cleanHttpsUrl(data.profile?.avatarUrl),
          vipLabel: vipType > 0 ? '黑胶 VIP' : '普通会员',
          lastCheckedAt: Date.now(),
          statusMessage: '登录态有效，可同步个人歌单',
        };
        this.ctx.secretStore.set('netease', {
          ...saved,
          userId: info.userId,
          nickname: info.nickname,
          avatarUrl: info.avatarUrl,
          vipLabel: info.vipLabel,
          updatedAt: Date.now(),
        });
        return info;
      }
    } catch {
      // 网络波动时保留已加密的本地凭证状态，避免误判为掉线
      const fallbackName = saved.userId ? `网易云用户_${saved.userId}` : '网易云用户';
      return {
        source: 'netease',
        loggedIn: true,
        userId: saved.userId,
        nickname: sanitizeDisplayName(saved.nickname, fallbackName),
        avatarUrl: saved.avatarUrl,
        vipLabel: saved.vipLabel,
        lastCheckedAt: saved.updatedAt,
        statusMessage: '使用本地加密登录态（网络波动，稍后自动复核）',
      };
    }

    return {
      source: 'netease',
      loggedIn: false,
      statusMessage: '登录态已失效，请重新扫码',
    };
  }

  async logout(): Promise<AccountInfo> {
    this.ctx.secretStore.delete('netease');
    this.ctx.appStore.clearRemotePlaylistsCache('netease');
    return { source: 'netease', loggedIn: false, statusMessage: '已退出登录' };
  }

  async getUserPlaylists(): Promise<Playlist[]> {
    const info = await this.getAccountInfo();
    if (!info.loggedIn || !info.userId) return [];

    const res = await this.client.user_playlist({
      uid: info.userId,
      limit: 50,
      cookie: this.cookie(),
    });
    const list =
      (res.body?.playlist as Array<{
        id: number;
        name: string;
        coverImgUrl?: string;
        trackCount?: number;
        creator?: { userId?: number; nickname?: string };
      }>) ?? [];

    const playlists: Playlist[] = list.map((p) => ({
      uid: `netease:${p.id}`,
      source: 'netease',
      sourcePlaylistId: String(p.id),
      name: p.name,
      coverUrl: cleanHttpsUrl(p.coverImgUrl),
      trackCount: p.trackCount ?? 0,
      creatorName: p.creator?.nickname,
      isUserOwned: String(p.creator?.userId ?? '') === info.userId,
      updatedAt: Date.now(),
    }));

    this.ctx.appStore.setRemotePlaylistsCache('netease', playlists);
    return playlists;
  }

  async getPlaylistTracks(playlist: Playlist): Promise<Track[]> {
    const seen = new Set<string>();
    const all: Track[] = [];
    const pageSize = 200;
    for (let page = 0; page < 5; page++) {
      const res = await this.client.playlist_track_all({
        id: playlist.sourcePlaylistId,
        limit: pageSize,
        offset: page * pageSize,
        cookie: this.cookie(),
      });
      const songs = (res.body?.songs as NcmSongRaw[]) ?? [];
      let added = 0;
      for (const s of songs) {
        const mapped = mapNcmSong(s);
        if (!seen.has(mapped.uid)) {
          seen.add(mapped.uid);
          all.push(mapped);
          added++;
        }
      }
      if (songs.length < pageSize || added === 0) break;
    }
    return all;
  }

  async importPlaylistByUrl(urlOrId: string): Promise<Playlist> {
    const idMatch = urlOrId.match(/[?&]id=(\d+)|playlist\/(\d+)|^(\d+)$/);
    const pid = idMatch?.[1] ?? idMatch?.[2] ?? idMatch?.[3] ?? urlOrId.trim();
    const detail = await this.client.playlist_detail({ id: pid, cookie: this.cookie() });
    const p = detail.body?.playlist as
      | { id: number; name: string; coverImgUrl?: string; trackCount?: number }
      | undefined;
    const playlist: Playlist = {
      uid: `netease:${pid}`,
      source: 'netease',
      sourcePlaylistId: pid,
      name: p?.name ?? `网易云歌单 #${pid}`,
      coverUrl: cleanHttpsUrl(p?.coverImgUrl),
      trackCount: p?.trackCount ?? 0,
    };
    playlist.tracks = await this.getPlaylistTracks(playlist);
    return playlist;
  }
}
