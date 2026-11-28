import { useEffect, useRef, useState } from 'react';
import { RotateCcw, Sliders, X } from 'lucide-react';
import {
  DEFAULT_EQ_CONFIG,
  EQ_FREQ_LABELS,
  EQ_PRESETS,
  normalizeEqBands,
} from '@shared/eqPresets';
import type { EqPresetId } from '@shared/types';
import { audioEngine } from '../audio/audioEngine';
import { useAppStore } from '../store/useAppStore';

function attachDialogBackdropFallback(
  dialog: HTMLDialogElement,
  onClose: () => void
): () => void {
  if ('closedBy' in HTMLDialogElement.prototype) return () => {};
  const handler = (event: MouseEvent) => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    const inside =
      rect.top <= event.clientY &&
      event.clientY <= rect.top + rect.height &&
      rect.left <= event.clientX &&
      event.clientX <= rect.left + rect.width;
    if (!inside) onClose();
  };
  dialog.addEventListener('click', handler);
  return () => dialog.removeEventListener('click', handler);
}

export function EqDialog() {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const { eqModalOpen, setEqModalOpen, config, updateAudioConfig } = useAppStore();
  const [devices, setDevices] = useState<Array<{ deviceId: string; label: string }>>([]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (eqModalOpen) {
      if (!dialog.open) dialog.showModal();
      void audioEngine.listOutputDevices().then(setDevices);
    } else if (dialog.open) {
      dialog.close();
    }
    return attachDialogBackdropFallback(dialog, () => setEqModalOpen(false));
  }, [eqModalOpen, setEqModalOpen]);

  const audio = config?.audio ?? DEFAULT_EQ_CONFIG;
  const bands = normalizeEqBands(audio.bands);

  const selectPreset = (presetId: EqPresetId) => {
    const found = EQ_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    void updateAudioConfig({
      enabled: presetId !== 'flat' ? true : audio.enabled,
      preset: presetId,
      bands: [...found.bands],
    });
  };

  const updateBand = (index: number, value: number) => {
    const nextBands = [...bands];
    nextBands[index] = value;
    void updateAudioConfig({
      enabled: true,
      preset: 'custom',
      bands: nextBands,
    });
  };

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: 'any' } as Record<string, string>)}
      onClose={() => setEqModalOpen(false)}
      aria-labelledby="eq-dialog-title"
      className="unitune-dialog"
      style={{ maxWidth: 'min(94vw, 680px)' }}
    >
      <div className="p-6 space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 id="eq-dialog-title" className="text-lg font-semibold flex items-center gap-2">
              <Sliders className="w-5 h-5" style={{ color: 'var(--accent)' }} />
              <span>音效均衡器（10 段 EQ）与音频增强</span>
            </h1>
            <p className="text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>
              实时调节频段增益、响度均衡、切歌淡入淡出与输出设备（双击滑块可归零）
            </p>
          </div>
          <button
            type="button"
            onClick={() => setEqModalOpen(false)}
            className="p-1.5 rounded-lg hover-surface cursor-pointer"
            aria-label="关闭均衡器窗口"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 启用开关与重置 */}
        <div
          className="p-3.5 rounded-2xl border flex flex-wrap items-center justify-between gap-3"
          style={{ background: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}
        >
          <label className="flex items-center gap-2.5 text-sm font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={audio.enabled}
              onChange={(e) => void updateAudioConfig({ enabled: e.target.checked })}
              style={{ accentColor: 'var(--accent)' }}
            />
            <span>启用 10 段均衡器</span>
          </label>
          <button
            type="button"
            onClick={() =>
              void updateAudioConfig({
                enabled: false,
                preset: 'flat',
                bands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
              })
            }
            className="px-3 py-1.5 rounded-xl text-xs border flex items-center gap-1.5 hover-surface cursor-pointer"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>全部归零</span>
          </button>
        </div>

        {/* 预设胶囊 */}
        <div className="flex flex-wrap gap-1.5">
          {EQ_PRESETS.map((p) => {
            const active = audio.preset === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => selectPreset(p.id)}
                className="px-3 py-1 rounded-full text-xs font-medium border transition cursor-pointer"
                style={{
                  borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                  background: active ? 'var(--accent-soft)' : 'var(--bg-card)',
                  color: active ? 'var(--accent)' : 'var(--text-secondary)',
                }}
              >
                {p.name}
              </button>
            );
          })}
        </div>

        {/* 10 段滑块 */}
        <div
          className="p-4 rounded-2xl border grid grid-cols-5 sm:grid-cols-10 gap-3"
          style={{ background: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}
        >
          {EQ_FREQ_LABELS.map((label, idx) => (
            <div key={label} className="flex flex-col items-center gap-1.5">
              <span className="text-[11px] font-mono tabular-nums" style={{ color: 'var(--accent)' }}>
                {bands[idx] > 0 ? `+${bands[idx]}` : bands[idx]}
              </span>
              <input
                type="range"
                min={-12}
                max={12}
                step={0.5}
                value={bands[idx]}
                onChange={(e) => updateBand(idx, Number(e.target.value))}
                onDoubleClick={() => updateBand(idx, 0)}
                className="h-24 cursor-pointer"
                style={{
                  writingMode: 'vertical-lr',
                  direction: 'rtl',
                  accentColor: 'var(--accent)',
                }}
                aria-label={`${label} 增益`}
              />
              <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                {label}
              </span>
            </div>
          ))}
        </div>

        {/* 响度均衡、切歌淡入淡出、输出设备 */}
        <div
          className="p-4 rounded-2xl border space-y-3"
          style={{ background: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={audio.loudnessNormalization}
                onChange={(e) =>
                  void updateAudioConfig({ loudnessNormalization: e.target.checked })
                }
                style={{ accentColor: 'var(--accent)' }}
              />
              <span>跨平台响度均衡（动态压缩，避免切歌忽大忽小）</span>
            </label>

            <div className="flex items-center gap-2 text-xs">
              <span style={{ color: 'var(--text-secondary)' }}>
                切歌淡入淡出：{audio.crossfadeSec}s
              </span>
              <input
                type="range"
                min={0}
                max={8}
                step={1}
                value={audio.crossfadeSec}
                onChange={(e) =>
                  void updateAudioConfig({ crossfadeSec: Number(e.target.value) })
                }
                className="w-24 cursor-pointer"
                style={{ accentColor: 'var(--accent)' }}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              音频输出设备：
            </span>
            <select
              value={audio.outputDeviceId || 'default'}
              onChange={(e) => void updateAudioConfig({ outputDeviceId: e.target.value })}
              className="flex-1 min-w-[200px] px-3 py-1.5 rounded-xl border text-xs outline-none"
              style={{
                background: 'var(--bg-app)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              <option value="default">系统默认音频设备</option>
              {devices.map((d) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>
    </dialog>
  );
}
