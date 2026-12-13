import { describe, expect, it, vi } from 'vitest';
import type { HomeStats, HomeSubjectStats, QuizAttempt } from '../../types/schema';
import { petLine, pickContinue, subscribePet, summarize } from './today';

const pick = (quizId: string, solveId: string, at: string, ok = true): QuizAttempt =>
  ({ id: solveId, userId: 'u', quizId, solveId, selectedChoice: 0, isCorrect: ok, peeked: false, at, contentHash: 'h' });
const quiz = (id: string) => ({ id, contentHash: 'h' });
const day = (d: number, h = 12) => new Date(2026, 11, d, h).toISOString();

describe('홈 맨 위에 올릴 과목 (pickContinue)', () => {
  const stats: HomeStats = {
    subjects: [
      { subjectId: 'a', quizzes: [quiz('q1')], attempts: [pick('q1', 's1', day(8))] },
      { subjectId: 'b', quizzes: [quiz('q2')], attempts: [pick('q2', 's2', day(10))] },
    ],
    units: [],
  };
  it('홈에서 마지막으로 연 과목이 먼저, 그 과목의 지난 단원과 함께', () => {
    expect(pickContinue(['a', 'b'], new Map([['a', 'u1']]), 'a', stats)).toEqual({ subjectId: 'a', unitId: 'u1' });
  });
  it('기억이 없으면 가장 최근에 문제를 푼 과목', () => {
    expect(pickContinue(['a', 'b'], new Map(), null, stats)).toEqual({ subjectId: 'b' });
  });
  it('지금은 안 보이는 과목(빠진 과목)을 기억하고 있으면 건너뛴다', () => {
    expect(pickContinue(['a'], new Map([['a', 'u1']]), 'gone', undefined)).toEqual({ subjectId: 'a', unitId: 'u1' });
  });
  it('풀이도 기억도 없으면 첫 과목, 과목이 없으면 null', () => {
    expect(pickContinue(['a', 'b'], new Map(), null, undefined)).toEqual({ subjectId: 'a' });
    expect(pickContinue([], new Map(), null, undefined)).toBeNull();
  });
});

describe('홈 요약 셈 (summarize)', () => {
  const now = new Date(2026, 11, 11, 15);
  const subjects: HomeSubjectStats[] = [
    { subjectId: 'a', quizzes: [quiz('q1'), quiz('q2'), quiz('q3')], attempts: [pick('q1', 's1', day(10)), pick('q2', 's2', day(11), false)] },
    { subjectId: 'b', quizzes: [quiz('q4')], attempts: [pick('q4', 's3', day(11, 9))] },
  ];
  it('과목마다 맞은 · 틀린 수, 합친 푼 문제 수 · 최근 7일 · 연속 일수', () => {
    const s = summarize(subjects, now);
    expect(s.tallies.get('a')).toEqual({ total: 3, right: 1, wrong: 1 });
    expect(s.tallies.get('b')).toEqual({ total: 1, right: 1, wrong: 0 });
    expect(s).toMatchObject({ solved: 3, right: 2, streak: 2, any: true });
    expect(s.week).toHaveLength(7);
    expect(s.week.at(-1)).toEqual({ date: '2026-12-11', solved: 2, correct: 1 });
    expect(s.week.at(-2)).toEqual({ date: '2026-12-10', solved: 1, correct: 1 });
  });
  it('푼 문제 · 정답률은 막대와 같은 최근 7일만 센다 (오래된 풀이는 any에만)', () => {
    const old = [{ subjectId: 'c', quizzes: [quiz('q5'), quiz('q6')], attempts: [pick('q5', 'old1', day(1)), pick('q6', 'old2', day(2), false)] }];
    const s = summarize(old, now);
    expect(s.week.every((d) => d.solved === 0)).toBe(true);
    expect(s).toMatchObject({ solved: 0, right: 0, any: true });
    // 막대를 더한 값과 아래 숫자가 늘 같다
    const both = summarize([...old, ...subjects], now);
    expect(both.solved).toBe(both.week.reduce((n, d) => n + d.solved, 0));
    expect(both.right).toBe(both.week.reduce((n, d) => n + d.correct, 0));
    expect(both).toMatchObject({ solved: 3, right: 2 });
  });
  it('풀이가 없으면 any가 false', () => {
    expect(summarize([{ subjectId: 'a', quizzes: [quiz('q1')], attempts: [] }], now)).toMatchObject({ solved: 0, right: 0, streak: 0, any: false });
  });
});

describe('펫쌤 한마디 (petLine)', () => {
  it('틀린 문제가 있으면 그것부터, 숫자는 넣지 않는다(버튼에 있다)', () => {
    const line = petLine({ total: 10, right: 3, wrong: 2 }, true);
    expect(line).toContain('틀린 문제');
    expect(line).not.toMatch(/\d/);
  });
  it('기록이 없으면 시작을 권한다', () => {
    expect(petLine(undefined, false)).toBe('여기부터 시작해 봐요.');
    expect(petLine({ total: 0, right: 0, wrong: 0 }, true)).toContain('지난번 보던 곳');
  });
});

describe('펫쌤 그림 다시 읽기 (subscribePet)', () => {
  it('⚙에서 펫쌤을 바꾼 알림(같은 탭)과 다른 탭의 저장 알림에 부르고, 끊으면 안 부른다', () => {
    const win = new EventTarget();
    vi.stubGlobal('window', win);
    try {
      let n = 0;
      const off = subscribePet(() => n++);
      win.dispatchEvent(new Event('wingwing:pet-voice'));
      win.dispatchEvent(Object.assign(new Event('storage'), { key: 'wingwing:pet-voice' }));
      win.dispatchEvent(Object.assign(new Event('storage'), { key: 'wingwing:term' }));
      expect(n).toBe(2);
      off();
      win.dispatchEvent(new Event('wingwing:pet-voice'));
      expect(n).toBe(2);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
