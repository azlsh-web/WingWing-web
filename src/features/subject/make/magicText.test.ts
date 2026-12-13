import { describe, expect, it } from 'vitest';
import { didNotWork, failText, notResult, RESTART_DONE, RESULT_SHAPE } from './magicText';

describe('🪄 실패 · 취소 글', () => {
  it('서버 오류는 서버가 쓴 한국어, 영어 오류는 한국어 한 줄로', () => {
    expect(failText({ userMessage: '다른 곳에서 먼저 저장했어요.' })).toBe('다른 곳에서 먼저 저장했어요.');
    expect(failText(new Error('작업대를 저장하지 못했어요'))).toBe('작업대를 저장하지 못했어요');
    expect(failText(new Error('invalid zip data'))).toMatch(/^알 수 없는 오류예요/);
    expect(failText(undefined)).toMatch(/[가-힣]/);
    expect(didNotWork(new TypeError('Failed to fetch'))).toMatch(/^하지 못했어요: 알 수 없는/);
  });
  it('결과 zip 대신 다른 파일을 넣으면 까닭을 말한다', () => {
    expect(notResult(['결과.zip'])).toBeNull();
    expect(notResult(['작업.json', '1장/개념.md'])).toBeNull();
    expect(notResult(['교재.pdf'])).toContain('교재.pdf');
    expect(notResult(['a.pdf', 'b.pdf', 'c.pdf'])).toContain('외 1개');
    expect(notResult([])).toMatch(/넣은 파일이 없어요/);
  });
  it('화면 글에 대시 · 영어 파일 이름을 쓰지 않는다', () => {
    for (const t of [RESTART_DONE, ...Object.values(RESULT_SHAPE), notResult(['x.pdf'])!]) {
      expect(t).not.toMatch(/[—–]/);
      expect(t).not.toMatch(/\.(json|md)\b/);
    }
  });
});
