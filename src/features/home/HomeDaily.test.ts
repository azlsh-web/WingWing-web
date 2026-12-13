import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { HomeStats, QuizAttempt, SubjectCalendar } from '../../types/schema';
import { HomeDaily } from './HomeDaily';
import { homeDailyRows, parseDailySummary, rowDetail } from './homeDaily';

const now = new Date(2026, 11, 14, 9);
const solve = (quizId: string, day: number, ok: boolean): QuizAttempt => ({
  id: `${quizId}-${day}`, userId: 'u', quizId, solveId: `${quizId}-${day}`, selectedChoice: 0, isCorrect: ok, peeked: false, at: new Date(2026, 11, day, 10).toISOString(), contentHash: 'h',
});
const cal = (id: string, name: string, examDate?: string) => ({
  subject: { id, name }, exams: examDate ? [{ id: `${id}-e`, subjectId: id, name: '기말', date: examDate, scopeNodeIds: [] }] : [], lectures: [], classEvents: [],
}) as unknown as SubjectCalendar;
const q = (id: string) => ({ id, contentHash: 'h' });
const stats: HomeStats = {
  units: [],
  subjects: [
    { subjectId: 'bio', quizzes: [q('b1'), q('b2'), q('b3')], attempts: [solve('b1', 13, false)] }, // 복습 1 · 안 푼 2
    { subjectId: 'chem', quizzes: [q('c1')], attempts: [solve('c1', 13, false), solve('c1', 14, true)] }, // 복습 1(오늘 풂) · 안 푼 0
    { subjectId: 'empty', quizzes: [], attempts: [] },
    { subjectId: 'idle', quizzes: [q('i1')], attempts: [solve('i1', 13, true), solve('i1', 12, true)] }, // 할 것 없음
  ],
};
const calendars = [cal('idle', '쉬는 과목'), cal('chem', '화학'), cal('empty', '빈 과목'), cal('bio', '생명과학', '2026-12-15T10:00:00+09:00')];
const none = () => null;

describe('홈 오늘의 학습 줄 (homeDailyRows)', () => {
  it('문제가 없는 과목 · 오늘 할 것이 없는 과목은 빼고, 시험이 가까운 과목부터', () => {
    const rows = homeDailyRows(calendars, stats, now, none);
    expect(rows.map((r) => r.subjectId)).toEqual(['bio', 'chem']);
    expect(rows[0]).toMatchObject({ name: '생명과학', examName: '기말', daysLeft: 1, review: 1, reviewLeft: 1, unsolved: 2, state: 'todo' });
    expect(rows[1]).toMatchObject({ daysLeft: null, review: 1, reviewLeft: 0, unsolved: 0, solvedToday: 1, state: 'going' });
    expect(rowDetail(rows[0]!)).toBe('복습 1문제 · 안 푼 문제 2개');
  });
  it('과목 화면이 적어 둔 오늘 진행이 있으면 그 단계 수로 가린다', () => {
    const rows = homeDailyRows(calendars, stats, now, (id) => (id === 'bio' ? { steps: 3, done: 1 } : id === 'chem' ? { steps: 1, done: 1 } : id === 'idle' ? { steps: 0, done: 0 } : null));
    expect(rows.map((r) => [r.subjectId, r.state])).toEqual([['bio', 'going'], ['chem', 'done']]);
    expect(rowDetail(rows.find((r) => r.subjectId === 'bio')!)).toBe('1/3단계 · 복습 1문제 · 안 푼 문제 2개');
    expect(rowDetail(rows.find((r) => r.subjectId === 'chem')!)).toBe('오늘 몫 끝 · 오늘 푼 문제 1개');
  });
  it('오늘 진행 읽기: 오늘 것만, 깨진 값은 버린다', () => {
    const raw = (summary: unknown) => JSON.stringify({ reads: {}, summary });
    expect(parseDailySummary(raw({ date: '2026-12-14', steps: 3, done: 1 }), '2026-12-14')).toEqual({ steps: 3, done: 1 });
    expect(parseDailySummary(raw({ date: '2026-12-13', steps: 3, done: 1 }), '2026-12-14')).toBeNull();
    expect(parseDailySummary(raw({ date: '2026-12-14', steps: 3, done: 5 }), '2026-12-14')).toBeNull();
    expect(parseDailySummary('{oops', '2026-12-14')).toBeNull();
    expect(parseDailySummary(null, '2026-12-14')).toBeNull();
  });
});

describe('홈 오늘의 학습 카드 (HomeDaily)', () => {
  const draw = (props: Partial<Parameters<typeof HomeDaily>[0]>) => renderToStaticMarkup(createElement(HomeDaily, { pending: false, rows: [], dateText: '12월 14일 월요일', onOpen: () => {}, ...props }));
  it('줄마다 과목 · D-day · 오늘 할 것 · 버튼', () => {
    const html = draw({ rows: homeDailyRows(calendars, stats, now, (id) => (id === 'chem' ? { steps: 1, done: 1 } : null)) });
    expect(html).toContain('오늘의 학습');
    expect(html).toContain('12월 14일 월요일');
    expect(html).toContain('1과목 남음');
    expect(html).toContain('기말 D-1');
    expect(html).toContain('aria-label="생명과학 오늘의 학습 시작"');
    expect(html).toContain('aria-label="화학 오늘의 학습 다시 보기"');
  });
  it('오늘 할 것이 있는 과목이 없으면 아무것도 그리지 않는다', () => {
    expect(draw({ rows: [] })).toBe('');
  });
  it('받는 중에는 뼈대', () => {
    expect(draw({ pending: true })).toContain('hd-skel');
  });
});
