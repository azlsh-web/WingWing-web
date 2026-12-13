/**
 * 오늘의 학습 화면 전체(DailySession)를 실제 과목 원고(생명과학 7장)로 그려 본다 — 길 계산 · 화면 조각 · 과목 데이터가 맞물리는지.
 * 화면 조각이 딸려 오는 data/busy.tsx가 브라우저의 location을 읽어, 화면을 들여오기 전에 빈 주소를 세워 둔다(검사는 node에서 돈다).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { bioFixture } from '../../../data/mock/bioFixture';
import type { Exam, QuizAttempt, Subject, SubjectSnapshot } from '../../../types/schema';

type Session = typeof import('./DailySession').DailySession;
let DailySession: Session;

const bio = bioFixture(7);
const subject = { id: 's', name: '생명과학' } as Subject;
const snapshot = (attempts: QuizAttempt[] = []): SubjectSnapshot => ({
  subject, exams: [], nodes: bio.nodes, blocks: bio.blocks, revisions: bio.revisions, assets: [], materials: [],
  quizzes: bio.quizzes, attempts, quizStates: [], lectures: [], classEvents: [],
});
const at = (day: number, hour = 10) => new Date(2026, 11, day, hour).toISOString();
const solve = (quizId: string, day: number, ok: boolean): QuizAttempt => {
  const quiz = bio.quizzes.find((q) => q.id === quizId)!;
  return { id: `${quizId}-${day}`, userId: 'u', quizId, solveId: `${quizId}-${day}`, selectedChoice: 0, isCorrect: ok, peeked: false, at: at(day), contentHash: quiz.contentHash };
};
const exam = (date: string): Exam => ({ id: 'e', subjectId: 's', name: '기말', date, examType: 'undecided', scopeNodeIds: [] });
const draw = (snap: SubjectSnapshot, more: { exam?: Exam } = {}) => renderToStaticMarkup(createElement(DailySession, {
  snap, scopeTree: bio.tree, voice: 'ttak', urls: new Map(), mastery: new Map(), textScale: 1, onHome: () => {}, onFree: () => {}, ...more,
}));
const count = (html: string, part: string) => html.split(part).length - 1;

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 14, 9));
  vi.stubGlobal('location', { search: '' });
  ({ DailySession } = await import('./DailySession'));
});
afterAll(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('오늘의 학습 화면 (DailySession) — 생명과학 7장', () => {
  it('원고가 문제까지 들어 있다 (아래 검사의 바탕)', () => {
    expect(bio.quizzes.length).toBeGreaterThan(10);
    expect(new Set(bio.quizzes.map((q) => q.nodeId)).size).toBeGreaterThan(2);
  });

  it('처음 연 날: 과목 이름 · 홈 · 자유 학습이 위에 있고, 첫 단원의 개념 읽기부터 [시작] 하나만 켜진다', () => {
    const html = draw(snapshot());
    expect(html).toContain('생명과학');
    expect(html).toContain('오늘의 학습');
    expect(html).toContain('자유 학습');
    expect(html).toContain('dy-steps');
    expect(html).toMatch(/aria-label="개념 읽기 [^"]+ 시작"/);
    expect(count(html, '>시작</button>')).toBe(1);
    expect(html).not.toContain('aria-label="복습 시작"'); // 푼 적이 없으면 복습도 없다
    expect(html).toMatch(/0 \/ \d+단계/);
  });

  it('시험이 없으면 하루 두 단원, 단원마다 읽기 → 문제 순서로 선다', () => {
    const html = draw(snapshot());
    expect(count(html, 'aria-label="개념 읽기 ')).toBe(2);
    expect(count(html, 'aria-label="문제 풀기 ')).toBe(2);
    expect(html.indexOf('aria-label="개념 읽기 ')).toBeLessThan(html.indexOf('aria-label="문제 풀기 '));
  });

  it('어제 틀린 문제가 있으면 복습이 맨 앞에 서고, 그 단원은 이미 시작했으니 읽기 없이 문제로 간다', () => {
    const first = bio.quizzes[0]!;
    const html = draw(snapshot([solve(first.id, 13, false)]));
    expect(html).toContain('aria-label="복습 시작"');
    expect(html.indexOf('aria-label="복습 시작"')).toBeLessThan(html.indexOf('aria-label="문제 풀기 '));
    expect(count(html, 'aria-label="개념 읽기 ')).toBe(1); // 시작한 단원은 읽기를 건너뛴다
  });

  it('오늘 푼 것은 길을 바꾸지 않고 진행만 올린다: 첫 단원 문제를 다 풀면 그 단계가 끝난 것으로 보인다', () => {
    const first = bio.quizzes[0]!;
    const mine = bio.quizzes.filter((q) => q.nodeId === first.nodeId).slice(0, 8);
    const before = draw(snapshot());
    const after = draw(snapshot(mine.map((q) => solve(q.id, 14, true))));
    expect(count(after, 'aria-label="문제 풀기 ') + count(after, 'aria-label="개념 읽기 ')).toBeLessThan(count(before, 'aria-label="문제 풀기 ') + count(before, 'aria-label="개념 읽기 '));
    expect(after).not.toMatch(/0 \/ \d+단계/);
  });

  it('다가오는 시험은 D-day를 보여 주고, 지난 시험은 날짜 없는 것처럼 둔다', () => {
    const soon = draw(snapshot(), { exam: exam('2026-12-15T10:00:00+09:00') });
    expect(soon).toContain('기말 D-1');
    expect(count(soon, 'aria-label="문제 풀기 ')).toBe(5); // 하루 남으면 하루 상한(5단원)까지 당겨 온다
    const past = draw(snapshot(), { exam: exam('2026-12-10T10:00:00+09:00') });
    expect(past).not.toContain('기말 D');
    expect(count(past, 'aria-label="문제 풀기 ')).toBe(2);
  });
});
