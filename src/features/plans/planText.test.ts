import { describe, expect, it } from 'vitest';
import { paidTitle } from './planText';

describe('결제 성공 제목', () => {
  it('요금제 이름 + 이용권', () => {
    expect(paidTitle('플러스')).toBe('플러스 이용권이 켜졌어요');
  });
  it('이름이 이미 이용권으로 끝나도 겹치지 않는다', () => {
    expect(paidTitle('플러스 이용권')).toBe('플러스 이용권이 켜졌어요');
    expect(paidTitle('이용권')).toBe('이용권이 켜졌어요');
  });
  it('이름을 아직 모르면 이용권 한 번만', () => {
    expect(paidTitle()).toBe('이용권이 켜졌어요');
    expect(paidTitle(null)).toBe('이용권이 켜졌어요');
    expect(paidTitle('  ')).toBe('이용권이 켜졌어요');
  });
});
