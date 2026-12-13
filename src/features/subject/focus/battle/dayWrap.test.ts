/**
 * 오늘 마무리 — 요약 규칙(dayWrap.ts) · 하루 한 줄 저장(dayNotes.ts) · 창과 띠가 오류 없이 그려지는지(DayWrap.tsx)를 본다.
 * 화면은 브라우저 없이 서버 렌더로만 본다 (누르는 동작과 배치는 e2e 몫).
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { bioNewSubject } from '../../../../data/mock/bioFixture';
import type { SubjectSnapshot } from '../../../../types/schema';
import { gameChapters } from '../game';
import type { ReviewConcept } from './adapter';
import { dayKey, studyStreak, type DailyLog, type DayRecord } from './dailyLog';
import { DAY_NOTE_MAX, DAY_NOTES_KEEP, DAY_NOTES_STORAGE_KEY, lastNoteBefore, loadDayNotes, resetDayNotes, saveDayNote, tidyDayNote, type DayNotes } from './dayNotes';
import { dayWrap, reflectionPrompt, wrapHeadline, type DayWrapSummary } from './dayWrap';
import type { ConceptMemory, MemoryBook } from './memory';
import { reviewEntries } from './review';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
/** 쓰는 사람 시간대의 시각 (달은 1부터) */
const at = (year: number, month: number, day: number, hour = 0, minute = 0, second = 0, ms = 0) => new Date(year, month - 1, day, hour, minute, second, ms).getTime();
/** 2026-12-13 밤 9시 */
const NOW = at(2026, 12, 13, 21);
const memory = (patch: Partial<ConceptMemory>): ConceptMemory => ({
  box: 2, dueAt: NOW + 3 * 24 * HOUR, lastAt: NOW - HOUR, misconception: false, seen: 1, right: 1, sure: 1, sureRight: 1, hints: 0, missed: [], ...patch,
});
const day = (patch: Partial<DayRecord>): DayRecord => ({ met: [], reviewed: [], recalled: [], notesCleared: 0, ...patch });
const textOf = (html: string) => html
  .replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#x27;/g, '\'').replace(/&amp;/g, '&');
const noop = () => {};

const bio = bioNewSubject('bio-new');
const snapshot = {
  subject: { id: 'bio-new', name: '생명과학 NEW' },
  nodes: bio.nodes,
  blocks: bio.blocks,
  revisions: Object.fromEntries(bio.revisions.map((r) => [r.blockId, r])),
  quizzes: bio.quizzes,
} as unknown as SubjectSnapshot;
const pool: ReviewConcept[] = gameChapters(snapshot, 'ttak').flatMap((entry) => entry.units.flatMap((unit) => unit.nodes
  .filter((node) => !node.out)
  .map((node) => ({ node, quizzes: entry.quizzes.get(node.id) ?? [], chapterNumber: entry.number }))
  .filter((concept) => concept.quizzes.length > 0 || Boolean(concept.node.game?.ox.length))));
const ids = pool.map((concept) => concept.node.id);
const id = (index: number) => ids[index]!;
const titleOf = (index: number) => pool[index]!.node.title;
const entriesOf = (book: MemoryBook, cleared: readonly string[] = []) => reviewEntries(pool, book, new Set(cleared.map((nodeId) => `node:${nodeId}`)));
const idsOf = (list: readonly { nodeId: string }[]) => list.map((concept) => concept.nodeId);

const store = new Map<string, string>();
const storage = {
  getItem: (key: string) => store.get(key) ?? null,
  setItem: (key: string, value: string) => { store.set(key, value); },
  removeItem: (key: string) => { store.delete(key); },
};
beforeAll(() => {
  vi.stubGlobal('location', { search: '', href: 'http://localhost/', pathname: '/' });
  vi.stubGlobal('navigator', { userAgent: 'node', maxTouchPoints: 0 });
  vi.stubGlobal('document', { addEventListener: noop, removeEventListener: noop, documentElement: { style: {}, dataset: {} }, body: {} });
  vi.stubGlobal('window', {
    localStorage: storage,
    matchMedia: () => ({ matches: false, addEventListener: noop, removeEventListener: noop }),
    innerWidth: 390, innerHeight: 800, devicePixelRatio: 2, addEventListener: noop, removeEventListener: noop,
  });
});
afterAll(() => vi.unstubAllGlobals());

describe('오늘 마무리 요약 (dayWrap)', () => {
  it('자료에 개념이 넉넉히 있다', () => {
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.length).toBeGreaterThan(20);
  });

  it('새로 만난 개념과 복습한 개념을 가르고, 겹친 것과 모르는 id는 뺀다', () => {
    const book: MemoryBook = { [id(0)]: memory({ box: 1 }), [id(2)]: memory({ box: 3, misconception: true }) };
    const log: DailyLog = {
      [dayKey(NOW)]: day({
        met: [id(1), 'ghost-met', id(0), id(1)],
        // id(0)은 오늘 만난 개념이라 복습에서 빠지고, id(2)는 복습과 백지 복습에 다 있어도 한 번만 센다
        reviewed: [id(2), id(0), 'ghost-reviewed'],
        recalled: [id(3), id(2), id(1), id(3)],
        notesCleared: 2,
      }),
      // 다른 날 기록은 세지 않는다
      [dayKey(at(2026, 12, 12, 21))]: day({ met: [id(5)], reviewed: [id(6)] }),
    };
    const summary = dayWrap(entriesOf(book), log, NOW);
    expect(idsOf(summary.met)).toEqual([id(1), id(0)]);
    expect(idsOf(summary.reviewed)).toEqual([id(2), id(3)]);
    expect(summary.notesCleared).toBe(2);
    expect(summary.active).toBe(true);
    // 기억 기록이 있는 개념은 단계 · 착각 · 다음 복습 때를 옮겨 적고, 없는 개념은 0단계에 때가 없다
    expect(summary.met[1]).toEqual({ nodeId: id(0), title: titleOf(0), chapterNumber: pool[0]!.chapterNumber, box: 1, misconception: false, dueAt: book[id(0)]!.dueAt });
    expect(summary.met[0]).toEqual({ nodeId: id(1), title: titleOf(1), chapterNumber: pool[1]!.chapterNumber, box: 0, misconception: false });
    expect(summary.reviewed[0]).toMatchObject({ box: 3, misconception: true });
  });

  it('오늘 한 일이 없으면 active가 아니다. 모르는 id뿐이어도 그렇고, 오답 노트만 떼어도 한 일이다', () => {
    const entries = entriesOf({});
    expect(dayWrap(entries, {}, NOW)).toMatchObject({ active: false, met: [], reviewed: [], notesCleared: 0, shaky: [], dueTomorrow: 0, dueNow: 0, streak: 0 });
    // 어제만 한 날
    expect(dayWrap(entries, { [dayKey(at(2026, 12, 12, 21))]: day({ met: [id(0)] }) }, NOW).active).toBe(false);
    expect(dayWrap(entries, { [dayKey(NOW)]: day({ met: ['ghost'], reviewed: ['gone'] }) }, NOW).active).toBe(false);
    expect(dayWrap(entries, { [dayKey(NOW)]: day({ notesCleared: 1 }) }, NOW)).toMatchObject({ active: true, notesCleared: 1 });
    // 잘못된 수는 0으로 친다
    expect(dayWrap(entries, { [dayKey(NOW)]: day({ notesCleared: Number.NaN }) }, NOW)).toMatchObject({ active: false, notesCleared: 0 });
    expect(dayWrap(entries, { [dayKey(NOW)]: day({ notesCleared: -3 }) }, NOW)).toMatchObject({ active: false, notesCleared: 0 });
  });

  it('흔들리는 개념: 오늘 겨룬 것 가운데 1단계이거나 착각인 것만, 착각부터, 많아야 5개', () => {
    const book: MemoryBook = {
      [id(0)]: memory({ box: 1 }),
      [id(1)]: memory({ box: 3, misconception: true }),
      [id(2)]: memory({ box: 2 }),
      [id(3)]: memory({ box: 1, misconception: true }),
      // id(4)는 기억 기록이 없다
      [id(5)]: memory({ box: 1 }),
      [id(6)]: memory({ box: 1 }),
      [id(7)]: memory({ box: 1 }),
      [id(8)]: memory({ box: 4 }),
      // 오늘 겨루지 않은 개념은 약해도 넣지 않는다
      [id(9)]: memory({ box: 1, misconception: true }),
    };
    const log: DailyLog = { [dayKey(NOW)]: day({ met: [id(0), id(1), id(2), id(3), id(4)], reviewed: [id(5), id(6)], recalled: [id(7), id(8)] }) };
    const summary = dayWrap(entriesOf(book), log, NOW);
    expect(idsOf(summary.shaky)).toEqual([id(3), id(1), id(0), id(5), id(6)]);
    expect(summary.shaky[0]).toMatchObject({ box: 1, misconception: true });
    // 5개가 안 되면 있는 만큼만
    const few = dayWrap(entriesOf(book), { [dayKey(NOW)]: day({ met: [id(2), id(4)], reviewed: [id(8), id(7)] }) }, NOW);
    expect(idsOf(few.shaky)).toEqual([id(7)]);
    expect(dayWrap(entriesOf(book), { [dayKey(NOW)]: day({ met: [id(2)], reviewed: [id(8)] }) }, NOW).shaky).toEqual([]);
  });

  it('내일 복습할 때가 오는 개념: 지금보다 뒤이고 다음 날이 끝나기 전인 것만 센다 (하루 길이가 다른 날에도)', () => {
    // 밤 11시 반 · 자정 직후 · 서머타임이 끝나는 날 전날(미국) · 시작하는 날 전날(미국)
    const cases = [
      { now: at(2026, 12, 13, 23, 30), last: at(2026, 12, 14, 23, 59, 59, 999), over: at(2026, 12, 15) },
      { now: at(2026, 12, 14, 0, 5), last: at(2026, 12, 15, 23, 59, 59, 999), over: at(2026, 12, 16) },
      { now: at(2026, 10, 31, 23, 30), last: at(2026, 11, 1, 23, 59, 59, 999), over: at(2026, 11, 2) },
      { now: at(2026, 3, 7, 23, 30), last: at(2026, 3, 8, 23, 59, 59, 999), over: at(2026, 3, 9) },
      // 달과 해가 넘어가는 날
      { now: at(2026, 12, 31, 12), last: at(2027, 1, 1, 23, 59, 59, 999), over: at(2027, 1, 2) },
    ];
    for (const { now, last, over } of cases) {
      const book: MemoryBook = {
        [id(0)]: memory({ dueAt: now - HOUR }),
        [id(1)]: memory({ dueAt: now }),
        [id(2)]: memory({ dueAt: now + 1 }),
        [id(3)]: memory({ dueAt: now + 10 * MINUTE }),
        [id(4)]: memory({ dueAt: last }),
        [id(5)]: memory({ dueAt: over }),
        [id(6)]: memory({ dueAt: over + 5 * 24 * HOUR }),
      };
      // 기억 기록 없이 깨기만 한 개념(첫 점검 대상)은 어느 쪽에도 세지 않는다
      const summary = dayWrap(entriesOf(book, [id(7), id(8)]), {}, now);
      expect(summary.dueNow, new Date(now).toString()).toBe(2);
      expect(summary.dueTomorrow, new Date(now).toString()).toBe(3);
    }
  });

  it('연속으로 공부한 날 수는 하루 기록에서 그대로 가져온다', () => {
    const untilYesterday: DailyLog = {
      [dayKey(at(2026, 12, 11, 9))]: day({ met: [id(0)] }),
      [dayKey(at(2026, 12, 12, 9))]: day({ notesCleared: 1 }),
    };
    const log: DailyLog = { ...untilYesterday, [dayKey(NOW)]: day({ reviewed: [id(0)] }) };
    expect(dayWrap(entriesOf({}), log, NOW).streak).toBe(3);
    expect(dayWrap(entriesOf({}), log, NOW).streak).toBe(studyStreak(log, NOW));
    // 오늘 아직 안 했어도 어제까지 이어 온 날 수
    expect(dayWrap(entriesOf({}), untilYesterday, NOW)).toMatchObject({ active: false, streak: 2 });
  });
});

describe('마무리 창의 글 (wrapHeadline · reflectionPrompt)', () => {
  const concept = (nodeId: string, title: string) => ({ nodeId, title, chapterNumber: 7, box: 1, misconception: false, dueAt: NOW });
  const summary = (patch: Partial<DayWrapSummary>): DayWrapSummary => ({ active: true, met: [], reviewed: [], notesCleared: 0, shaky: [], dueTomorrow: 0, dueNow: 0, streak: 0, ...patch });

  it('맨 위 한 줄: 0인 것은 말하지 않는다', () => {
    const a = concept('a', '세포막');
    const b = concept('b', '삼투');
    const c = concept('c', '효소');
    expect(wrapHeadline(summary({ met: [a, b], reviewed: [c] }))).toBe('오늘 새 개념 2개를 만나고 1개를 복습했어요');
    expect(wrapHeadline(summary({ met: [a, b], reviewed: [c], notesCleared: 3 }))).toBe('오늘 새 개념 2개를 만나고 1개를 복습했어요 · 오답 노트 3문제를 뗐어요');
    expect(wrapHeadline(summary({ met: [a] }))).toBe('오늘 새 개념 1개를 만났어요');
    expect(wrapHeadline(summary({ reviewed: [b, c] }))).toBe('오늘 개념 2개를 복습했어요');
    expect(wrapHeadline(summary({ reviewed: [b], notesCleared: 1 }))).toBe('오늘 개념 1개를 복습했어요 · 오답 노트 1문제를 뗐어요');
    expect(wrapHeadline(summary({ notesCleared: 4 }))).toBe('오늘 오답 노트 4문제를 뗐어요');
    expect(wrapHeadline(summary({ active: false }))).toBe('오늘은 아직 남은 기록이 없어요.');
  });

  it('되돌아보기 물음: 흔들리는 개념이 있으면 첫 번째 이름으로, 없으면 일반 물음, 한 일이 없으면 더 넓은 물음', () => {
    const shaky = [concept('a', '세포막의 선택적 투과성'), concept('b', '삼투')];
    expect(reflectionPrompt(summary({ shaky }))).toBe('‘세포막의 선택적 투과성’에서 무엇이 헷갈렸는지 한 줄로 적어 보세요.');
    expect(reflectionPrompt(summary({ met: shaky }))).toBe('오늘 공부한 것 가운데 가장 헷갈린 것을 한 줄로 적어 보세요.');
    expect(reflectionPrompt(summary({ active: false }))).toBe('오늘 떠오르는 것을 한 줄로 적어 보세요.');
  });
});

describe('하루 한 줄 저장 (dayNotes)', () => {
  beforeEach(() => store.clear());
  const stored = () => JSON.parse(store.get(DAY_NOTES_STORAGE_KEY) ?? 'null') as unknown;

  it('오늘 한 줄을 적고 다시 읽는다. 같은 날 다시 적으면 덮어쓴다', () => {
    expect(loadDayNotes()).toEqual({});
    expect(saveDayNote('삼투와 확산의 차이', NOW)).toEqual({ '2026-12-13': '삼투와 확산의 차이' });
    expect(loadDayNotes()).toEqual({ '2026-12-13': '삼투와 확산의 차이' });
    // 같은 날 밤늦게 다시 적는다
    expect(saveDayNote('능동 수송에 ATP가 쓰이는 까닭', at(2026, 12, 13, 23, 59))).toEqual({ '2026-12-13': '능동 수송에 ATP가 쓰이는 까닭' });
    // 자정이 지나면 다음 날 것으로 따로 남는다
    expect(saveDayNote('효소와 기질', at(2026, 12, 14, 0, 1))).toEqual({ '2026-12-13': '능동 수송에 ATP가 쓰이는 까닭', '2026-12-14': '효소와 기질' });
    expect(stored()).toEqual({ '2026-12-13': '능동 수송에 ATP가 쓰이는 까닭', '2026-12-14': '효소와 기질' });
  });

  it('앞뒤 공백과 줄바꿈을 정리하고 정해진 글자 수에서 자른다', () => {
    expect(saveDayNote('  삼투는\n\n물이   이동한다\t(용질 아님)  \n', NOW)).toEqual({ '2026-12-13': '삼투는 물이 이동한다 (용질 아님)' });
    const long = saveDayNote('가'.repeat(DAY_NOTE_MAX + 50), NOW)['2026-12-13']!;
    expect(long).toBe('가'.repeat(DAY_NOTE_MAX));
    expect(loadDayNotes()['2026-12-13']).toHaveLength(DAY_NOTE_MAX);
    // 딱 맞는 길이는 그대로, 자른 끝에 남은 공백은 뗀다
    expect(tidyDayNote('나'.repeat(DAY_NOTE_MAX))).toHaveLength(DAY_NOTE_MAX);
    expect(tidyDayNote(`${'다'.repeat(DAY_NOTE_MAX - 1)} 라`)).toBe('다'.repeat(DAY_NOTE_MAX - 1));
    // 두 칸짜리 글자(이모지)를 반으로 가르지 않는다
    const cut = tidyDayNote(`${'마'.repeat(DAY_NOTE_MAX - 1)}😀`);
    expect(cut).toBe('마'.repeat(DAY_NOTE_MAX - 1));
    expect(tidyDayNote(`${'바'.repeat(DAY_NOTE_MAX - 2)}😀사`)).toBe(`${'바'.repeat(DAY_NOTE_MAX - 2)}😀`);
  });

  it('빈 글이면 오늘 것을 지운다 (다른 날 것은 그대로)', () => {
    saveDayNote('어제 적은 줄', at(2026, 12, 12, 22));
    saveDayNote('오늘 적은 줄', NOW);
    expect(saveDayNote('   \n ', NOW)).toEqual({ '2026-12-12': '어제 적은 줄' });
    expect(loadDayNotes()).toEqual({ '2026-12-12': '어제 적은 줄' });
    // 지울 게 없어도 던지지 않고, 남은 게 없으면 저장소 칸도 비운다
    expect(saveDayNote('', NOW)).toEqual({ '2026-12-12': '어제 적은 줄' });
    expect(saveDayNote('', at(2026, 12, 12, 23))).toEqual({});
    expect(store.has(DAY_NOTES_STORAGE_KEY)).toBe(false);
  });

  it('최근 날부터 정해진 날 수만 남긴다', () => {
    const total = DAY_NOTES_KEEP + 5;
    let notes: DayNotes = {};
    // 10월 20일부터 하루에 한 줄씩 (서머타임이 없는 곳이든 있는 곳이든 달력 날짜로 넘긴다)
    for (let index = 0; index < total; index += 1) notes = saveDayNote(`${index}번째 줄`, new Date(2026, 9, 20 + index, 22).getTime());
    const keys = Object.keys(notes).sort();
    expect(keys).toHaveLength(DAY_NOTES_KEEP);
    expect(keys[0]).toBe(dayKey(new Date(2026, 9, 20 + 5, 22).getTime()));
    expect(keys.at(-1)).toBe(dayKey(new Date(2026, 9, 20 + total - 1, 22).getTime()));
    expect(Object.keys(loadDayNotes())).toHaveLength(DAY_NOTES_KEEP);
    // 드문드문 남긴 줄도 날 수로 센다 (오래됐다고 버리지 않는다)
    store.clear();
    saveDayNote('석 달 전 줄', at(2026, 9, 1, 22));
    expect(saveDayNote('오늘 줄', NOW)).toEqual({ '2026-09-01': '석 달 전 줄', '2026-12-13': '오늘 줄' });
  });

  it('잘못 저장된 값은 버리고 살릴 것만 살린다. 던지지 않는다', () => {
    for (const raw of ['', '{', 'null', '[]', '"글"', '42', '{"notes":[]}']) {
      store.set(DAY_NOTES_STORAGE_KEY, raw);
      expect(loadDayNotes(), raw).toEqual({});
    }
    store.set(DAY_NOTES_STORAGE_KEY, JSON.stringify({
      '2026-12-10': '  살릴\n줄  ',
      '2026-12-11': 7,
      '2026-12-12': '   ',
      '2026-02-31': '없는 날짜',
      '2026-1-5': '모양이 다른 키',
      어제: '날짜가 아닌 키',
      '2026-12-09': ['배열'],
      '2026-12-08': null,
      '2026-12-07': '가'.repeat(DAY_NOTE_MAX + 20),
    }));
    expect(loadDayNotes()).toEqual({ '2026-12-07': '가'.repeat(DAY_NOTE_MAX), '2026-12-10': '살릴 줄' });
    // 잘못된 값이 있던 자리에 새로 적으면 살린 것만 다시 적는다
    expect(saveDayNote('오늘 줄', NOW)).toEqual({ '2026-12-07': '가'.repeat(DAY_NOTE_MAX), '2026-12-10': '살릴 줄', '2026-12-13': '오늘 줄' });
    expect(stored()).toEqual({ '2026-12-07': '가'.repeat(DAY_NOTE_MAX), '2026-12-10': '살릴 줄', '2026-12-13': '오늘 줄' });
  });

  it('저장소를 못 쓰는 곳에서도 던지지 않는다', () => {
    const broken = () => { throw new Error('저장소 없음'); };
    vi.stubGlobal('window', { localStorage: { getItem: broken, setItem: broken, removeItem: broken } });
    try {
      expect(loadDayNotes()).toEqual({});
      expect(saveDayNote('오늘 줄', NOW)).toEqual({ '2026-12-13': '오늘 줄' });
      expect(saveDayNote('', NOW)).toEqual({});
      expect(() => resetDayNotes()).not.toThrow();
    } finally {
      vi.stubGlobal('window', { localStorage: storage });
    }
    // 읽기는 되는데 쓰기만 막힌 곳 (용량 초과): 이번 결과는 돌려주고 저장된 값은 그대로다
    saveDayNote('먼저 적은 줄', at(2026, 12, 12, 22));
    vi.stubGlobal('window', { localStorage: { ...storage, setItem: broken } });
    try {
      expect(saveDayNote('오늘 줄', NOW)).toEqual({ '2026-12-12': '먼저 적은 줄', '2026-12-13': '오늘 줄' });
    } finally {
      vi.stubGlobal('window', { localStorage: storage });
    }
    expect(loadDayNotes()).toEqual({ '2026-12-12': '먼저 적은 줄' });
  });

  it('지난번에 남긴 한 줄: 오늘 것은 건너뛰고 그 앞의 가장 최근 날을 고른다', () => {
    expect(lastNoteBefore({}, NOW)).toBeUndefined();
    expect(lastNoteBefore({ '2026-12-13': '오늘 줄' }, NOW)).toBeUndefined();
    const notes = { '2026-12-13': '오늘 줄', '2026-12-09': '나흘 전 줄', '2026-12-12': '어제 줄', '2026-11-30': '지난달 줄' };
    expect(lastNoteBefore(notes, NOW)).toEqual({ key: '2026-12-12', text: '어제 줄', daysAgo: 1 });
    // 자정이 지나면 방금 전까지 '오늘'이던 줄이 어제 줄이 된다
    expect(lastNoteBefore(notes, at(2026, 12, 14, 0, 1))).toEqual({ key: '2026-12-13', text: '오늘 줄', daysAgo: 1 });
    // 자정 직전에는 아직 오늘 것이다
    expect(lastNoteBefore(notes, at(2026, 12, 13, 23, 59, 59, 999))).toMatchObject({ key: '2026-12-12' });
    // 앞날로 적힌 줄(기기 시계가 앞서 있었던 경우)과 날짜가 아닌 키, 빈 줄은 고르지 않는다
    expect(lastNoteBefore({ '2026-12-20': '앞날 줄', '2026-12-12': '  ', '2026-12-1x': '키가 이상한 줄', '2026-12-05': '여드레 전 줄' }, NOW))
      .toEqual({ key: '2026-12-05', text: '여드레 전 줄', daysAgo: 8 });
  });

  it('지난번에 남긴 한 줄: 며칠 전인지는 달과 해, 서머타임을 넘어도 달력 날짜로 센다', () => {
    expect(lastNoteBefore({ '2026-11-28': '줄' }, at(2026, 12, 2, 8))).toMatchObject({ daysAgo: 4 });
    expect(lastNoteBefore({ '2026-02-27': '줄' }, at(2026, 3, 1, 0, 30))).toMatchObject({ daysAgo: 2 });
    expect(lastNoteBefore({ '2024-02-27': '줄' }, at(2024, 3, 1, 23, 30))).toMatchObject({ daysAgo: 3 });
    expect(lastNoteBefore({ '2026-12-31': '줄' }, at(2027, 1, 1, 0, 0, 1))).toMatchObject({ daysAgo: 1 });
    // 미국에서 하루가 25시간 · 23시간인 날을 끼고
    expect(lastNoteBefore({ '2026-10-31': '줄' }, at(2026, 11, 2, 0, 10))).toMatchObject({ daysAgo: 2 });
    expect(lastNoteBefore({ '2026-03-07': '줄' }, at(2026, 3, 9, 23, 50))).toMatchObject({ daysAgo: 2 });
  });

  it('저장한 뒤 다음 날 읽으면 어제 남긴 한 줄로 나온다. 지우면 없다', () => {
    saveDayNote('삼투와 확산의 차이', NOW);
    expect(lastNoteBefore(loadDayNotes(), NOW)).toBeUndefined();
    expect(lastNoteBefore(loadDayNotes(), at(2026, 12, 14, 7))).toEqual({ key: '2026-12-13', text: '삼투와 확산의 차이', daysAgo: 1 });
    resetDayNotes();
    expect(store.has(DAY_NOTES_STORAGE_KEY)).toBe(false);
    expect(loadDayNotes()).toEqual({});
    expect(lastNoteBefore(loadDayNotes(), at(2026, 12, 14, 7))).toBeUndefined();
  });
});

describe('오늘 마무리 창 그려 보기 (DayWrap)', () => {
  it('공부한 날: 한 일 · 두 목록 · 착각 표시 · 내일 먼저 볼 것 · 채워 둔 한 줄이 보인다', async () => {
    const { DayWrap } = await import('./DayWrap');
    const book: MemoryBook = {
      [id(0)]: memory({ box: 1, dueAt: NOW + 10 * MINUTE }),
      [id(1)]: memory({ box: 2, misconception: true, dueAt: NOW - MINUTE }),
      [id(2)]: memory({ box: 2, dueAt: at(2026, 12, 14, 20) }),
      [id(10)]: memory({ box: 3, dueAt: at(2026, 12, 16, 21) }),
      [id(11)]: memory({ box: 1, dueAt: NOW - 1 }),
      [id(12)]: memory({ box: 5, dueAt: at(2026, 12, 27, 21) }),
      // 오늘 겨루지 않았지만 내일 돌아오는 개념
      [id(15)]: memory({ box: 2, dueAt: at(2026, 12, 14, 9) }),
    };
    const log: DailyLog = {
      [dayKey(at(2026, 12, 12, 21))]: day({ met: [id(15)] }),
      [dayKey(NOW)]: day({ met: ids.slice(0, 10), reviewed: [id(10), id(11)], recalled: [id(11), id(12)], notesCleared: 2 }),
    };
    const note = '삼투는 물이 움직이는 것';
    const html = renderToString(createElement(DayWrap, { entries: entriesOf(book), log, now: NOW, note, onSaveNote: noop, onClose: noop }));
    const text = textOf(html);

    expect(html).toContain('class="mm-wrap"');
    expect(text).toContain('오늘 마무리');
    expect(html).toContain('aria-label="오늘 마무리 닫기"');
    expect(text).toContain('오늘 새 개념 10개를 만나고 3개를 복습했어요 · 오답 노트 2문제를 뗐어요');
    expect(text).toContain('2일째 이어 가는 중');

    // 목록은 8줄까지만 그리고 나머지는 수로 적는다
    expect(text).toContain('오늘 만난 개념');
    expect(text).toContain('오늘 복습한 개념');
    expect(html.match(/class="mm-wrap-row"/g)).toHaveLength(8 + 3);
    expect(text).toContain('외 2개');
    expect(text.match(/외 \d+개/g)).toHaveLength(1);
    expect(text).toContain(`${pool[0]!.chapterNumber}장 ${titleOf(0)}`);
    expect(text).toContain(titleOf(7));
    expect(text).not.toContain(titleOf(8));
    expect(html.match(/class="mm-wrap-tag"/g)).toHaveLength(1);
    expect(text).toContain('착각');
    expect(html.match(/role="img" aria-label="기억 단계 \d\/5"/g)).toHaveLength(8 + 3);
    expect(html).toContain('aria-label="기억 단계 5/5"');
    // 다음 복습 때: 곧 · 내일 · 며칠 뒤 · 이미 때가 된 것
    expect(text).toContain('다음 복습 10분 뒤');
    expect(text).toContain('다음 복습 내일');
    expect(text).toContain('다음 복습 3일 뒤');
    expect(text).toContain('다음 복습 14일 뒤');
    expect(text.match(/복습할 때 /g)).toHaveLength(2);

    // 착각으로 표시된 개념이 먼저, 그다음 1단계
    expect(text).toContain('내일 먼저 볼 것');
    expect(text).toContain('1단계이거나 착각으로 표시된 개념이에요. 내일 복습에서 먼저 나와요.');
    const shaky = /<ul class="mm-wrap-shaky-list">([\s\S]*?)<\/ul>/.exec(html);
    expect(shaky).not.toBeNull();
    expect(shaky![1]!.match(/<li>/g)).toHaveLength(3);
    const shakyText = textOf(shaky![1]!);
    expect(shakyText.indexOf(titleOf(1))).toBeGreaterThanOrEqual(0);
    expect(shakyText.indexOf(titleOf(1))).toBeLessThan(shakyText.indexOf(titleOf(0)));
    expect(shakyText.indexOf(titleOf(0))).toBeLessThan(shakyText.indexOf(titleOf(11)));

    // 지금 때가 된 것 둘, 내일이 끝나기 전에 올 것 셋 (10분 뒤 · 내일 아침 · 내일 저녁)
    expect(text).toContain('내일 복습할 때가 오는 개념 3개 · 지금 복습할 수 있는 개념 2개');

    // 되돌아보기: 흔들리는 첫 개념 이름으로 묻고, 남긴 한 줄을 채워 두고, 입력칸에 먼저 가지 않는다
    expect(text).toContain(`‘${titleOf(1)}’에서 무엇이 헷갈렸는지 한 줄로 적어 보세요.`);
    expect(html).toMatch(/<label class="mm-wrap-prompt" for="[^"]+">/);
    expect(html).toMatch(new RegExp(`<textarea[^>]*rows="2"[^>]*maxLength="${DAY_NOTE_MAX}"[^>]*>${note}</textarea>`));
    expect(html.toLowerCase()).not.toContain('autofocus');
    expect(html).toMatch(/<section tabindex="-1" class="mm-wrap-summary"/);
    expect(text).toContain(`${note.length}/${DAY_NOTE_MAX}`);
    expect(text).toContain('다음에 공부를 시작할 때 이 줄을 먼저 보여 드려요.');
    // 저장된 한 줄과 같으면 저장할 게 없어 닫기만 둔다
    expect(html).toMatch(/<button[^>]*class="ui-button primary[^"]*"[^>]*>닫기<\/button>/);
    expect(text).not.toContain('저장하고 닫기');
  });

  it('한 일이 없는 날: 기록이 없다고 말하고 목록과 내일 줄은 그리지 않는다', async () => {
    const { DayWrap } = await import('./DayWrap');
    const html = renderToString(createElement(DayWrap, { entries: entriesOf({}), log: {}, now: NOW, onSaveNote: noop, onClose: noop }));
    const text = textOf(html);
    expect(text).toContain('오늘은 아직 남은 기록이 없어요.');
    expect(text).not.toContain('이어 가는 중');
    expect(text).not.toContain('오늘 만난 개념');
    expect(text).not.toContain('오늘 복습한 개념');
    expect(text).not.toContain('내일 먼저 볼 것');
    expect(text).not.toContain('내일 복습할 때가 오는');
    expect(text).not.toContain('지금 복습할 수 있는');
    expect(html).not.toContain('mm-wrap-row');
    expect(text).toContain('오늘 떠오르는 것을 한 줄로 적어 보세요.');
    expect(html).toMatch(/<textarea[^>]*><\/textarea>/);
    expect(text).toContain(`0/${DAY_NOTE_MAX}`);
    expect(html).toMatch(/<button[^>]*class="ui-button primary[^"]*"[^>]*>닫기<\/button>/);
  });

  it('한 일은 없지만 복습할 개념이 있는 날: 있는 쪽만 말한다', async () => {
    const { DayWrap } = await import('./DayWrap');
    const render = (book: MemoryBook) => textOf(renderToString(createElement(DayWrap, { entries: entriesOf(book), log: {}, now: NOW, onSaveNote: noop, onClose: noop })));
    const dueOnly = render({ [id(0)]: memory({ dueAt: NOW - HOUR }) });
    expect(dueOnly).toContain('지금 복습할 수 있는 개념 1개');
    expect(dueOnly).not.toContain('내일 복습할 때가 오는');
    const tomorrowOnly = render({ [id(0)]: memory({ dueAt: at(2026, 12, 14, 12) }), [id(1)]: memory({ dueAt: at(2026, 12, 14, 18) }) });
    expect(tomorrowOnly).toContain('내일 복습할 때가 오는 개념 2개');
    expect(tomorrowOnly).not.toContain('지금 복습할 수 있는');
    expect(tomorrowOnly).toContain('오늘은 아직 남은 기록이 없어요.');
  });

  it('지난번에 남긴 한 줄 띠: 어제면 어제, 아니면 며칠 전인지 적는다. 남긴 게 없으면 그리지 않는다', async () => {
    const { LastNoteStrip } = await import('./DayWrap');
    const yesterday = renderToString(createElement(LastNoteStrip, { last: { key: '2026-12-12', text: '삼투는 물이 움직이는 것 <b>', daysAgo: 1 } }));
    expect(yesterday).toMatch(/^<aside class="mm-wrap-last" aria-label="지난번에 남긴 한 줄">/);
    expect(textOf(yesterday)).toContain('어제 남긴 한 줄');
    // 적은 글은 글자 그대로 보여 준다 (따옴표를 붙이지 않고, 태그로 읽지 않는다)
    expect(yesterday).toContain('<p class="mm-wrap-last-text">삼투는 물이 움직이는 것 &lt;b&gt;</p>');
    expect(textOf(yesterday)).toContain('이 내용을 지금 설명할 수 있는지 떠올려 보세요.');
    const earlier = textOf(renderToString(createElement(LastNoteStrip, { last: { key: '2026-12-10', text: '효소와 기질', daysAgo: 3 } })));
    expect(earlier).toContain('3일 전에 남긴 한 줄');
    expect(earlier).not.toContain('어제');
    expect(earlier).toContain('효소와 기질');
    expect(LastNoteStrip({})).toBeNull();
    expect(renderToString(createElement(LastNoteStrip, {}))).toBe('');
  });
});
