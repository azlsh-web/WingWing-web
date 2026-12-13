import { expect, test } from 'vitest';
import { aheadRange } from './ttsPrebuild';
import { insertAt } from './tts/modelVoice';

test('🎧 미리 만들 범위: 보는 곳부터 정한 분량(글자 수로 어림)만', () => {
  const lines = Array.from({ length: 10 }, () => ({ text: '가'.repeat(60), speaker: 'F1' })); // 한 줄 약 10초
  expect(aheadRange(lines, 3, 30)).toEqual([3, 4, 5]);
  expect(aheadRange(lines, 8, 1000)).toEqual([8, 9]);
  expect(aheadRange(lines, -1, 5)).toEqual([0]);
});

test('🎧 모델 줄: 지금 문장은 맨 앞, 듣기가 맡긴 다음 문장은 미리 만들기보다 앞, 미리 만들기는 맨 뒤', () => {
  const q = [{ low: false }, { low: true }, { low: true }];
  expect(insertAt(q, { low: false }, true)).toBe(0);
  expect(insertAt(q, { low: false }, false)).toBe(1);
  expect(insertAt(q, { low: true }, false)).toBe(3);
  expect(insertAt([], { low: false }, false)).toBe(0);
});
