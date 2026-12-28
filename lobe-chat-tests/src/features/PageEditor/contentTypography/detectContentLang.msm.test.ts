import { describe, expect, it } from 'vitest';

import { detectContentLang } from './detectContentLang';

// MSM: Japanese with few kana (minutes, tables, headings) must not get Chinese glyphs.
describe('msm detectContentLang', () => {
  const minutes = '議事録：来週月曜日、東京本社会議室。参加者三名、資料事前配布済み。';

  it.each(['ja-JP', 'en-US'])('reads kanji-heavy text as Japanese for a %s interface', (locale) => {
    expect(detectContentLang(minutes, locale)).toBe('ja');
  });

  it('keeps Chinese for a Chinese interface, and other scripts as they are', () => {
    expect(detectContentLang(minutes, 'zh-CN')).toBe('zh-CN');
    expect(detectContentLang(minutes, 'zh-TW')).toBe('zh-TW');
    expect(detectContentLang('이것은 한국어 문서입니다.', 'ja-JP')).toBe('ko');
    expect(detectContentLang('Plain English notes.', 'ja-JP')).toBe('en');
  });
});
