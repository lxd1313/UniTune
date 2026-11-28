import { useMemo } from 'react';
import { BarChart3, Clock, Disc3, Flame, Play, Trash2 } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { SOURCE_META } from './SourceBadge';
import { TrackList } from './TrackList';

function formatHoursMinutes(totalSec: number): string {
  const mins = Math.floor(totalSec / 60);
  const hours = Math.floor(mins / 60);
  const remMins = mins % 60;
  if (hours > 0) return `${hours} 小时 ${remMins} 分钟`;
  return `${mins} 分钟`;
}

export function HistoryStatsView() {
  const { playHistory, clearPlayHistory, playTrack } = useAppStore();

  const stats = useMemo(() => {
    let totalPlays = 0;
    let totalListenedSec = 0;
    const artistCounts = new Map<string, number>();
    const sourceCounts = new Map<string, number>();

    for (const item of playHistory) {
      totalPlays += item.playCount;
      totalListenedSec += item.totalListenedSec;
      sourceCounts.set(
        item.track.source,
        (sourceCounts.get(item.track.source) ?? 0) + item.playCount
      );
      for (const a of item.track.artists) {
        if (!a) continue;
        artistCounts.set(a, (artistCounts.get(a) ?? 0) + item.playCount);
      }
    }

    const topTracks = [...playHistory]
      .sort((a, b) => b.playCount - a.playCount || b.playedAt - a.playedAt)
      .slice(0, 10);

    const topArtists = [...artistCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);

    const sourceList = [...sourceCounts.entries()].sort((a, b) => b[1] - a[1]);
    const favSource = sourceList[0]?.[0];

    return {
      totalPlays,
      totalListenedSec,
      uniqueCount: playHistory.length,
      favSourceLabel: favSource ? SOURCE_META[favSource as keyof typeof SOURCE_META]?.label ?? favSource : '暂无',
      topTracks,
      topArtists,
      sourceList,
    };
  }, [playHistory]);

  const recentTracks = useMemo(() => playHistory.map((h) => h.track), [playHistory]);

  return (
    <div className="space-y-8 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold flex items-center gap-2">
            <BarChart3 className="w-5 h-5" style={{ color: 'var(--accent)' }} />
            <span>听歌历史与个人音乐报告</span>
          </h1>
          <p className="text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>
            自动记录你的跨平台听歌轨迹、累计时长与最常听榜单
          </p>
        </div>
        <div className="flex items-center gap-2">
          {recentTracks.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => void playTrack(recentTracks[0], recentTracks)}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
                style={{ background: 'var(--accent)' }}
              >
                <Play className="w-3.5 h-3.5" />
                <span>连播最近播放</span>
              </button>
              <button
                type="button"
                onClick={() => void clearPlayHistory()}
                className="px-3 py-2 rounded-xl text-xs border text-rose-400 flex items-center gap-1.5 hover-surface cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>清空历史</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* 顶部 4 格统计卡 */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: '累计听歌时长', value: formatHoursMinutes(stats.totalListenedSec) },
          { label: '累计播放次数', value: `${stats.totalPlays} 次` },
          { label: '听过不同曲目', value: `${stats.uniqueCount} 首` },
          { label: '最常用音源', value: stats.favSourceLabel },
        ].map((card) => (
          <div
            key={card.label}
            className="p-4 rounded-2xl border"
            style={{ background: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
              {card.label}
            </div>
            <div className="text-lg font-bold mt-1">{card.value}</div>
          </div>
        ))}
      </section>

      {/* 最常听 Top 10 & 歌手/音源分布 */}
      {playHistory.length > 0 && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div
            className="lg:col-span-7 p-4 rounded-2xl border space-y-3"
            style={{ background: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}
          >
            <h2 className="text-sm font-bold flex items-center gap-2">
              <Flame className="w-4 h-4 text-amber-400" />
              <span>最常听单曲 Top 10</span>
            </h2>
            <div className="space-y-1.5">
              {stats.topTracks.map((item, idx) => (
                <button
                  key={item.track.uid}
                  type="button"
                  onClick={() => void playTrack(item.track, recentTracks)}
                  className="w-full px-3 py-2 rounded-xl flex items-center gap-3 hover-surface text-left cursor-pointer"
                >
                  <span
                    className="w-5 text-xs font-mono text-center"
                    style={{ color: idx < 3 ? 'var(--accent)' : 'var(--text-muted)' }}
                  >
                    {idx + 1}
                  </span>
                  <div className="w-8 h-8 rounded-lg overflow-hidden cover-placeholder shrink-0 flex items-center justify-center">
                    {item.track.coverUrl ? (
                      <img src={item.track.coverUrl} alt={item.track.title} className="w-full h-full object-cover" />
                    ) : (
                      <Disc3 className="w-4 h-4" style={{ color: 'var(--text-muted)' }} />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold truncate">{item.track.title}</div>
                    <div className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                      {item.track.artists.join(' / ')}
                    </div>
                  </div>
                  <span className="text-xs font-mono" style={{ color: 'var(--text-secondary)' }}>
                    {item.playCount} 次
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div
            className="lg:col-span-5 p-4 rounded-2xl border space-y-4"
            style={{ background: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}
          >
            <div>
              <h2 className="text-sm font-bold mb-2.5">最爱歌手</h2>
              <div className="space-y-2">
                {stats.topArtists.map(([name, count]) => {
                  const pct = Math.max(12, Math.round((count / (stats.topArtists[0]?.[1] || 1)) * 100));
                  return (
                    <div key={name} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="truncate">{name}</span>
                        <span style={{ color: 'var(--text-muted)' }}>{count} 次</span>
                      </div>
                      <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--bg-panel)' }}>
                        <div className="h-full rounded-full" style={{ width: `${pct}%`, background: 'var(--accent)' }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
              <h2 className="text-sm font-bold mb-2.5">音源使用分布</h2>
              <div className="space-y-2">
                {stats.sourceList.map(([src, count]) => {
                  const meta = SOURCE_META[src as keyof typeof SOURCE_META];
                  const pct = Math.max(10, Math.round((count / Math.max(1, stats.totalPlays)) * 100));
                  return (
                    <div key={src} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span>{meta?.label ?? src}</span>
                        <span style={{ color: 'var(--text-muted)' }}>{pct}%</span>
                      </div>
                      <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--bg-panel)' }}>
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${pct}%`, background: meta?.color ?? 'var(--accent)' }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 最近播放全量列表 */}
      <section className="space-y-3">
        <h2 className="text-base font-bold flex items-center gap-2">
          <Clock className="w-4 h-4" style={{ color: 'var(--accent)' }} />
          <span>最近播放记录</span>
        </h2>
        <TrackList tracks={recentTracks} />
      </section>
    </div>
  );
}
