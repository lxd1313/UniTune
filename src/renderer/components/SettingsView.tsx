import { useState, type FormEvent, type KeyboardEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpCircle,
  Cloud,
  Copy,
  Database,
  Download,
  ExternalLink,
  Keyboard,
  LogOut,
  Palette,
  Plus,
  RefreshCw,
  Sliders,
  Smartphone,
  Sparkles,
  Trash2,
  Type,
  Upload,
} from 'lucide-react';
import { DEFAULT_EQ_CONFIG } from '@shared/eqPresets';
import type {
  CloudSyncConfig,
  CustomSourceConfig,
  DesktopLyricConfig,
  ShortcutConfig,
  SourceId,
  ThemeId,
  VisualizerMode,
} from '@shared/types';
import { getMobileServerConnection, isDesktopElectron } from '../api/mobileBridge';
import { useAppStore } from '../store/useAppStore';

const THEME_CARDS: Array<{
  id: ThemeId;
  title: string;
  desc: string;
  preview: string;
}> = [
  {
    id: 'shelf-dark',
    title: '极简唱片架深色',
    desc: 'YesPlayMusic + SPlayer 深邃磨砂质感，久看不累',
    preview: 'linear-gradient(135deg, #0f172a, #1e293b)',
  },
  {
    id: 'cider-light',
    title: '纯净浅色流光',
    desc: 'Apple Music / Cider 明亮通透玻璃白',
    preview: 'linear-gradient(135deg, #f8fafc, #e2e8f0)',
  },
  {
    id: 'oled-geek',
    title: '纯黑 OLED 极客',
    desc: 'Feishin 风格纯黑高对比 + 翡翠绿强调色',
    preview: 'linear-gradient(135deg, #000000, #111827)',
  },
  {
    id: 'dynamic-glass',
    title: '封面动态取色毛玻璃',
    desc: 'Salt Player 风格，全局背景随当前歌曲封面平滑变色',
    preview: 'linear-gradient(135deg, #312e81, #be185d)',
  },
];

const VISUALIZERS: Array<{ id: VisualizerMode; title: string; desc: string }> = [
  {
    id: 'fluid-lyrics',
    title: '流体光晕 + 频谱 + 模糊歌词',
    desc: '封面取色 60fps 流体背景 + 跳动频谱 + AMLL 柔焦歌词',
  },
  {
    id: 'vinyl-ring',
    title: '经典黑胶 + 环形霓虹声波',
    desc: '旋转黑胶与自动抬落唱针 + 环绕声波光环',
  },
  {
    id: 'cassette-tape',
    title: '复古卡带机 + 双路 VU 表',
    desc: '磁带双轮随播放转动 + 实时跳动电平表',
  },
  {
    id: 'particle-focus',
    title: '星空粒子 + 极简专注歌词',
    desc: 'Canvas 节拍律动星尘粒子 + 超大居中歌词',
  },
];

function formatBytesMb(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function keyEventToAccelerator(e: KeyboardEvent<HTMLInputElement>): string | null {
  e.preventDefault();
  const key = e.key;
  if (['Control', 'Shift', 'Alt', 'Meta'].includes(key)) return null;
  const parts: string[] = [];
  if (e.ctrlKey || e.metaKey) parts.push('CommandOrControl');
  if (e.altKey) parts.push('Alt');
  if (e.shiftKey) parts.push('Shift');
  if (parts.length === 0) return null;

  const keyName =
    key === ' '
      ? 'Space'
      : key === 'ArrowRight'
        ? 'Right'
        : key === 'ArrowLeft'
          ? 'Left'
          : key === 'ArrowUp'
            ? 'Up'
            : key === 'ArrowDown'
              ? 'Down'
              : key.length === 1
                ? key.toUpperCase()
                : key;
  parts.push(keyName);
  return parts.join('+');
}

export function SettingsView() {
  const {
    config,
    sources,
    setTheme,
    setVisualizer,
    setActiveTab,
    updateConfig,
    updateShortcuts,
    setEqModalOpen,
    reloadAfterBackupImport,
    audioCacheStats,
    clearAudioCache,
    cloudSyncSecretFlags,
    refreshCloudSyncFlags,
    mobileServerStatus,
    startMobileServer,
    stopMobileServer,
    rotateMobileServerToken,
    setMobileConnectOpen,
    appVersion,
    updateInfo,
    checkingUpdate,
    downloadingUpdate,
    updateProgress,
    setUpdateModalOpen,
    checkForUpdates,
    openReleasePage,
    notify,
  } = useAppStore();

  const [customName, setCustomName] = useState('');
  const [customSearchUrl, setCustomSearchUrl] = useState('');
  const [syncSecretInput, setSyncSecretInput] = useState('');
  const [syncBusy, setSyncBusy] = useState(false);
  const [mobilePortInput, setMobilePortInput] = useState(
    String(config?.mobileServer?.port ?? 37921)
  );
  const desktopMode = isDesktopElectron();
  const mobileConn = getMobileServerConnection();

  if (!config) return null;

  const desktopLyric: DesktopLyricConfig = config.desktopLyric ?? {
    fontSize: 28,
    colorStart: '#6ee7b7',
    colorEnd: '#a78bfa',
    opacity: 0.92,
    showTranslation: true,
  };
  const shortcuts: ShortcutConfig = config.shortcuts ?? {
    playPause: 'CommandOrControl+Alt+Space',
    next: 'CommandOrControl+Alt+Right',
    prev: 'CommandOrControl+Alt+Left',
    bossKey: 'CommandOrControl+Alt+H',
    toggleDesktopLyric: 'CommandOrControl+Alt+L',
  };
  const cacheCfg = config.cache ?? { enabled: true, maxSizeMb: 512 };
  const cloudCfg: CloudSyncConfig = config.cloudSync ?? {
    provider: 'none',
    autoSyncOnStartup: false,
    webdavUrl: '',
    webdavUsername: '',
    webdavPath: '/UniTune/unitune-sync.json',
    gistId: '',
  };
  const audioCfg = config.audio ?? DEFAULT_EQ_CONFIG;

  const toggleSource = (id: SourceId) => {
    void updateConfig({
      sourceSettings: {
        ...config.sourceSettings,
        enabledSources: {
          ...config.sourceSettings.enabledSources,
          [id]: !config.sourceSettings.enabledSources[id],
        },
      },
    });
  };

  const movePriority = (index: number, delta: -1 | 1) => {
    const list = [...config.sourceSettings.sourcePriority];
    const target = index + delta;
    if (target < 0 || target >= list.length) return;
    [list[index], list[target]] = [list[target], list[index]];
    void updateConfig({
      sourceSettings: {
        ...config.sourceSettings,
        sourcePriority: list,
      },
    });
  };

  const addCustomSource = (e: FormEvent) => {
    e.preventDefault();
    if (!customName.trim() || !customSearchUrl.trim()) return;
    const nextItem: CustomSourceConfig = {
      id: `ext_${Date.now()}`,
      name: customName.trim(),
      enabled: true,
      searchUrlTemplate: customSearchUrl.trim(),
    };
    void updateConfig({ customSources: [...config.customSources, nextItem] });
    setCustomName('');
    setCustomSearchUrl('');
    notify('已添加自定义公开音源', 'success');
  };

  const handleShortcutChange = async (field: keyof ShortcutConfig, acc: string) => {
    const next = { ...shortcuts, [field]: acc };
    const status = await updateShortcuts(next);
    if (status[field]) {
      notify(`快捷键已生效：${acc}`, 'success');
    } else {
      notify(`快捷键 ${acc} 可能被系统占用，请更换组合键`, 'warning');
    }
  };

  const handleSaveSyncSecret = async () => {
    if (cloudCfg.provider === 'none' || !syncSecretInput.trim()) return;
    await window.unitune.saveCloudSyncSecret(cloudCfg.provider, syncSecretInput.trim());
    setSyncSecretInput('');
    await refreshCloudSyncFlags();
    notify('云同步凭据已通过系统级加密安全保存', 'success');
  };

  const handleTestSync = async () => {
    setSyncBusy(true);
    try {
      const res = await window.unitune.testCloudSync();
      notify(res.message, res.ok ? 'success' : 'error');
    } finally {
      setSyncBusy(false);
    }
  };

  const handlePushSync = async () => {
    setSyncBusy(true);
    try {
      const res = await window.unitune.pushCloudSync();
      if (res.ok) {
        const fresh = await window.unitune.getConfig();
        await updateConfig({ cloudSync: fresh.cloudSync });
      }
      notify(res.message, res.ok ? 'success' : 'error');
    } finally {
      setSyncBusy(false);
    }
  };

  const handlePullSync = async () => {
    setSyncBusy(true);
    try {
      const res = await window.unitune.pullCloudSync();
      if (res.ok) {
        await reloadAfterBackupImport();
      }
      notify(res.message, res.ok ? 'success' : 'error');
    } finally {
      setSyncBusy(false);
    }
  };

  const handleExport = async () => {
    const json = await window.unitune.exportBackup();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `unitune-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify('已导出歌单、历史与设置备份 JSON', 'success');
  };

  const handleImport = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    const ok = await window.unitune.importBackup(text);
    if (ok) {
      await reloadAfterBackupImport();
      notify('备份导入成功，配置与混合歌单已立即生效', 'success');
    } else {
      notify('备份文件格式无效', 'error');
    }
  };

  return (
    <div className="space-y-8 pb-10">
      {/* 1. 主界面主题 */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold flex items-center gap-2">
            <Palette className="w-5 h-5" style={{ color: 'var(--accent)' }} />
            <span>主界面外观主题（快速切换）</span>
          </h2>
          <button
            type="button"
            onClick={() => setActiveTab('skins')}
            className="px-3 py-1.5 rounded-xl text-xs font-semibold text-white cursor-pointer"
            style={{ background: 'linear-gradient(135deg, var(--accent), var(--accent-2))' }}
          >
            打开皮肤商城（12+ 皮肤与网络导入）
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {THEME_CARDS.map((t) => {
            const active = config.theme === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => void setTheme(t.id)}
                className="text-left p-3.5 rounded-2xl border transition cursor-pointer"
                style={{
                  background: 'var(--bg-card)',
                  borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                  boxShadow: active ? '0 0 0 1px var(--accent)' : 'none',
                }}
              >
                <div
                  className="h-14 rounded-xl mb-3 border"
                  style={{ background: t.preview, borderColor: 'var(--border-subtle)' }}
                />
                <div className="text-sm font-semibold">{t.title}</div>
                <div className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
                  {t.desc}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 2. 4 套全屏播放动效 */}
      <section className="space-y-3">
        <h2 className="text-lg font-bold flex items-center gap-2">
          <Sparkles className="w-5 h-5" style={{ color: 'var(--accent)' }} />
          <span>全屏播放动效样式</span>
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {VISUALIZERS.map((v) => {
            const active = config.visualizer === v.id;
            return (
              <button
                key={v.id}
                type="button"
                onClick={() => void setVisualizer(v.id)}
                className="text-left p-4 rounded-2xl border transition cursor-pointer"
                style={{
                  background: active ? 'var(--accent-soft)' : 'var(--bg-card)',
                  borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                }}
              >
                <div className="text-sm font-semibold">{v.title}</div>
                <div className="text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>
                  {v.desc}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 3. 音效均衡器与音频输出 */}
      <section className="space-y-3">
        <h2 className="text-lg font-bold flex items-center gap-2">
          <Sliders className="w-5 h-5" style={{ color: 'var(--accent)' }} />
          <span>音效均衡器（EQ）与听感增强</span>
        </h2>
        <div
          className="p-4 rounded-2xl border flex flex-wrap items-center justify-between gap-4"
          style={{ background: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="text-xs space-y-1">
            <div className="font-semibold text-sm">
              10 段均衡器：{audioCfg.enabled ? `已启用（${audioCfg.preset}）` : '未启用'}
            </div>
            <div style={{ color: 'var(--text-secondary)' }}>
              响度均衡：{audioCfg.loudnessNormalization ? '开启' : '关闭'} · 切歌淡入淡出：{audioCfg.crossfadeSec} 秒
            </div>
          </div>
          <button
            type="button"
            onClick={() => setEqModalOpen(true)}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer"
            style={{ background: 'var(--accent)' }}
          >
            打开 10 段 EQ 控制台
          </button>
        </div>
      </section>

      {/* 4. 音源开关与优先级排序 */}
      <section className="space-y-3">
        <h2 className="text-lg font-bold">音源启用、音质与跨平台优先级排序</h2>
        <div
          className="p-4 rounded-2xl border space-y-4"
          style={{
            background: 'var(--bg-card)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <label className="flex items-center gap-2.5 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={config.sourceSettings.autoFallback}
                onChange={(e) =>
                  void updateConfig({
                    sourceSettings: {
                      ...config.sourceSettings,
                      autoFallback: e.target.checked,
                    },
                  })
                }
                style={{ accentColor: 'var(--accent)' }}
              />
              <span>原平台无版权/不可播时，自动去其他平台匹配可播替补曲目</span>
            </label>

            <div className="flex items-center gap-2 text-xs">
              <span style={{ color: 'var(--text-secondary)' }}>偏好音质：</span>
              <select
                value={config.sourceSettings.preferredQuality}
                onChange={(e) =>
                  void updateConfig({
                    sourceSettings: {
                      ...config.sourceSettings,
                      preferredQuality: e.target.value as 'standard' | 'high' | 'lossless',
                    },
                  })
                }
                className="px-3 py-1.5 rounded-xl border outline-none"
                style={{
                  background: 'var(--bg-app)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              >
                <option value="standard">标准 (128k)</option>
                <option value="high">高品 (320k)</option>
                <option value="lossless">无损 (FLAC 随账号权益)</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5 pt-2">
            <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
              按顺序优先匹配（靠前的音源在搜歌聚合与替补时优先级更高）：
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {config.sourceSettings.sourcePriority.map((id, idx) => {
                const desc = sources.find((s) => s.id === id);
                if (!desc) return null;
                return (
                  <div
                    key={id}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs"
                    style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-panel)' }}
                  >
                    <label className="flex items-center gap-2 cursor-pointer min-w-0 flex-1">
                      <input
                        type="checkbox"
                        checked={config.sourceSettings.enabledSources[id]}
                        onChange={() => toggleSource(id)}
                        style={{ accentColor: 'var(--accent)' }}
                      />
                      <span className="font-mono text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        #{idx + 1}
                      </span>
                      <span className="truncate">{desc.name}</span>
                    </label>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => movePriority(idx, -1)}
                        disabled={idx === 0}
                        className="p-1 rounded hover-surface cursor-pointer disabled:opacity-30"
                        title="上移优先级"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => movePriority(idx, 1)}
                        disabled={idx === config.sourceSettings.sourcePriority.length - 1}
                        className="p-1 rounded hover-surface cursor-pointer disabled:opacity-30"
                        title="下移优先级"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* 5. 桌面歌词样式定制 */}
      <section className="space-y-3">
        <h2 className="text-lg font-bold flex items-center gap-2">
          <Type className="w-5 h-5" style={{ color: 'var(--accent)' }} />
          <span>桌面歌词外观与位置</span>
        </h2>
        <div
          className="p-4 rounded-2xl border space-y-3 text-xs"
          style={{ background: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex flex-wrap items-center gap-5">
            <label className="flex items-center gap-2">
              <span>字号：{desktopLyric.fontSize}px</span>
              <input
                type="range"
                min={18}
                max={48}
                value={desktopLyric.fontSize}
                onChange={(e) =>
                  void updateConfig({
                    desktopLyric: { ...desktopLyric, fontSize: Number(e.target.value) },
                  })
                }
                style={{ accentColor: 'var(--accent)' }}
              />
            </label>
            <label className="flex items-center gap-2">
              <span>透明度：{Math.round(desktopLyric.opacity * 100)}%</span>
              <input
                type="range"
                min={0.4}
                max={1}
                step={0.05}
                value={desktopLyric.opacity}
                onChange={(e) =>
                  void updateConfig({
                    desktopLyric: { ...desktopLyric, opacity: Number(e.target.value) },
                  })
                }
                style={{ accentColor: 'var(--accent)' }}
              />
            </label>
            <label className="flex items-center gap-2">
              <span>渐变起色：</span>
              <input
                type="color"
                value={desktopLyric.colorStart}
                onChange={(e) =>
                  void updateConfig({
                    desktopLyric: { ...desktopLyric, colorStart: e.target.value },
                  })
                }
              />
            </label>
            <label className="flex items-center gap-2">
              <span>渐变终色：</span>
              <input
                type="color"
                value={desktopLyric.colorEnd}
                onChange={(e) =>
                  void updateConfig({
                    desktopLyric: { ...desktopLyric, colorEnd: e.target.value },
                  })
                }
              />
            </label>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={desktopLyric.showTranslation}
                onChange={(e) =>
                  void updateConfig({
                    desktopLyric: { ...desktopLyric, showTranslation: e.target.checked },
                  })
                }
                style={{ accentColor: 'var(--accent)' }}
              />
              <span>桌面歌词显示双语翻译</span>
            </label>
            <button
              type="button"
              onClick={() =>
                void window.unitune.resetDesktopLyricBounds().then(() =>
                  notify('已重置桌面歌词窗口位置到屏幕底部居中', 'success')
                )
              }
              className="px-3 py-1.5 rounded-xl border hover-surface cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              重置桌面歌词位置
            </button>
          </div>
        </div>
      </section>

      {/* 6. 快捷键、开机自启与关闭行为 */}
      <section className="space-y-3">
        <h2 className="text-lg font-bold flex items-center gap-2">
          <Keyboard className="w-5 h-5" style={{ color: 'var(--accent)' }} />
          <span>全局快捷键、开机自启与窗口行为</span>
        </h2>
        <div
          className="p-4 rounded-2xl border space-y-4 text-xs"
          style={{ background: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(config.autoLaunch)}
                onChange={(e) => void updateConfig({ autoLaunch: e.target.checked })}
                style={{ accentColor: 'var(--accent)' }}
              />
              <span>开机自动启动 合声 UniTune</span>
            </label>

            <div className="flex items-center gap-2">
              <span style={{ color: 'var(--text-secondary)' }}>点击右上角关闭按钮时：</span>
              <select
                value={config.closeAction ?? 'tray'}
                onChange={(e) =>
                  void updateConfig({ closeAction: e.target.value as 'tray' | 'quit' })
                }
                className="px-3 py-1.5 rounded-xl border outline-none"
                style={{
                  background: 'var(--bg-app)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              >
                <option value="tray">最小化到系统托盘（后台继续播放）</option>
                <option value="quit">直接完全退出程序</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {(
              [
                { key: 'playPause', label: '播放 / 暂停' },
                { key: 'prev', label: '上一首' },
                { key: 'next', label: '下一首' },
                { key: 'toggleDesktopLyric', label: '显示 / 隐藏桌面歌词' },
                { key: 'bossKey', label: '老板键（一键隐藏并暂停）' },
              ] as Array<{ key: keyof ShortcutConfig; label: string }>
            ).map((item) => (
              <div key={item.key} className="space-y-1">
                <div style={{ color: 'var(--text-secondary)' }}>{item.label}</div>
                <input
                  type="text"
                  readOnly
                  value={shortcuts[item.key]}
                  onKeyDown={(e) => {
                    const acc = keyEventToAccelerator(e);
                    if (acc) void handleShortcutChange(item.key, acc);
                  }}
                  placeholder="点击后按下组合键..."
                  className="w-full px-3 py-1.5 rounded-xl border bg-transparent font-mono outline-none focus:border-sky-400"
                  style={{ borderColor: 'var(--border-subtle)' }}
                  title="点击输入框并按下 Ctrl/Alt/Shift + 键位"
                />
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 7. 边听边存本地缓存 */}
      <section className="space-y-3">
        <h2 className="text-lg font-bold flex items-center gap-2">
          <Database className="w-5 h-5" style={{ color: 'var(--accent)' }} />
          <span>边听边存音频缓存</span>
        </h2>
        <div
          className="p-4 rounded-2xl border flex flex-wrap items-center justify-between gap-4 text-xs"
          style={{ background: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="space-y-1.5">
            <label className="flex items-center gap-2 cursor-pointer text-sm font-medium">
              <input
                type="checkbox"
                checked={cacheCfg.enabled}
                onChange={(e) =>
                  void updateConfig({ cache: { ...cacheCfg, enabled: e.target.checked } })
                }
                style={{ accentColor: 'var(--accent)' }}
              />
              <span>开启边听边存（已听完整歌曲断网也可秒开播放）</span>
            </label>
            <div style={{ color: 'var(--text-secondary)' }}>
              当前缓存：{audioCacheStats?.fileCount ?? 0} 首 ·{' '}
              {formatBytesMb(audioCacheStats?.totalBytes ?? 0)} / 上限 {cacheCfg.maxSizeMb} MB
            </div>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={cacheCfg.maxSizeMb}
              onChange={(e) =>
                void updateConfig({
                  cache: { ...cacheCfg, maxSizeMb: Number(e.target.value) },
                })
              }
              className="px-3 py-1.5 rounded-xl border outline-none"
              style={{
                background: 'var(--bg-app)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              <option value={256}>上限 256 MB</option>
              <option value={512}>上限 512 MB</option>
              <option value={1024}>上限 1 GB</option>
              <option value={2048}>上限 2 GB</option>
            </select>
            <button
              type="button"
              onClick={() => void clearAudioCache()}
              className="px-3 py-1.5 rounded-xl border text-rose-400 hover:bg-rose-500/15 cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              清空缓存
            </button>
          </div>
        </div>
      </section>

      {/* 8. 多设备云同步（WebDAV / GitHub Gist） */}
      <section className="space-y-3">
        <h2 className="text-lg font-bold flex items-center gap-2">
          <Cloud className="w-5 h-5" style={{ color: 'var(--accent)' }} />
          <span>多设备云同步（WebDAV / GitHub Gist）</span>
        </h2>
        <div
          className="p-4 rounded-2xl border space-y-3 text-xs"
          style={{ background: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span>同步后端：</span>
              <select
                value={cloudCfg.provider}
                onChange={(e) =>
                  void updateConfig({
                    cloudSync: {
                      ...cloudCfg,
                      provider: e.target.value as 'none' | 'webdav' | 'gist',
                    },
                  })
                }
                className="px-3 py-1.5 rounded-xl border outline-none"
                style={{
                  background: 'var(--bg-app)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              >
                <option value="none">关闭云同步</option>
                <option value="webdav">WebDAV（坚果云 / Nextcloud / NAS）</option>
                <option value="gist">GitHub 私密 Gist</option>
              </select>
            </div>

            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={cloudCfg.autoSyncOnStartup}
                onChange={(e) =>
                  void updateConfig({
                    cloudSync: { ...cloudCfg, autoSyncOnStartup: e.target.checked },
                  })
                }
                style={{ accentColor: 'var(--accent)' }}
              />
              <span>启动时自动从云端拉取恢复</span>
            </label>
          </div>

          {cloudCfg.provider === 'webdav' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="url"
                value={cloudCfg.webdavUrl}
                onChange={(e) =>
                  void updateConfig({
                    cloudSync: { ...cloudCfg, webdavUrl: e.target.value },
                  })
                }
                placeholder="WebDAV 地址，如 https://dav.jianguoyun.com/dav/"
                className="px-3 py-2 rounded-xl border bg-transparent outline-none"
                style={{ borderColor: 'var(--border-subtle)' }}
              />
              <input
                type="text"
                value={cloudCfg.webdavUsername}
                onChange={(e) =>
                  void updateConfig({
                    cloudSync: { ...cloudCfg, webdavUsername: e.target.value },
                  })
                }
                placeholder="WebDAV 账号"
                className="px-3 py-2 rounded-xl border bg-transparent outline-none"
                style={{ borderColor: 'var(--border-subtle)' }}
              />
              <input
                type="text"
                value={cloudCfg.webdavPath}
                onChange={(e) =>
                  void updateConfig({
                    cloudSync: { ...cloudCfg, webdavPath: e.target.value },
                  })
                }
                placeholder="/UniTune/unitune-sync.json"
                className="px-3 py-2 rounded-xl border bg-transparent outline-none"
                style={{ borderColor: 'var(--border-subtle)' }}
              />
            </div>
          )}

          {cloudCfg.provider === 'gist' && (
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={cloudCfg.gistId}
                onChange={(e) =>
                  void updateConfig({
                    cloudSync: { ...cloudCfg, gistId: e.target.value },
                  })
                }
                placeholder="Gist ID（留空首次推送将自动创建私密 Gist）"
                className="flex-1 min-w-[240px] px-3 py-2 rounded-xl border bg-transparent outline-none"
                style={{ borderColor: 'var(--border-subtle)' }}
              />
            </div>
          )}

          {cloudCfg.provider !== 'none' && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <input
                type="password"
                value={syncSecretInput}
                onChange={(e) => setSyncSecretInput(e.target.value)}
                placeholder={
                  cloudCfg.provider === 'webdav'
                    ? cloudSyncSecretFlags.webdav
                      ? '已加密保存密码（如需修改请重新输入）'
                      : '输入 WebDAV 应用密码'
                    : cloudSyncSecretFlags.gist
                      ? '已加密保存 GitHub Token（如需修改请重新输入）'
                      : '输入 GitHub Token (需 gist 权限)'
                }
                className="flex-1 min-w-[220px] px-3 py-2 rounded-xl border bg-transparent outline-none"
                style={{ borderColor: 'var(--border-subtle)' }}
              />
              <button
                type="button"
                onClick={() => void handleSaveSyncSecret()}
                className="px-3 py-2 rounded-xl border hover-surface cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                加密保存凭据
              </button>
              <button
                type="button"
                disabled={syncBusy}
                onClick={() => void handleTestSync()}
                className="px-3 py-2 rounded-xl border hover-surface cursor-pointer disabled:opacity-50"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                测试连接
              </button>
              <button
                type="button"
                disabled={syncBusy}
                onClick={() => void handlePushSync()}
                className="px-3 py-2 rounded-xl font-semibold text-white cursor-pointer disabled:opacity-50"
                style={{ background: 'var(--accent)' }}
              >
                立即上传同步
              </button>
              <button
                type="button"
                disabled={syncBusy}
                onClick={() => void handlePullSync()}
                className="px-3 py-2 rounded-xl border hover-surface cursor-pointer disabled:opacity-50"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                从云端拉取
              </button>
            </div>
          )}
        </div>
      </section>

      {/* 8.5 手机版连接（iOS / Android 扫码直连） */}
      <section className="space-y-3">
        <h2 className="text-lg font-bold flex items-center gap-2">
          <Smartphone className="w-5 h-5" style={{ color: 'var(--accent)' }} />
          <span>{desktopMode ? '手机版连接（iOS / Android 扫码直连 & PWA）' : '服务端连接配置'}</span>
        </h2>

        {desktopMode ? (
          <div
            className="p-4 rounded-2xl border space-y-4 text-xs"
            style={{ background: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="text-sm font-semibold">
                  {mobileServerStatus?.running
                    ? `手机服务端运行中（端口 ${mobileServerStatus.port}）`
                    : '手机端伴侣服务未开启'}
                </div>
                <div style={{ color: 'var(--text-secondary)' }}>
                  开启后可用 iPhone / 安卓手机浏览器扫码直连，并支持「添加到主屏幕」作为 PWA 全屏运行或搭配原生 APK 连接
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="number"
                  min={1024}
                  max={65535}
                  value={mobilePortInput}
                  onChange={(e) => setMobilePortInput(e.target.value)}
                  className="w-24 px-2.5 py-1.5 rounded-xl border bg-transparent font-mono outline-none"
                  style={{ borderColor: 'var(--border-subtle)' }}
                  title="服务监听端口"
                />
                {mobileServerStatus?.running ? (
                  <>
                    <button
                      type="button"
                      onClick={() => void rotateMobileServerToken()}
                      className="px-3 py-1.5 rounded-xl border hover-surface cursor-pointer"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      重置口令
                    </button>
                    <button
                      type="button"
                      onClick={() => void stopMobileServer()}
                      className="px-3.5 py-1.5 rounded-xl border text-rose-400 hover:bg-rose-500/15 cursor-pointer"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      停止服务
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      const port = Number.parseInt(mobilePortInput, 10) || 37921;
                      void startMobileServer({ port, allowLan: true });
                    }}
                    className="px-4 py-1.5 rounded-xl font-semibold text-white cursor-pointer"
                    style={{ background: 'var(--accent)' }}
                  >
                    开启手机端服务
                  </button>
                )}
              </div>
            </div>

            {mobileServerStatus?.running && (
              <div className="flex flex-col sm:flex-row items-start gap-4 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                {mobileServerStatus.qrDataUrl && (
                  <img
                    src={mobileServerStatus.qrDataUrl}
                    alt="手机扫码直连二维码"
                    className="w-36 h-36 rounded-2xl bg-white p-2 shrink-0"
                  />
                )}
                <div className="flex-1 min-w-0 space-y-2">
                  <div>
                    访问口令：<code className="px-2 py-0.5 rounded bg-black/25 font-mono">{mobileServerStatus.token}</code>
                  </div>
                  <div className="space-y-1.5">
                    {mobileServerStatus.urls.map((u) => (
                      <div key={u} className="flex items-center gap-2">
                        <code className="flex-1 truncate px-2.5 py-1.5 rounded-xl border font-mono" style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-panel)' }}>
                          {u}
                        </code>
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard.writeText(u);
                            notify('已复制手机配对链接', 'success');
                          }}
                          className="px-2.5 py-1.5 rounded-xl border hover-surface flex items-center gap-1 cursor-pointer shrink-0"
                          style={{ borderColor: 'var(--border-subtle)' }}
                        >
                          <Copy className="w-3.5 h-3.5" />
                          <span>复制</span>
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div
            className="p-4 rounded-2xl border flex flex-wrap items-center justify-between gap-3 text-xs"
            style={{ background: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}
          >
            <div>
              <div className="text-sm font-semibold">
                当前服务端：{mobileConn.serverUrl || '未连接'}
              </div>
              <div className="mt-0.5" style={{ color: 'var(--text-muted)' }}>
                可切换连接到局域网电脑端或独立 Node 服务端
              </div>
            </div>
            <button
              type="button"
              onClick={() => setMobileConnectOpen(true)}
              className="px-4 py-2 rounded-xl font-semibold text-white cursor-pointer"
              style={{ background: 'var(--accent)' }}
            >
              切换 / 配置服务端
            </button>
          </div>
        )}
      </section>

      {/* 9. 自定义公开音源配置槽 */}
      <section className="space-y-3">
        <h2 className="text-lg font-bold">自定义公开音源扩展（JSON 接口模板）</h2>
        <form
          onSubmit={addCustomSource}
          className="p-4 rounded-2xl border space-y-3"
          style={{
            background: 'var(--bg-card)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              placeholder="音源名称（如：公益开源源）"
              className="px-3 py-2 rounded-xl border bg-transparent text-xs outline-none w-48"
              style={{ borderColor: 'var(--border-subtle)' }}
            />
            <input
              type="url"
              value={customSearchUrl}
              onChange={(e) => setCustomSearchUrl(e.target.value)}
              placeholder="搜索接口模板，例如 https://example.com/api/search?q={query}"
              className="flex-1 min-w-[240px] px-3 py-2 rounded-xl border bg-transparent text-xs outline-none"
              style={{ borderColor: 'var(--border-subtle)' }}
            />
            <button
              type="submit"
              className="px-3.5 py-2 rounded-xl text-xs font-semibold text-white flex items-center gap-1 cursor-pointer"
              style={{ background: 'var(--accent)' }}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>添加扩展源</span>
            </button>
          </div>
          {config.customSources.map((cs) => (
            <div
              key={cs.id}
              className="flex items-center justify-between px-3 py-2 rounded-xl border text-xs"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <span className="truncate">
                {cs.name} — {cs.searchUrlTemplate}
              </span>
              <button
                type="button"
                onClick={() =>
                  void updateConfig({
                    customSources: config.customSources.filter((x) => x.id !== cs.id),
                  })
                }
                className="text-rose-400 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </form>
      </section>

      {/* 10. 版本更新与自动检查 */}
      <section
        className="p-4 rounded-2xl border space-y-3"
        style={{
          background: 'var(--bg-card)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold flex items-center gap-2">
              <ArrowUpCircle className="w-4 h-4" style={{ color: 'var(--accent)' }} />
              <span>版本信息与自动更新推送</span>
            </h2>
            <p className="text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>
              当前版本：v{appVersion}
              {updateInfo?.status === 'update-available'
                ? ` · 发现新版本 v${updateInfo.latestVersion}`
                : updateInfo?.status === 'up-to-date'
                  ? ' · 已是最新版'
                  : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void checkForUpdates(true)}
              disabled={checkingUpdate}
              className="px-3.5 py-2 rounded-xl text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              style={{ background: 'var(--accent)' }}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${checkingUpdate ? 'animate-spin' : ''}`} />
              <span>{checkingUpdate ? '检查中...' : '立即检查更新'}</span>
            </button>
            <button
              type="button"
              onClick={() => void openReleasePage('https://github.com/lxd1313/UniTune')}
              className="px-3 py-2 rounded-xl text-xs border flex items-center gap-1.5 hover-surface cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>GitHub 仓库</span>
            </button>
          </div>
        </div>

        <label className="flex items-center gap-2.5 text-xs cursor-pointer">
          <input
            type="checkbox"
            checked={config.autoCheckUpdate !== false}
            onChange={(e) =>
              void updateConfig({ autoCheckUpdate: e.target.checked })
            }
            style={{ accentColor: 'var(--accent)' }}
          />
          <span>启动应用时自动检查 GitHub 新版本并推送系统更新提醒</span>
        </label>

        {downloadingUpdate && updateProgress && (
          <div
            onClick={() => setUpdateModalOpen(true)}
            className="p-3 rounded-xl border space-y-1.5 cursor-pointer hover-surface"
            style={{ background: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}
            title="点击打开更新弹窗查看详情"
          >
            <div className="flex items-center justify-between text-[11px]">
              <span className="truncate">
                正在下载更新包：{updateProgress.assetName || updateInfo?.assetName || '最新版'}
              </span>
              <span className="font-mono font-semibold shrink-0" style={{ color: 'var(--accent)' }}>
                {updateProgress.totalBytes > 0 ? `${updateProgress.percent}%` : '下载中...'}
              </span>
            </div>
            <div className="h-2 rounded-full overflow-hidden" style={{ background: 'var(--bg-card)' }}>
              <div
                className="h-full rounded-full transition-all duration-150"
                style={{
                  width:
                    updateProgress.totalBytes > 0
                      ? `${Math.max(2, updateProgress.percent)}%`
                      : '100%',
                  background: 'linear-gradient(90deg, var(--accent), var(--accent-2))',
                }}
              />
            </div>
          </div>
        )}
      </section>

      {/* 11. 备份导出、导入与完全退出 */}
      <section className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => void handleExport()}
            className="px-4 py-2 rounded-xl text-xs border flex items-center gap-1.5 cursor-pointer"
            style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-card)' }}
          >
            <Download className="w-3.5 h-3.5" />
            <span>导出歌单与配置备份</span>
          </button>

          <label
            className="px-4 py-2 rounded-xl text-xs border flex items-center gap-1.5 cursor-pointer"
            style={{ borderColor: 'var(--border-subtle)', background: 'var(--bg-card)' }}
          >
            <Upload className="w-3.5 h-3.5" />
            <span>导入备份 JSON</span>
            <input
              type="file"
              accept="application/json"
              className="hidden"
              onChange={(e) => void handleImport(e.target.files?.[0])}
            />
          </label>
        </div>

        <button
          type="button"
          onClick={() => void window.unitune.sendTrayCommand({ type: 'quit' })}
          className="px-4 py-2 rounded-xl text-xs font-semibold border border-rose-500/30 bg-rose-500/10 text-rose-400 hover:bg-rose-500/20 flex items-center gap-1.5 cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>完全退出 合声 UniTune</span>
        </button>
      </section>
    </div>
  );
}
