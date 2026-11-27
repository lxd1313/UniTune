import { useMemo, useState, type FormEvent } from 'react';
import {
  Check,
  Copy,
  Download,
  Globe,
  Layers,
  Palette,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { SkinCategory, SkinPreset, VisualizerMode } from '@shared/types';
import {
  BUILTIN_SKINS,
  SKIN_CATEGORIES,
  SKIN_TEMPLATE_JSON,
  VISUALIZER_PRESETS,
  resolveActiveSkin,
} from '../skins/catalog';
import { useAppStore } from '../store/useAppStore';

function SkinThumbnail({ skin }: { skin: SkinPreset }) {
  const { vars } = skin;
  return (
    <div
      className="h-24 rounded-xl border overflow-hidden flex flex-col p-2 gap-1.5"
      style={{
        background: vars.bgGradient ?? vars.bgApp,
        borderColor: vars.borderSubtle,
      }}
    >
      <div className="flex items-center gap-1.5 flex-1 min-h-0">
        {/* 迷你侧边栏 */}
        <div
          className="w-10 h-full rounded-lg p-1 flex flex-col gap-1 border"
          style={{
            background: vars.bgSidebar,
            borderColor: vars.borderSubtle,
          }}
        >
          <div className="h-1.5 w-6 rounded-full" style={{ background: vars.accent }} />
          <div className="h-1 w-7 rounded-full opacity-45" style={{ background: vars.textSecondary }} />
          <div className="h-1 w-5 rounded-full opacity-35" style={{ background: vars.textSecondary }} />
          <div
            className="mt-auto h-1.5 w-6 rounded-full"
            style={{ background: vars.accent2 }}
          />
        </div>

        {/* 迷你主列表区 */}
        <div
          className="flex-1 h-full rounded-lg p-1.5 flex flex-col gap-1 border"
          style={{
            background: vars.bgPanel,
            borderColor: vars.borderSubtle,
          }}
        >
          <div className="flex items-center justify-between">
            <div className="h-1.5 w-14 rounded-full" style={{ background: vars.textPrimary }} />
            <div
              className="h-2.5 w-6 rounded-full"
              style={{
                background: `linear-gradient(135deg, ${vars.accent}, ${vars.accent2})`,
              }}
            />
          </div>
          <div
            className="h-3 rounded px-1 flex items-center justify-between"
            style={{ background: vars.accentSoft }}
          >
            <div className="h-1 w-12 rounded-full" style={{ background: vars.accent }} />
            <div className="h-1 w-4 rounded-full" style={{ background: vars.accent2 }} />
          </div>
          <div
            className="h-3 rounded px-1 flex items-center"
            style={{ background: vars.bgCard }}
          >
            <div className="h-1 w-10 rounded-full opacity-70" style={{ background: vars.textSecondary }} />
          </div>
        </div>
      </div>

      {/* 迷你底部播放条 */}
      <div
        className="h-3.5 rounded-md px-1.5 flex items-center justify-between border"
        style={{ background: vars.bgPlayer, borderColor: vars.borderSubtle }}
      >
        <div className="h-1.5 w-8 rounded-full opacity-75" style={{ background: vars.textPrimary }} />
        <div
          className="w-2.5 h-2.5 rounded-full"
          style={{
            background: `linear-gradient(135deg, ${vars.accent}, ${vars.accent2})`,
          }}
        />
        <div className="h-1 w-6 rounded-full" style={{ background: vars.accent }} />
      </div>
    </div>
  );
}

export function SkinStoreView() {
  const {
    config,
    currentTrack,
    applySkin,
    resetDefaultAppearance,
    setVisualizer,
    setNowPlayingOpen,
    importSkinFromUrl,
    importSkinFromJson,
    deleteCustomSkin,
    notify,
  } = useAppStore();

  const [keyword, setKeyword] = useState('');
  const [category, setCategory] = useState<'all' | SkinCategory | 'custom'>('all');
  const [remoteUrl, setRemoteUrl] = useState('');
  const [importingUrl, setImportingUrl] = useState(false);
  const [jsonEditorOpen, setJsonEditorOpen] = useState(false);
  const [jsonInput, setJsonInput] = useState('');

  const customSkins = config?.customSkins ?? [];
  const allSkins = useMemo(() => [...customSkins, ...BUILTIN_SKINS], [customSkins]);
  const activeSkin = useMemo(
    () => resolveActiveSkin(config?.skinId, config?.theme, customSkins),
    [config?.skinId, config?.theme, customSkins]
  );

  const filteredSkins = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    return allSkins.filter((s) => {
      if (category === 'custom' && !s.isCustom) return false;
      if (category !== 'all' && category !== 'custom' && s.category !== category) {
        return false;
      }
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.subtitle.toLowerCase().includes(q) ||
        s.inspiration.toLowerCase().includes(q) ||
        s.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [allSkins, category, keyword]);

  const handleImportUrl = async (e: FormEvent) => {
    e.preventDefault();
    const url = remoteUrl.trim();
    if (!url) return;
    setImportingUrl(true);
    try {
      const ok = await importSkinFromUrl(url);
      if (ok) setRemoteUrl('');
    } finally {
      setImportingUrl(false);
    }
  };

  const handleImportJson = async (e: FormEvent) => {
    e.preventDefault();
    if (!jsonInput.trim()) return;
    const ok = await importSkinFromJson(jsonInput);
    if (ok) {
      setJsonInput('');
      setJsonEditorOpen(false);
    }
  };

  const handleCopyTemplate = async () => {
    try {
      await navigator.clipboard.writeText(SKIN_TEMPLATE_JSON);
      notify('已复制皮肤 JSON 配置模板，可修改配色后导入', 'success');
    } catch {
      setJsonEditorOpen(true);
      setJsonInput(SKIN_TEMPLATE_JSON);
    }
  };

  const getVisualizerLabel = (mode: VisualizerMode) =>
    VISUALIZER_PRESETS.find((v) => v.id === mode)?.title.split('+')[0]?.trim() ?? mode;

  return (
    <div className="space-y-8 pb-8">
      {/* 顶部横幅与搜索栏 */}
      <section
        className="p-5 rounded-3xl border space-y-4"
        style={{
          background: 'var(--bg-card)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold flex items-center gap-2">
              <Palette className="w-5 h-5" style={{ color: 'var(--accent)' }} />
              <span>皮肤商城 · 主题与播放页样式中心</span>
            </h1>
            <p className="text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>
              集合 12 套精选开源/主流播放器皮肤与 4 套实时音频动效，支持单换首页皮肤、整套一键换肤及网络导入 JSON 皮肤
            </p>
          </div>

          <div
            className="flex items-center gap-2 px-3 py-1.5 rounded-full border w-full sm:w-72"
            style={{
              background: 'var(--bg-panel)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <Search className="w-4 h-4 shrink-0" style={{ color: 'var(--text-muted)' }} />
            <input
              type="text"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="搜皮肤名 / 灵感（如 Spotify、洛雪、浅色）"
              className="w-full bg-transparent outline-none text-xs"
            />
            {keyword && (
              <button
                type="button"
                onClick={() => setKeyword('')}
                className="p-0.5 rounded hover-surface cursor-pointer"
                aria-label="清空搜索"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* 分类过滤胶囊 + 恢复默认 */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {SKIN_CATEGORIES.map((cat) => {
              const active = category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategory(cat.id)}
                  className="px-3 py-1.5 rounded-full text-xs font-medium border transition cursor-pointer"
                  style={{
                    borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                    background: active ? 'var(--accent-soft)' : 'var(--bg-panel)',
                    color: active ? 'var(--accent)' : 'var(--text-secondary)',
                  }}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => void resetDefaultAppearance()}
            className="px-3 py-1.5 rounded-full text-xs border flex items-center gap-1.5 hover-surface cursor-pointer"
            style={{
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>恢复默认外观</span>
          </button>
        </div>
      </section>

      {/* 1. 首页与全局皮肤网格 */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold flex items-center gap-2">
            <Layers className="w-4 h-4" style={{ color: 'var(--accent)' }} />
            <span>首页与全局皮肤（{filteredSkins.length} 套）</span>
          </h2>
          <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
            当前使用：{activeSkin.name}
          </span>
        </div>

        {filteredSkins.length === 0 ? (
          <div
            className="py-10 text-center text-xs rounded-2xl border border-dashed"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
          >
            没有找到匹配的皮肤，试试清空搜索词或切换分类
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredSkins.map((skin) => {
              const isCurrent = activeSkin.id === skin.id;
              return (
                <div
                  key={skin.id}
                  className="p-4 rounded-2xl border flex flex-col gap-3 transition"
                  style={{
                    background: 'var(--bg-card)',
                    borderColor: isCurrent ? 'var(--accent)' : 'var(--border-subtle)',
                    boxShadow: isCurrent ? '0 0 0 1px var(--accent)' : 'none',
                  }}
                >
                  <SkinThumbnail skin={skin} />

                  <div className="space-y-1 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-sm font-bold truncate">{skin.name}</div>
                      <span
                        className="px-2 py-0.5 rounded-full text-[10px] font-medium shrink-0"
                        style={{
                          background: isCurrent ? 'var(--accent)' : 'var(--bg-panel)',
                          color: isCurrent ? '#ffffff' : 'var(--text-secondary)',
                        }}
                      >
                        {isCurrent ? '使用中' : skin.vars.colorScheme === 'light' ? '浅色' : '深色'}
                      </span>
                    </div>
                    <div className="text-[11px]" style={{ color: 'var(--accent)' }}>
                      灵感：{skin.inspiration}
                    </div>
                    <p className="text-xs line-clamp-2" style={{ color: 'var(--text-secondary)' }}>
                      {skin.subtitle}
                    </p>
                    <div className="flex flex-wrap gap-1 pt-1">
                      {skin.tags.map((tag) => (
                        <span
                          key={tag}
                          className="px-1.5 py-0.5 rounded text-[10px]"
                          style={{
                            background: 'var(--bg-panel)',
                            color: 'var(--text-muted)',
                          }}
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => void applySkin(skin.id)}
                      className="flex-1 py-1.5 px-2.5 rounded-xl text-xs font-medium border flex items-center justify-center gap-1 cursor-pointer hover:opacity-90"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        background: 'var(--bg-panel)',
                      }}
                    >
                      {isCurrent && <Check className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />}
                      <span>应用首页皮肤</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void applySkin(skin.id, skin.recommendedVisualizer)}
                      className="flex-1 py-1.5 px-2.5 rounded-xl text-xs font-semibold text-white cursor-pointer hover:opacity-90"
                      style={{
                        background: 'linear-gradient(135deg, var(--accent), var(--accent-2))',
                      }}
                      title={`同时将播放页切换为：${getVisualizerLabel(skin.recommendedVisualizer)}`}
                    >
                      整套应用
                    </button>

                    {skin.isCustom && (
                      <button
                        type="button"
                        onClick={() => void deleteCustomSkin(skin.id)}
                        className="p-1.5 rounded-xl border text-rose-400 hover:bg-rose-500/15 cursor-pointer"
                        style={{ borderColor: 'var(--border-subtle)' }}
                        title="删除自定义皮肤"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 2. 沉浸动效播放页样式（共用换选） */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold flex items-center gap-2">
            <Sparkles className="w-4 h-4" style={{ color: 'var(--accent)' }} />
            <span>全屏播放页样式（4 套实时音频动效，可与任意首页皮肤自由搭配）</span>
          </h2>
          {currentTrack && (
            <button
              type="button"
              onClick={() => setNowPlayingOpen(true)}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold text-white cursor-pointer"
              style={{ background: 'var(--accent)' }}
            >
              预览当前播放页
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {VISUALIZER_PRESETS.map((v) => {
            const active = config?.visualizer === v.id;
            return (
              <button
                key={v.id}
                type="button"
                onClick={() => {
                  void setVisualizer(v.id);
                  notify(`播放页动效已切换为：${v.title}`, 'success');
                }}
                className="text-left p-4 rounded-2xl border transition cursor-pointer flex items-center gap-4"
                style={{
                  background: active ? 'var(--accent-soft)' : 'var(--bg-card)',
                  borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                }}
              >
                <div
                  className="w-16 h-16 rounded-xl shrink-0 border"
                  style={{
                    background: `linear-gradient(135deg, ${v.colors[0]}, ${v.colors[1]} 65%, ${v.colors[2]})`,
                    borderColor: 'var(--border-subtle)',
                  }}
                />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold truncate">{v.title}</span>
                    {active && (
                      <span
                        className="px-2 py-0.5 rounded-full text-[10px] font-semibold text-white shrink-0"
                        style={{ background: 'var(--accent)' }}
                      >
                        当前动效
                      </span>
                    )}
                  </div>
                  <p className="text-xs line-clamp-2" style={{ color: 'var(--text-secondary)' }}>
                    {v.desc}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {v.tags.map((tag) => (
                      <span
                        key={tag}
                        className="px-1.5 py-0.5 rounded text-[10px]"
                        style={{
                          background: 'var(--bg-panel)',
                          color: 'var(--text-muted)',
                        }}
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 3. 从网络 / JSON 导入更多皮肤 */}
      <section
        className="p-5 rounded-2xl border space-y-3"
        style={{
          background: 'var(--bg-panel)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-bold">
            <Globe className="w-4 h-4" style={{ color: 'var(--accent-2)' }} />
            <span>从网络链接或 JSON 导入更多皮肤样式</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCopyTemplate()}
              className="px-2.5 py-1 rounded-lg text-xs border flex items-center gap-1 cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <Copy className="w-3 h-3" />
              <span>复制皮肤模板 JSON</span>
            </button>
            <button
              type="button"
              onClick={() => setJsonEditorOpen((v) => !v)}
              className="px-2.5 py-1 rounded-lg text-xs border cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              {jsonEditorOpen ? '收起 JSON 粘贴框' : '粘贴 JSON 导入'}
            </button>
          </div>
        </div>

        <form onSubmit={handleImportUrl} className="flex flex-wrap gap-2">
          <input
            type="url"
            value={remoteUrl}
            onChange={(e) => setRemoteUrl(e.target.value)}
            placeholder="输入公开皮肤 JSON 直链，例如 https://example.com/unitune-skin.json"
            className="flex-1 min-w-[240px] px-3 py-2 rounded-xl border bg-transparent text-xs outline-none"
            style={{ borderColor: 'var(--border-subtle)' }}
          />
          <button
            type="submit"
            disabled={importingUrl}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            style={{ background: 'var(--accent)' }}
          >
            <Download className="w-3.5 h-3.5" />
            <span>{importingUrl ? '拉取中...' : '从网络拉取并应用'}</span>
          </button>
        </form>

        {jsonEditorOpen && (
          <form onSubmit={handleImportJson} className="space-y-2 pt-1">
            <textarea
              rows={6}
              value={jsonInput}
              onChange={(e) => setJsonInput(e.target.value)}
              placeholder="在此粘贴皮肤 JSON（可先点击上方「复制皮肤模板 JSON」修改配色）..."
              className="w-full p-3 rounded-xl border bg-transparent text-xs font-mono outline-none"
              style={{ borderColor: 'var(--border-subtle)' }}
            />
            <div className="flex justify-end">
              <button
                type="submit"
                className="px-4 py-1.5 rounded-xl text-xs font-semibold text-white cursor-pointer"
                style={{ background: 'var(--accent-2)' }}
              >
                校验并导入皮肤
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
