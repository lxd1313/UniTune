import type { SkinPreset } from '@shared/types';
import { mapSkinToThemeId } from './catalog';

/**
 * 将皮肤预设注入浏览器根节点的 CSS 变量与主题属性
 */
export function applySkinToDocument(skin: SkinPreset): void {
  const root = document.documentElement;
  const v = skin.vars;
  root.setAttribute('data-theme', mapSkinToThemeId(skin));
  root.setAttribute('data-skin', skin.id);
  root.setAttribute('data-backdrop', v.backdropMode ?? 'ambient');
  root.style.colorScheme = v.colorScheme;

  const entries: Array<[string, string]> = [
    ['--bg-app', v.bgApp],
    ['--bg-sidebar', v.bgSidebar],
    ['--bg-panel', v.bgPanel],
    ['--bg-card', v.bgCard],
    ['--bg-card-hover', v.bgCardHover],
    ['--bg-player', v.bgPlayer],
    ['--border-subtle', v.borderSubtle],
    ['--text-primary', v.textPrimary],
    ['--text-secondary', v.textSecondary],
    ['--text-muted', v.textMuted],
    ['--accent', v.accent],
    ['--accent-2', v.accent2],
    ['--accent-soft', v.accentSoft],
    ['--scrollbar-thumb', v.scrollbarThumb],
    ['--bg-gradient', v.bgGradient ?? v.bgApp],
  ];
  for (const [key, val] of entries) {
    root.style.setProperty(key, val);
  }
}
