import type { LyricLine } from './types';

const LRC_TIMESTAMP_REGEX = /\[(\d{1,3}):(\d{2})(?:\.(\d{1,3}))?\]/g;
const QRC_LINE_REGEX = /^\[(\d+),(\d+)\](.*)$/;
const WORD_TAG_REGEX = /<\d+(?:,\d+)*>/g;
const QRC_WORD_REGEX = /\(\d+,\d+(?:,\d+)?\)/g;
const META_TAG_REGEX =
  /^\[(ti|ar|al|by|offset|kana|total|id|hash|sign|qq|language):.*\]$/i;

function decodeXmlEntities(input: string): string {
  return input
    .replace(/&#10;|&#x0?a;/gi, '\n')
    .replace(/&#13;|&#x0?d;/gi, '\r')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function unwrapQrcXml(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const match = trimmed.match(/LyricContent=(?:"([\s\S]*?)"|'([\s\S]*?)')/);
  if (match) {
    return decodeXmlEntities(match[1] ?? match[2] ?? '');
  }
  if (trimmed.startsWith('<?xml') || trimmed.includes('<QrcInfos')) {
    return decodeXmlEntities(trimmed.replace(/<[^>]+>/g, '\n'));
  }
  return trimmed;
}

function parseLrcTimeToSec(minStr: string, secStr: string, msStr?: string): number {
  const min = Number.parseInt(minStr, 10);
  const sec = Number.parseInt(secStr, 10);
  if (!msStr) return min * 60 + sec;
  const normalizedMs =
    msStr.length === 1
      ? Number.parseInt(msStr, 10) * 100
      : msStr.length === 2
        ? Number.parseInt(msStr, 10) * 10
        : Number.parseInt(msStr.slice(0, 3), 10);
  return min * 60 + sec + normalizedMs / 1000;
}

function cleanLyricBody(text: string): string {
  return text
    .replace(LRC_TIMESTAMP_REGEX, '')
    .replace(WORD_TAG_REGEX, '')
    .replace(QRC_WORD_REGEX, '')
    .trim();
}

function extractTimedMap(rawInput: string): Map<number, string> {
  const map = new Map<number, string>();
  const raw = unwrapQrcXml(rawInput);
  if (!raw) return map;

  const lines = raw.split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || META_TAG_REGEX.test(line) || /^<[^>]+>$/.test(line)) continue;

    // 1. 优先识别 QQ 音乐 QRC 行格式: [startMs,durationMs]字(wordStart,wordDur)...
    const qrcMatch = line.match(QRC_LINE_REGEX);
    if (qrcMatch) {
      const startMs = Number.parseInt(qrcMatch[1], 10);
      const cleanText = cleanLyricBody(qrcMatch[3]);
      if (cleanText && cleanText !== '//' && !Number.isNaN(startMs)) {
        const timeSec = Math.round(startMs) / 1000;
        map.set(timeSec, cleanText);
      }
      continue;
    }

    // 2. 标准 LRC 格式: [mm:ss.xx]文本
    const matches = [...line.matchAll(LRC_TIMESTAMP_REGEX)];
    if (matches.length === 0) continue;

    const cleanText = cleanLyricBody(line);
    if (!cleanText || cleanText === '//') continue;

    for (const match of matches) {
      const timeSec =
        Math.round(parseLrcTimeToSec(match[1], match[2], match[3]) * 1000) / 1000;
      map.set(timeSec, cleanText);
    }
  }
  return map;
}

/**
 * 解析 LRC / QRC / 双语翻译歌词为升序时间轴数组
 */
export function parseLyrics(lrc: string, tlyric?: string): LyricLine[] {
  const mainMap = extractTimedMap(lrc);
  const transMap = extractTimedMap(tlyric ?? '');

  if (mainMap.size === 0 && lrc.trim()) {
    const unwrapped = unwrapQrcXml(lrc);
    return unwrapped
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(
        (line) =>
          Boolean(line) &&
          !META_TAG_REGEX.test(line) &&
          !/^<[^>]+>$/.test(line)
      )
      .map((line) => cleanLyricBody(line.replace(/^\[\d+,\d+\]/, '')))
      .filter((t) => Boolean(t) && t !== '//')
      .map((text, index) => ({ timeSec: index * 3, text }));
  }

  const result: LyricLine[] = [];
  const sortedTimes = [...mainMap.keys()].sort((a, b) => a - b);

  for (const timeSec of sortedTimes) {
    const text = mainMap.get(timeSec) ?? '';
    let translation = transMap.get(timeSec);
    if (!translation && transMap.size > 0) {
      for (const [tTime, tText] of transMap.entries()) {
        if (Math.abs(tTime - timeSec) <= 0.35) {
          translation = tText;
          break;
        }
      }
    }
    result.push({ timeSec, text, translation });
  }

  return result;
}

/**
 * 二分查找当前播放进度命中的歌词索引（支持时间轴偏移微调）
 */
export function findActiveLyricIndex(
  lines: LyricLine[],
  currentTimeSec: number,
  offsetSec = 0
): number {
  if (lines.length === 0) return -1;
  const effectiveTime = currentTimeSec + offsetSec;
  if (effectiveTime < lines[0].timeSec) return 0;

  let left = 0;
  let right = lines.length - 1;
  let answer = 0;

  while (left <= right) {
    const mid = (left + right) >> 1;
    if (lines[mid].timeSec <= effectiveTime + 0.05) {
      answer = mid;
      left = mid + 1;
    } else {
      right = mid - 1;
    }
  }

  return answer;
}
