import { useEffect, useState } from 'react';
import {
  ArrowUpCircle,
  Clock,
  Disc3,
  Heart,
  History,
  Lock,
  LogOut,
  Palette,
  Pause,
  PictureInPicture2,
  Play,
  Repeat,
  Repeat1,
  Settings,
  Shuffle,
  SkipBack,
  SkipForward,
  Sliders,
  Sparkles,
  Unlock,
  UserCheck,
  Volume2,
} from 'lucide-react';
import type { PlaybackSnapshot } from '@shared/types';

const INITIAL_SNAPSHOT: PlaybackSnapshot = {
  title: '合声 UniTune',
  artist: '等待播放音乐',
  isPlaying: false,
  isFavorite: false,
  playMode: 'sequence',
  volume: 0.78,
  lyricText: '合声 UniTune',
  desktopLyricVisible: false,
  theme: 'shelf-dark',
};

export function TrayMenuApp() {
  const [snap, setSnap] = useState<PlaybackSnapshot>(INITIAL_SNAPSHOT);

  useEffect(() => {
    void window.unitune.getPlaybackState().then(setSnap);
    return window.unitune.onPlaybackState(setSnap);
  }, []);

  const send = (cmd: Parameters<typeof window.unitune.sendTrayCommand>[0]) => {
    void window.unitune.sendTrayCommand(cmd);
  };

  return (
    <div className="w-full h-full p-2">
      <div className="w-full h-full rounded-2xl bg-white/98 text-slate-800 border border-slate-200/90 shadow-[0_14px_36px_rgba(15,23,42,0.28)] flex flex-col overflow-hidden select-none">
        {/* 顶部播放控制区 */}
        <div className="shrink-0 px-3.5 pt-3 pb-2.5 space-y-2 border-b border-slate-200/80">
          <div className="flex items-center justify-center gap-4">
            <button
              type="button"
              onClick={() => send({ type: 'prev' })}
              className="w-8 h-8 rounded-full border-2 border-slate-400/80 text-slate-600 hover:border-emerald-500 hover:text-emerald-600 flex items-center justify-center transition cursor-pointer"
              title="上一首"
            >
              <SkipBack className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => send({ type: 'play-pause' })}
              className="w-10 h-10 rounded-full border-2 border-slate-500 text-slate-700 hover:border-emerald-500 hover:text-emerald-600 flex items-center justify-center transition cursor-pointer"
              title={snap.isPlaying ? '暂停' : '播放'}
            >
              {snap.isPlaying ? (
                <Pause className="w-4 h-4" />
              ) : (
                <Play className="w-4 h-4 ml-0.5" />
              )}
            </button>

            <button
              type="button"
              onClick={() => send({ type: 'next' })}
              className="w-8 h-8 rounded-full border-2 border-slate-400/80 text-slate-600 hover:border-emerald-500 hover:text-emerald-600 flex items-center justify-center transition cursor-pointer"
              title="下一首"
            >
              <SkipForward className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => send({ type: 'toggle-favorite' })}
              className="p-1 rounded-lg hover:bg-rose-50 transition cursor-pointer shrink-0"
              title={snap.isFavorite ? '从跨平台红心歌单移除' : '加入跨平台红心收藏'}
            >
              <Heart
                className="w-4 h-4"
                fill={snap.isFavorite ? '#fb7185' : 'none'}
                color={snap.isFavorite ? '#fb7185' : '#64748b'}
              />
            </button>

            <button
              type="button"
              onClick={() => send({ type: 'show-main' })}
              className="text-xs font-medium text-slate-800 hover:text-emerald-600 truncate flex-1 text-center cursor-pointer"
              title={`${snap.title} - ${snap.artist}`}
            >
              {snap.title || '合声 UniTune'}
            </button>

            <button
              type="button"
              onClick={() => send({ type: 'cycle-mode' })}
              className="p-1 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition cursor-pointer shrink-0"
              title="切换播放模式"
            >
              {snap.playMode === 'loop-one' ? (
                <Repeat1 className="w-4 h-4 text-emerald-600" />
              ) : snap.playMode === 'shuffle' ? (
                <Shuffle className="w-4 h-4 text-emerald-600" />
              ) : (
                <Repeat className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>

        {/* 中间功能菜单区（可滚动兜底） */}
        <div className="flex-1 min-h-0 overflow-y-auto scroller px-3.5 py-2 space-y-1">
          <div className="flex items-center gap-2.5 py-1">
            <Volume2 className="w-4 h-4 text-slate-500 shrink-0" />
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={snap.volume}
              onChange={(e) => {
                const volume = Number(e.target.value);
                setSnap((prev) => ({ ...prev, volume }));
                send({ type: 'set-volume', volume });
              }}
              className="w-full h-1 rounded-full cursor-pointer accent-emerald-500"
            />
          </div>

          <button
            type="button"
            onClick={() => send({ type: 'toggle-desktop-lyric' })}
            className="w-full flex items-center gap-2.5 px-1.5 py-1.5 rounded-lg text-[13px] hover:bg-slate-100 transition cursor-pointer"
          >
            <span
              className={`w-4 h-4 text-[12px] font-bold flex items-center justify-center ${
                snap.desktopLyricVisible ? 'text-emerald-600' : 'text-slate-600'
              }`}
            >
              词
            </span>
            <span
              className={
                snap.desktopLyricVisible
                  ? 'font-semibold text-emerald-600'
                  : 'text-slate-700'
              }
            >
              {snap.desktopLyricVisible ? '隐藏桌面歌词' : '显示桌面歌词'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => send({ type: 'toggle-desktop-lyric-lock' })}
            className="w-full flex items-center gap-2.5 px-1.5 py-1.5 rounded-lg text-[13px] text-slate-700 hover:bg-slate-100 transition cursor-pointer"
          >
            {snap.desktopLyricLocked ? (
              <Lock className="w-4 h-4 text-amber-500" />
            ) : (
              <Unlock className="w-4 h-4 text-slate-500" />
            )}
            <span>
              {snap.desktopLyricLocked ? '解锁桌面歌词（已穿透）' : '锁定桌面歌词（防误触）'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => send({ type: 'open-now-playing' })}
            className="w-full flex items-center gap-2.5 px-1.5 py-1.5 rounded-lg text-[13px] text-slate-700 hover:bg-slate-100 transition cursor-pointer"
          >
            <Sparkles className="w-4 h-4 text-slate-500" />
            <span>沉浸动效播放页</span>
          </button>

          <button
            type="button"
            onClick={() => send({ type: 'toggle-mini' })}
            className="w-full flex items-center gap-2.5 px-1.5 py-1.5 rounded-lg text-[13px] text-slate-700 hover:bg-slate-100 transition cursor-pointer"
          >
            <PictureInPicture2 className="w-4 h-4 text-slate-500" />
            <span>迷你悬浮窗</span>
          </button>

          <div className="border-t border-slate-200/80 my-1" />

          <button
            type="button"
            onClick={() => send({ type: 'open-history' })}
            className="w-full flex items-center gap-2.5 px-1.5 py-1.5 rounded-lg text-[13px] text-slate-700 hover:bg-slate-100 transition cursor-pointer"
          >
            <History className="w-4 h-4 text-slate-500" />
            <span>听歌历史与统计</span>
          </button>

          <button
            type="button"
            onClick={() => send({ type: 'open-eq' })}
            className="w-full flex items-center gap-2.5 px-1.5 py-1.5 rounded-lg text-[13px] text-slate-700 hover:bg-slate-100 transition cursor-pointer"
          >
            <Sliders className="w-4 h-4 text-slate-500" />
            <span>音效均衡器 (EQ)</span>
          </button>

          <button
            type="button"
            onClick={() => send({ type: 'open-sleep-timer' })}
            className="w-full flex items-center gap-2.5 px-1.5 py-1.5 rounded-lg text-[13px] text-slate-700 hover:bg-slate-100 transition cursor-pointer"
          >
            <Clock className="w-4 h-4 text-slate-500" />
            <span>睡眠定时</span>
          </button>

          <button
            type="button"
            onClick={() => send({ type: 'open-skins' })}
            className="w-full flex items-center gap-2.5 px-1.5 py-1.5 rounded-lg text-[13px] text-slate-700 hover:bg-slate-100 transition cursor-pointer"
          >
            <Palette className="w-4 h-4 text-slate-500" />
            <span>皮肤商城</span>
          </button>

          <button
            type="button"
            onClick={() => send({ type: 'open-settings' })}
            className="w-full flex items-center gap-2.5 px-1.5 py-1.5 rounded-lg text-[13px] text-slate-700 hover:bg-slate-100 transition cursor-pointer"
          >
            <Settings className="w-4 h-4 text-slate-500" />
            <span>设置与音源</span>
          </button>

          <button
            type="button"
            onClick={() => send({ type: 'check-update' })}
            className="w-full flex items-center justify-between gap-2 px-1.5 py-1.5 rounded-lg text-[13px] text-slate-700 hover:bg-slate-100 transition cursor-pointer"
          >
            <span className="flex items-center gap-2.5">
              <ArrowUpCircle className="w-4 h-4 text-slate-500" />
              <span>检查更新</span>
            </span>
            {snap.hasUpdate && snap.latestVersion && (
              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500 text-white">
                v{snap.latestVersion}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => send({ type: 'open-accounts' })}
            className="w-full flex items-center gap-2.5 px-1.5 py-1.5 rounded-lg text-[13px] text-slate-700 hover:bg-slate-100 transition cursor-pointer"
          >
            <UserCheck className="w-4 h-4 text-slate-500" />
            <span>切换账号 / 同步歌单</span>
          </button>

          <button
            type="button"
            onClick={() => send({ type: 'show-main' })}
            className="w-full flex items-center gap-2.5 px-1.5 py-1.5 rounded-lg text-[13px] text-slate-700 hover:bg-slate-100 transition cursor-pointer"
          >
            <Disc3 className="w-4 h-4 text-slate-500" />
            <span>打开主窗口</span>
          </button>
        </div>

        {/* 底部固定退出区：永不裁切 */}
        <div className="shrink-0 px-3.5 py-2 border-t border-slate-200/90 bg-slate-50/90">
          <button
            type="button"
            onClick={() => send({ type: 'quit' })}
            className="w-full flex items-center gap-2.5 px-2 py-1.5 rounded-lg text-[13px] font-semibold text-rose-600 hover:bg-rose-100/70 transition cursor-pointer"
          >
            <LogOut className="w-4 h-4 text-rose-500" />
            <span>退出 合声 UniTune</span>
          </button>
        </div>
      </div>
    </div>
  );
}
