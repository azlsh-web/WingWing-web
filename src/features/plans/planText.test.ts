import { describe, expect, it } from 'vitest';
import { adminPerks } from './planText';

describe('요금제 화면 관리자 칸', () => {
  it('관리자는 무료가 아니라 실제 한도(서버가 준 AI 하루 상한)를 보인다', () => {
    const lines = adminPerks(500);
    expect(lines[0]).toBe('AI에게 물어보기 하루 500번');
    expect(lines.join(' ')).toContain('과목 수 제한 없이');
    expect(lines.join(' ')).not.toMatch(/무료|[—–]/);
  });
});
