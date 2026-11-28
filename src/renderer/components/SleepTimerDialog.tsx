import { useEffect, useRef, useState } from 'react';
import { Clock, PowerOff, X } from 'lucide-react';
import { formatTime } from '@shared/format';
import { useAppStore } from '../store/useAppStore';

const PRESET_MINUTES = [15, 30, 45, 60];

export function SleepTimerDialog() {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const {
    sleepTimerOpen,
    setSleepTimerOpen,
    sleepTimerMode,
    sleepTimerRemainingSec,
    sleepTimerAction,
    startSleepTimer,
    startSleepAfterTrack,
    cancelSleepTimer,
  } = useAppStore();

  const [customMinutes, setCustomMinutes] = useState('25');
  const [action, setAction] = useState<'pause' | 'quit'>(sleepTimerAction);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (sleepTimerOpen) {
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
      if (!inside) setSleepTimerOpen(false);
    };
    dialog.addEventListener('click', handler);
    return () => dialog.removeEventListener('click', handler);
  }, [sleepTimerOpen, setSleepTimerOpen]);

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: 'any' } as Record<string, string>)}
      onClose={() => setSleepTimerOpen(false)}
      aria-labelledby="sleep-timer-title"
      className="unitune-dialog"
    >
      <div className="p-6 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 id="sleep-timer-title" className="text-lg font-semibold flex items-center gap-2">
              <Clock className="w-5 h-5" style={{ color: 'var(--accent)' }} />
              <span>睡眠定时关闭</span>
            </h1>
            <p className="text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>
              {sleepTimerMode === 'countdown' && sleepTimerRemainingSec !== null
                ? `正在倒计时：剩余 ${formatTime(sleepTimerRemainingSec)}`
                : sleepTimerMode === 'after-track'
                  ? '已设定：播完当前曲目后停止'
                  : '选择定时停止播放或自动退出软件'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setSleepTimerOpen(false)}
            className="p-1.5 rounded-lg hover-surface cursor-pointer"
            aria-label="关闭睡眠定时弹窗"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-3 text-xs">
          <span style={{ color: 'var(--text-secondary)' }}>到期动作：</span>
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="radio"
              name="sleep-action"
              checked={action === 'pause'}
              onChange={() => setAction('pause')}
              style={{ accentColor: 'var(--accent)' }}
            />
            <span>暂停播放</span>
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="radio"
              name="sleep-action"
              checked={action === 'quit'}
              onChange={() => setAction('quit')}
              style={{ accentColor: 'var(--accent)' }}
            />
            <span>完全退出 合声 UniTune</span>
          </label>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {PRESET_MINUTES.map((min) => (
            <button
              key={min}
              type="button"
              onClick={() => startSleepTimer(min, action)}
              className="py-2.5 rounded-xl border text-xs font-semibold hover-surface cursor-pointer"
              style={{
                background: 'var(--bg-card)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              {min} 分钟
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <input
            type="number"
            min={1}
            max={480}
            value={customMinutes}
            onChange={(e) => setCustomMinutes(e.target.value)}
            className="w-28 px-3 py-2 rounded-xl border bg-transparent text-xs outline-none"
            style={{ borderColor: 'var(--border-subtle)' }}
          />
          <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>
            分钟
          </span>
          <button
            type="button"
            onClick={() => {
              const mins = Number.parseInt(customMinutes, 10);
              if (Number.isFinite(mins) && mins > 0) {
                startSleepTimer(mins, action);
              }
            }}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer"
            style={{ background: 'var(--accent)' }}
          >
            启动自定义定时
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
          <button
            type="button"
            onClick={() => startSleepAfterTrack(action)}
            className="px-3.5 py-2 rounded-xl text-xs border hover-surface cursor-pointer"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            播完当前歌曲后停止
          </button>

          {sleepTimerMode !== 'off' && (
            <button
              type="button"
              onClick={() => {
                cancelSleepTimer();
                setSleepTimerOpen(false);
              }}
              className="px-3.5 py-2 rounded-xl text-xs text-rose-400 border border-rose-500/30 bg-rose-500/10 flex items-center gap-1.5 cursor-pointer"
            >
              <PowerOff className="w-3.5 h-3.5" />
              <span>取消定时</span>
            </button>
          )}
        </div>
      </div>
    </dialog>
  );
}
