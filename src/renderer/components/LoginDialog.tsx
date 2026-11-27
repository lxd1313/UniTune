import { useEffect, useRef, useState } from 'react';
import { Globe, QrCode, RefreshCw, ShieldCheck, X } from 'lucide-react';
import type { QrLoginMode, QrLoginSession, QrPollStatus } from '@shared/types';
import { useAppStore } from '../store/useAppStore';

export function LoginDialog() {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const requestSeqRef = useRef(0);
  const {
    loginModalSource,
    loginModalQrMode,
    setLoginModalSource,
    sources,
    accounts,
    refreshAccounts,
    syncRemotePlaylists,
    openOfficialLogin,
    notify,
  } = useAppStore();

  const [selectedMode, setSelectedMode] = useState<QrLoginMode>('default');
  const [qr, setQr] = useState<QrLoginSession | null>(null);
  const [pollStatus, setPollStatus] = useState<QrPollStatus | 'idle'>('idle');
  const [statusText, setStatusText] = useState('');
  const [loading, setLoading] = useState(false);

  const descriptor = sources.find((s) => s.id === loginModalSource);
  const currentAccount = accounts.find((a) => a.source === loginModalSource);
  const qrModes = descriptor?.qrLoginModes ?? [];
  const activeModeOption = qrModes.find((m) => m.id === selectedMode);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (loginModalSource) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [loginModalSource]);

  const loadQr = async (modeOverride?: QrLoginMode) => {
    if (!loginModalSource || !descriptor?.supportsQrLogin) return;

    const targetSource = loginModalSource;
    const mode = modeOverride ?? selectedMode;
    const seq = ++requestSeqRef.current;

    setLoading(true);
    setQr(null);
    setPollStatus('idle');
    setStatusText(
      mode === 'wx'
        ? '正在生成微信登录二维码...'
        : mode === 'qq'
          ? '正在生成 QQ 登录二维码...'
          : '正在生成安全登录二维码...'
    );

    try {
      const session = await window.unitune.createQrLogin(targetSource, mode);
      if (requestSeqRef.current !== seq) return;
      const hint =
        descriptor.qrLoginModes?.find((m) => m.id === mode)?.hint ??
        '请使用对应官方 App 扫码登录';
      setQr(session);
      setPollStatus('waiting');
      setStatusText(hint);
    } catch (err) {
      if (requestSeqRef.current !== seq) return;
      setQr(null);
      setPollStatus('error');
      const reason = err instanceof Error ? err.message : '';
      setStatusText(
        reason
          ? `${reason}，可点击下方刷新或使用网页登录`
          : '扫码接口暂不可用，请刷新重试或使用下方「官方网页安全登录」'
      );
    } finally {
      if (requestSeqRef.current === seq) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    requestSeqRef.current += 1;
    setQr(null);
    setPollStatus('idle');
    setStatusText('');

    if (!loginModalSource || !descriptor?.supportsQrLogin) {
      setSelectedMode('default');
      return;
    }

    const modes = descriptor.qrLoginModes ?? [];
    const initialMode =
      loginModalQrMode && modes.some((m) => m.id === loginModalQrMode)
        ? loginModalQrMode
        : (modes[0]?.id ?? 'default');

    setSelectedMode(initialMode);
    void loadQr(initialMode);
  }, [loginModalSource, loginModalQrMode, descriptor?.id]);

  // 串行异步轮询：兼容微信 25 秒服务端长轮询与 QQ/网易云短轮询，避免并发重叠消耗授权码
  useEffect(() => {
    if (!qr || !loginModalSource) return;

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const activeSource = loginModalSource;
    const activeQrId = qr.qrId;
    const intervalMs = qr.pollIntervalMs ?? 2000;
    const initialDelayMs = intervalMs <= 500 ? 150 : 1200;

    const runPoll = async () => {
      if (cancelled) return;
      try {
        const res = await window.unitune.pollQrLogin(activeSource, activeQrId);
        if (cancelled) return;

        setPollStatus(res.status);
        setStatusText(res.message);

        if (res.status === 'success') {
          void refreshAccounts();
          void syncRemotePlaylists(activeSource);
          notify(res.message || '登录成功，已系统级加密保留登录态', 'success');
          setLoginModalSource(null);
          return;
        }
        if (res.status === 'expired' || res.status === 'error') {
          return;
        }
      } catch {
        if (cancelled) return;
      }

      if (!cancelled) {
        timer = setTimeout(() => {
          void runPoll();
        }, intervalMs);
      }
    };

    timer = setTimeout(() => {
      void runPoll();
    }, initialDelayMs);

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [qr, loginModalSource]);

  const handleSelectMode = (mode: QrLoginMode) => {
    if (mode === selectedMode && !loading) return;
    setSelectedMode(mode);
    void loadQr(mode);
  };

  const handleClose = () => {
    requestSeqRef.current += 1;
    setLoginModalSource(null);
  };

  const isExpiredOrError = pollStatus === 'expired' || pollStatus === 'error';

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      onClose={handleClose}
      aria-labelledby="login-dialog-title"
      className="unitune-dialog"
    >
      <div className="p-6 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 id="login-dialog-title" className="text-lg font-semibold">
              连接 {descriptor?.name ?? '音乐平台'}
            </h1>
            <p className="text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>
              凭证仅通过 Windows 系统加密存储（safeStorage）保存在本机，永不上传第三方
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="p-1.5 rounded-lg hover-surface cursor-pointer"
            aria-label="关闭登录弹窗"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {currentAccount?.loggedIn && (
          <div className="px-3 py-2 rounded-xl text-xs font-medium status-banner-ok">
            当前已登录：{currentAccount.nickname || descriptor?.name} · 仅更新当前平台，不会影响其他已登录平台
          </div>
        )}

        {descriptor?.supportsQrLogin && (
          <div
            className="p-4 rounded-2xl border flex flex-col items-center gap-3.5"
            style={{
              background: 'var(--bg-card)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            {qrModes.length > 1 ? (
              <div
                role="tablist"
                aria-label="选择扫码方式"
                className="w-full p-1 rounded-xl border grid grid-cols-2 gap-1.5"
                style={{
                  background: 'var(--bg-panel)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                {qrModes.map((m) => {
                  const active = selectedMode === m.id;
                  const activeAccent = m.id === 'wx' ? '#07c160' : '#12b7f5';
                  const activeBg =
                    m.id === 'wx' ? 'rgba(7, 193, 96, 0.16)' : 'rgba(18, 183, 245, 0.16)';
                  return (
                    <button
                      key={m.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => handleSelectMode(m.id)}
                      className="py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition cursor-pointer"
                      style={{
                        background: active ? activeBg : 'transparent',
                        color: active ? activeAccent : 'var(--text-secondary)',
                        border: active ? `1px solid ${activeAccent}` : '1px solid transparent',
                      }}
                    >
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{
                          background: active
                            ? activeAccent
                            : m.id === 'wx'
                              ? 'rgba(7, 193, 96, 0.5)'
                              : 'rgba(18, 183, 245, 0.5)',
                        }}
                      />
                      <span>{m.label}</span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="flex items-center gap-2 text-xs font-medium">
                <QrCode className="w-4 h-4" style={{ color: 'var(--accent)' }} />
                <span>手机 App 扫码登录</span>
              </div>
            )}

            <div className="relative">
              {qr?.qrImageDataUrl ? (
                <div className="p-2.5 bg-white rounded-2xl shadow">
                  <img
                    src={qr.qrImageDataUrl}
                    alt={activeModeOption?.label ?? '登录二维码'}
                    className={`w-44 h-44 object-contain transition ${
                      isExpiredOrError ? 'opacity-25 blur-[1px]' : ''
                    }`}
                  />
                </div>
              ) : (
                <div
                  className="w-48 h-48 rounded-2xl flex items-center justify-center text-xs text-center px-4 border"
                  style={{
                    background: 'var(--bg-panel)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-muted)',
                  }}
                >
                  {loading ? '二维码生成中...' : '二维码未就绪'}
                </div>
              )}

              {isExpiredOrError && !loading && (
                <button
                  type="button"
                  onClick={() => void loadQr()}
                  className="absolute inset-0 rounded-2xl flex flex-col items-center justify-center gap-2 bg-slate-950/65 text-white text-xs font-medium cursor-pointer hover:bg-slate-950/75 transition"
                >
                  <RefreshCw className="w-5 h-5" />
                  <span>点击刷新二维码</span>
                </button>
              )}
            </div>

            <div
              className="text-xs text-center min-h-[18px]"
              style={{
                color:
                  pollStatus === 'scanned'
                    ? '#22c55e'
                    : isExpiredOrError
                      ? '#f59e0b'
                      : 'var(--text-secondary)',
              }}
            >
              {statusText}
            </div>

            <button
              type="button"
              onClick={() => void loadQr()}
              disabled={loading}
              className="px-3 py-1.5 rounded-lg text-xs flex items-center gap-1.5 border cursor-pointer disabled:opacity-50"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>刷新当前二维码</span>
            </button>
          </div>
        )}

        <div
          className="p-3.5 rounded-2xl border space-y-2.5"
          style={{
            background: 'var(--bg-panel)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-medium">
              <Globe className="w-4 h-4 shrink-0" style={{ color: 'var(--accent-2)' }} />
              <span>官方网页安全登录（兜底）</span>
            </div>
            <button
              type="button"
              onClick={() => {
                if (!loginModalSource) return;
                const target = loginModalSource;
                setLoginModalSource(null);
                void openOfficialLogin(target);
              }}
              className="px-3.5 py-1.5 rounded-xl text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer shrink-0"
              style={{
                background: 'linear-gradient(135deg, var(--accent), var(--accent-2))',
              }}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>打开官方登录窗</span>
            </button>
          </div>
          <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            {loginModalSource === 'netease'
              ? '网易云支持上方 App 扫码；如需 QQ / 微信第三方授权、手机号或验证码登录，可点击右侧官方登录窗。'
              : '若扫码遇到网络或风控限制，可通过官方网页窗口登录并自动捕获长期会话 Cookie。'}
          </p>
        </div>
      </div>
    </dialog>
  );
}
