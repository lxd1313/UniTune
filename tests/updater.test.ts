import { describe, expect, it, vi } from 'vitest';
import {
  checkGithubUpdates,
  isAllowedReleaseUrl,
} from '../src/electron/updater/updateChecker';
import {
  compareSemver,
  isNewerVersion,
  normalizeVersion,
} from '../src/shared/semver';

describe('自动检查更新与版本比较', () => {
  it('1. 正确比较语义化版本号（含双位数、v 前缀与预发布后缀）', () => {
    expect(normalizeVersion('v1.2.0')).toBe('1.2.0');
    expect(compareSemver('1.10.0', '1.2.0')).toBe(1);
    expect(compareSemver('v1.1.0', '1.1.0')).toBe(0);
    expect(compareSemver('1.1.0', '1.1.0-beta.1')).toBe(1);
    expect(isNewerVersion('v1.2.0', '1.1.0')).toBe(true);
    expect(isNewerVersion('1.1.0', '1.1.0')).toBe(false);
  });

  it('2. isAllowedReleaseUrl 白名单放行官方仓库与资产域名，拦截外站与非 https', () => {
    expect(isAllowedReleaseUrl('https://github.com/lxd1313/UniTune/releases/tag/v1.1.0')).toBe(true);
    expect(
      isAllowedReleaseUrl('https://objects.githubusercontent.com/github-production-release-asset/a.zip')
    ).toBe(true);
    expect(isAllowedReleaseUrl('https://github.com/other/repo/releases')).toBe(false);
    expect(isAllowedReleaseUrl('https://evil.test/update.exe')).toBe(false);
    expect(isAllowedReleaseUrl('http://github.com/lxd1313/UniTune')).toBe(false);
  });

  it('3. checkGithubUpdates 在发现新 Release 时返回 update-available 并挑选安装包资产', async () => {
    const mockFetch = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          tag_name: 'v1.2.0',
          name: '合声 UniTune v1.2.0',
          body: '新增自动更新提醒',
          html_url: 'https://github.com/lxd1313/UniTune/releases/tag/v1.2.0',
          published_at: '2026-11-28T00:00:00Z',
          assets: [
            {
              name: 'source.tar.gz',
              browser_download_url: 'https://github.com/lxd1313/UniTune/releases/download/v1.2.0/source.tar.gz',
            },
            {
              name: 'UniTune-win-x64.zip',
              browser_download_url: 'https://github.com/lxd1313/UniTune/releases/download/v1.2.0/UniTune-win-x64.zip',
            },
          ],
        }),
        { status: 200 }
      )
    );

    const res = await checkGithubUpdates('1.1.0', mockFetch as unknown as typeof fetch);
    expect(res.status).toBe('update-available');
    expect(res.latestVersion).toBe('1.2.0');
    expect(res.assetName).toBe('UniTune-win-x64.zip');
    expect(res.downloadUrl).toContain('UniTune-win-x64.zip');
  });

  it('4. 无 Release (404) 时降级读取仓库 package.json；网络异常返回 error 不抛错', async () => {
    const encodedPkg = Buffer.from(JSON.stringify({ version: '1.1.0' }), 'utf8').toString('base64');
    const mockFallbackFetch = vi
      .fn()
      .mockResolvedValueOnce(new Response('Not Found', { status: 404 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ content: encodedPkg }), { status: 200 }));

    const upToDate = await checkGithubUpdates('1.1.0', mockFallbackFetch as unknown as typeof fetch);
    expect(upToDate.status).toBe('up-to-date');
    expect(upToDate.latestVersion).toBe('1.1.0');

    const failFetch = vi.fn().mockRejectedValueOnce(new Error('network timeout'));
    const errRes = await checkGithubUpdates('1.1.0', failFetch as unknown as typeof fetch);
    expect(errRes.status).toBe('error');
    expect(errRes.errorMessage).toContain('network timeout');
  });
});
