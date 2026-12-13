/**
 * 오늘 할 일 — 하루 기록(dailyLog.ts) · 오늘 몫 계산(dailyPlan.ts) · 화면(TodayPlan.tsx)을 함께 본다.
 * 화면은 브라우저 없이 서버 렌더로 글과 버튼만 확인한다 (누르는 동작과 배치는 e2e 몫).
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { DAILY_STORAGE_KEY, EMPTY_DAY, dayKey, loadDailyLog, recordDaily, resetDailyLog, studyStreak, withDailyEvents, type DailyEvent, type DailyLog, type DayRecord } from './dailyLog';
import { dailyPlan, type DailyPlan, type PlanInput } from './dailyPlan';
import type { ConceptMemory } from './memory';

const DAY = 86_400_000;
/** 쓰는 사람 시간대의 시각 (달은 1부터). 날짜 칸이 넘치면 다음 달로 넘어간다 */
const at = (year: number, month: number, date: number, hour = 12, minute = 0) => new Date(year, month - 1, date, hour, minute).getTime();
const NOW = at(2026, 12, 13, 15);
/** 오늘에서 며칠 전 날의 키 */
const daysAgo = (days: number) => dayKey(at(2026, 12, 13 - days));
const day = (patch: Partial<DayRecord> = {}): DayRecord => ({ ...EMPTY_DAY, ...patch });
const met = (nodeId: string): DailyEvent => ({ kind: 'met', nodeId });
const reviewed = (nodeId: string): DailyEvent => ({ kind: 'reviewed', nodeId });
const recalled = (nodeId: string): DailyEvent => ({ kind: 'recalled', nodeId });
const ids = (prefix: string, length: number) => Array.from({ length }, (_, index) => `${prefix}${index}`);

const memory = (patch: Partial<ConceptMemory> = {}): ConceptMemory => ({
  box: 2, dueAt: NOW + DAY, lastAt: NOW - DAY, misconception: false, seen: 1, right: 1, sure: 1, sureRight: 1, hints: 0, missed: [], ...patch,
});
/** 아직 못 만난 개념 */
const fresh = (nodeId: string, chapterNumber = 1): PlanInput => ({ nodeId, chapterNumber, cleared: false });
/** 만난 개념 (기본은 내일 다시 올 개념) */
const known = (nodeId: string, chapterNumber = 1, patch: Partial<ConceptMemory> = {}): PlanInput => ({ nodeId, chapterNumber, cleared: true, memory: memory(patch) });
const freshMany = (length: number, chapterNumber = 1) => ids(`n${chapterNumber}-`, length).map((id) => fresh(id, chapterNumber));

const store = new Map<string, string>();
const broken = { reads: false, writes: false };
const noop = () => {};
const fakeWindow = {
  localStorage: {
    getItem: (key: string) => { if (broken.reads) throw new Error('읽기 막힘'); return store.get(key) ?? null; },
    setItem: (key: string, value: string) => { if (broken.writes) throw new Error('자리 없음'); store.set(key, value); },
    removeItem: (key: string) => { if (broken.writes) throw new Error('지우기 막힘'); store.delete(key); },
  },
  matchMedia: () => ({ matches: false, addEventListener: noop, removeEventListener: noop }),
  innerWidth: 390, innerHeight: 800, devicePixelRatio: 2, addEventListener: noop, removeEventListener: noop,
};

beforeAll(() => {
  vi.stubGlobal('location', { search: '', href: 'http://localhost/', pathname: '/' });
  vi.stubGlobal('navigator', { userAgent: 'node', maxTouchPoints: 0 });
  vi.stubGlobal('document', { addEventListener: noop, removeEventListener: noop, documentElement: { style: {}, dataset: {} }, body: {} });
  vi.stubGlobal('window', fakeWindow);
});
afterAll(() => vi.unstubAllGlobals());
beforeEach(() => {
  store.clear();
  broken.reads = false;
  broken.writes = false;
});

describe('하루 기록: 날짜 키', () => {
  it('달과 날을 두 자리로 채운다', () => {
    expect(dayKey(at(2026, 1, 5))).toBe('2026-01-05');
    expect(dayKey(at(2026, 12, 13))).toBe('2026-12-13');
    expect(dayKey(at(987, 3, 9))).toBe('0987-03-09');
  });

  it('쓰는 사람 시간대의 달력 날짜로 가른다 (자정 앞뒤)', () => {
    // UTC로 자르면 시간대가 앞선 곳은 새벽이, 뒤진 곳은 밤이 다른 날로 넘어간다
    expect(dayKey(at(2026, 1, 5, 0, 30))).toBe('2026-01-05');
    expect(dayKey(at(2026, 1, 5, 23, 30))).toBe('2026-01-05');
    expect(dayKey(at(2026, 12, 31, 23, 59))).toBe('2026-12-31');
    expect(dayKey(at(2027, 1, 1, 0, 0))).toBe('2027-01-01');
  });
});

describe('하루 기록: 사건 더하기', () => {
  it('같은 개념은 목록마다 한 번만 적는다', () => {
    const log = withDailyEvents({}, [met('a'), met('a'), met('b'), reviewed('c'), reviewed('c'), recalled('d'), recalled('d')], NOW);
    expect(log[dayKey(NOW)]).toEqual({ met: ['a', 'b'], reviewed: ['c'], recalled: ['d'], notesCleared: 0 });
    // 나중에 다시 불러도 늘지 않는다
    const again = withDailyEvents(log, [met('b'), reviewed('c'), recalled('d')], NOW + 60_000);
    expect(again).toBe(log);
  });

  it('오늘 처음 만난 개념은 복습 목록에 넣지 않는다 (백지 복습은 따로 센다)', () => {
    const first = withDailyEvents({}, [met('a')], NOW);
    const later = withDailyEvents(first, [reviewed('a'), reviewed('b'), recalled('a')], NOW + 10 * 60_000);
    expect(later[dayKey(NOW)]).toEqual({ met: ['a'], reviewed: ['b'], recalled: ['a'], notesCleared: 0 });
    // 한 번에 같이 들어와도 같다
    expect(withDailyEvents({}, [met('a'), reviewed('a')], NOW)[dayKey(NOW)]?.reviewed).toEqual([]);
    // 어제 처음 만난 개념을 오늘 다시 겨루면 복습이다
    const nextDay = withDailyEvents(first, [reviewed('a')], NOW + DAY);
    expect(nextDay[dayKey(NOW + DAY)]?.reviewed).toEqual(['a']);
    expect(nextDay[dayKey(NOW)]?.met).toEqual(['a']);
  });

  it('오답 노트에서 뗀 문제 수를 더한다 (잘못된 수는 0으로 친다)', () => {
    const log = withDailyEvents({}, [{ kind: 'note-cleared', count: 2 }, { kind: 'note-cleared', count: 1 }], NOW);
    expect(log[dayKey(NOW)]?.notesCleared).toBe(3);
    const odd = withDailyEvents(log, [{ kind: 'note-cleared', count: -4 }, { kind: 'note-cleared', count: Number.NaN }, { kind: 'note-cleared', count: Number.POSITIVE_INFINITY }, { kind: 'note-cleared', count: 1.9 }], NOW);
    expect(odd[dayKey(NOW)]?.notesCleared).toBe(4);
  });

  it('받은 기록은 건드리지 않고, 바뀐 게 없으면 그대로 돌려준다', () => {
    const before: DailyLog = { [dayKey(NOW)]: day({ met: ['a'] }) };
    const after = withDailyEvents(before, [met('b')], NOW);
    expect(before[dayKey(NOW)]?.met).toEqual(['a']);
    expect(after[dayKey(NOW)]?.met).toEqual(['a', 'b']);
    expect(withDailyEvents(before, [], NOW)).toBe(before);
    expect(withDailyEvents(before, [{ kind: 'note-cleared', count: 0 }, met('')], NOW)).toBe(before);
    // 한 일이 없으면 빈 날을 만들지 않는다
    expect(withDailyEvents({}, [], NOW)).toEqual({});
  });

  it('30일이 넘은 날은 지운다', () => {
    const old: DailyLog = {
      [daysAgo(31)]: day({ met: ['x'] }),
      [daysAgo(30)]: day({ met: ['y'] }),
      [daysAgo(1)]: day({ reviewed: ['z'] }),
    };
    const next = withDailyEvents(old, [met('a')], NOW);
    expect(Object.keys(next).sort()).toEqual([daysAgo(30), daysAgo(1), dayKey(NOW)].sort());
    // 적을 사건이 없어도 지운다
    expect(Object.keys(withDailyEvents(old, [], NOW)).sort()).toEqual([daysAgo(30), daysAgo(1)].sort());
    expect(Object.keys(old)).toHaveLength(3);
  });

  it('개념 목록은 500개까지만 남긴다', () => {
    const log = withDailyEvents({}, [...ids('m', 600).map(met), ...ids('r', 600).map(reviewed), ...ids('c', 600).map(recalled)], NOW);
    const today = log[dayKey(NOW)]!;
    expect(today.met).toHaveLength(500);
    expect(today.reviewed).toHaveLength(500);
    expect(today.recalled).toHaveLength(500);
    expect(today.met[0]).toBe('m0');
    expect(today.met[499]).toBe('m499');
    expect(withDailyEvents(log, [met('one-more')], NOW)).toBe(log);
  });
});

describe('하루 기록: 연속으로 공부한 날', () => {
  it('기록이 없으면 0', () => {
    expect(studyStreak({}, NOW)).toBe(0);
  });

  it('오늘 한 일이 있으면 오늘부터 센다', () => {
    expect(studyStreak({ [daysAgo(0)]: day({ met: ['a'] }) }, NOW)).toBe(1);
    expect(studyStreak({ [daysAgo(0)]: day({ met: ['a'] }), [daysAgo(1)]: day({ reviewed: ['a'] }), [daysAgo(2)]: day({ notesCleared: 1 }) }, NOW)).toBe(3);
  });

  it('오늘 아직 안 했으면 어제까지를 센다', () => {
    const log: DailyLog = { [daysAgo(1)]: day({ recalled: ['a'] }), [daysAgo(2)]: day({ met: ['b'] }) };
    expect(studyStreak(log, NOW)).toBe(2);
    // 자정 직후에도 어제까지 이어진 것으로 본다
    expect(studyStreak(log, at(2026, 12, 13, 0, 1))).toBe(2);
  });

  it('하루라도 빠지면 거기서 끊긴다', () => {
    expect(studyStreak({ [daysAgo(0)]: day({ met: ['a'] }), [daysAgo(2)]: day({ met: ['b'] }), [daysAgo(3)]: day({ met: ['c'] }) }, NOW)).toBe(1);
    expect(studyStreak({ [daysAgo(2)]: day({ met: ['b'] }), [daysAgo(3)]: day({ met: ['c'] }) }, NOW)).toBe(0);
  });

  it('한 일이 없는 날은 세지 않는다', () => {
    expect(studyStreak({ [daysAgo(0)]: day(), [daysAgo(1)]: day({ met: ['a'] }) }, NOW)).toBe(1);
    expect(studyStreak({ [daysAgo(0)]: day({ met: ['a'] }), [daysAgo(1)]: day(), [daysAgo(2)]: day({ met: ['b'] }) }, NOW)).toBe(1);
    expect(studyStreak({ [daysAgo(0)]: day(), [daysAgo(1)]: day() }, NOW)).toBe(0);
  });

  it('달이 바뀌어도 이어서 센다', () => {
    const now = at(2026, 3, 2, 9);
    const log: DailyLog = { '2026-03-02': day({ met: ['a'] }), '2026-03-01': day({ met: ['b'] }), '2026-02-28': day({ met: ['c'] }), '2026-02-27': day({ met: ['d'] }) };
    expect(studyStreak(log, now)).toBe(4);
  });
});

describe('하루 기록: 저장소', () => {
  it('저장된 게 없으면 빈 기록', () => {
    expect(loadDailyLog()).toEqual({});
  });

  it('깨진 값 · 객체가 아닌 값은 버린다', () => {
    for (const raw of ['{', '[1,2]', 'null', '"x"', '42', '', 'true']) {
      store.set(DAILY_STORAGE_KEY, raw);
      expect(loadDailyLog()).toEqual({});
    }
  });

  it('날짜가 아닌 키 · 모양이 다른 날은 버리고 살릴 칸만 살린다', () => {
    store.set(DAILY_STORAGE_KEY, JSON.stringify({
      '2026-12-13': { met: ['a', 'a', 3, '', null, 'b'], reviewed: ['a', 'c'], recalled: 'nope', notesCleared: 2.7, extra: 'x' },
      '2026-12-12': { met: 'abc', reviewed: { 0: 'a' }, recalled: ['r'], notesCleared: -3 },
      '2026-12-11': { notesCleared: '5' },
      '2026-12-10': 'text',
      '2026-12-09': ['a'],
      '2026-12-08': null,
      '2026-12-07': { notesCleared: 4 },
      '2026-13-40': { met: ['a'] },
      '2026-02-31': { met: ['a'] },
      '2026-1-5': { met: ['a'] },
      nope: { met: ['a'] },
      constructor: { met: ['a'] },
    }));
    expect(loadDailyLog()).toEqual({
      // 처음 만난 개념은 복습 목록에서 뺀다
      '2026-12-13': { met: ['a', 'b'], reviewed: ['c'], recalled: [], notesCleared: 2 },
      '2026-12-12': { met: [], reviewed: [], recalled: ['r'], notesCleared: 0 },
      '2026-12-07': { met: [], reviewed: [], recalled: [], notesCleared: 4 },
    });
  });

  it('저장된 목록이 너무 길면 500개까지만 읽는다', () => {
    store.set(DAILY_STORAGE_KEY, JSON.stringify({ '2026-12-13': { met: ids('m', 700) } }));
    expect(loadDailyLog()['2026-12-13']?.met).toHaveLength(500);
  });

  it('적고 다시 읽는다', () => {
    const first = recordDaily([met('a'), { kind: 'note-cleared', count: 1 }], NOW);
    expect(first).toEqual({ [dayKey(NOW)]: { met: ['a'], reviewed: [], recalled: [], notesCleared: 1 } });
    expect(loadDailyLog()).toEqual(first);
    const second = recordDaily([met('a'), reviewed('a'), reviewed('b'), recalled('a')], NOW + 60_000);
    expect(second[dayKey(NOW)]).toEqual({ met: ['a'], reviewed: ['b'], recalled: ['a'], notesCleared: 1 });
    expect(loadDailyLog()).toEqual(second);
  });

  it('적을 때 30일이 넘은 날은 저장소에서도 지운다', () => {
    store.set(DAILY_STORAGE_KEY, JSON.stringify({ [daysAgo(40)]: day({ met: ['old'] }), [daysAgo(3)]: day({ met: ['keep'] }) }));
    recordDaily([met('a')], NOW);
    expect(Object.keys(loadDailyLog()).sort()).toEqual([daysAgo(3), dayKey(NOW)].sort());
  });

  it('깨진 값 위에 적어도 던지지 않고 새로 쌓는다', () => {
    store.set(DAILY_STORAGE_KEY, '{"2026-12-13":');
    expect(recordDaily([met('a')], NOW)).toEqual({ [dayKey(NOW)]: day({ met: ['a'] }) });
    expect(loadDailyLog()[dayKey(NOW)]?.met).toEqual(['a']);
  });

  it('저장을 못 해도 던지지 않고 이번 기록은 돌려준다', () => {
    broken.writes = true;
    expect(recordDaily([met('a')], NOW)[dayKey(NOW)]?.met).toEqual(['a']);
    expect(() => resetDailyLog()).not.toThrow();
    broken.reads = true;
    expect(loadDailyLog()).toEqual({});
    expect(recordDaily([met('b')], NOW)[dayKey(NOW)]?.met).toEqual(['b']);
  });

  it('저장소가 아예 없는 곳에서도 던지지 않는다', () => {
    vi.stubGlobal('window', undefined);
    try {
      expect(loadDailyLog()).toEqual({});
      expect(recordDaily([met('a')], NOW)[dayKey(NOW)]?.met).toEqual(['a']);
      expect(() => resetDailyLog()).not.toThrow();
    } finally {
      vi.stubGlobal('window', fakeWindow);
    }
  });

  it('초기화하면 기록이 없어진다', () => {
    recordDaily([met('a')], NOW);
    expect(store.has(DAILY_STORAGE_KEY)).toBe(true);
    resetDailyLog();
    expect(store.has(DAILY_STORAGE_KEY)).toBe(false);
    expect(loadDailyLog()).toEqual({});
  });
});

describe('오늘 몫', () => {
  /** 오늘에서 며칠 뒤 오전 9시 시험 */
  const examIn = (days: number) => at(2026, 12, 13 + days, 9);
  const numbers = (plan: DailyPlan) => [plan.newTarget, plan.newDone, plan.newLeft, plan.reviewDue, plan.reviewDone, plan.notes, plan.notesCleared];

  it('배우는 날: 못 만난 개념을 시험 전날을 뺀 날 수로 나눈다', () => {
    // 시험 6일 전, 10개 → 5일에 나눠 2개씩
    expect(dailyPlan(freshMany(10), undefined, NOW, examIn(6))).toMatchObject({ phase: 'learn', daysLeft: 6, newTarget: 2, newDone: 0, newLeft: 10 });
    // 11개 → 올림해서 3개
    expect(dailyPlan(freshMany(11), undefined, NOW, examIn(6)).newTarget).toBe(3);
    // 시험 이틀 전 → 오늘 하루에 모두
    expect(dailyPlan(freshMany(10), undefined, NOW, examIn(2))).toMatchObject({ phase: 'learn', daysLeft: 2, newTarget: 10 });
    // 30일 전, 7개 → 하루 1개
    expect(dailyPlan(freshMany(7), undefined, NOW, examIn(30)).newTarget).toBe(1);
  });

  it('배우는 날: 오늘 만난 만큼 목표가 줄어들지 않는다', () => {
    const start = dailyPlan(freshMany(11), undefined, NOW, examIn(6));
    expect(start).toMatchObject({ newTarget: 3, newDone: 0, newLeft: 11, done: false });
    // 2개를 만났다: 남은 9개 + 오늘 2개를 5일로 나눠 그대로 3개
    const entries = [known('n1-0'), known('n1-1'), ...freshMany(11).slice(2)];
    const mid = dailyPlan(entries, day({ met: ['n1-0', 'n1-1'] }), NOW, examIn(6));
    expect(mid).toMatchObject({ newTarget: 3, newDone: 2, newLeft: 9, done: false });
    // 3개째를 만나면 새 개념 몫은 끝
    const end = dailyPlan([known('n1-2'), ...entries.filter((entry) => entry.nodeId !== 'n1-2')], day({ met: ['n1-0', 'n1-1', 'n1-2'] }), NOW, examIn(6));
    expect(end).toMatchObject({ newTarget: 3, newDone: 3, newLeft: 8, done: true });
  });

  it('시험 전날: 남은 새 개념이 모두 오늘 몫이다', () => {
    const entries = [known('a'), known('b'), known('c'), ...freshMany(4)];
    expect(dailyPlan(entries, day({ met: ['a', 'b', 'c'] }), NOW, examIn(1))).toMatchObject({ phase: 'wrap-up', daysLeft: 1, newTarget: 7, newDone: 3, newLeft: 4, done: false });
    // 밤 11시에 내일 아침 시험도 전날이다 (달력 날짜로 센다)
    expect(dailyPlan(freshMany(4), undefined, at(2026, 12, 13, 23), examIn(1))).toMatchObject({ phase: 'wrap-up', daysLeft: 1, newTarget: 4 });
  });

  it('시험 날: 새 개념을 청하지 않는다', () => {
    expect(dailyPlan(freshMany(6), undefined, NOW, examIn(0))).toMatchObject({ phase: 'exam-day', daysLeft: 0, newTarget: 0, newDone: 0, newLeft: 6, done: true });
    expect(dailyPlan([known('a'), known('b'), ...freshMany(4)], day({ met: ['a', 'b'] }), NOW, examIn(0))).toMatchObject({ phase: 'exam-day', newTarget: 2, newDone: 2, done: true });
    // 시험 시각이 지났어도 그날은 하루 내내 시험 날이다
    expect(dailyPlan(freshMany(6), undefined, at(2026, 12, 13, 22), examIn(0)).phase).toBe('exam-day');
  });

  it('시험 날짜가 없거나 지났으면 하루 5개까지', () => {
    expect(dailyPlan(freshMany(12), undefined, NOW)).toMatchObject({ phase: 'open', daysLeft: null, newTarget: 5, newLeft: 12 });
    expect(dailyPlan(freshMany(3), undefined, NOW)).toMatchObject({ phase: 'open', newTarget: 3 });
    expect(dailyPlan(freshMany(12), undefined, NOW, examIn(-1))).toMatchObject({ phase: 'open', daysLeft: null, newTarget: 5 });
    expect(dailyPlan(freshMany(12), undefined, NOW, Number.NaN)).toMatchObject({ phase: 'open', daysLeft: null, newTarget: 5 });
    // 3개 중 2개를 만난 뒤에도 목표는 3개
    expect(dailyPlan([known('a'), known('b'), fresh('c')], day({ met: ['a', 'b'] }), NOW)).toMatchObject({ newTarget: 3, newDone: 2, newLeft: 1, done: false });
    // 5개를 넘겨 만나도 목표는 5개
    expect(dailyPlan(freshMany(6), day({ met: ids('m', 6) }), NOW)).toMatchObject({ newTarget: 5, newDone: 6, done: true });
  });

  it('못 만난 개념은 기억 기록도 없고 깬 적도 없는 개념이다', () => {
    const entries: PlanInput[] = [
      fresh('a', 3),
      fresh('b', 2),
      { nodeId: 'c', chapterNumber: 1, cleared: true },
      { nodeId: 'd', chapterNumber: 1, cleared: false, memory: memory() },
      known('e', 1),
    ];
    const plan = dailyPlan(entries, undefined, NOW);
    expect(plan.newLeft).toBe(2);
    // 이어 갈 장은 못 만난 개념이 남은 가장 앞 장
    expect(plan.nextChapter).toBe(2);
    expect(dailyPlan(entries.slice(2), undefined, NOW).nextChapter).toBeUndefined();
    expect('nextChapter' in dailyPlan(entries.slice(2), undefined, NOW)).toBe(false);
  });

  it('지금 복습할 개념과 오늘 복습한 개념을 센다', () => {
    const entries: PlanInput[] = [
      known('due', 1, { dueAt: NOW - 1 }),
      known('due-now', 1, { dueAt: NOW }),
      known('later', 1, { dueAt: NOW + 1 }),
      // 기록 없이 깨 둔 개념은 첫 점검 대상
      { nodeId: 'cleared-only', chapterNumber: 1, cleared: true },
      fresh('new'),
    ];
    const plan = dailyPlan(entries, day({ reviewed: ['a', 'b'], recalled: ['b', 'c'] }), NOW);
    expect(plan.reviewDue).toBe(3);
    // 복습 2개 + 백지 복습 2개, 겹친 하나는 한 번만
    expect(plan.reviewDone).toBe(3);
  });

  it('오답 노트는 부르는 쪽이 준 수를 그대로 쓰고, 잘못된 수는 0으로 친다', () => {
    expect(dailyPlan([], day({ notesCleared: 2 }), NOW, undefined, 4)).toMatchObject({ notes: 4, notesCleared: 2, done: false });
    expect(dailyPlan([], undefined, NOW, undefined, -3).notes).toBe(0);
    expect(dailyPlan([], undefined, NOW, undefined, Number.NaN).notes).toBe(0);
    expect(dailyPlan([], undefined, NOW, undefined, 2.8).notes).toBe(2);
    expect(dailyPlan([], day({ notesCleared: Number.NaN }), NOW).notesCleared).toBe(0);
  });

  it('오늘 몫을 다 했다 = 새 개념 목표 + 복습 없음 + 오답 노트 없음', () => {
    const settled = [known('a'), known('b')];
    const today = day({ met: ['a', 'b'] });
    expect(dailyPlan(settled, today, NOW, examIn(6)).done).toBe(true);
    // 새 개념 목표가 남았다
    expect(dailyPlan([...settled, ...freshMany(20)], today, NOW, examIn(6))).toMatchObject({ newTarget: 5, newDone: 2, done: false });
    // 복습할 개념이 있다
    expect(dailyPlan([known('a', 1, { dueAt: NOW - 1 }), known('b')], today, NOW, examIn(6))).toMatchObject({ reviewDue: 1, done: false });
    // 오답 노트가 남았다
    expect(dailyPlan(settled, today, NOW, examIn(6), 1).done).toBe(false);
  });

  it('개념이 하나도 없어도 숫자가 깨지지 않는다', () => {
    for (const examAt of [undefined, examIn(0), examIn(1), examIn(2), examIn(9), examIn(-3), Number.NaN, Number.POSITIVE_INFINITY]) {
      for (const today of [undefined, day(), day({ met: ['a'], reviewed: ['b'], recalled: ['b'], notesCleared: 1 })]) {
        const plan = dailyPlan([], today, NOW, examAt);
        for (const value of numbers(plan)) {
          expect(Number.isFinite(value)).toBe(true);
          expect(value).toBeGreaterThanOrEqual(0);
        }
        expect(plan.daysLeft === null || plan.daysLeft >= 0).toBe(true);
      }
    }
    expect(dailyPlan([], undefined, NOW)).toEqual({ phase: 'open', daysLeft: null, newTarget: 0, newDone: 0, newLeft: 0, reviewDue: 0, reviewDone: 0, notes: 0, notesCleared: 0, done: true });
    expect(dailyPlan([], undefined, NOW, examIn(5))).toMatchObject({ phase: 'learn', daysLeft: 5, newTarget: 0, done: true });
  });
});

describe('오늘 할 일 화면 그려 보기', () => {
  const textOf = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ');
  const buttonsOf = (html: string) => [...html.matchAll(/<button[^>]*>([\s\S]*?)<\/button>/g)].map((match) => textOf(match[1]!).trim());
  const examAt = at(2026, 12, 19, 9);
  const render = async (plan: DailyPlan, streak: number, handlers: { onStartNew?: () => void; onStartRecall?: () => void } = { onStartNew: noop, onStartRecall: noop }) => {
    const { TodayPlan } = await import('./TodayPlan');
    return renderToString(createElement(TodayPlan, { plan, streak, onStartReview: noop, onStartNotes: noop, ...handlers }));
  };

  it('배우는 날, 하는 중: 세 줄에 지금까지 한 만큼과 버튼이 나온다', async () => {
    // 2장 개념 9개가 남았고 오늘 2개를 만났다. 복습할 개념 4개, 오답 노트 2문제
    const entries: PlanInput[] = [
      known('a'), known('b'),
      ...ids('due', 4).map((id) => known(id, 1, { dueAt: NOW - 1 })),
      ...freshMany(9, 2),
    ];
    const plan = dailyPlan(entries, day({ met: ['a', 'b'], reviewed: ['x'], notesCleared: 1 }), NOW, examAt, 2);
    expect(plan).toMatchObject({ phase: 'learn', daysLeft: 6, newTarget: 3, newDone: 2, nextChapter: 2, reviewDue: 4, reviewDone: 1, notes: 2, done: false });
    const html = await render(plan, 3);
    const text = textOf(html);
    expect(text).toContain('시험까지 6일 · 오늘 몫');
    expect(text).toContain('3일째 이어 가는 중');
    expect(text).toContain('새 개념 만나기');
    expect(text).toContain('2/3개 · 2장에서 이어 가요');
    expect(text).toContain('지금 4개 · 오늘 1개 했어요');
    expect(text).toContain('2문제 남음 · 오늘 1문제 뗐어요');
    expect(text).not.toContain('오늘 몫을 다 했어요');
    expect(buttonsOf(html)).toEqual(['지도로 가기', '복습 시작', '백지 복습', '다시 풀기']);
    // 강조 버튼은 복습 하나
    expect(html.match(/ui-button primary/g)).toHaveLength(1);
    expect(html).toMatch(/ui-button primary[^>]*aria-label="복습 시작 \(지금 4개\)"/);
    // 진행 막대 셋: 새 개념 2/3, 복습 1/5, 오답 노트 1/3
    expect(html.match(/role="progressbar"/g)).toHaveLength(3);
    expect(html).toMatch(/aria-label="오늘 새로 만난 개념"[^>]*aria-valuemax="3"[^>]*aria-valuenow="2"/);
    expect(html).toMatch(/aria-label="오늘 복습한 개념"[^>]*aria-valuemax="5"[^>]*aria-valuenow="1"/);
    // 아직 끝난 줄이 없다
    expect(html).not.toContain('mm-today-mark is-done');
  });

  it('부르는 쪽이 주지 않은 버튼은 숨긴다', async () => {
    const plan = dailyPlan([...freshMany(9, 2), known('due', 1, { dueAt: NOW - 1 })], undefined, NOW, examAt, 1);
    const html = await render(plan, 1, {});
    expect(buttonsOf(html)).toEqual(['복습 시작', '다시 풀기']);
    // 하루만 한 것은 이어 가는 중이라고 하지 않는다
    expect(textOf(html)).not.toContain('이어 가는 중');
  });

  it('오늘 몫을 다 한 날: 차분한 마무리 글만 나오고 시작 버튼이 없다', async () => {
    const plan = dailyPlan([known('a'), known('b'), known('c')], day({ met: ['a', 'b', 'c'], reviewed: ['x', 'y'], notesCleared: 2 }), NOW, examAt, 0);
    expect(plan).toMatchObject({ newTarget: 1, newDone: 3, newLeft: 0, reviewDue: 0, notes: 0, done: true });
    const html = await render(plan, 5);
    const text = textOf(html);
    expect(text).toContain("오늘 몫을 다 했어요. 내일 다시 올 개념은 '기억 상태'에서 볼 수 있어요.");
    // 몫보다 많이 만난 날은 '3/1개' 대신 만난 수와 몫을 따로 적는다
    expect(text).toContain('3개 만났어요 · 오늘 몫 1개 · 모든 개념을 한 번씩 만났어요');
    expect(text).toContain('지금 복습할 개념이 없어요 · 오늘 2개 했어요');
    expect(text).toContain('남은 문제가 없어요 · 오늘 2문제 뗐어요');
    expect(text).toContain('5일째 이어 가는 중');
    expect(text).not.toContain('!');
    // 백지 복습만 남는다 (지도 · 복습 시작 · 다시 풀기는 할 게 없다)
    expect(buttonsOf(html)).toEqual(['백지 복습']);
    expect(html).not.toContain('ui-button primary');
    expect(html.match(/mm-today-mark is-done/g)).toHaveLength(3);
    // 목표를 넘겨도 막대 값은 최대를 넘지 않는다
    expect(html).toMatch(/aria-label="오늘 새로 만난 개념"[^>]*aria-valuemax="1"[^>]*aria-valuenow="1"/);
  });

  it('모든 개념을 만났고 오늘 새로 만난 게 없으면 그 사실만 적는다', async () => {
    const html = await render(dailyPlan([known('a'), known('b')], undefined, NOW, examAt), 0, {});
    const text = textOf(html);
    expect(text).toContain('새 개념 만나기 모든 개념을 한 번씩 만났어요');
    expect(text).not.toContain('0/0개');
    expect(buttonsOf(html)).toEqual([]);
    expect(html).not.toContain('role="progressbar"');
  });

  it('시험 전날과 시험 날: 복습을 앞세우는 글이 나오고, 시험 날에는 새 개념 줄이 없다', async () => {
    const entries = [...freshMany(4, 3), known('due', 1, { dueAt: NOW - 1 })];
    const eve = textOf(await render(dailyPlan(entries, undefined, NOW, at(2026, 12, 14, 9)), 0));
    expect(eve).toContain('시험 전날이에요. 새 개념보다 복습을 먼저 해요');
    expect(eve).toContain('0/4개 · 3장에서 이어 가요');

    const examDay = await render(dailyPlan(entries, undefined, NOW, at(2026, 12, 13, 18)), 0);
    expect(textOf(examDay)).toContain('오늘 시험이에요. 착각과 오답 노트만 가볍게 봐요');
    expect(textOf(examDay)).not.toContain('새 개념 만나기');
    expect(buttonsOf(examDay)).toEqual(['복습 시작', '백지 복습']);

    const open = textOf(await render(dailyPlan(entries, undefined, NOW), 0));
    expect(open).toContain('오늘 몫');
    expect(open).not.toContain('시험');
    expect(open).toContain('0/4개 · 3장에서 이어 가요');
  });
});
