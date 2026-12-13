import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Subject } from '../../types/schema';
import { HomeToday } from './HomeToday';
import { summarize } from './today';

const subject = { id: 's1', name: '생명과학' } as Subject;
const now = new Date(2026, 11, 11, 15);
const base = { pending: false, subject, unitPending: false, statsPending: false, pet: 'ttak' as const, onOpen: () => {} };
// vitest는 .test.ts만 돌린다 — JSX 없이 그린다
const draw = (props: Partial<Parameters<typeof HomeToday>[0]>) => renderToStaticMarkup(createElement(HomeToday, { ...base, summary: null, ...props }));
const solved = summarize([{
  subjectId: 's1',
  quizzes: [{ id: 'q1', contentHash: 'h' }, { id: 'q2', contentHash: 'h' }],
  attempts: [
    { id: 'a1', userId: 'u', quizId: 'q1', solveId: 'a1', selectedChoice: 0, isCorrect: true, peeked: false, at: new Date(2026, 11, 11, 10).toISOString(), contentHash: 'h' },
    { id: 'a2', userId: 'u', quizId: 'q2', solveId: 'a2', selectedChoice: 0, isCorrect: false, peeked: false, at: new Date(2026, 11, 11, 11).toISOString(), contentHash: 'h' },
  ],
}], now);

describe('홈 맨 위 (HomeToday)', () => {
  it('지난 단원이 있으면 단원 이름과 [이어서 공부하기], 틀린 문제가 있으면 바로 가는 버튼', () => {
    const html = draw({ unit: { id: 'u1', subjectId: 's1', label: '세포막', parentLabel: '2장 세포' }, tally: solved.tallies.get('s1'), summary: solved });
    expect(html).toContain('세포막');
    expect(html).toContain('2장 세포');
    expect(html).toContain('이어서 공부하기</span>');
    expect(html).toContain('틀린 문제 1개');
    expect(html).toContain('2문제 풀고 1문제 맞힘');
    expect(html).toContain('<dt>정답률</dt><dd>50%</dd>');
  });

  it('기록이 없으면: 과목 이름은 한 번만, [공부 시작하기], 숫자 대신 첫 문제를 권하는 한 줄', () => {
    const none = summarize([{ subjectId: 's1', quizzes: [{ id: 'q1', contentHash: 'h' }], attempts: [] }], now);
    const html = draw({ tally: none.tallies.get('s1'), summary: none });
    expect(html.match(/생명과학/g)).toHaveLength(1);
    expect(html).toContain('공부 시작하기');
    expect(html).toContain('첫 문제 풀어 보기');
    expect(html).not.toContain('hw-nums');
    expect(html).not.toContain('틀린 문제');
  });

  it('7일보다 오래된 풀이만 있으면 막대도 숫자도 비우고 그렇다고 말한다', () => {
    const old = summarize([{
      subjectId: 's1',
      quizzes: [{ id: 'q1', contentHash: 'h' }],
      attempts: [{ id: 'a1', userId: 'u', quizId: 'q1', solveId: 'a1', selectedChoice: 0, isCorrect: true, peeked: false, at: new Date(2026, 10, 20, 10).toISOString(), contentHash: 'h' }],
    }], now);
    const html = draw({ tally: old.tallies.get('s1'), summary: old });
    expect(html).not.toContain('hw-nums');
    expect(html).not.toContain('hw-bar');
    expect(html).toContain('최근 7일엔 푼 문제가 없어요');
  });

  it('홈 요약을 못 받으면 이어서 카드만 그린다 (숫자 칸은 없다)', () => {
    const html = draw({ summary: null });
    expect(html).toContain('class="ht solo"');
    expect(html).not.toContain('class="hw"');
  });

  it('받는 동안은 뼈대, 과목이 없으면 아무것도 그리지 않는다', () => {
    expect(draw({ pending: true, summary: null })).toContain('이어서 공부하기 불러오는 중');
    expect(draw({ subject: undefined, summary: null })).toBe('');
  });

  it('상태를 글자로 쓰지 않는다 (완료 · 시작 전 · 진행 중 같은 말 없음)', () => {
    const html = draw({ tally: solved.tallies.get('s1'), summary: solved });
    expect(html).not.toMatch(/완료|시작 전|진행 중|% 완료/);
  });
});
