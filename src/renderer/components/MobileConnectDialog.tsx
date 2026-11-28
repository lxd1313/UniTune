import { useEffect, useRef, useState, type FormEvent } from 'react';
import { CheckCircle2, Link2, RefreshCw, Smartphone, X } from 'lucide-react';
import {
  getMobileServerConnection,
  parsePairingInput,
  saveMobileServerConnection,
  testMobileServerHealth,
} from '../api/mobileBridge';
import { useAppStore } from '../store/useAppStore';

export function MobileConnectDialog() {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const {
    mobileConnectOpen,
    setMobileConnectOpen,
    reconnectMobileServer,
    notify,
  } = useAppStore();

  const [pairingInput, setPairingInput] = useState('');
  const [serverUrl, setServerUrl] = useState('');
  const [token, setToken] = useState('');
  const [testing, setTesting] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (mobileConnectOpen) {
      const cur = getMobileServerConnection();
      setServerUrl(cur.serverUrl || 'http://192.168.1.');
      setToken(cur.token);
      setStatusMsg('');
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
    if ('closedBy' in HTMLDialogElement.prototype) return;
    const handler = (event: MouseEvent) => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      const inside =
        rect.top <= event.clientY &&
        event.clientY <= rect.top + rect.height &&
        rect.left <= event.clientX &&
        event.clientX <= rect.left + rect.width;
      if (!inside) setMobileConnectOpen(false);
    };
    dialog.addEventListener('click', handler);
    return () => dialog.removeEventListener('click', handler);
  }, [mobileConnectOpen, setMobileConnectOpen]);

  const handlePairingPaste = (raw: string) => {
    setPairingInput(raw);
    const parsed = parsePairingInput(raw);
    if (parsed) {
      setServerUrl(parsed.serverUrl);
      if (parsed.token) setToken(parsed.token);
      setStatusMsg('已自动识别服务端地址与访问口令');
    }
  };

  const handleTest = async () => {
    setTesting(true);
    setStatusMsg('');
    try {
      const res = await testMobileServerHealth(serverUrl);
      setStatusMsg(
        res.ok
          ? `连接成功（合声服务端 v${res.version ?? '1.1.0'}）`
          : `连接失败：${res.error}`
      );
    } finally {
      setTesting(false);
    }
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!serverUrl.trim()) {
      notify('请输入服务端地址', 'warning');
      return;
    }
    saveMobileServerConnection(serverUrl, token);
    await reconnectMobileServer();
  };

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: 'any' } as Record<string, string>)}
      onClose={() => setMobileConnectOpen(false)}
      aria-labelledby="mobile-connect-title"
      className="unitune-dialog"
    >
      <form onSubmit={(e) => void handleSave(e)} className="p-6 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 id="mobile-connect-title" className="text-lg font-semibold flex items-center gap-2">
              <Smartphone className="w-5 h-5" style={{ color: 'var(--accent)' }} />
              <span>连接 合声 UniTune 服务端</span>
            </h1>
            <p className="text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>
              手机版通过电脑伴侣服务或独立 Node 服务连接全部 10 大音源与歌单
            </p>
          </div>
          <button
            type="button"
            onClick={() => setMobileConnectOpen(false)}
            className="p-1.5 rounded-lg hover-surface cursor-pointer"
            aria-label="关闭服务端连接弹窗"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3 text-xs">
          <div>
            <label className="block mb-1 flex items-center gap-1" style={{ color: 'var(--text-secondary)' }}>
              <Link2 className="w-3.5 h-3.5" />
              <span>一键粘贴电脑端配对链接（自动填充地址与口令）</span>
            </label>
            <input
              type="text"
              value={pairingInput}
              onChange={(e) => handlePairingPaste(e.target.value)}
              placeholder="例如 http://192.168.1.10:37921/?token=..."
              className="w-full px-3 py-2 rounded-xl border bg-transparent outline-none"
              style={{ borderColor: 'var(--border-subtle)' }}
            />
          </div>

          <div>
            <label className="block mb-1" style={{ color: 'var(--text-secondary)' }}>
              服务端地址
            </label>
            <input
              type="url"
              required
              value={serverUrl}
              onChange={(e) => setServerUrl(e.target.value)}
              placeholder="http://192.168.1.10:37921"
              className="w-full px-3 py-2 rounded-xl border bg-transparent outline-none"
              style={{ borderColor: 'var(--border-subtle)' }}
            />
          </div>

          <div>
            <label className="block mb-1" style={{ color: 'var(--text-secondary)' }}>
              访问口令 (Token)
            </label>
            <input
              type="text"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder="在电脑端 设置 -> 手机版连接 中查看"
              className="w-full px-3 py-2 rounded-xl border bg-transparent outline-none font-mono"
              style={{ borderColor: 'var(--border-subtle)' }}
            />
          </div>

          {statusMsg && (
            <div className="px-3 py-2 rounded-xl border text-xs flex items-center gap-2" style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-card)' }}>
              <CheckCircle2 className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
              <span>{statusMsg}</span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={() => void handleTest()}
            disabled={testing}
            className="px-3.5 py-2 rounded-xl text-xs border flex items-center gap-1.5 hover-surface cursor-pointer disabled:opacity-50"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${testing ? 'animate-spin' : ''}`} />
            <span>测试连接</span>
          </button>
          <button
            type="submit"
            className="px-4 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer"
            style={{ background: 'var(--accent)' }}
          >
            保存并连接
          </button>
        </div>
      </form>
    </dialog>
  );
}
