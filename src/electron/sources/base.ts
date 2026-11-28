import type {
  AccountInfo,
  LyricLine,
  PlayableStream,
  Playlist,
  QrLoginMode,
  QrLoginSession,
  QrPollResult,
  SourceDescriptor,
  SourceId,
  Track,
} from '../../shared/types';
import type { AudioProxyServer } from '../proxy/audioProxy';
import type { SecretStore } from '../storage/secretStore';
import type { AppStore } from '../storage/appStore';

export interface SourceContext {
  audioProxy: AudioProxyServer;
  secretStore: SecretStore;
  appStore: AppStore;
}

export interface MusicSourceAdapter {
  readonly descriptor: SourceDescriptor;

  search(query: string, limit?: number): Promise<Track[]>;
  getPlayableUrl(
    track: Track,
    preferredQuality: 'standard' | 'high' | 'lossless'
  ): Promise<PlayableStream>;
  getLyrics(track: Track): Promise<LyricLine[]>;
  getDiscoverPlaylists?(): Promise<Playlist[]>;
  getDiscoverTracks?(): Promise<Track[]>;

  getAccountInfo(): Promise<AccountInfo>;
  logout(): Promise<AccountInfo>;
  getUserPlaylists?(): Promise<Playlist[]>;
  getPlaylistTracks?(playlist: Playlist): Promise<Track[]>;
  importPlaylistByUrl?(urlOrId: string): Promise<Playlist>;

  createQrLogin?(mode?: QrLoginMode): Promise<QrLoginSession>;
  pollQrLogin?(qrId: string): Promise<QrPollResult>;
  getOfficialLoginConfig?(): {
    title: string;
    loginUrl: string;
    cookieUrl: string;
    requiredCookieNames: string[];
  };
  saveCookieLogin?(cookie: string): Promise<AccountInfo>;
}

const INVISIBLE_NAME_CHARS = /[\s\u200B-\u200D\uFEFF\u3164\u115F\u1160\uFFA0]+/g;

/**
 * 清洗平台昵称，屏蔽空格、零宽字符、韩文空白占位符等不可见昵称
 */
export function sanitizeDisplayName(name: string | undefined, fallback: string): string {
  const raw = (name ?? '').trim();
  const visible = raw.replace(INVISIBLE_NAME_CHARS, '');
  return visible.length > 0 ? raw : fallback;
}

export function makeTrackUid(source: SourceId, id: string | number): string {
  return `${source}:${String(id)}`;
}

export function cleanHttpsUrl(url?: string): string | undefined {
  if (!url) return undefined;
  if (url.startsWith('//')) return `https:${url}`;
  if (url.startsWith('http://')) return url.replace('http://', 'https://');
  return url;
}

function isPrivateOrLoopbackHost(rawHost: string): boolean {
  const host = rawHost.replace(/^\[|\]$/g, '').toLowerCase();
  if (!host) return true;
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host === '::1' ||
    host === '0:0:0:0:0:0:0:1' ||
    host === '0.0.0.0'
  ) {
    return true;
  }
  if (/^(fc|fd)[0-9a-f]{2}:/i.test(host) || /^fe[89ab][0-9a-f]:/i.test(host)) {
    return true;
  }
  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const [a, b] = [Number(ipv4Match[1]), Number(ipv4Match[2])];
    if (a === 127 || a === 10 || a === 0) return true;
    if (a === 192 && b === 168) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }
  return false;
}

/**
 * 校验外部请求 URL，仅允许公网 http/https，防止内网/回环 SSRF
 */
export function assertSafePublicUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('链接格式无效');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('仅支持 http 或 https 协议链接');
  }
  if (parsed.username || parsed.password) {
    throw new Error('链接不允许包含用户名或密码');
  }
  if (isPrivateOrLoopbackHost(parsed.hostname)) {
    throw new Error('已拦截内网或本机回环地址请求');
  }
  return parsed;
}

/**
 * 校验用户显式配置的私有服务地址（允许局域网或公网 http/https，用于 NAS 与 WebDAV）
 */
export function assertValidServerUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('服务器地址格式无效');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('仅支持 http 或 https 协议服务器地址');
  }
  if (parsed.username || parsed.password) {
    throw new Error('请在专用输入框填写账号密码，勿在地址中包含凭据');
  }
  return parsed;
}

export function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * 探测远端音频直链是否真实可播，拦截 4xx/5xx、HTML 错误页及 5 秒版权下线语音提示（<200KB）
 */
export async function probeRemoteAudioValidity(
  url: string,
  headers: Record<string, string>,
  expectedDurationSec: number
): Promise<{ ok: boolean; reason?: string }> {
  try {
    const res = await fetch(url, {
      method: 'HEAD',
      headers,
      redirect: 'follow',
      signal: AbortSignal.timeout(4000),
    });

    if (res.status === 405) {
      return { ok: true };
    }
    if (!res.ok) {
      return { ok: false, reason: `音频地址不可用 (HTTP ${res.status})` };
    }

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (contentType.startsWith('text/') || contentType.includes('application/json')) {
      return { ok: false, reason: '返回内容不是有效音频流' };
    }

    const lenHeader = res.headers.get('content-length');
    const contentLength = lenHeader ? Number.parseInt(lenHeader, 10) : 0;
    if (
      expectedDurationSec >= 45 &&
      Number.isFinite(contentLength) &&
      contentLength > 0 &&
      contentLength < 200_000
    ) {
      return { ok: false, reason: '检测到短时下线提示语音，已自动拦截' };
    }

    return { ok: true };
  } catch {
    // HEAD 超时或网络抖动时不误杀，交由后续实际播放判定
    return { ok: true };
  }
}
