import type { Track } from './types';

const SUFFIX_NOISE_REGEX =
  /[\(\[\【（]\s*(?:live[^)\]\】）]*|伴奏[^)\]\】）]*|remix[^)\]\】）]*|dj[^)\]\】）]*|cover[^)\]\】）]*|纯音乐[^)\]\】）]*|instrumental[^)\]\】）]*|feat\.?[^)\]\】）]*|ver\.?[^)\]\】）]*|现场[^)\]\】）]*|完整版|hq|hi-res|explicit)\s*[\)\]\】）]/gi;
const PUNCT_REGEX = /[\s\-_.,!?;:'"~·`、，。！？：；“”‘’/\\|()\[\]{}（）【】]+/g;

function toHalfWidth(input: string): string {
  return input.replace(/[\uff01-\uff5e]/g, (ch) =>
    String.fromCharCode(ch.charCodeAt(0) - 0xfee0)
  );
}

/**
 * 归一化歌名或歌手名，去除括弧版别噪声、标点与大小写差异
 */
export function normalizeTitle(input: string): string {
  return toHalfWidth(input)
    .toLowerCase()
    .replace(SUFFIX_NOISE_REGEX, '')
    .replace(/\b(?:feat|ft)\.?\s+.*$/i, '')
    .replace(PUNCT_REGEX, '');
}

/**
 * 计算两个曲目的匹配分值（0~100），分值越高越可信
 */
export function scoreTrackMatch(target: Track, candidate: Track): number {
  const targetTitle = normalizeTitle(target.title);
  const candTitle = normalizeTitle(candidate.title);
  if (!targetTitle || !candTitle) return 0;

  let score = 0;
  if (targetTitle === candTitle) {
    score += 60;
  } else if (candTitle.includes(targetTitle) || targetTitle.includes(candTitle)) {
    const minLen = Math.min(targetTitle.length, candTitle.length);
    const maxLen = Math.max(targetTitle.length, candTitle.length);
    // 禁止 1~2 字短歌名走模糊包含，防止《爱》错配《可爱女人》
    if (minLen >= 3 && minLen / maxLen >= 0.55) {
      score += 32;
    } else {
      return 0;
    }
  } else {
    return 0;
  }

  const targetArtists = target.artists.map(normalizeTitle).filter(Boolean);
  const candArtists = candidate.artists.map(normalizeTitle).filter(Boolean);

  if (targetArtists.length > 0 && candArtists.length > 0) {
    const artistMatched = targetArtists.some((ta) =>
      candArtists.some((ca) => ca === ta || ca.includes(ta) || ta.includes(ca))
    );
    if (artistMatched) {
      score += 30;
    } else {
      score -= 15;
    }
  }

  if (target.durationSec > 0 && candidate.durationSec > 0) {
    const diff = Math.abs(target.durationSec - candidate.durationSec);
    if (diff <= 4) score += 10;
    else if (diff <= 10) score += 5;
    else if (diff > 35) score -= 20;
  }

  // 对纯伴奏、DJ、翻唱或变速版本降权，优先原版
  const lowerCand = candidate.title.toLowerCase();
  const lowerTarget = target.title.toLowerCase();
  if (
    (lowerCand.includes('伴奏') && !lowerTarget.includes('伴奏')) ||
    (lowerCand.includes('instrumental') && !lowerTarget.includes('instrumental'))
  ) {
    score -= 25;
  }
  const remixKeywords = ['dj', 'remix', '翻唱', 'cover', '慢速', '变速'];
  if (remixKeywords.some((kw) => lowerCand.includes(kw) && !lowerTarget.includes(kw))) {
    score -= 18;
  }

  return Math.max(0, Math.min(100, score));
}

/**
 * 从候选中挑选最优替补曲目，未达到最低可信阈值返回 null
 */
export function pickBestReplacement(
  target: Track,
  candidates: Track[],
  minScore = 65
): Track | null {
  let best: Track | null = null;
  let bestScore = minScore - 1;

  for (const candidate of candidates) {
    if (candidate.source === target.source && candidate.sourceTrackId === target.sourceTrackId) {
      continue;
    }
    if (candidate.playable === false) continue;

    const score = scoreTrackMatch(target, candidate);
    if (score > bestScore) {
      bestScore = score;
      best = candidate;
    }
  }

  return best;
}
