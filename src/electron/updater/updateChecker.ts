import { isNewerVersion, normalizeVersion } from '../../shared/semver';
import type { UpdateCheckResult } from '../../shared/types';

export const REPO_OWNER = 'lxd1313';
export const REPO_NAME = 'UniTune';
export const REPO_URL = `https://github.com/${REPO_OWNER}/${REPO_NAME}`;
export const RELEASES_URL = `${REPO_URL}/releases`;

const GITHUB_HEADERS = {
  'User-Agent': 'UniTune-Updater/1.0',
  Accept: 'application/vnd.github+json',
};

/**
 * 白名单校验允许打开或下载的 GitHub 官方仓库及资产域名
 */
export function isAllowedReleaseUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (host === 'github.com') {
      return parsed.pathname.toLowerCase().startsWith(`/${REPO_OWNER}/${REPO_NAME}`.toLowerCase());
    }
    return (
      host === 'objects.githubusercontent.com' ||
      host === 'release-assets.githubusercontent.com'
    );
  } catch {
    return false;
  }
}

interface GithubReleaseAsset {
  name?: string;
  size?: number;
  browser_download_url?: string;
}

interface GithubReleasePayload {
  tag_name?: string;
  name?: string;
  body?: string;
  html_url?: string;
  published_at?: string;
  assets?: GithubReleaseAsset[];
}

export function pickPreferredAsset(
  assets: GithubReleaseAsset[] = [],
  platform: NodeJS.Platform = process.platform
): GithubReleaseAsset | undefined {
  const desktopAssets = assets.filter((a) => !/\.(apk|aab|ipa)$/i.test(a.name ?? ''));
  if (platform === 'darwin') {
    return (
      desktopAssets.find((a) => /\.dmg$/i.test(a.name ?? '')) ??
      desktopAssets.find((a) => /(mac|darwin|osx).*\.zip$/i.test(a.name ?? '')) ??
      desktopAssets.find((a) => /\.zip$/i.test(a.name ?? ''))
    );
  }
  if (platform === 'linux') {
    return (
      desktopAssets.find((a) => /\.AppImage$/i.test(a.name ?? '')) ??
      desktopAssets.find((a) => /\.deb$/i.test(a.name ?? '')) ??
      desktopAssets.find((a) => /\.tar\.gz$/i.test(a.name ?? ''))
    );
  }
  return (
    desktopAssets.find((a) => /setup.*\.exe$/i.test(a.name ?? '')) ??
    desktopAssets.find((a) => /\.exe$/i.test(a.name ?? '')) ??
    desktopAssets.find((a) => /(win|x64).*\.zip$/i.test(a.name ?? '')) ??
    desktopAssets.find((a) => /\.zip$/i.test(a.name ?? ''))
  );
}

/**
 * 检查 GitHub 最新版本：优先查 Releases，若尚无 Release（404）则降级读取仓库 package.json
 */
export async function checkGithubUpdates(
  currentVersion: string,
  fetchImpl: typeof fetch = fetch
): Promise<UpdateCheckResult> {
  const current = normalizeVersion(currentVersion);
  const checkedAt = Date.now();

  try {
    const res = await fetchImpl(
      `https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}/releases/latest`,
      {
        headers: GITHUB_HEADERS,
        signal: AbortSignal.timeout(8000),
      }
    );

    if (res.ok) {
      const data = (await res.json()) as GithubReleasePayload;
      const latest = normalizeVersion(data.tag_name || data.name || current);
      const asset = pickPreferredAsset(data.assets);
      const hasNew = isNewerVersion(latest, current);
      const safeReleaseUrl =
        data.html_url && isAllowedReleaseUrl(data.html_url) ? data.html_url : RELEASES_URL;
      const safeDownloadUrl =
        asset?.browser_download_url && isAllowedReleaseUrl(asset.browser_download_url)
          ? asset.browser_download_url
          : undefined;

      return {
        status: hasNew ? 'update-available' : 'up-to-date',
        currentVersion: current,
        latestVersion: latest,
        releaseName: data.name || `v${latest}`,
        releaseNotes: data.body || '',
        releaseUrl: safeReleaseUrl,
        downloadUrl: safeDownloadUrl,
        assetName: asset?.name,
        assetSize: asset?.size,
        publishedAt: data.published_at,
        checkedAt,
      };
    }

    if (res.status === 404) {
      // 尚未发布 Release 时降级读取 main 分支 package.json 的 version 字段
      const pkgRes = await fetchImpl(
        `https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}/contents/package.json`,
        {
          headers: GITHUB_HEADERS,
          signal: AbortSignal.timeout(8000),
        }
      );
      if (pkgRes.ok) {
        const pkgBody = (await pkgRes.json()) as { content?: string };
        const decoded = pkgBody.content
          ? Buffer.from(pkgBody.content.replace(/\s+/g, ''), 'base64').toString('utf8')
          : '{}';
        const pkgJson = JSON.parse(decoded) as { version?: string };
        const latest = normalizeVersion(pkgJson.version || current);
        const hasNew = isNewerVersion(latest, current);
        return {
          status: hasNew ? 'update-available' : 'up-to-date',
          currentVersion: current,
          latestVersion: latest,
          releaseName: `v${latest}`,
          releaseNotes: hasNew ? '检测到 GitHub 主分支有更新版本，可前往仓库查看或拉取最新代码。' : '',
          releaseUrl: REPO_URL,
          checkedAt,
        };
      }
    }

    return {
      status: 'error',
      currentVersion: current,
      latestVersion: current,
      releaseUrl: RELEASES_URL,
      checkedAt,
      errorMessage: `GitHub 更新接口返回 HTTP ${res.status}`,
    };
  } catch (err) {
    return {
      status: 'error',
      currentVersion: current,
      latestVersion: current,
      releaseUrl: RELEASES_URL,
      checkedAt,
      errorMessage: err instanceof Error ? err.message : '检查更新网络请求失败',
    };
  }
}
