import type { SkinCategory, SkinPreset, SkinVars, ThemeId, VisualizerMode } from '../../shared/types';

export const BUILTIN_SKINS: SkinPreset[] = [
  {
    id: 'shelf-dark',
    name: '极简唱片架深色',
    subtitle: '深邃磨砂质感，经典暗色唱片陈列美学',
    inspiration: 'YesPlayMusic / SPlayer',
    category: 'dark',
    tags: ['深色', '磨砂', '经典', '耐看'],
    previewColors: ['#0c111a', '#38bdf8', '#10b981'],
    recommendedVisualizer: 'fluid-lyrics',
    vars: {
      colorScheme: 'dark',
      bgApp: '#0c111a',
      bgSidebar: 'rgba(15, 22, 34, 0.78)',
      bgPanel: 'rgba(22, 31, 48, 0.65)',
      bgCard: 'rgba(30, 41, 59, 0.56)',
      bgCardHover: 'rgba(44, 59, 82, 0.74)',
      bgPlayer: 'rgba(15, 23, 38, 0.86)',
      borderSubtle: 'rgba(148, 163, 184, 0.14)',
      textPrimary: '#f8fafc',
      textSecondary: '#94a3b8',
      textMuted: '#64748b',
      accent: '#38bdf8',
      accent2: '#10b981',
      accentSoft: 'rgba(56, 189, 248, 0.16)',
      scrollbarThumb: 'rgba(148, 163, 184, 0.35)',
      backdropMode: 'ambient',
    },
  },
  {
    id: 'cider-light',
    name: '纯净浅色流光',
    subtitle: '通透玻璃白底与玫瑰蓝双色渐变',
    inspiration: 'Apple Music / Cider',
    category: 'light',
    tags: ['浅色', '明亮', '极简', '办公'],
    previewColors: ['#f4f6fb', '#e11d48', '#2563eb'],
    recommendedVisualizer: 'fluid-lyrics',
    vars: {
      colorScheme: 'light',
      bgApp: '#f4f6fb',
      bgSidebar: 'rgba(255, 255, 255, 0.86)',
      bgPanel: 'rgba(255, 255, 255, 0.78)',
      bgCard: 'rgba(255, 255, 255, 0.92)',
      bgCardHover: 'rgba(241, 245, 249, 0.98)',
      bgPlayer: 'rgba(255, 255, 255, 0.94)',
      borderSubtle: 'rgba(15, 23, 42, 0.09)',
      textPrimary: '#0f172a',
      textSecondary: '#475569',
      textMuted: '#64748b',
      accent: '#e11d48',
      accent2: '#2563eb',
      accentSoft: 'rgba(225, 29, 72, 0.12)',
      scrollbarThumb: 'rgba(100, 116, 139, 0.38)',
      backdropMode: 'ambient',
    },
  },
  {
    id: 'oled-geek',
    name: '纯黑 OLED 极客',
    subtitle: '零灰底纯黑像素省电 + 高对比翡翠绿',
    inspiration: 'Feishin / Tidal',
    category: 'dark',
    tags: ['纯黑', 'OLED', '高对比', '极客'],
    previewColors: ['#000000', '#22c55e', '#06b6d4'],
    recommendedVisualizer: 'particle-focus',
    vars: {
      colorScheme: 'dark',
      bgApp: '#000000',
      bgSidebar: '#050507',
      bgPanel: '#0a0a0d',
      bgCard: '#111116',
      bgCardHover: '#191922',
      bgPlayer: 'rgba(8, 8, 11, 0.96)',
      borderSubtle: 'rgba(255, 255, 255, 0.12)',
      textPrimary: '#ffffff',
      textSecondary: '#a1a1aa',
      textMuted: '#71717a',
      accent: '#22c55e',
      accent2: '#06b6d4',
      accentSoft: 'rgba(34, 197, 94, 0.16)',
      scrollbarThumb: 'rgba(161, 161, 170, 0.35)',
      backdropMode: 'solid',
    },
  },
  {
    id: 'dynamic-glass',
    name: '封面动态取色毛玻璃',
    subtitle: '主色与界面氛围光随当前专辑封面平滑流转',
    inspiration: 'Salt Player / AMLL',
    category: 'dynamic',
    tags: ['动态取色', '毛玻璃', '沉浸', '流光'],
    previewColors: ['#141628', '#818cf8', '#f472b6'],
    recommendedVisualizer: 'fluid-lyrics',
    vars: {
      colorScheme: 'dark',
      bgApp: 'rgb(14, 16, 28)',
      bgSidebar: 'rgba(15, 18, 32, 0.64)',
      bgPanel: 'rgba(20, 24, 42, 0.54)',
      bgCard: 'rgba(255, 255, 255, 0.08)',
      bgCardHover: 'rgba(255, 255, 255, 0.15)',
      bgPlayer: 'rgba(14, 17, 30, 0.80)',
      borderSubtle: 'rgba(255, 255, 255, 0.14)',
      textPrimary: '#f8fafc',
      textSecondary: '#cbd5e1',
      textMuted: '#94a3b8',
      accent: 'rgb(var(--cover-rgb-1))',
      accent2: 'rgb(var(--cover-rgb-2))',
      accentSoft: 'rgba(var(--cover-rgb-1), 0.22)',
      scrollbarThumb: 'rgba(226, 232, 240, 0.34)',
      backdropMode: 'ambient',
      dynamicCoverAccent: true,
    },
  },
  {
    id: 'spotify-midnight',
    name: '声浪暗夜绿',
    subtitle: '炭黑分层面板配合标志性高饱和声浪绿',
    inspiration: 'Spotify Desktop',
    category: 'dark',
    tags: ['Spotify', '绿黑', '主流', '夜间'],
    previewColors: ['#121212', '#1db954', '#1ed760'],
    recommendedVisualizer: 'vinyl-ring',
    vars: {
      colorScheme: 'dark',
      bgApp: '#121212',
      bgSidebar: '#090909',
      bgPanel: '#181818',
      bgCard: 'rgba(34, 34, 34, 0.86)',
      bgCardHover: 'rgba(52, 52, 52, 0.92)',
      bgPlayer: '#181818',
      borderSubtle: 'rgba(255, 255, 255, 0.09)',
      textPrimary: '#ffffff',
      textSecondary: '#b3b3b3',
      textMuted: '#737373',
      accent: '#1db954',
      accent2: '#1ed760',
      accentSoft: 'rgba(29, 185, 84, 0.18)',
      scrollbarThumb: 'rgba(179, 179, 179, 0.32)',
      backdropMode: 'solid',
    },
  },
  {
    id: 'netease-vinyl',
    name: '云村黑胶红',
    subtitle: '深红黑胶质地搭配温润金属红按钮',
    inspiration: '网易云音乐黑胶主题',
    category: 'dark',
    tags: ['网易云', '黑胶', '红黑', '经典'],
    previewColors: ['#171114', '#ec4141', '#f43f5e'],
    recommendedVisualizer: 'vinyl-ring',
    vars: {
      colorScheme: 'dark',
      bgApp: '#161114',
      bgSidebar: 'rgba(26, 18, 22, 0.92)',
      bgPanel: 'rgba(34, 24, 29, 0.82)',
      bgCard: 'rgba(46, 33, 39, 0.68)',
      bgCardHover: 'rgba(64, 45, 53, 0.84)',
      bgPlayer: 'rgba(22, 16, 19, 0.94)',
      borderSubtle: 'rgba(244, 63, 94, 0.16)',
      textPrimary: '#fdf2f4',
      textSecondary: '#d6b4bc',
      textMuted: '#9f7d86',
      accent: '#ec4141',
      accent2: '#fb7185',
      accentSoft: 'rgba(236, 65, 65, 0.18)',
      scrollbarThumb: 'rgba(244, 114, 182, 0.3)',
      backdropMode: 'gradient',
      bgGradient:
        'radial-gradient(circle at 18% 12%, rgba(236, 65, 65, 0.18), transparent 46%), radial-gradient(circle at 86% 24%, rgba(190, 24, 93, 0.14), transparent 44%), #161114',
    },
  },
  {
    id: 'qq-fresh-mint',
    name: '轻绿薄荷白',
    subtitle: '青绿薄荷清风配纯净留白卡片，清爽护眼',
    inspiration: 'QQ 音乐轻盈版',
    category: 'light',
    tags: ['QQ音乐', '浅色', '薄荷绿', '清新'],
    previewColors: ['#f3faf7', '#10b981', '#0ea5e9'],
    recommendedVisualizer: 'fluid-lyrics',
    vars: {
      colorScheme: 'light',
      bgApp: '#f3faf7',
      bgSidebar: 'rgba(255, 255, 255, 0.9)',
      bgPanel: 'rgba(240, 253, 248, 0.82)',
      bgCard: 'rgba(255, 255, 255, 0.94)',
      bgCardHover: 'rgba(236, 253, 245, 0.98)',
      bgPlayer: 'rgba(255, 255, 255, 0.95)',
      borderSubtle: 'rgba(16, 185, 129, 0.14)',
      textPrimary: '#064e3b',
      textSecondary: '#376154',
      textMuted: '#6b9085',
      accent: '#10b981',
      accent2: '#0ea5e9',
      accentSoft: 'rgba(16, 185, 129, 0.14)',
      scrollbarThumb: 'rgba(16, 185, 129, 0.34)',
      backdropMode: 'gradient',
      bgGradient:
        'radial-gradient(circle at 16% 12%, rgba(16, 185, 129, 0.14), transparent 44%), radial-gradient(circle at 85% 22%, rgba(14, 165, 233, 0.12), transparent 42%), #f3faf7',
    },
  },
  {
    id: 'lx-bamboo',
    name: '洛雪青竹',
    subtitle: '素雅浅翠竹绿与温润白卡片，轻快无负担',
    inspiration: 'LX Music (洛雪音乐助手)',
    category: 'light',
    tags: ['LX Music', '洛雪', '青绿', '轻量'],
    previewColors: ['#eef6f3', '#2d9d78', '#38a169'],
    recommendedVisualizer: 'vinyl-ring',
    vars: {
      colorScheme: 'light',
      bgApp: '#eef6f3',
      bgSidebar: 'rgba(247, 252, 250, 0.92)',
      bgPanel: 'rgba(255, 255, 255, 0.82)',
      bgCard: 'rgba(255, 255, 255, 0.92)',
      bgCardHover: 'rgba(229, 244, 238, 0.95)',
      bgPlayer: 'rgba(248, 253, 251, 0.95)',
      borderSubtle: 'rgba(45, 157, 120, 0.16)',
      textPrimary: '#1f2d2a',
      textSecondary: '#4a615c',
      textMuted: '#738c86',
      accent: '#2d9d78',
      accent2: '#14b8a6',
      accentSoft: 'rgba(45, 157, 120, 0.15)',
      scrollbarThumb: 'rgba(45, 157, 120, 0.32)',
      backdropMode: 'gradient',
      bgGradient:
        'linear-gradient(150deg, #e7f4ef 0%, #f5faf8 55%, #eaf5f6 100%)',
    },
  },
  {
    id: 'bilibili-sakura',
    name: '樱花粉彩',
    subtitle: '柔雾樱粉与晴空青渐变，轻盈二次元质感',
    inspiration: 'Bilibili 樱花主题',
    category: 'light',
    tags: ['B站', '樱花粉', '浅色', '二次元'],
    previewColors: ['#fff5f8', '#fb7299', '#38bdf8'],
    recommendedVisualizer: 'particle-focus',
    vars: {
      colorScheme: 'light',
      bgApp: '#fff5f8',
      bgSidebar: 'rgba(255, 255, 255, 0.88)',
      bgPanel: 'rgba(255, 240, 246, 0.78)',
      bgCard: 'rgba(255, 255, 255, 0.92)',
      bgCardHover: 'rgba(255, 228, 238, 0.85)',
      bgPlayer: 'rgba(255, 255, 255, 0.94)',
      borderSubtle: 'rgba(251, 114, 153, 0.18)',
      textPrimary: '#3b1d2a',
      textSecondary: '#6d4355',
      textMuted: '#9e7486',
      accent: '#fb7299',
      accent2: '#38bdf8',
      accentSoft: 'rgba(251, 114, 153, 0.16)',
      scrollbarThumb: 'rgba(251, 114, 153, 0.34)',
      backdropMode: 'gradient',
      bgGradient:
        'radial-gradient(circle at 14% 12%, rgba(251, 114, 153, 0.18), transparent 46%), radial-gradient(circle at 86% 18%, rgba(56, 189, 248, 0.14), transparent 44%), #fff5f8',
    },
  },
  {
    id: 'cyber-neon',
    name: '赛博霓虹夜',
    subtitle: '午夜靛紫底色配电光青与洋红霓虹描边',
    inspiration: 'Cyberpunk 霓虹暗夜',
    category: 'dynamic',
    tags: ['赛博', '霓虹', '电音', '酷炫'],
    previewColors: ['#0b091a', '#00f0ff', '#ff2a85'],
    recommendedVisualizer: 'vinyl-ring',
    vars: {
      colorScheme: 'dark',
      bgApp: '#0b091a',
      bgSidebar: 'rgba(15, 11, 34, 0.86)',
      bgPanel: 'rgba(22, 16, 48, 0.72)',
      bgCard: 'rgba(32, 22, 68, 0.62)',
      bgCardHover: 'rgba(48, 32, 96, 0.78)',
      bgPlayer: 'rgba(13, 10, 29, 0.92)',
      borderSubtle: 'rgba(0, 240, 255, 0.2)',
      textPrimary: '#f5f7ff',
      textSecondary: '#b8c0e8',
      textMuted: '#7a83b5',
      accent: '#00e5ff',
      accent2: '#ff2a85',
      accentSoft: 'rgba(0, 229, 255, 0.16)',
      scrollbarThumb: 'rgba(0, 229, 255, 0.36)',
      backdropMode: 'gradient',
      bgGradient:
        'radial-gradient(circle at 16% 18%, rgba(0, 229, 255, 0.18), transparent 42%), radial-gradient(circle at 84% 20%, rgba(255, 42, 133, 0.18), transparent 44%), #0b091a',
    },
  },
  {
    id: 'nord-frost',
    name: '北欧极光蓝',
    subtitle: 'Nord 开源冷灰蓝极简配色，温和护眼不刺眼',
    inspiration: 'Nord Theme / 极简开源',
    category: 'dark',
    tags: ['Nord', '开源', '护眼', '冷色调'],
    previewColors: ['#2e3440', '#88c0d0', '#81a1c1'],
    recommendedVisualizer: 'particle-focus',
    vars: {
      colorScheme: 'dark',
      bgApp: '#242933',
      bgSidebar: 'rgba(46, 52, 64, 0.86)',
      bgPanel: 'rgba(59, 66, 82, 0.65)',
      bgCard: 'rgba(67, 76, 94, 0.58)',
      bgCardHover: 'rgba(76, 86, 106, 0.76)',
      bgPlayer: 'rgba(40, 46, 57, 0.92)',
      borderSubtle: 'rgba(216, 222, 233, 0.14)',
      textPrimary: '#eceff4',
      textSecondary: '#d8dee9',
      textMuted: '#9aa5b8',
      accent: '#88c0d0',
      accent2: '#81a1c1',
      accentSoft: 'rgba(136, 192, 208, 0.18)',
      scrollbarThumb: 'rgba(136, 192, 208, 0.34)',
      backdropMode: 'gradient',
      bgGradient:
        'radial-gradient(circle at 20% 15%, rgba(136, 192, 208, 0.14), transparent 48%), radial-gradient(circle at 80% 85%, rgba(163, 190, 140, 0.1), transparent 46%), #242933',
    },
  },
  {
    id: 'warm-vinyl-paper',
    name: '暖调复古卡带',
    subtitle: '胡桃木深棕底调与焦糖琥珀光，配拟物卡带机绝配',
    inspiration: '复古黑胶唱片店 / 卡带机',
    category: 'retro',
    tags: ['复古', '卡带', '暖色', '爵士'],
    previewColors: ['#1b1613', '#f59e0b', '#fb7185'],
    recommendedVisualizer: 'cassette-tape',
    vars: {
      colorScheme: 'dark',
      bgApp: '#191411',
      bgSidebar: 'rgba(31, 24, 20, 0.9)',
      bgPanel: 'rgba(41, 32, 26, 0.76)',
      bgCard: 'rgba(54, 42, 34, 0.64)',
      bgCardHover: 'rgba(72, 56, 45, 0.8)',
      bgPlayer: 'rgba(27, 21, 17, 0.94)',
      borderSubtle: 'rgba(245, 158, 11, 0.16)',
      textPrimary: '#fef3c7',
      textSecondary: '#d6c1a8',
      textMuted: '#9e8872',
      accent: '#f59e0b',
      accent2: '#f97316',
      accentSoft: 'rgba(245, 158, 11, 0.18)',
      scrollbarThumb: 'rgba(245, 158, 11, 0.34)',
      backdropMode: 'gradient',
      bgGradient:
        'radial-gradient(circle at 18% 18%, rgba(245, 158, 11, 0.16), transparent 46%), radial-gradient(circle at 84% 78%, rgba(244, 63, 94, 0.1), transparent 46%), #191411',
    },
  },
];

export const SKIN_CATEGORIES: Array<{ id: 'all' | SkinCategory | 'custom'; label: string }> = [
  { id: 'all', label: '全部皮肤' },
  { id: 'dark', label: '暗夜深色' },
  { id: 'light', label: '清新浅色' },
  { id: 'dynamic', label: '动态 / 炫彩' },
  { id: 'retro', label: '复古怀旧' },
  { id: 'custom', label: '网络 / 自定义' },
];

export const VISUALIZER_PRESETS: Array<{
  id: VisualizerMode;
  title: string;
  desc: string;
  tags: string[];
  colors: [string, string, string];
}> = [
  {
    id: 'fluid-lyrics',
    title: '流体光晕 + 频谱 + 柔焦歌词',
    desc: '封面取色 60fps 流体背景 + 实时柱状频谱 + AMLL 级逐行景深模糊歌词',
    tags: ['Apple Music 风格', '封面取色', '推荐默认'],
    colors: ['#0f172a', '#38bdf8', '#f472b6'],
  },
  {
    id: 'vinyl-ring',
    title: '经典黑胶 + 环形霓虹声波',
    desc: '可旋转黑胶唱片 + 播放自动抬落唱针 + 96 点环绕音波光环',
    tags: ['网易云黑胶感', '声波光环'],
    colors: ['#070b14', '#a855f7', '#38bdf8'],
  },
  {
    id: 'cassette-tape',
    title: '复古卡带机 + 双路 VU 表',
    desc: '双轴随音乐转动磁带盘 + 实时跳动 L/R 模拟电平表',
    tags: ['拟物怀旧', '磁带双轴'],
    colors: ['#1b1714', '#fcd34d', '#10b981'],
  },
  {
    id: 'particle-focus',
    title: '星空粒子 + 极简专注歌词',
    desc: 'Canvas 节拍律动星尘背景 + 大字号居中专注排版',
    tags: ['纯享歌词', '低干扰'],
    colors: ['#050812', '#7dd3fc', '#818cf8'],
  },
];

export const SKIN_TEMPLATE_JSON = JSON.stringify(
  {
    id: 'my-custom-ocean',
    name: '深海极光（自定义）',
    subtitle: '支持分享或网络导入的 UniTune 皮肤配置',
    inspiration: '自定义创作',
    category: 'dark',
    tags: ['自定义', '深海'],
    previewColors: ['#081420', '#22d3ee', '#34d399'],
    recommendedVisualizer: 'fluid-lyrics',
    vars: {
      colorScheme: 'dark',
      bgApp: '#081420',
      bgSidebar: 'rgba(10, 24, 38, 0.85)',
      bgPanel: 'rgba(14, 34, 52, 0.7)',
      bgCard: 'rgba(20, 46, 70, 0.58)',
      bgCardHover: 'rgba(28, 64, 96, 0.76)',
      bgPlayer: 'rgba(8, 20, 32, 0.9)',
      borderSubtle: 'rgba(34, 211, 238, 0.18)',
      textPrimary: '#ecfeff',
      textSecondary: '#a5f3fc',
      textMuted: '#67b7c7',
      accent: '#22d3ee',
      accent2: '#34d399',
      accentSoft: 'rgba(34, 211, 238, 0.16)',
      scrollbarThumb: 'rgba(34, 211, 238, 0.32)',
      backdropMode: 'ambient',
    },
  },
  null,
  2
);

const UNSAFE_CSS_VALUE = /[;{}<>]|expression\s*\(|javascript:|url\s*\(/i;

function sanitizeCssValue(val: unknown, fallback: string): string {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  if (!trimmed || trimmed.length > 260 || UNSAFE_CSS_VALUE.test(trimmed)) {
    throw new Error(`皮肤配置包含不安全或无效的样式值: ${trimmed.slice(0, 40)}`);
  }
  return trimmed;
}

export function resolveActiveSkin(
  skinId?: string,
  themeFallback?: ThemeId,
  customSkins: SkinPreset[] = []
): SkinPreset {
  const all = [...customSkins, ...BUILTIN_SKINS];
  return (
    all.find((s) => s.id === skinId) ??
    all.find((s) => s.id === themeFallback) ??
    BUILTIN_SKINS[0]
  );
}

export function mapSkinToThemeId(skin: SkinPreset): ThemeId {
  if (skin.vars.colorScheme === 'light') return 'cider-light';
  if (skin.id === 'oled-geek') return 'oled-geek';
  if (skin.vars.dynamicCoverAccent || skin.id === 'dynamic-glass') return 'dynamic-glass';
  return 'shelf-dark';
}

export function parseCustomSkinJson(jsonText: string): SkinPreset {
  let raw: Record<string, unknown>;
  try {
    const parsed = JSON.parse(jsonText);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('皮肤 JSON 顶层必须是对象');
    }
    raw = parsed as Record<string, unknown>;
  } catch (err) {
    throw new Error(err instanceof Error ? err.message : 'JSON 解析失败');
  }

  const rawVars = (raw.vars && typeof raw.vars === 'object' ? raw.vars : {}) as Record<
    string,
    unknown
  >;
  const scheme: 'dark' | 'light' = rawVars.colorScheme === 'light' ? 'light' : 'dark';
  const baseVars: SkinVars =
    scheme === 'light' ? BUILTIN_SKINS[1].vars : BUILTIN_SKINS[0].vars;

  const vars: SkinVars = {
    colorScheme: scheme,
    bgApp: sanitizeCssValue(rawVars.bgApp, baseVars.bgApp),
    bgSidebar: sanitizeCssValue(rawVars.bgSidebar, baseVars.bgSidebar),
    bgPanel: sanitizeCssValue(rawVars.bgPanel, baseVars.bgPanel),
    bgCard: sanitizeCssValue(rawVars.bgCard, baseVars.bgCard),
    bgCardHover: sanitizeCssValue(rawVars.bgCardHover, baseVars.bgCardHover),
    bgPlayer: sanitizeCssValue(rawVars.bgPlayer, baseVars.bgPlayer),
    borderSubtle: sanitizeCssValue(rawVars.borderSubtle, baseVars.borderSubtle),
    textPrimary: sanitizeCssValue(rawVars.textPrimary, baseVars.textPrimary),
    textSecondary: sanitizeCssValue(rawVars.textSecondary, baseVars.textSecondary),
    textMuted: sanitizeCssValue(rawVars.textMuted, baseVars.textMuted),
    accent: sanitizeCssValue(rawVars.accent, baseVars.accent),
    accent2: sanitizeCssValue(rawVars.accent2, baseVars.accent2),
    accentSoft: sanitizeCssValue(rawVars.accentSoft, baseVars.accentSoft),
    scrollbarThumb: sanitizeCssValue(rawVars.scrollbarThumb, baseVars.scrollbarThumb),
    backdropMode:
      rawVars.backdropMode === 'solid' ||
      rawVars.backdropMode === 'gradient' ||
      rawVars.backdropMode === 'ambient'
        ? rawVars.backdropMode
        : 'ambient',
    bgGradient:
      typeof rawVars.bgGradient === 'string' && rawVars.bgGradient.trim()
        ? sanitizeCssValue(rawVars.bgGradient, baseVars.bgApp)
        : undefined,
    dynamicCoverAccent: Boolean(rawVars.dynamicCoverAccent),
  };

  const name =
    typeof raw.name === 'string' && raw.name.trim()
      ? raw.name.trim().slice(0, 32)
      : '网络导入皮肤';

  const idSlug =
    typeof raw.id === 'string' && /^[a-zA-Z0-9_-]{2,40}$/.test(raw.id.trim())
      ? `custom-${raw.id.trim()}`
      : `custom-${Date.now()}`;

  const rawCategory = raw.category;
  const category: SkinCategory =
    rawCategory === 'light' ||
    rawCategory === 'dynamic' ||
    rawCategory === 'retro' ||
    rawCategory === 'dark'
      ? rawCategory
      : scheme === 'light'
        ? 'light'
        : 'dark';

  const rawVis = raw.recommendedVisualizer;
  const recommendedVisualizer: VisualizerMode =
    rawVis === 'vinyl-ring' ||
    rawVis === 'cassette-tape' ||
    rawVis === 'particle-focus' ||
    rawVis === 'fluid-lyrics'
      ? rawVis
      : 'fluid-lyrics';

  const rawPreview = Array.isArray(raw.previewColors) ? raw.previewColors : [];
  const previewColors: [string, string, string] = [
    sanitizeCssValue(rawPreview[0], vars.bgApp),
    sanitizeCssValue(rawPreview[1], vars.accent),
    sanitizeCssValue(rawPreview[2], vars.accent2),
  ];

  const tags = Array.isArray(raw.tags)
    ? raw.tags
        .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
        .map((t) => t.trim().slice(0, 12))
        .slice(0, 4)
    : ['网络导入'];

  return {
    id: idSlug,
    name,
    subtitle:
      typeof raw.subtitle === 'string' && raw.subtitle.trim()
        ? raw.subtitle.trim().slice(0, 60)
        : '来自外部链接或 JSON 导入的自定义皮肤',
    inspiration:
      typeof raw.inspiration === 'string' && raw.inspiration.trim()
        ? raw.inspiration.trim().slice(0, 30)
        : '网络自定义',
    category,
    tags: tags.length > 0 ? tags : ['自定义'],
    previewColors,
    recommendedVisualizer,
    vars,
    isCustom: true,
  };
}
