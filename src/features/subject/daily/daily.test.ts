import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { dailyPlan, type DailyPlan } from '../../../core';
import type { ContentBlock, QuizAttempt, TreeNode } from '../../../types/schema';
import type { Unit } from '../notes/content';
import { DailyPath } from './DailyPath';
import { ddayText, pathLine, stepText, toDailyUnits } from './dailyData';
import { extraToday, parseDaily } from './store';

const now = new Date(2026, 11, 14, 9);
const at = (day: number, hour = 10) => new Date(2026, 11, day, hour).toISOString();
const solve = (quizId: string, day: number, ok: boolean, n = 0): QuizAttempt => ({
  id: `${quizId}-${day}-${n}`, userId: 'u', quizId, solveId: `${quizId}-${day}-${n}`, selectedChoice: 0, isCorrect: ok, peeked: false, at: at(day, 10 + n), contentHash: 'h',
});
const quiz = (id: string, nodeId: string) => ({ id, contentHash: 'h', nodeId });
const unit = (id: string, items: number): Unit => ({
  node: { id, label: id } as TreeNode,
  blocks: { items: Array.from({ length: items }, () => ({})) as Unit['blocks']['items'], looseSupplements: [], postits: [] },
});
const block = (nodeId: string, lectureDate?: string) => ({ id: `${nodeId}-${lectureDate}`, nodeId, kind: 'supplement', note: lectureDate ? { style: 'lecture', lectureDate } : { style: 'explain' } }) as ContentBlock;
const label = (id: string) => `단원 ${id}`;

describe('오늘의 학습 재료 (toDailyUnits)', () => {
  it('읽을 글이 있는지와 수업한 날(가장 이른 수업 블록 날짜)을 단원마다 붙인다', () => {
    const units = toDailyUnits([unit('u1', 2), unit('u2', 0), unit('u3', 1)], [block('u1', '2026-12-10'), block('u1', '2026-12-08'), block('u3'), block('x', '2026-12-01')]);
    expect(units).toEqual([
      { id: 'u1', hasContent: true, lectureDate: '2026-12-08' },
      { id: 'u2', hasContent: false },
      { id: 'u3', hasContent: true },
    ]);
  });
});

describe('이 브라우저 기록 (parseDaily)', () => {
  it('없거나 깨진 글자는 빈 기록', () => {
    expect(parseDaily(null)).toEqual({ reads: {} });
    expect(parseDaily('{oops')).toEqual({ reads: {} });
    expect(parseDaily('[1,2]')).toEqual({ reads: {} });
  });
  it('모양이 맞는 칸만 읽는다', () => {
    const memo = parseDaily(JSON.stringify({
      reads: { u1: '2026-12-14', u2: 3, u3: 'yesterday' },
      extra: { date: '2026-12-14', n: 2 },
      summary: { date: '2026-12-14', steps: 4, done: '1' },
    }));
    expect(memo).toEqual({ reads: { u1: '2026-12-14' }, extra: { date: '2026-12-14', n: 2 } });
    expect(extraToday(memo, '2026-12-14')).toBe(2);
    expect(extraToday(memo, '2026-12-15')).toBe(0);
  });
});

/** 어제 q1을 틀렸고, u2(문제 2개)는 아직 안 풀었다 */
const base = (attempts: QuizAttempt[], daysLeft: number | null = null): DailyPlan => dailyPlan({
  units: [{ id: 'u1', hasContent: true }, { id: 'u2', hasContent: true, lectureDate: '2026-12-14' }],
  quizzes: [quiz('q1', 'u1'), quiz('q2', 'u2'), quiz('q3', 'u2')],
  attempts, now, daysLeft,
});
const draw = (plan: DailyPlan, more: Partial<Parameters<typeof DailyPath>[0]> = {}) => renderToStaticMarkup(createElement(DailyPath, {
  plan, unitLabel: label, voice: 'ttak', streak: 3, dateText: '12월 14일 월요일', canMore: false,
  onStart: () => {}, onMore: () => {}, onFree: () => {}, onHome: () => {}, ...more,
}));

describe('길의 글자 (stepText · pathLine)', () => {
  it('단계마다 제목 · 단원 · 남은 문제 수', () => {
    const plan = base([solve('q1', 13, false)]);
    expect(plan.steps.map((s) => s.key)).toEqual(['review', 'read:u2', 'solve:u2']);
    expect(stepText(plan.steps[0]!, plan, label)).toEqual({ title: '복습', detail: '틀렸던 문제 1개 · 1문제' });
    expect(stepText(plan.steps[1]!, plan, label)).toEqual({ title: '개념 읽기', unit: '단원 u2', detail: '오늘 수업한 단원 · 읽고 나서 바로 문제로' });
    expect(stepText(plan.steps[2]!, plan, label)).toEqual({ title: '문제 풀기', unit: '단원 u2', detail: '2문제' });
  });
  it('풀다 만 단계는 몇 문제 풀었는지, 끝낸 단계는 끝', () => {
    const plan = base([solve('q1', 13, false), solve('q1', 14, true), solve('q2', 14, true)]);
    expect(stepText(plan.steps[0]!, plan, label).detail).toBe('틀렸던 문제 1개 · 끝');
    expect(stepText(plan.steps[2]!, plan, label).detail).toBe('1/2문제');
  });
  it('한마디: 시작 · 도중 · 끝 · 시험 임박', () => {
    expect(pathLine(base([solve('q1', 13, false)]), 0)).toBe('오늘은 3단계예요. 위에서부터 하나씩 가요.');
    expect(pathLine(base([solve('q1', 13, false)], 2), 0)).toBe('시험까지 2일. 오늘은 3단계만 하면 돼요.');
    expect(pathLine(base([solve('q1', 13, false), solve('q1', 14, true)]), 1)).toBe('1단계 끝, 2단계 남았어요.');
    const done = base([solve('q1', 13, false), solve('q1', 14, true), solve('q2', 14, true), solve('q3', 14, true)]);
    expect(done.done).toBe(true);
    expect(pathLine(done, 4)).toBe('오늘 몫 끝! 4일째 이어 가고 있어요.');
  });
  it('D-day 글자', () => {
    expect([ddayText(null), ddayText(0), ddayText(3)]).toEqual(['', 'D-day', 'D-3']);
  });
});

describe('길 화면 (DailyPath)', () => {
  it('다음 단계 하나만 [시작], 나머지 남은 단계는 [먼저 하기]', () => {
    const html = draw(base([solve('q1', 13, false)], 1), { examName: '기말' });
    expect(html).toContain('오늘의 학습');
    expect(html).toContain('기말 D-1');
    expect(html.match(/>시작<\/button>/g)).toHaveLength(1);
    expect(html.match(/>먼저 하기<\/button>/g)).toHaveLength(2);
    expect(html).toContain('aria-label="복습 시작"');
    expect(html).toContain('aria-label="문제 풀기 단원 u2 먼저 하기"');
    expect(html).toContain('0 / 3단계');
    expect(html).not.toContain('dy-end');
  });
  it('끝낸 단계는 버튼 없이 끝, 다음 단계가 [시작]으로 넘어간다', () => {
    const html = draw(base([solve('q1', 13, false), solve('q1', 14, true)]));
    expect(html).toContain('aria-label="개념 읽기 단원 u2 시작"');
    expect(html).not.toContain('aria-label="복습 시작"');
    expect(html).toContain('1 / 3단계');
  });
  it('다 하면 축하 · 오늘 푼 수 · [단원 하나 더 하기](남은 단원이 있을 때만) · [홈으로]', () => {
    const plan = base([solve('q1', 13, false), solve('q1', 14, true), solve('q2', 14, true), solve('q3', 14, false), solve('q3', 14, true, 1)]);
    expect(plan.done).toBe(true);
    const html = draw(plan, { canMore: true });
    expect(html).toContain('3일째 공부 중');
    expect(html).toContain('오늘 푼 문제 4개 · 그중 맞힌 문제 3개');
    expect(html).toContain('단원 하나 더 하기');
    expect(html).toContain('홈으로');
    expect(draw(plan)).not.toContain('단원 하나 더 하기');
    expect(html).not.toContain('>시작</button>');
  });
  it('오늘 할 것이 없으면 자유 학습으로 가는 문만', () => {
    const plan = dailyPlan({ units: [], quizzes: [], attempts: [], now });
    const html = draw(plan);
    expect(html).toContain('오늘은 길에 올릴 것이 없어요');
    expect(html).toContain('자유 학습으로');
    expect(html).not.toContain('dy-steps');
  });
});
