import { describe, expect, it } from 'vitest';
import { findActiveLyricIndex, parseLyrics } from '../src/shared/lyrics';

describe('lyrics parser', () => {
  it('解析标准 LRC 与双语翻译并按时间升序排列', () => {
    const lrc = `
[ti:晴天]
[00:12.50]故事的小黄花
[00:05.10]前奏之后
[00:20.00]从出生那年就飘着
`;
    const trans = `
[00:12.52]Little yellow flower in the story
[00:20.00]Floating since the year of birth
`;

    const parsed = parseLyrics(lrc, trans);
    expect(parsed).toHaveLength(3);
    expect(parsed[0]).toEqual({ timeSec: 5.1, text: '前奏之后', translation: undefined });
    expect(parsed[1].text).toBe('故事的小黄花');
    expect(parsed[1].translation).toBe('Little yellow flower in the story');
    expect(parsed[2].timeSec).toBe(20);
  });

  it('兼容 QRC 逐字时间戳并正确定位当前高亮行', () => {
    const qrc = `[00:01.00]夜<100,200>空(0,200)中`;
    const parsed = parseLyrics(qrc);
    expect(parsed).toEqual([{ timeSec: 1, text: '夜空中', translation: undefined }]);

    const lines = [
      { timeSec: 1, text: '第一句' },
      { timeSec: 5, text: '第二句' },
      { timeSec: 12, text: '第三句' },
    ];
    expect(findActiveLyricIndex(lines, 0.3)).toBe(0);
    expect(findActiveLyricIndex(lines, 5.2)).toBe(1);
    expect(findActiveLyricIndex(lines, 99)).toBe(2);
  });

  it('正确解析 QQ 音乐 QRC 毫秒级逐字格式及多行 XML 包裹', () => {
    const qrcXml = `<?xml version="1.0" encoding="utf-8"?>
<QrcInfos>
<QrcHeadInfo SaveTime="1795571851725" Version="100"/>
<LyricInfo LyricCount="1">
<Lyric_1 LyricType="1" LyricContent="[ti:稻香]
[ar:周杰伦]
[107762,2058]为(107762,176)自(107938,169)己(108107,159)的(108266,248)人(108514,160)生(108674,211)鲜(108885,150)艳(109035,297)上(109332,169)色(109501,319)
[109820,2942]先(109820,184)把(110004,190)爱(110194,234)涂(110428,166)上(110594,184)喜(110778,168)欢(110946,208)的(111154,160)颜(111314,161)色(111475,223)"/>
</LyricInfo>
</QrcInfos>`;

    const parsed = parseLyrics(qrcXml);
    expect(parsed).toEqual([
      { timeSec: 107.762, text: '为自己的人生鲜艳上色', translation: undefined },
      { timeSec: 109.82, text: '先把爱涂上喜欢的颜色', translation: undefined },
    ]);
  });
});
