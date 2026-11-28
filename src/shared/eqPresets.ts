import type { EqConfig, EqPresetId } from './types';

export const EQ_FREQUENCIES = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000] as const;

export const EQ_FREQ_LABELS = [
  '31Hz',
  '62Hz',
  '125Hz',
  '250Hz',
  '500Hz',
  '1kHz',
  '2kHz',
  '4kHz',
  '8kHz',
  '16kHz',
] as const;

export interface EqPreset {
  id: EqPresetId;
  name: string;
  bands: number[];
}

export const EQ_PRESETS: EqPreset[] = [
  { id: 'flat', name: '原声平坦', bands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { id: 'pop', name: '流行', bands: [-1, 1, 3, 4, 3, 0, -1, -1, 1, 2] },
  { id: 'rock', name: '摇滚', bands: [4, 3, 1, -1, -2, 0, 2, 4, 4, 4] },
  { id: 'vocal', name: '清澈人声', bands: [-3, -2, -1, 1, 4, 4, 3, 1, 0, -1] },
  { id: 'bass', name: '重低音增强', bands: [6, 5, 4, 2, 0, 0, 0, 0, 1, 2] },
  { id: 'jazz', name: '爵士', bands: [2, 1, 0, 2, 3, 2, 0, 1, 2, 3] },
  { id: 'classical', name: '古典', bands: [3, 2, 1, 0, 0, 0, 1, 2, 3, 4] },
  { id: 'electronic', name: '电音', bands: [5, 4, 2, 0, -2, 1, 3, 4, 4, 5] },
  { id: 'custom', name: '自定义', bands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
];

export const DEFAULT_EQ_CONFIG: EqConfig = {
  enabled: false,
  preset: 'flat',
  bands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  loudnessNormalization: false,
  crossfadeSec: 0,
  outputDeviceId: 'default',
};

export function clampEqGain(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.max(-12, Math.min(12, Math.round(val * 10) / 10));
}

export function normalizeEqBands(bands?: number[]): number[] {
  const out = new Array<number>(EQ_FREQUENCIES.length).fill(0);
  if (!Array.isArray(bands)) return out;
  for (let i = 0; i < EQ_FREQUENCIES.length; i++) {
    out[i] = clampEqGain(bands[i] ?? 0);
  }
  return out;
}
