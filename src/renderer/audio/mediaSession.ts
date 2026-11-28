import type { Track } from '@shared/types';

export interface MediaSessionHandlers {
  onPlay: () => void;
  onPause: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (sec: number) => void;
}

export function updateMediaSessionMetadata(track: Track | null): void {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
  if (!track) {
    navigator.mediaSession.metadata = null;
    return;
  }
  const artwork: MediaImage[] = track.coverUrl
    ? [{ src: track.coverUrl, sizes: '512x512', type: 'image/jpeg' }]
    : [];
  try {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: track.title,
      artist: track.artists.join(' / ') || '合声 UniTune',
      album: track.album || '合声 UniTune',
      artwork,
    });
  } catch {
    // 忽略部分环境下的 MediaMetadata 构造异常
  }
}

export function updateMediaSessionPlaybackState(isPlaying: boolean): void {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
  try {
    navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
  } catch {
    // ignore
  }
}

export function updateMediaSessionPosition(
  currentTime: number,
  duration: number,
  playbackRate: number
): void {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
  if (typeof navigator.mediaSession.setPositionState !== 'function') return;
  if (!Number.isFinite(duration) || duration <= 0) return;
  try {
    navigator.mediaSession.setPositionState({
      duration,
      playbackRate: playbackRate || 1,
      position: Math.max(0, Math.min(currentTime, duration)),
    });
  } catch {
    // ignore
  }
}

export function bindMediaSessionHandlers(handlers: MediaSessionHandlers): void {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
  const safeSet = (
    action: MediaSessionAction,
    fn: MediaSessionActionHandler
  ) => {
    try {
      navigator.mediaSession.setActionHandler(action, fn);
    } catch {
      // ignore unsupported actions
    }
  };

  safeSet('play', () => handlers.onPlay());
  safeSet('pause', () => handlers.onPause());
  safeSet('previoustrack', () => handlers.onPrev());
  safeSet('nexttrack', () => handlers.onNext());
  safeSet('seekto', (details) => {
    if (typeof details.seekTime === 'number') {
      handlers.onSeek(details.seekTime);
    }
  });
}
