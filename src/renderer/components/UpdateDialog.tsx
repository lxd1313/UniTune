import { useEffect, useRef } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Loader2,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function UpdateDialog() {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const {
    appVersion,
    updateInfo,
    checkingUpdate,
    downloadingUpdate,
    updateProgress,
    downloadedUpdatePath,
    updateModalOpen,
    setUpdateModalOpen,
    checkForUpdates,
    downloadUpdate,
    installUpdate,
    openReleasePage,
  } = useAppStore();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (updateModalOpen) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [updateModalOpen]);

  const isAvailable = updateInfo?.status === 'update-available';
  const isError = updateInfo?.status === 'error';

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      onClose={() => setUpdateModalOpen(false)}
      aria-labelledby="update-dialog-title"
      className="unitune-dialog"
    >
      <div className="p-6 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 id="update-dialog-title" className="text-lg font-semibold flex items-center gap-2">
              <Sparkles className="w-5 h-5" style={{ color: 'var(--accent)' }} />
              <span>版本检查与更新中心</span>
            </h1>
            <p className="text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>
              当前安装版本：v{updateInfo?.currentVersion || appVersion}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setUpdateModalOpen(false)}
            className="p-1.5 rounded-lg hover-surface cursor-pointer"
            aria-label="关闭更新弹窗"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div
          className="p-4 rounded-2xl border space-y-3"
          style={{
            background: 'var(--bg-card)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          {checkingUpdate ? (
            <div className="py-6 flex items-center justify-center gap-2 text-xs">
              <Loader2 className="w-4 h-4 animate-spin" style={{ color: 'var(--accent)' }} />
              <span>正在连接 GitHub 检查最新版本...</span>
            </div>
          ) : isAvailable ? (
            <>
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold" style={{ color: 'var(--status-success-text)' }}>
                  发现新版本：{updateInfo.releaseName || `v${updateInfo.latestVersion}`}
                </span>
                {updateInfo.publishedAt && (
                  <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    {new Date(updateInfo.publishedAt).toLocaleDateString()}
                  </span>
                )}
              </div>
              {updateInfo.releaseNotes && (
                <div
                  className="max-h-44 overflow-y-auto scroller p-3 rounded-xl border text-xs whitespace-pre-wrap leading-relaxed"
                  style={{
                    background: 'var(--bg-panel)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  {updateInfo.releaseNotes}
                </div>
              )}
            </>
          ) : isError ? (
            <div className="py-3 text-xs" style={{ color: 'var(--status-warning-text)' }}>
              检查更新失败：{updateInfo.errorMessage || '请确认网络可访问 GitHub'}
            </div>
          ) : (
            <div className="py-3 flex items-center gap-2 text-xs" style={{ color: 'var(--status-success-text)' }}>
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>当前已是最新版本 v{updateInfo?.latestVersion || appVersion}</span>
            </div>
          )}
        </div>

        {!downloadingUpdate && updateProgress?.status === 'error' && (
          <div
            className="p-3 rounded-xl border text-xs"
            style={{
              background: 'var(--bg-card)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--status-warning-text)',
            }}
          >
            下载失败：{updateProgress.errorMessage || '网络连接中断，可重试或点击“前往 GitHub Release”手动下载'}
          </div>
        )}

        {(downloadingUpdate || updateProgress?.status === 'done') && updateProgress && (
          <div
            className="p-3.5 rounded-2xl border space-y-2"
            style={{ background: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium truncate">
                {updateProgress.status === 'done'
                  ? `下载完成：${updateProgress.assetName || updateInfo?.assetName || '更新包'}`
                  : updateProgress.transferredBytes === 0
                    ? `正在连接 GitHub 下载 ${updateProgress.assetName || updateInfo?.assetName || '更新包'}...`
                    : `正在下载 ${updateProgress.assetName || updateInfo?.assetName || '更新包'}`}
              </span>
              <span
                className="font-mono font-semibold shrink-0"
                style={{
                  color:
                    updateProgress.status === 'done'
                      ? 'var(--status-success-text)'
                      : 'var(--accent)',
                }}
              >
                {updateProgress.totalBytes > 0 || updateProgress.status === 'done'
                  ? `${updateProgress.percent}%`
                  : '下载中'}
              </span>
            </div>

            <div className="h-2.5 rounded-full overflow-hidden" style={{ background: 'var(--bg-panel)' }}>
              <div
                className={`h-full rounded-full transition-all duration-150 ${
                  downloadingUpdate && updateProgress.totalBytes === 0 ? 'animate-pulse' : ''
                }`}
                style={{
                  width:
                    updateProgress.totalBytes > 0 || updateProgress.status === 'done'
                      ? `${Math.max(2, updateProgress.percent)}%`
                      : '100%',
                  background:
                    updateProgress.status === 'done'
                      ? 'var(--status-success-text)'
                      : 'linear-gradient(90deg, var(--accent), var(--accent-2))',
                }}
              />
            </div>

            <div
              className="flex items-center justify-between text-[11px] font-mono"
              style={{ color: 'var(--text-secondary)' }}
            >
              <span>
                {formatBytes(updateProgress.transferredBytes)}
                {updateProgress.totalBytes > 0 ? ` / ${formatBytes(updateProgress.totalBytes)}` : ''}
              </span>
              <span>
                {updateProgress.status === 'done'
                  ? '已保存到下载目录'
                  : updateProgress.bytesPerSecond && updateProgress.bytesPerSecond > 0
                    ? `${formatBytes(updateProgress.bytesPerSecond)}/s`
                    : '计算速度中...'}
              </span>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => void checkForUpdates(true)}
            disabled={checkingUpdate || downloadingUpdate}
            className="px-3.5 py-2 rounded-xl text-xs border flex items-center gap-1.5 hover-surface cursor-pointer disabled:opacity-50"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${checkingUpdate ? 'animate-spin' : ''}`} />
            <span>重新检查</span>
          </button>

          {downloadedUpdatePath ? (
            <button
              type="button"
              onClick={() => void installUpdate()}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
              style={{ background: 'linear-gradient(135deg, var(--accent), var(--accent-2))' }}
            >
              <Download className="w-3.5 h-3.5" />
              <span>立即安装并重启</span>
            </button>
          ) : (
            isAvailable &&
            updateInfo.downloadUrl && (
              <button
                type="button"
                onClick={() => void downloadUpdate()}
                disabled={downloadingUpdate}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer disabled:opacity-70"
                style={{ background: 'linear-gradient(135deg, var(--accent), var(--accent-2))' }}
              >
                {downloadingUpdate ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                <span>
                  {downloadingUpdate
                    ? updateProgress && updateProgress.totalBytes > 0
                      ? `正在下载 ${updateProgress.percent}%`
                      : '正在下载...'
                    : '一键下载新版'}
                </span>
              </button>
            )
          )}

          <button
            type="button"
            onClick={() => void openReleasePage()}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
            style={{ background: 'var(--accent)' }}
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>前往 GitHub Release</span>
          </button>
        </div>
      </div>
    </dialog>
  );
}
