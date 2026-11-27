import { describe, expect, it } from 'vitest';
import { normalizeTitle, pickBestReplacement, scoreTrackMatch } from '../src/shared/matcher';
import type { Track } from '../src/shared/types';

const baseTrack: Track = {
  uid: 'netease:1',
  source: 'netease',
  sourceTrackId: '1',
  title: '晴天',
  artists: ['周杰伦'],
  album: '叶惠美',
  durationSec: 269,
  playable: false,
};

describe('cross-source track matcher', () => {
  it('归一化会去掉 Live/伴奏/括弧及全半角标点差异', () => {
    expect(normalizeTitle('晴天（Live 版）')).toBe('晴天');
    expect(normalizeTitle('Seven (feat. Latto)')).toBe('seven');
  });

  it('精准匹配高分胜出，并避开伴奏版和错误歌手', () => {
    const instrumental: Track = {
      ...baseTrack,
      uid: 'qq:10',
      source: 'qq',
      sourceTrackId: '10',
      title: '晴天 (伴奏)',
      playable: true,
    };
    const wrongArtist: Track = {
      ...baseTrack,
      uid: 'bilibili:11',
      source: 'bilibili',
      sourceTrackId: '11',
      title: '晴天',
      artists: ['路人翻唱'],
      playable: true,
    };
    const exact: Track = {
      ...baseTrack,
      uid: 'qq:12',
      source: 'qq',
      sourceTrackId: '12',
      title: '晴天',
      artists: ['周杰伦'],
      durationSec: 270,
      playable: true,
    };

    expect(scoreTrackMatch(baseTrack, exact)).toBeGreaterThan(
      scoreTrackMatch(baseTrack, instrumental)
    );
    expect(scoreTrackMatch(baseTrack, exact)).toBeGreaterThan(
      scoreTrackMatch(baseTrack, wrongArtist)
    );
    expect(pickBestReplacement(baseTrack, [instrumental, wrongArtist, exact])?.uid).toBe('qq:12');
  });

  it('无足够匹配度时不乱配替补', () => {
    const unrelated: Track = {
      uid: 'audius:9',
      source: 'audius',
      sourceTrackId: '9',
      title: 'Midnight Drift',
      artists: ['Synth Wave'],
      album: 'Neon',
      durationSec: 190,
      playable: true,
    };
    expect(pickBestReplacement(baseTrack, [unrelated])).toBeNull();
  });
});
