import type { SourceId } from '@shared/types';

const SOURCE_PALETTE: Record<SourceId, [string, string, string]> = {
  netease: ['225, 29, 72', '129, 140, 248', '244, 114, 182'],
  qq: ['16, 185, 129', '56, 189, 248', '52, 211, 153'],
  bilibili: ['251, 114, 153', '56, 189, 248', '168, 85, 247'],
  kugou: ['0, 145, 255', '99, 102, 241', '34, 211, 238'],
  kuwo: ['249, 115, 22', '244, 63, 94', '250, 204, 21'],
  audius: ['204, 15, 224', '99, 102, 241', '56, 189, 248'],
  radio: ['6, 182, 212', '59, 130, 246', '16, 185, 129'],
  local: ['245, 158, 11', '239, 68, 68', '168, 85, 247'],
  nas: ['20, 184, 166', '56, 189, 248', '16, 185, 129'],
  custom: ['139, 92, 246', '56, 189, 248', '236, 72, 153'],
};

function applyRootPalette(palette: [string, string, string]): void {
  const root = document.documentElement;
  root.style.setProperty('--cover-rgb-1', palette[0]);
  root.style.setProperty('--cover-rgb-2', palette[1]);
  root.style.setProperty('--cover-rgb-3', palette[2]);
}

/**
 * 提取专辑封面主色并注入 CSS 动态主题变量；图片跨域受限时自动按平台配色兜底
 */
export function updateDynamicCoverPalette(coverUrl: string | undefined, source: SourceId): void {
  const fallback = SOURCE_PALETTE[source] ?? SOURCE_PALETTE.netease;
  applyRootPalette(fallback);

  if (!coverUrl) return;

  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 16;
      canvas.height = 16;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, 16, 16);
      const data = ctx.getImageData(0, 0, 16, 16).data;

      const buckets: Array<[number, number, number]> = [];
      for (let i = 0; i < data.length; i += 16) {
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        const brightness = r * 0.299 + g * 0.587 + b * 0.114;
        if (brightness > 28 && brightness < 235) {
          buckets.push([r, g, b]);
        }
      }

      if (buckets.length >= 3) {
        const pick = (idx: number) => {
          const [r, g, b] = buckets[idx % buckets.length];
          return `${r}, ${g}, ${b}`;
        };
        applyRootPalette([
          pick(0),
          pick(Math.floor(buckets.length / 2)),
          pick(buckets.length - 1),
        ]);
      }
    } catch {
      // Canvas 受跨域限制时保持平台默认渐变色
    }
  };
  img.src = coverUrl;
}
