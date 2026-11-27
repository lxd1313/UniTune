import { useState, type FormEvent } from 'react';
import {
  ArrowUpCircle,
  Download,
  ExternalLink,
  LogOut,
  Palette,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type { CustomSourceConfig, ThemeId, VisualizerMode } from '@shared/types';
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

export function SettingsView() {
  const {
    config,
    sources,
    setTheme,
    setVisualizer,
    setActiveTab,
    updateConfig,
    reloadAfterBackupImport,
    appVersion,
    updateInfo,
    checkingUpdate,
    checkForUpdates,
    openReleasePage,
    notify,
  } = useAppStore();
  const [customName, setCustomName] = useState('');
  const [customSearchUrl, setCustomSearchUrl] = useState('');

  if (!config) return null;

  const toggleSource = (id: keyof typeof config.sourceSettings.enabledSources) => {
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

  const handleExport = async () => {
    const json = await window.unitune.exportBackup();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `unitune-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify('已导出歌单与设置备份 JSON', 'success');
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
    <div className="space-y-8 pb-8">
      {/* 1. 4 套主界面主题 */}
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

      {/* 3. 音源开关与跨源策略 */}
      <section className="space-y-3">
        <h2 className="text-lg font-bold">音源启用与跨平台策略</h2>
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

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-2">
            {sources.map((s) => (
              <label
                key={s.id}
                className="flex items-center gap-2 px-3 py-2 rounded-xl border text-xs cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <input
                  type="checkbox"
                  checked={config.sourceSettings.enabledSources[s.id]}
                  onChange={() => toggleSource(s.id)}
                  style={{ accentColor: 'var(--accent)' }}
                />
                <span>{s.name}</span>
              </label>
            ))}
          </div>
        </div>
      </section>

      {/* 4. 自定义公开音源配置槽 */}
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

      {/* 5. 版本更新与自动检查 */}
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
      </section>

      {/* 6. 备份导出、导入与完全退出 */}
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
