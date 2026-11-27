import qqmusic from 'qqmusic-api-enhanced';
import type {
  AccountInfo,
  LyricLine,
  PlayableStream,
  Playlist,
  QrLoginMode,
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

interface QqSongRaw {
  mid?: string;
  songmid?: string;
  id?: number;
  songid?: number;
  name?: string;
  title?: string;
  songname?: string;
  interval?: number;
  singer?: Array<{ name?: string; title?: string }>;
  album?: { mid?: string; name?: string; title?: string };
  albummid?: string;
  albumname?: string;
  pay?: { pay_play?: number };
}

function buildQqCover(albumMid?: string): string | undefined {
  if (!albumMid) return undefined;
  return `https://y.gtimg.cn/music/photo_new/T002R500x500M000${albumMid}.jpg`;
}

function mapQqSong(song: QqSongRaw): Track {
  const mid = song.mid || song.songmid || String(song.id || song.songid || '');
  const albumMid = song.album?.mid || song.albummid;
  const artists = (song.singer ?? [])
    .map((s) => s.name || s.title || '')
    .filter(Boolean);
  return {
    uid: makeTrackUid('qq', mid),
    source: 'qq',
    sourceTrackId: mid,
    title: song.title || song.name || song.songname || '未知歌曲',
    artists: artists.length > 0 ? artists : ['未知歌手'],
    album: song.album?.name || song.album?.title || song.albumname || 'QQ 音乐',
    durationSec: song.interval ?? 0,
    coverUrl: buildQqCover(albumMid),
    playable: true,
    vip: (song.pay?.pay_play ?? 0) === 1,
    extra: { numericId: song.id ?? song.songid ?? '' },
  };
}

interface QrMeta {
  type: 'qq' | 'wx';
  qrsig?: string;
  ptqrtoken?: string | number;
  uuid?: string;
  guid?: string;
}

export class QqMusicSource implements MusicSourceAdapter {
  readonly descriptor: SourceDescriptor = {
    id: 'qq',
    name: 'QQ 音乐',
    badge: 'QQ',
    badgeColor: '#10b981',
    supportsLogin: true,
    supportsQrLogin: true,
    qrLoginModes: [
      { id: 'qq', label: 'QQ 扫码', hint: '请使用手机 QQ 扫一扫登录' },
      { id: 'wx', label: '微信扫码', hint: '请使用手机微信扫一扫登录' },
    ],
    isFreePublic: false,
    description: '支持 QQ 扫码 / 微信扫码 / 官方网页登录保留状态，同步个人歌单、逐字歌词与账号权益音质',
  };

  private readonly ctx: SourceContext;
  private readonly qrMetaMap = new Map<string, QrMeta>();
  private readonly inFlightPolls = new Map<string, Promise<QrPollResult>>();

  constructor(ctx: SourceContext) {
    this.ctx = ctx;
  }

  private cookie(): string {
    return this.ctx.secretStore.get('qq')?.cookie ?? '';
  }

  async search(query: string, limit = 15): Promise<Track[]> {
    const res = await qqmusic.search({
      keywords: query,
      type: 0,
      page: 1,
      limit,
      cookie: this.cookie(),
    });
    const songs = (res.body?.songs as QqSongRaw[]) ?? [];
    return songs.map(mapQqSong).filter((t) => Boolean(t.sourceTrackId));
  }

  async getDiscoverTracks(): Promise<Track[]> {
    try {
      const res = await qqmusic.recommend_songs({ type: 5, cookie: this.cookie() });
      const data = res.body?.data as
        | { songlist?: QqSongRaw[]; data?: { songlist?: QqSongRaw[] } }
        | undefined;
      const list = data?.songlist ?? data?.data?.songlist ?? [];
      return list.slice(0, 15).map(mapQqSong).filter((t) => Boolean(t.sourceTrackId));
    } catch {
      return [];
    }
  }

  async getPlayableUrl(
    track: Track,
    preferredQuality: 'standard' | 'high' | 'lossless'
  ): Promise<PlayableStream> {
    const tiers =
      preferredQuality === 'lossless'
        ? ['flac', '320', '128', 'm4a']
        : preferredQuality === 'high'
          ? ['320', '128', 'm4a']
          : ['128', 'm4a'];

    const cookie = this.cookie();
    for (const type of tiers) {
      try {
        const res = await qqmusic.song_url({
          id: track.sourceTrackId,
          type,
          cookie,
        });
        const list = (res.body?.data as Array<{ url?: string }>) ?? [];
        const rawUrl = cleanHttpsUrl(list[0]?.url);
        if (rawUrl) {
          const proxied = this.ctx.audioProxy.registerStream({
            type: 'remote',
            url: rawUrl,
            headers: {
              Referer: 'https://y.qq.com/',
              ...(cookie ? { Cookie: cookie } : {}),
            },
          });
          return {
            url: proxied,
            source: 'qq',
            qualityLabel: `QQ ${type.toUpperCase()}`,
          };
        }
      } catch {
        // 自动向下一音质降级
      }
    }

    return {
      url: '',
      source: 'qq',
      qualityLabel: '无直链/需会员',
      errorReason: 'QQ 音乐未返回可播直链（VIP 曲目请先登录对应绿钻账号）',
    };
  }

  async getLyrics(track: Track): Promise<LyricLine[]> {
    try {
      const res = await qqmusic.lyric({
        id: track.sourceTrackId,
        qrc: true,
        trans: true,
        cookie: this.cookie(),
      });
      const lrc = String(res.body?.lyric ?? '');
      const trans = String(res.body?.trans ?? '');
      return parseLyrics(lrc, trans);
    } catch {
      return [];
    }
  }

  async createQrLogin(mode: QrLoginMode = 'qq'): Promise<QrLoginSession> {
    const loginType: 'qq' | 'wx' = mode === 'wx' ? 'wx' : 'qq';
    // 每次生成新二维码前作废旧会话，避免切换渠道后旧会话延迟回调误写入登录态
    this.qrMetaMap.clear();

    const qrId = `qq_${loginType}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

    if (loginType === 'wx') {
      const res = await qqmusic.login_qr_create({ type: 'wx' });
      const body = res.body as {
        uuid?: string;
        qrurl?: string;
        guid?: string;
      };
      if (!body.uuid || !body.qrurl) {
        throw new Error('未能获取微信扫码登录链接');
      }

      // 微信接口仅返回图片链接，由主进程代抓为 Data URL 避免渲染进程防盗链问题
      const imgRes = await fetch(body.qrurl, {
        headers: {
          Referer: 'https://open.weixin.qq.com/',
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36',
        },
      });
      if (!imgRes.ok) {
        throw new Error(`微信二维码图片加载失败 (HTTP ${imgRes.status})`);
      }
      const mime = (imgRes.headers.get('content-type') || 'image/jpeg').split(';')[0].trim();
      const buf = Buffer.from(await imgRes.arrayBuffer());
      if (buf.length === 0) {
        throw new Error('微信二维码图片内容为空');
      }
      const qrImageDataUrl = `data:${mime};base64,${buf.toString('base64')}`;

      this.qrMetaMap.set(qrId, {
        type: 'wx',
        uuid: body.uuid,
        guid: body.guid ?? '',
      });

      return {
        source: 'qq',
        mode: 'wx',
        qrId,
        qrImageDataUrl,
        qrUrl: body.qrurl,
        expiresAt: Date.now() + 240_000,
        pollIntervalMs: 300,
      };
    }

    const res = await qqmusic.login_qr_create({ type: 'qq' });
    const body = res.body as {
      qrsig?: string;
      ptqrtoken?: string | number;
      qrimg?: string;
      url?: string;
      guid?: string;
    };
    if (!body.qrsig || !body.qrimg) {
      throw new Error('未能获取 QQ 登录二维码');
    }

    this.qrMetaMap.set(qrId, {
      type: 'qq',
      qrsig: body.qrsig,
      ptqrtoken: body.ptqrtoken,
      guid: body.guid ?? '',
    });

    return {
      source: 'qq',
      mode: 'qq',
      qrId,
      qrImageDataUrl: body.qrimg,
      qrUrl: body.url,
      expiresAt: Date.now() + 180_000,
      pollIntervalMs: 2000,
    };
  }

  async pollQrLogin(qrId: string): Promise<QrPollResult> {
    const inflight = this.inFlightPolls.get(qrId);
    if (inflight) return inflight;

    const meta = this.qrMetaMap.get(qrId);
    if (!meta) return { status: 'expired', message: '扫码会话已失效，请刷新二维码' };

    const task = (async (): Promise<QrPollResult> => {
      const res = await qqmusic.login_qr_check({
        type: meta.type,
        qrsig: meta.qrsig,
        ptqrtoken: meta.ptqrtoken,
        uuid: meta.uuid,
        guid: meta.guid,
      });
      const body = res.body as {
        code?: number;
        message?: string;
        cookieStr?: string;
      };

      const code = Number(body.code ?? 0);
      if (code === 800 || code === 65) {
        this.qrMetaMap.delete(qrId);
        return {
          status: 'expired',
          message: meta.type === 'wx' ? '微信二维码已过期，请点击刷新' : 'QQ 二维码已过期，请点击刷新',
        };
      }
      if (code === 803) {
        this.qrMetaMap.delete(qrId);
        return {
          status: 'expired',
          message: meta.type === 'wx' ? '已在微信内取消授权，请刷新重试' : '已在手机 QQ 取消登录，请刷新重试',
        };
      }
      if (code === 801 || code === 66) {
        return {
          status: 'waiting',
          message: meta.type === 'wx' ? '请使用手机微信扫一扫登录' : '请使用手机 QQ 扫一扫登录',
        };
      }
      if (code === 802 || code === 67) {
        return {
          status: 'scanned',
          message: meta.type === 'wx' ? '微信已扫码，请在手机上点击确认' : 'QQ 已扫码，请在手机上确认授权',
        };
      }
      if (code === 200 && body.cookieStr) {
        // 二次确认会话尚未被切换渠道或刷新作废，避免旧码延迟成功覆盖当前状态
        if (!this.qrMetaMap.has(qrId)) {
          return { status: 'expired', message: '二维码已切换，请扫描当前二维码' };
        }
        this.qrMetaMap.delete(qrId);
        const account = await this.saveCookieLogin(body.cookieStr);
        return {
          status: 'success',
          message: meta.type === 'wx' ? '微信扫码登录成功，已加密保留状态' : 'QQ 扫码登录成功，已加密保留状态',
          account,
        };
      }
      if (code === 500 || code === 400) {
        this.qrMetaMap.delete(qrId);
        return {
          status: 'error',
          message: body.message || '扫码通道暂不可用，请刷新重试或使用「官方网页安全登录」',
        };
      }

      return { status: 'waiting', message: body.message || '等待扫码...' };
    })().finally(() => {
      this.inFlightPolls.delete(qrId);
    });

    this.inFlightPolls.set(qrId, task);
    return await task;
  }

  getOfficialLoginConfig() {
    return {
      title: 'QQ 音乐',
      loginUrl: 'https://y.qq.com/',
      cookieUrl: 'https://y.qq.com/',
      requiredCookieNames: ['qm_keyst', 'qqmusic_key', 'uin', 'wxuin'],
    };
  }

  async saveCookieLogin(cookie: string): Promise<AccountInfo> {
    this.ctx.secretStore.set('qq', { cookie, updatedAt: Date.now() });
    return await this.getAccountInfo();
  }

  async getAccountInfo(): Promise<AccountInfo> {
    const saved = this.ctx.secretStore.get('qq');
    if (!saved?.cookie) {
      return { source: 'qq', loggedIn: false, statusMessage: '未登录' };
    }

    let cookie = saved.cookie;
    try {
      const statusRes = await qqmusic.login_status({ cookie });
      const body = statusRes.body as {
        isLogin?: boolean;
        uin?: string;
        nickname?: string;
        avatarUrl?: string;
        cookieStr?: string;
        vip?: { vipStatus?: string };
        data?: { code?: number };
      };

      // 若发现凭证临近失效，尝试静默续期一次
      if (!body.isLogin) {
        const refreshRes = await qqmusic.login_refresh({ cookie });
        const refreshedCookie = (refreshRes.body as { cookieStr?: string })?.cookieStr;
        if (Number(refreshRes.body?.code) === 200 && refreshedCookie) {
          cookie = refreshedCookie;
          const recheck = await qqmusic.login_status({ cookie });
          Object.assign(body, recheck.body);
        }
      }

      if (body.isLogin) {
        const latestCookie = body.cookieStr || cookie;
        const vipStatus = body.vip?.vipStatus;
        const fallbackName = body.uin ? `QQ用户_${body.uin.slice(-4)}` : 'QQ音乐用户';
        const info: AccountInfo = {
          source: 'qq',
          loggedIn: true,
          userId: body.uin ?? '',
          nickname: sanitizeDisplayName(body.nickname, fallbackName),
          avatarUrl: cleanHttpsUrl(body.avatarUrl),
          vipLabel: vipStatus && vipStatus !== 'nonVip' ? '绿钻 VIP' : '普通用户',
          lastCheckedAt: Date.now(),
          statusMessage: '登录态有效，可同步个人歌单',
        };
        this.ctx.secretStore.set('qq', {
          cookie: latestCookie,
          userId: info.userId,
          nickname: info.nickname,
          avatarUrl: info.avatarUrl,
          vipLabel: info.vipLabel,
          updatedAt: Date.now(),
        });
        return info;
      }

      // login_status 内部会在网络异常时吞掉错误并回空 data，此时保留加密登录态防止误判掉线
      const upstreamCode = body.data?.code;
      const isExplicitRevoked = upstreamCode === 1000 || upstreamCode === 20277 || upstreamCode === 20278;
      if (!isExplicitRevoked) {
        const fallbackName = saved.userId ? `QQ用户_${saved.userId.slice(-4)}` : 'QQ音乐用户';
        return {
          source: 'qq',
          loggedIn: true,
          userId: saved.userId,
          nickname: sanitizeDisplayName(saved.nickname, fallbackName),
          avatarUrl: saved.avatarUrl,
          vipLabel: saved.vipLabel,
          lastCheckedAt: saved.updatedAt,
          statusMessage: '使用本地加密登录态（接口暂未响应，稍后自动复核）',
        };
      }
    } catch {
      // 网络波动时保留已加密的本地凭证状态，避免误判为未登录
      const fallbackName = saved.userId ? `QQ用户_${saved.userId.slice(-4)}` : 'QQ音乐用户';
      return {
        source: 'qq',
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
      source: 'qq',
      loggedIn: false,
      statusMessage: '登录态已过期，请扫码或通过官方登录窗续期',
    };
  }

  async logout(): Promise<AccountInfo> {
    this.ctx.secretStore.delete('qq');
    this.ctx.appStore.clearRemotePlaylistsCache('qq');
    return { source: 'qq', loggedIn: false, statusMessage: '已退出登录' };
  }

  async getUserPlaylists(): Promise<Playlist[]> {
    const info = await this.getAccountInfo();
    if (!info.loggedIn) return [];

    const res = await qqmusic.user_playlist({
      uin: info.userId,
      cookie: this.cookie(),
    });
    const raw = res.body?.data as
      | {
          v_playlist?: Array<{
            tid?: number;
            dirId?: number;
            dirName?: string;
            diss_name?: string;
            dissname?: string;
            title?: string;
            name?: string;
            bigpicUrl?: string;
            picUrl?: string;
            diss_cover?: string;
            songNum?: number;
            song_cnt?: number;
            desc?: string;
          }>;
          mydiss?: {
            list?: Array<{
              dissid?: number;
              title?: string;
              dirName?: string;
              picurl?: string;
              picUrl?: string;
              subtitle?: string;
            }>;
          };
        }
      | undefined;

    const playlists: Playlist[] = [];
    for (const p of raw?.v_playlist ?? []) {
      if (!p.tid) continue;
      playlists.push({
        uid: `qq:${p.tid}`,
        source: 'qq',
        sourcePlaylistId: String(p.tid),
        name:
          p.dirName ||
          p.diss_name ||
          p.dissname ||
          p.title ||
          p.name ||
          `QQ 歌单 #${p.tid}`,
        description: p.desc || undefined,
        coverUrl: cleanHttpsUrl(p.bigpicUrl || p.picUrl || p.diss_cover),
        trackCount: p.songNum ?? p.song_cnt ?? 0,
        isUserOwned: true,
        updatedAt: Date.now(),
      });
    }
    for (const p of raw?.mydiss?.list ?? []) {
      if (!p.dissid || playlists.some((x) => x.sourcePlaylistId === String(p.dissid))) continue;
      const countMatch = (p.subtitle ?? '').match(/(\d+)/);
      playlists.push({
        uid: `qq:${p.dissid}`,
        source: 'qq',
        sourcePlaylistId: String(p.dissid),
        name: p.dirName || p.title || `QQ 歌单 #${p.dissid}`,
        coverUrl: cleanHttpsUrl(p.picUrl || p.picurl),
        trackCount: countMatch ? Number.parseInt(countMatch[1], 10) : 0,
        isUserOwned: true,
        updatedAt: Date.now(),
      });
    }

    this.ctx.appStore.setRemotePlaylistsCache('qq', playlists);
    return playlists;
  }

  async getPlaylistTracks(playlist: Playlist): Promise<Track[]> {
    const seen = new Set<string>();
    const all: Track[] = [];
    const pageSize = 200;
    for (let page = 0; page < 5; page++) {
      const res = await qqmusic.playlist_track_all({
        id: playlist.sourcePlaylistId,
        limit: pageSize,
        offset: page * pageSize,
        cookie: this.cookie(),
      });
      const songs = (res.body?.songs as QqSongRaw[]) ?? [];
      let added = 0;
      for (const s of songs) {
        const mapped = mapQqSong(s);
        if (mapped.sourceTrackId && !seen.has(mapped.uid)) {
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
    const match = urlOrId.match(/id=(\d+)|playlist\/(\d+)|^(\d+)$/);
    const pid = match?.[1] ?? match?.[2] ?? match?.[3] ?? urlOrId.trim();
    const detail = await qqmusic.playlist_detail({ id: pid, cookie: this.cookie() });
    const raw = detail.body?.data as
      | { dissname?: string; logo?: string; songnum?: number }
      | undefined;
    const playlist: Playlist = {
      uid: `qq:${pid}`,
      source: 'qq',
      sourcePlaylistId: pid,
      name: raw?.dissname || `QQ 歌单 #${pid}`,
      coverUrl: cleanHttpsUrl(raw?.logo),
      trackCount: raw?.songnum ?? 0,
    };
    playlist.tracks = await this.getPlaylistTracks(playlist);
    return playlist;
  }
}
