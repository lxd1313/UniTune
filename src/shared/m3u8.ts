import type { Track } from './types';

function encodeUtf8Base64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (const b of bytes) {
    binary += String.fromCharCode(b);
  }
  return btoa(binary);
}

function decodeUtf8Base64(b64: string): string {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

/**
 * 导出曲目列表为 M3U8 格式，附加 #EXTUNITUNE 元数据以完整保留跨平台来源与封面
 */
export function exportTracksToM3u8(playlistName: string, tracks: Track[]): string {
  const lines: string[] = ['#EXTM3U', `#PLAYLIST:${playlistName.replace(/\r?\n/g, ' ')}`];
  for (const track of tracks) {
    const duration = Math.max(0, Math.round(track.durationSec || 0));
    const artistText = track.artists.join(' / ') || '未知歌手';
    const titleText = track.title || '未知歌曲';
    lines.push(`#EXTINF:${duration},${artistText} - ${titleText}`);
    const metaPayload = JSON.stringify({
      uid: track.uid,
      source: track.source,
      sourceTrackId: track.sourceTrackId,
      title: track.title,
      artists: track.artists,
      album: track.album,
      durationSec: track.durationSec,
      coverUrl: track.coverUrl,
      bvid: track.bvid,
      cid: track.cid,
      filePath: track.filePath,
      streamUrl: track.streamUrl,
    });
    lines.push(`#EXTUNITUNE:${encodeUtf8Base64(metaPayload)}`);
    const location =
      track.filePath ||
      track.streamUrl ||
      `unitune://${track.source}/${encodeURIComponent(track.sourceTrackId)}`;
    lines.push(location);
  }
  return `${lines.join('\n')}\n`;
}

/**
 * 解析 M3U8 / M3U 文本为曲目列表（兼容带 #EXTUNITUNE 元数据与普通本地/网络路径）
 */
export function parseM3u8ToTracks(content: string): Track[] {
  const rawLines = content.split(/\r?\n/).map((l) => l.trim());
  const tracks: Track[] = [];
  let pendingDuration = 0;
  let pendingArtist = '';
  let pendingTitle = '';
  let pendingMeta: Partial<Track> | null = null;

  for (const line of rawLines) {
    if (!line) continue;
    if (line.startsWith('#EXTINF:')) {
      const rest = line.slice('#EXTINF:'.length);
      const commaIdx = rest.indexOf(',');
      const durPart = commaIdx >= 0 ? rest.slice(0, commaIdx) : rest;
      const dur = Number.parseInt(durPart, 10);
      pendingDuration = Number.isFinite(dur) && dur > 0 ? dur : 0;
      const label = commaIdx >= 0 ? rest.slice(commaIdx + 1).trim() : '';
      const sepIdx = label.indexOf(' - ');
      if (sepIdx > 0) {
        pendingArtist = label.slice(0, sepIdx).trim();
        pendingTitle = label.slice(sepIdx + 3).trim();
      } else {
        pendingArtist = '';
        pendingTitle = label;
      }
      continue;
    }

    if (line.startsWith('#EXTUNITUNE:')) {
      try {
        const jsonStr = decodeUtf8Base64(line.slice('#EXTUNITUNE:'.length).trim());
        pendingMeta = JSON.parse(jsonStr) as Partial<Track>;
      } catch {
        pendingMeta = null;
      }
      continue;
    }

    if (line.startsWith('#')) {
      continue;
    }

    if (pendingMeta?.uid && pendingMeta.source && pendingMeta.sourceTrackId && pendingMeta.title) {
      tracks.push({
        uid: pendingMeta.uid,
        source: pendingMeta.source,
        sourceTrackId: pendingMeta.sourceTrackId,
        title: pendingMeta.title,
        artists: Array.isArray(pendingMeta.artists) ? pendingMeta.artists : ['未知歌手'],
        album: pendingMeta.album ?? '',
        durationSec: pendingMeta.durationSec ?? pendingDuration,
        coverUrl: pendingMeta.coverUrl,
        bvid: pendingMeta.bvid,
        cid: pendingMeta.cid,
        filePath: pendingMeta.filePath,
        streamUrl: pendingMeta.streamUrl,
        playable: true,
      });
    } else if (/^https?:\/\//i.test(line)) {
      const fallbackTitle = pendingTitle || line.split('/').pop() || '网络音频流';
      tracks.push({
        uid: `custom:m3u8_${tracks.length}_${fallbackTitle}`,
        source: 'custom',
        sourceTrackId: line,
        title: fallbackTitle,
        artists: pendingArtist ? [pendingArtist] : ['M3U8 导入'],
        album: 'M3U8 歌单',
        durationSec: pendingDuration,
        streamUrl: line,
        playable: true,
      });
    } else if (!line.startsWith('unitune://')) {
      const normalized = line.replace(/^file:\/\//i, '');
      const baseName = normalized.split(/[\\/]/).pop()?.replace(/\.[^.]+$/, '') || normalized;
      tracks.push({
        uid: `local:${normalized}`,
        source: 'local',
        sourceTrackId: normalized,
        filePath: normalized,
        title: pendingTitle || baseName,
        artists: pendingArtist ? [pendingArtist] : ['本地音乐'],
        album: 'M3U8 导入',
        durationSec: pendingDuration,
        playable: true,
      });
    }

    pendingDuration = 0;
    pendingArtist = '';
    pendingTitle = '';
    pendingMeta = null;
  }

  return tracks;
}
