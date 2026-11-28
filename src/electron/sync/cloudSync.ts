import type { CloudSyncConfig } from '../../shared/types';
import { assertValidServerUrl } from '../sources/base';

const GIST_FILENAME = 'unitune-sync.json';

function buildWebDavTargetUrl(config: CloudSyncConfig): URL {
  const base = assertValidServerUrl(config.webdavUrl);
  const relPath = (config.webdavPath || '/UniTune/unitune-sync.json').replace(/^\/+/, '');
  const baseStr = base.toString().replace(/\/+$/, '') + '/';
  return new URL(relPath, baseStr);
}

function buildWebDavAuthHeaders(config: CloudSyncConfig, secret: string): Record<string, string> {
  const token = Buffer.from(`${config.webdavUsername}:${secret}`, 'utf8').toString('base64');
  return {
    Authorization: `Basic ${token}`,
  };
}

function buildGistHeaders(token: string): Record<string, string> {
  return {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'User-Agent': 'UniTune-CloudSync/1.0',
    'Content-Type': 'application/json',
  };
}

export class CloudSyncService {
  private readonly fetchImpl: typeof fetch;

  constructor(fetchImpl: typeof fetch = fetch) {
    this.fetchImpl = fetchImpl;
  }

  async testConnection(
    config: CloudSyncConfig,
    secret: string
  ): Promise<{ ok: boolean; message: string }> {
    if (config.provider === 'none') {
      return { ok: false, message: '请先选择云同步方式（WebDAV 或 GitHub Gist）' };
    }

    if (config.provider === 'webdav') {
      try {
        const base = assertValidServerUrl(config.webdavUrl);
        const res = await this.fetchImpl(base.toString(), {
          method: 'PROPFIND',
          headers: {
            ...buildWebDavAuthHeaders(config, secret),
            Depth: '0',
          },
          signal: AbortSignal.timeout(8000),
        });
        if (res.ok || res.status === 207) {
          return { ok: true, message: 'WebDAV 连接与鉴权成功' };
        }
        return { ok: false, message: `WebDAV 返回 HTTP ${res.status}` };
      } catch (err) {
        return {
          ok: false,
          message: err instanceof Error ? err.message : 'WebDAV 连接失败',
        };
      }
    }

    if (!secret) {
      return { ok: false, message: '请先输入并保存 GitHub Personal Access Token（需 gist 权限）' };
    }
    try {
      const res = await this.fetchImpl('https://api.github.com/user', {
        headers: buildGistHeaders(secret),
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) {
        return { ok: false, message: `GitHub 鉴权失败 (HTTP ${res.status})` };
      }
      const user = (await res.json()) as { login?: string };
      return { ok: true, message: `已连接 GitHub 账号：${user.login || '已验证'}` };
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : 'GitHub 连接失败',
      };
    }
  }

  async pushBackup(
    config: CloudSyncConfig,
    secret: string,
    backupJson: string
  ): Promise<{ ok: boolean; message: string; gistId?: string; syncedAt?: number }> {
    if (config.provider === 'webdav') {
      try {
        const target = buildWebDavTargetUrl(config);
        const headers = buildWebDavAuthHeaders(config, secret);
        const parentUrl = new URL('.', target);
        await this.fetchImpl(parentUrl.toString(), {
          method: 'MKCOL',
          headers,
          signal: AbortSignal.timeout(5000),
        }).catch(() => {});

        const res = await this.fetchImpl(target.toString(), {
          method: 'PUT',
          headers: {
            ...headers,
            'Content-Type': 'application/json; charset=utf-8',
          },
          body: backupJson,
          signal: AbortSignal.timeout(12000),
        });
        if (res.ok || res.status === 201 || res.status === 204) {
          return {
            ok: true,
            message: '已成功上传歌单与配置到 WebDAV',
            syncedAt: Date.now(),
          };
        }
        return { ok: false, message: `WebDAV 上传失败 (HTTP ${res.status})` };
      } catch (err) {
        return {
          ok: false,
          message: err instanceof Error ? err.message : 'WebDAV 上传失败',
        };
      }
    }

    if (config.provider === 'gist') {
      if (!secret) {
        return { ok: false, message: '缺少 GitHub Gist Token' };
      }
      try {
        const isUpdate = Boolean(config.gistId?.trim());
        const endpoint = isUpdate
          ? `https://api.github.com/gists/${encodeURIComponent(config.gistId.trim())}`
          : 'https://api.github.com/gists';
        const res = await this.fetchImpl(endpoint, {
          method: isUpdate ? 'PATCH' : 'POST',
          headers: buildGistHeaders(secret),
          body: JSON.stringify({
            description: '合声 UniTune 跨平台歌单与配置同步备份',
            public: false,
            files: {
              [GIST_FILENAME]: {
                content: backupJson,
              },
            },
          }),
          signal: AbortSignal.timeout(12000),
        });
        if (!res.ok) {
          return { ok: false, message: `Gist 推送失败 (HTTP ${res.status})` };
        }
        const payload = (await res.json()) as { id?: string };
        return {
          ok: true,
          message: '已成功同步至私密 GitHub Gist',
          gistId: payload.id || config.gistId,
          syncedAt: Date.now(),
        };
      } catch (err) {
        return {
          ok: false,
          message: err instanceof Error ? err.message : 'Gist 推送失败',
        };
      }
    }

    return { ok: false, message: '未启用云同步' };
  }

  async pullBackup(
    config: CloudSyncConfig,
    secret: string
  ): Promise<{ ok: boolean; message: string; jsonText?: string; syncedAt?: number }> {
    if (config.provider === 'webdav') {
      try {
        const target = buildWebDavTargetUrl(config);
        const res = await this.fetchImpl(target.toString(), {
          method: 'GET',
          headers: buildWebDavAuthHeaders(config, secret),
          signal: AbortSignal.timeout(12000),
        });
        if (!res.ok) {
          return { ok: false, message: `WebDAV 拉取失败 (HTTP ${res.status})` };
        }
        const jsonText = await res.text();
        return {
          ok: true,
          message: '已从 WebDAV 拉取并恢复备份',
          jsonText,
          syncedAt: Date.now(),
        };
      } catch (err) {
        return {
          ok: false,
          message: err instanceof Error ? err.message : 'WebDAV 拉取失败',
        };
      }
    }

    if (config.provider === 'gist') {
      if (!secret || !config.gistId?.trim()) {
        return { ok: false, message: '请先填写 Gist ID 并保存 GitHub Token' };
      }
      try {
        const res = await this.fetchImpl(
          `https://api.github.com/gists/${encodeURIComponent(config.gistId.trim())}`,
          {
            headers: buildGistHeaders(secret),
            signal: AbortSignal.timeout(12000),
          }
        );
        if (!res.ok) {
          return { ok: false, message: `Gist 拉取失败 (HTTP ${res.status})` };
        }
        const payload = (await res.json()) as {
          files?: Record<string, { content?: string }>;
        };
        const content = payload.files?.[GIST_FILENAME]?.content;
        if (!content) {
          return { ok: false, message: `Gist 中未找到 ${GIST_FILENAME}` };
        }
        return {
          ok: true,
          message: '已从 GitHub Gist 拉取并恢复备份',
          jsonText: content,
          syncedAt: Date.now(),
        };
      } catch (err) {
        return {
          ok: false,
          message: err instanceof Error ? err.message : 'Gist 拉取失败',
        };
      }
    }

    return { ok: false, message: '未启用云同步' };
  }
}
