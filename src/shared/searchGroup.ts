import { normalizeTitle } from './matcher';
import type { SourceId, Track } from './types';

export interface TrackGroup {
  key: string;
  primary: Track;
  alternatives: Track[];
}

/**
 * 按归一化歌名 + 主歌手折叠跨平台重复曲目，并按 sourcePriority 选出首选源
 */
export function groupSearchResults(
  tracks: Track[],
  sourcePriority: SourceId[]
): TrackGroup[] {
  const rankMap = new Map<SourceId, number>();
  sourcePriority.forEach((id, idx) => rankMap.set(id, idx));

  const groups = new Map<string, Track[]>();
  const order: string[] = [];

  for (const track of tracks) {
    const titleKey = normalizeTitle(track.title);
    const artistKey = normalizeTitle(track.artists[0] ?? '');
    const key = titleKey ? `${titleKey}::${artistKey}` : track.uid;

    let bucket = groups.get(key);
    if (!bucket) {
      bucket = [];
      groups.set(key, bucket);
      order.push(key);
    }
    bucket.push(track);
  }

  return order.map((key) => {
    const items = groups.get(key)!;
    const sorted = [...items].sort((a, b) => {
      const pa = a.playable === false ? 1 : 0;
      const pb = b.playable === false ? 1 : 0;
      if (pa !== pb) return pa - pb;
      const ra = rankMap.get(a.source) ?? 99;
      const rb = rankMap.get(b.source) ?? 99;
      return ra - rb;
    });
    return {
      key,
      primary: sorted[0],
      alternatives: sorted.slice(1),
    };
  });
}
