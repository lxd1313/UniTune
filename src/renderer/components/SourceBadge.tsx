import type { SourceId } from '@shared/types';
export { formatTime } from '@shared/format';

export const SOURCE_META: Record<
  SourceId,
  { label: string; color: string; bg: string }
> = {
  netease: { label: '网易云', color: '#fb7185', bg: 'rgba(225, 29, 72, 0.16)' },
  qq: { label: 'QQ音乐', color: '#34d399', bg: 'rgba(16, 185, 129, 0.16)' },
  bilibili: { label: 'B站', color: '#f472b6', bg: 'rgba(251, 114, 153, 0.16)' },
  kugou: { label: '酷狗', color: '#38bdf8', bg: 'rgba(0, 145, 255, 0.16)' },
  kuwo: { label: '酷我', color: '#fb923c', bg: 'rgba(249, 115, 22, 0.16)' },
  audius: { label: 'Audius', color: '#e879f9', bg: 'rgba(204, 15, 224, 0.16)' },
  radio: { label: '电台', color: '#22d3ee', bg: 'rgba(6, 182, 212, 0.16)' },
  local: { label: '本地', color: '#fbbf24', bg: 'rgba(245, 158, 11, 0.16)' },
  nas: { label: 'NAS', color: '#2dd4bf', bg: 'rgba(20, 184, 166, 0.16)' },
  custom: { label: '扩展', color: '#a78bfa', bg: 'rgba(139, 92, 246, 0.16)' },
};

export function SourceBadge({ source }: { source: SourceId | 'local-mix' }) {
  if (source === 'local-mix') {
    return (
      <span
        className="source-badge inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium"
        style={{ color: '#38bdf8', background: 'rgba(56, 189, 248, 0.16)' }}
      >
        跨平台
      </span>
    );
  }
  const meta = SOURCE_META[source] ?? SOURCE_META.custom;
  return (
    <span
      className="source-badge inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium shrink-0"
      style={{ color: meta.color, background: meta.bg }}
    >
      {meta.label}
    </span>
  );
}
