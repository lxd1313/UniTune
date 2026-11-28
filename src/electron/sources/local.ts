import fs from 'node:fs';
import path from 'node:path';
import { parseFile } from 'music-metadata';
import type {
  AccountInfo,
  LyricLine,
  PlayableStream,
  SourceDescriptor,
  Track,
} from '../../shared/types';
import { parseLyrics } from '../../shared/lyrics';
import { makeTrackUid, type MusicSourceAdapter, type SourceContext } from './base';

const AUDIO_EXTS = new Set(['.mp3', '.flac', '.wav', '.ogg', '.m4a', '.aac', '.opus']);

function walkAudioFiles(dir: string, out: string[] = []): string[] {
  if (!fs.existsSync(dir)) return out;
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    // 跳过无权限目录（如系统保护目录），防止中断全盘扫描
    return out;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkAudioFiles(full, out);
    } else if (entry.isFile() && AUDIO_EXTS.has(path.extname(entry.name).toLowerCase())) {
      out.push(full);
    }
  }
  return out;
}

export class LocalSource implements MusicSourceAdapter {
  readonly descriptor: SourceDescriptor = {
    id: 'local',
    name: '本机音乐库',
    badge: '本地',
    badgeColor: '#f59e0b',
    supportsLogin: false,
    supportsQrLogin: false,
    isFreePublic: true,
    description: '扫描电脑本地 MP3 / FLAC / WAV / M4A 文件，自动读取封面与同名 LRC 歌词',
  };

  private readonly ctx: SourceContext;
  private cachedTracks: Track[] = [];
  private watchers: fs.FSWatcher[] = [];
  private watchDebounceTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(ctx: SourceContext) {
    this.ctx = ctx;
  }

  startWatching(onChanged: () => void): void {
    this.stopWatching();
    const folders = this.ctx.appStore.getConfig().localFolders;
    const trigger = () => {
      if (this.watchDebounceTimer) clearTimeout(this.watchDebounceTimer);
      this.watchDebounceTimer = setTimeout(() => {
        onChanged();
      }, 1200);
    };
    for (const folder of folders) {
      if (!fs.existsSync(folder)) continue;
      try {
        const w = fs.watch(folder, { recursive: true }, trigger);
        this.watchers.push(w);
      } catch {
        try {
          const w = fs.watch(folder, trigger);
          this.watchers.push(w);
        } catch {
          // 忽略不可监听目录
        }
      }
    }
  }

  stopWatching(): void {
    if (this.watchDebounceTimer) {
      clearTimeout(this.watchDebounceTimer);
      this.watchDebounceTimer = null;
    }
    for (const w of this.watchers) {
      try {
        w.close();
      } catch {
        // 忽略关闭异常
      }
    }
    this.watchers = [];
  }

  async scanAll(): Promise<Track[]> {
    const folders = this.ctx.appStore.getConfig().localFolders;
    const files: string[] = [];
    for (const folder of folders) {
      walkAudioFiles(folder, files);
    }

    const tracks: Track[] = [];
    for (const filePath of files.slice(0, 1000)) {
      const baseName = path.basename(filePath, path.extname(filePath));
      let title = baseName;
      let artists = ['本地音乐'];
      let album = path.basename(path.dirname(filePath));
      let durationSec = 0;
      let coverUrl: string | undefined;

      try {
        const meta = await parseFile(filePath, { duration: true });
        if (meta.common.title) title = meta.common.title;
        if (meta.common.artists?.length) artists = meta.common.artists;
        else if (meta.common.artist) artists = [meta.common.artist];
        if (meta.common.album) album = meta.common.album;
        if (meta.format.duration) durationSec = Math.round(meta.format.duration);

        const pic = meta.common.picture?.[0];
        if (pic?.data) {
          if (this.ctx.audioProxy.getPort() > 0) {
            coverUrl = this.ctx.audioProxy.registerCoverBuffer(
              filePath,
              pic.data,
              pic.format
            );
          } else {
            coverUrl = `data:${pic.format};base64,${Buffer.from(pic.data).toString('base64')}`;
          }
        }
      } catch {
        // 读取标签失败时保留文件名回退
      }

      const uid = makeTrackUid('local', filePath);
      if (!coverUrl) {
        coverUrl = this.ctx.appStore.getLocalEnrichment(uid)?.coverUrl;
      }

      tracks.push({
        uid,
        source: 'local',
        sourceTrackId: filePath,
        filePath,
        title,
        artists,
        album,
        durationSec,
        coverUrl,
        playable: true,
      });
    }

    this.cachedTracks = tracks;
    return tracks;
  }

  async search(query: string): Promise<Track[]> {
    if (this.cachedTracks.length === 0) {
      await this.scanAll();
    }
    const lower = query.trim().toLowerCase();
    if (!lower) return this.cachedTracks;
    return this.cachedTracks.filter(
      (t) =>
        t.title.toLowerCase().includes(lower) ||
        t.artists.some((a) => a.toLowerCase().includes(lower)) ||
        t.album.toLowerCase().includes(lower)
    );
  }

  async getPlayableUrl(track: Track): Promise<PlayableStream> {
    const filePath = track.filePath || track.sourceTrackId;
    if (!fs.existsSync(filePath)) {
      return {
        url: '',
        source: 'local',
        qualityLabel: '文件不存在',
        errorReason: '本地文件已被移动或删除',
      };
    }

    const proxied = this.ctx.audioProxy.registerStream({
      type: 'file',
      filePath,
    });
    return {
      url: proxied,
      source: 'local',
      qualityLabel: path.extname(filePath).replace('.', '').toUpperCase() || '本地无损',
    };
  }

  async getLyrics(track: Track): Promise<LyricLine[]> {
    const filePath = track.filePath || track.sourceTrackId;
    const lrcPath = filePath.replace(/\.[^.]+$/, '.lrc');
    if (fs.existsSync(lrcPath)) {
      return parseLyrics(fs.readFileSync(lrcPath, 'utf8'));
    }
    return [];
  }

  async getAccountInfo(): Promise<AccountInfo> {
    return {
      source: 'local',
      loggedIn: true,
      nickname: `已扫 ${this.cachedTracks.length} 首`,
      statusMessage: '本地文件随时离线播放',
    };
  }

  async logout(): Promise<AccountInfo> {
    return await this.getAccountInfo();
  }
}
