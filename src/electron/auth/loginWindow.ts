import { BrowserWindow, session } from 'electron';
import type { SourceId } from '../../shared/types';

export interface LoginWindowOptions {
  source: SourceId;
  title: string;
  loginUrl: string;
  cookieUrl: string;
  requiredCookieNames: string[];
  parent?: BrowserWindow | null;
}

/**
 * 打开官方网页登录窗，采用独立持久化 partition，在捕获到核心登录 Cookie 或用户手动确认后返回 Cookie 串
 */
export async function openOfficialLoginWindow(opts: LoginWindowOptions): Promise<string | null> {
  const partition = `persist:login-${opts.source}`;
  const ses = session.fromPartition(partition);

  const win = new BrowserWindow({
    width: 980,
    height: 700,
    title: `${opts.title} - 官方安全登录`,
    parent: opts.parent ?? undefined,
    autoHideMenuBar: true,
    backgroundColor: '#0f172a',
    webPreferences: {
      partition,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) {
      void win.loadURL(url);
    }
    return { action: 'deny' };
  });

  win.webContents.on('will-navigate', (event, url) => {
    if (!/^https?:\/\//i.test(url)) {
      event.preventDefault();
    }
  });

  const readCookiesString = async (): Promise<{ cookieStr: string; hasRequired: boolean }> => {
    const cookies = await ses.cookies.get({});
    const targetUrl = new URL(opts.cookieUrl);
    const domainParts = targetUrl.hostname.split('.');
    const rootDomain = domainParts.slice(-2).join('.');

    const relevant = cookies.filter(
      (c) => !c.domain || c.domain.includes(rootDomain) || c.domain.includes(targetUrl.hostname)
    );
    const map = new Map<string, string>();
    for (const c of relevant) {
      if (c.value) map.set(c.name, c.value);
    }

    const hasRequired = opts.requiredCookieNames.some((name) => Boolean(map.get(name)));
    const cookieStr = [...map.entries()].map(([k, v]) => `${k}=${v}`).join('; ');
    return { cookieStr, hasRequired };
  };

  return await new Promise<string | null>((resolve) => {
    let settled = false;
    let pollTimer: NodeJS.Timeout | null = null;

    const finish = (value: string | null) => {
      if (settled) return;
      settled = true;
      if (pollTimer) clearInterval(pollTimer);
      if (!win.isDestroyed()) {
        win.close();
      }
      resolve(value);
    };

    win.on('closed', () => {
      if (!settled) {
        settled = true;
        if (pollTimer) clearInterval(pollTimer);
        void readCookiesString().then(({ cookieStr, hasRequired }) => {
          resolve(hasRequired && cookieStr ? cookieStr : null);
        });
      }
    });

    // 在页面顶部注入一条轻量提示条与“我已完成登录”兜底按钮，防止部分站点多域名 Cookie 跳转未能自动触发
    win.webContents.on('did-finish-load', () => {
      void win.webContents
        .executeJavaScript(`
          (() => {
            if (document.getElementById('unitune-login-helper')) return;
            const bar = document.createElement('div');
            bar.id = 'unitune-login-helper';
            bar.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:2147483647;display:flex;align-items:center;gap:10px;padding:10px 14px;border-radius:999px;background:rgba(15,23,42,.92);color:#fff;font:13px/1.4 sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.35);backdrop-filter:blur(8px);border:1px solid rgba(255,255,255,.16);';
            bar.innerHTML = '<span>完成登录后若未自动关闭，请点此保存</span><button id="unitune-confirm-login" style="border:0;border-radius:999px;padding:6px 12px;background:#10b981;color:#fff;font-weight:600;cursor:pointer;">确认保存登录态</button>';
            document.body?.appendChild(bar);
            document.getElementById('unitune-confirm-login')?.addEventListener('click', () => {
              document.title = '__UNITUNE_LOGIN_DONE__';
            });
          })();
        `)
        .catch(() => {});
    });

    win.on('page-title-updated', (_event, title) => {
      if (title === '__UNITUNE_LOGIN_DONE__') {
        void readCookiesString().then(({ cookieStr }) => {
          finish(cookieStr || null);
        });
      }
    });

    pollTimer = setInterval(() => {
      void readCookiesString().then(({ cookieStr, hasRequired }) => {
        if (hasRequired && cookieStr) {
          finish(cookieStr);
        }
      });
    }, 1500);

    void win.loadURL(opts.loginUrl);
  });
}

export async function clearOfficialLoginSession(source: SourceId): Promise<void> {
  const ses = session.fromPartition(`persist:login-${source}`);
  await ses.clearStorageData();
}
