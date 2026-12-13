/**
 * 모의고사 — 뽑기 · 채점 규칙, 기록 저장, 그리고 브라우저 없이 서버 렌더로 화면 글이 맞게 나오는지 본다
 * (시계 · 글쇠 · 누르는 동작과 배치는 e2e 몫).
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import {
  MOCK_SECONDS_PER_QUESTION, MOCK_SIZES, clock, defaultMockScope, gradeMockExam, mockPool, mockSeconds, mockSizeOptions, pickMockExam,
  type MockAnswer, type MockConcept, type MockQuestion,
} from './mockExam';
import { MOCK_STORAGE_KEY, loadMockLog, resetMockLog, saveMockRecord, type MockRecord } from './mockExamLog';

const noop = () => {};
/** 씨앗이 같으면 늘 같은 순서를 내는 난수 (mulberry32) */
function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296;
  };
}
const concept = (nodeId: string, chapterNumber: number, met = true, questions = 2): MockConcept => ({
  nodeId, title: `제목-${nodeId}`, chapterNumber, met,
  questions: Array.from({ length: questions }, (_, at) => ({ id: `${nodeId}-q${at}`, prompt: `PROMPT-${nodeId}-${at}`, answer: at % 2 === 0, explanation: `WHY-${nodeId}-${at}` })),
});
/** 장마다 개념 수를 정해 만든 풀: chapters([40, 20, 10]) → 1장 40개, 2장 20개, 3장 10개 */
const chapters = (sizes: readonly number[], met = true): MockConcept[] =>
  sizes.flatMap((size, at) => Array.from({ length: size }, (_, n) => concept(`c${at + 1}-${n}`, at + 1, met)));
const perChapter = (questions: readonly MockQuestion[]) => {
  const counts: Record<number, number> = {};
  for (const question of questions) counts[question.chapterNumber] = (counts[question.chapterNumber] ?? 0) + 1;
  return counts;
};
const question = (id: string, chapterNumber: number, answer: boolean): MockQuestion => ({
  id, nodeId: `node-${id}`, conceptTitle: `제목-${id}`, chapterNumber, prompt: `PROMPT-${id}`, answer, explanation: `WHY-${id}`,
});
const textOf = (html: string) => html.replace(/<!--.*?-->/g, '').replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
/** HTML에서 value가 맞는 radio 태그 */
const radio = (html: string, value: string) => html.match(/<input[^>]*type="radio"[^>]*>/g)?.find((tag) => tag.includes(`value="${value}"`)) ?? '';

describe('pickMockExam', () => {
  it('장마다 개념 수에 비례해 뽑는다 (40/20/10개에서 14문제 → 8/4/2)', () => {
    expect(perChapter(pickMockExam(chapters([40, 20, 10]), 14, 'all', seeded(1)))).toEqual({ 1: 8, 2: 4, 3: 2 });
  });

  it('남는 자리는 소수 부분이 큰 장부터 준다 (5/3/2개에서 4문제 → 2/1/1)', () => {
    expect(perChapter(pickMockExam(chapters([5, 3, 2]), 4, 'all', seeded(2)))).toEqual({ 1: 2, 2: 1, 3: 1 });
  });

  it('개념이 아주 적은 장도 적어도 한 문제는 낸다', () => {
    const picked = pickMockExam(chapters([30, 30, 1]), 10, 'all', seeded(3));
    const counts = perChapter(picked);
    expect(picked).toHaveLength(10);
    expect(counts[3]).toBe(1);
    expect((counts[1] ?? 0) + (counts[2] ?? 0)).toBe(9);
    expect(Math.abs((counts[1] ?? 0) - (counts[2] ?? 0))).toBeLessThanOrEqual(1);
  });

  it('문제 수가 장 수보다 적으면 그만큼만 낸다', () => {
    const picked = pickMockExam(chapters([4, 4, 4, 4]), 2, 'all', seeded(4));
    expect(picked).toHaveLength(2);
    expect(new Set(picked.map((entry) => entry.chapterNumber)).size).toBe(2);
  });

  it('한 개념에서 한 문제만 내고, 같은 개념이 두 번 들어와도 한 번만 쓴다', () => {
    const pool = [...chapters([8, 8]), concept('c1-0', 1), concept('c2-3', 2)];
    for (let seed = 0; seed < 20; seed += 1) {
      const picked = pickMockExam(pool, 16, 'all', seeded(seed));
      expect(picked).toHaveLength(16);
      expect(new Set(picked.map((entry) => entry.nodeId)).size).toBe(16);
      expect(new Set(picked.map((entry) => entry.id)).size).toBe(16);
    }
  });

  it('뽑은 문제는 그 개념의 문제이고 개념 제목과 장을 달고 나온다', () => {
    const pool = chapters([6, 6]);
    for (const entry of pickMockExam(pool, 12, 'all', seeded(5))) {
      const owner = pool.find((other) => other.nodeId === entry.nodeId)!;
      const source = owner.questions.find((other) => other.id === entry.id)!;
      expect(entry).toEqual({ id: source.id, nodeId: owner.nodeId, conceptTitle: owner.title, chapterNumber: owner.chapterNumber, prompt: source.prompt, answer: source.answer, explanation: source.explanation });
    }
  });

  it("범위가 'met'이면 겨뤄 본 개념만, 'all'이면 모두에서 뽑는다", () => {
    const pool = [...chapters([10, 10], false), ...[0, 1, 2, 3, 4].map((n) => concept(`met-${n}`, 1 + (n % 2)))];
    const met = pickMockExam(pool, 20, 'met', seeded(6));
    expect(met).toHaveLength(5);
    expect(met.every((entry) => entry.nodeId.startsWith('met-'))).toBe(true);
    expect(pickMockExam(pool, 20, 'all', seeded(6))).toHaveLength(20);
  });

  it('개념이 문제 수보다 적으면 개념마다 한 문제씩만 낸다. 문제가 없는 개념은 뺀다', () => {
    const pool = [...chapters([3, 4]), concept('empty', 1, true, 0)];
    const picked = pickMockExam(pool, 30, 'all', seeded(7));
    expect(picked).toHaveLength(7);
    expect(perChapter(picked)).toEqual({ 1: 3, 2: 4 });
    expect(picked.some((entry) => entry.nodeId === 'empty')).toBe(false);
  });

  it('다른 개념에 같은 id의 문제가 있으면 한 번만 낸다', () => {
    const shared = { id: 'same', prompt: 'P', answer: true, explanation: 'E' };
    const pool: MockConcept[] = [
      { nodeId: 'a', title: 'A', chapterNumber: 1, met: true, questions: [shared] },
      { nodeId: 'b', title: 'B', chapterNumber: 1, met: true, questions: [shared] },
    ];
    expect(pickMockExam(pool, 10, 'all', seeded(8))).toHaveLength(1);
  });

  it('난수가 같으면 같은 시험, 다르면 다른 시험이 나온다', () => {
    const pool = chapters([20, 15, 10]);
    const first = pickMockExam(pool, 20, 'all', seeded(42));
    expect(pickMockExam(pool, 20, 'all', seeded(42))).toEqual(first);
    expect(pickMockExam(pool, 20, 'all', seeded(43)).map((entry) => entry.id)).not.toEqual(first.map((entry) => entry.id));
  });

  it('순서는 장별로 묶이지 않고 섞인다', () => {
    const order = pickMockExam(chapters([40, 20, 10]), 14, 'all', seeded(9)).map((entry) => entry.chapterNumber);
    // 장이 바뀌는 자리가 (장 수 - 1)번보다 많으면 묶여 있지 않은 것
    const switches = order.filter((chapter, at) => at > 0 && chapter !== order[at - 1]).length;
    expect(switches).toBeGreaterThan(2);
  });

  it('빈 풀 · 0 이하 · 숫자가 아닌 문제 수는 빈 시험', () => {
    expect(pickMockExam([], 10, 'all', seeded(1))).toEqual([]);
    expect(pickMockExam(chapters([5]), 0, 'all', seeded(1))).toEqual([]);
    expect(pickMockExam(chapters([5]), -3, 'all', seeded(1))).toEqual([]);
    expect(pickMockExam(chapters([5]), Number.NaN, 'all', seeded(1))).toEqual([]);
    expect(pickMockExam(chapters([5], false), 10, 'met', seeded(1))).toEqual([]);
    // 소수는 내려서 센다
    expect(pickMockExam(chapters([5]), 2.9, 'all', seeded(1))).toHaveLength(2);
  });

  it('난수가 범위를 벗어나도 (1 · 숫자 아님) 죽지 않고 겹치지 않게 뽑는다', () => {
    for (const broken of [() => 1, () => Number.NaN, () => -1]) {
      const picked = pickMockExam(chapters([6, 6]), 8, 'all', broken);
      expect(picked).toHaveLength(8);
      expect(new Set(picked.map((entry) => entry.nodeId)).size).toBe(8);
    }
  });
});

describe('시작 화면 선택지', () => {
  it('mockPool: 문제가 있는 개념만, 범위에 맞게 센다', () => {
    const pool = [concept('a', 1), concept('b', 1, false), concept('c', 2, true, 0), concept('a', 1)];
    expect(mockPool(pool, 'all').map((entry) => entry.nodeId)).toEqual(['a', 'b']);
    expect(mockPool(pool, 'met').map((entry) => entry.nodeId)).toEqual(['a']);
  });

  it('defaultMockScope: 겨뤄 본 개념이 10개는 있어야 만난 개념만으로 시작한다', () => {
    expect(defaultMockScope([...chapters([10]), ...chapters([5], false)])).toBe('met');
    expect(defaultMockScope([...chapters([9]), ...chapters([30], false)])).toBe('all');
    expect(defaultMockScope([])).toBe('all');
  });

  it('mockSizeOptions: 개념이 모자라는 첫 크기는 전부로 바꾸고 그보다 큰 크기는 끈다', () => {
    expect(MOCK_SIZES).toEqual([10, 20, 30]);
    expect(mockSizeOptions(45).map((entry) => [entry.count, entry.whole, entry.disabled])).toEqual([[10, false, false], [20, false, false], [30, false, false]]);
    expect(mockSizeOptions(14).map((entry) => [entry.count, entry.whole, entry.disabled])).toEqual([[10, false, false], [14, true, false], [30, false, true]]);
    expect(mockSizeOptions(20).map((entry) => [entry.count, entry.whole, entry.disabled])).toEqual([[10, false, false], [20, false, false], [30, false, true]]);
    expect(mockSizeOptions(7).map((entry) => [entry.count, entry.whole, entry.disabled])).toEqual([[7, true, false], [20, false, true], [30, false, true]]);
    expect(mockSizeOptions(0).every((entry) => entry.disabled)).toBe(true);
  });
});

describe('gradeMockExam', () => {
  const questions = [question('a', 1, true), question('b', 1, false), question('c', 2, true), question('d', 2, false), question('e', 3, true), question('f', 3, true)];
  const answers = new Map<string, MockAnswer>([
    ['a', { choice: true, unsure: false }],   // 확신하고 맞힘
    ['b', { choice: false, unsure: true }],   // 애매하게 맞힘
    ['c', { choice: false, unsure: false }],  // 확신하고 틀림
    ['d', { choice: true, unsure: true }],    // 애매하게 틀림
    ['e', { choice: null, unsure: true }],    // 자신 없어요만 누르고 안 품
    // f: 기록 자체가 없음
  ]);
  const result = gradeMockExam(questions, answers);

  it('답마다 결과를 정한다. 안 푼 문제는 애매하게 틀린 것으로 남긴다', () => {
    expect(result.items.map((item) => item.outcome)).toEqual(['sure-right', 'unsure-right', 'sure-wrong', 'unsure-wrong', 'unsure-wrong', 'unsure-wrong']);
    expect(result.items.map((item) => item.correct)).toEqual([true, true, false, false, false, false]);
    expect(result.items.map((item) => item.choice)).toEqual([true, false, false, true, null, null]);
    // 안 푼 문제의 '자신 없어요'는 쓰지 않는다
    expect(result.items.map((item) => item.unsure)).toEqual([false, true, false, true, false, false]);
    expect(result.items.map((item) => item.question.id)).toEqual(['a', 'b', 'c', 'd', 'e', 'f']);
  });

  it("안 푼 문제는 '틀림'이 아니라 '안 품'으로 세고, 확신 · 자신 없음 수에도 넣지 않는다", () => {
    expect(result).toMatchObject({ total: 6, right: 2, wrong: 2, skipped: 2, sure: 2, sureRight: 1, unsure: 2, unsureRight: 1 });
    expect(result.score).toBeCloseTo(2 / 6);
  });

  it('장별 합계를 장 번호 순으로 낸다', () => {
    const shuffledOrder = [questions[4]!, questions[2]!, questions[0]!, questions[5]!, questions[3]!, questions[1]!];
    expect(gradeMockExam(shuffledOrder, answers).byChapter).toEqual([
      { chapterNumber: 1, total: 2, right: 2 },
      { chapterNumber: 2, total: 2, right: 0 },
      { chapterNumber: 3, total: 2, right: 0 },
    ]);
  });

  it('문제가 없으면 0점이다 (NaN이 아니다)', () => {
    const empty = gradeMockExam([], new Map());
    expect(empty).toEqual({ total: 0, right: 0, wrong: 0, skipped: 0, score: 0, byChapter: [], items: [], sure: 0, sureRight: 0, unsure: 0, unsureRight: 0 });
  });

  it('답을 하나도 안 하면 모두 안 푼 것이다', () => {
    expect(gradeMockExam(questions, new Map())).toMatchObject({ right: 0, wrong: 0, skipped: 6, score: 0, sure: 0, unsure: 0 });
  });
});

describe('시간', () => {
  it('mockSeconds: 문제당 30초', () => {
    expect(MOCK_SECONDS_PER_QUESTION).toBe(30);
    expect(mockSeconds(20)).toBe(600);
    expect(mockSeconds(7)).toBe(210);
    expect(mockSeconds(0)).toBe(0);
    expect(mockSeconds(-4)).toBe(0);
    expect(mockSeconds(Number.NaN)).toBe(0);
  });

  it('clock: m:ss로 쓰고 0 아래로 내려가지 않는다', () => {
    expect(clock(600)).toBe('10:00');
    expect(clock(599)).toBe('9:59');
    expect(clock(65)).toBe('1:05');
    expect(clock(9)).toBe('0:09');
    expect(clock(0)).toBe('0:00');
    expect(clock(-12)).toBe('0:00');
    expect(clock(Number.NaN)).toBe('0:00');
    expect(clock(900)).toBe('15:00');
  });
});

describe('브라우저가 있어야 하는 것', () => {
  const store = new Map<string, string>();
  const localStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => { store.set(key, value); },
    removeItem: (key: string) => { store.delete(key); },
  };
  beforeAll(() => {
    vi.stubGlobal('location', { search: '', href: 'http://localhost/', pathname: '/' });
    vi.stubGlobal('navigator', { userAgent: 'node', maxTouchPoints: 0 });
    vi.stubGlobal('document', { addEventListener: noop, removeEventListener: noop, documentElement: { style: {}, dataset: {} }, body: {} });
    vi.stubGlobal('window', {
      localStorage,
      matchMedia: () => ({ matches: false, addEventListener: noop, removeEventListener: noop }),
      innerWidth: 390, innerHeight: 800, devicePixelRatio: 2, addEventListener: noop, removeEventListener: noop,
    });
  });
  afterAll(() => vi.unstubAllGlobals());
  beforeEach(() => store.clear());

  const record = (at: number, patch: Partial<MockRecord> = {}): MockRecord => ({
    at, total: 20, right: 14, scope: 'met', estimate: 0.68, byChapter: [{ chapterNumber: 1, total: 12, right: 9 }, { chapterNumber: 2, total: 8, right: 5 }], ...patch,
  });

  describe('mockExamLog', () => {
    it('적은 기록을 그대로 읽는다 (오래된 것부터)', () => {
      expect(loadMockLog()).toEqual([]);
      const withoutEstimate: MockRecord = { at: 2000, total: 10, right: 4, scope: 'all', byChapter: [] };
      expect(saveMockRecord(record(1000))).toEqual([record(1000)]);
      expect(saveMockRecord(withoutEstimate)).toEqual([record(1000), withoutEstimate]);
      expect(loadMockLog()).toEqual([record(1000), withoutEstimate]);
      expect(store.has(MOCK_STORAGE_KEY)).toBe(true);
    });

    it('최근 10번만 남긴다', () => {
      for (let at = 1; at <= 12; at += 1) saveMockRecord(record(at));
      const log = loadMockLog();
      expect(log).toHaveLength(10);
      expect(log.map((entry) => entry.at)).toEqual([3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    });

    it('깨진 값은 던지지 않고 버린다', () => {
      for (const raw of ['{', '[1,2]', 'null', '"x"', '{"records":"x"}', '{"records":{"0":1}}', '']) {
        store.set(MOCK_STORAGE_KEY, raw);
        expect(loadMockLog()).toEqual([]);
      }
      store.set(MOCK_STORAGE_KEY, JSON.stringify({ records: [
        null, 7, 'x', [], {},
        { at: 'yesterday', total: 20, right: 1, scope: 'met', byChapter: [] },
        { at: 5, total: 0, right: 0, scope: 'met', byChapter: [] },
        { at: 6, total: 20, right: 1, scope: 'everything', byChapter: [] },
        // 살릴 수 있는 칸은 살린다: 맞힌 수는 문제 수를 넘지 않게, 어림은 0~1로, 장별 줄은 맞는 것만
        { at: 7, total: 10, right: 99, scope: 'all', estimate: 4, byChapter: [{ chapterNumber: 1, total: 4, right: 9 }, { chapterNumber: 'x', total: 1, right: 1 }, null, { chapterNumber: 2, total: 0, right: 0 }] },
        { at: 8, total: 10, right: 3, scope: 'met', estimate: 'high', byChapter: 'none' },
      ] }));
      expect(loadMockLog()).toEqual([
        { at: 7, total: 10, right: 10, scope: 'all', estimate: 1, byChapter: [{ chapterNumber: 1, total: 4, right: 4 }] },
        { at: 8, total: 10, right: 3, scope: 'met', byChapter: [] },
      ]);
      // 깨진 값 위에도 새 기록을 적을 수 있다
      store.set(MOCK_STORAGE_KEY, '{');
      expect(saveMockRecord(record(9))).toEqual([record(9)]);
      expect(loadMockLog()).toEqual([record(9)]);
    });

    it('값이 잘못된 기록은 적지 않는다', () => {
      saveMockRecord(record(1));
      expect(saveMockRecord(record(2, { total: 0, right: 0 }))).toEqual([record(1)]);
      expect(saveMockRecord(record(Number.NaN))).toEqual([record(1)]);
      expect(loadMockLog()).toEqual([record(1)]);
    });

    it('resetMockLog는 기록을 지운다', () => {
      saveMockRecord(record(1));
      resetMockLog();
      expect(loadMockLog()).toEqual([]);
      expect(store.has(MOCK_STORAGE_KEY)).toBe(false);
    });

    it('저장소를 못 써도 던지지 않는다', () => {
      const blocked = () => { throw new Error('blocked'); };
      vi.stubGlobal('window', { localStorage: { getItem: blocked, setItem: blocked, removeItem: blocked } });
      try {
        expect(loadMockLog()).toEqual([]);
        expect(saveMockRecord(record(1))).toEqual([record(1)]);
        expect(() => resetMockLog()).not.toThrow();
      } finally {
        vi.stubGlobal('window', { localStorage });
      }
    });
  });

  describe('화면 그려 보기', () => {
    // 1장 15개 · 2장 10개, 그중 앞의 12개만 겨뤄 봤다
    const pool = chapters([15, 10]).map((entry, at) => ({ ...entry, met: at < 12 }));

    it('시작: 규칙, 문제 수 · 범위 선택지가 나오고, 겨뤄 본 개념이 10개 넘으면 만난 개념만이 골라져 있다', async () => {
      const { MockExam } = await import('./MockExam');
      const html = renderToString(createElement(MockExam, { concepts: pool, onFinish: noop, onClose: noop }));
      const text = textOf(html);
      expect(html).toContain('aria-label="모의고사 닫기"');
      expect(html).toContain('<section tabindex="-1" class="mm-mock-step" aria-label="시작"');
      expect(text).toContain('힌트와 해설 없이 끝까지 풀고, 다 풀면 한꺼번에 채점해요. 만난 개념에서 고른 답은 기억 단계와 오답 노트에 남아요.');
      expect(html.match(/role="radiogroup"/g)).toHaveLength(2);
      expect(html.match(/type="radio"/g)).toHaveLength(5);
      expect(text).toContain('문제 수');
      expect(text).toContain('범위');
      expect(text).toContain('만난 개념만 (12개)');
      expect(text).toContain('시험 범위 전체 (25개)');
      expect(radio(html, 'met')).toContain('checked');
      expect(radio(html, 'all')).not.toContain('checked');
      // 만난 개념 12개: 10문제 · 12문제 (전부) · 30문제(못 고름). 처음 고른 20문제 자리가 '전부'가 된다
      expect(text).toContain('10문제');
      expect(text).toContain('12문제 (전부)');
      expect(radio(html, '20')).toContain('checked');
      expect(radio(html, '10')).not.toContain('checked');
      expect(radio(html, '30')).toContain('disabled');
      expect(text).toContain('제한 시간 6:00 · 문제당 30초');
      expect(text).not.toContain('지난번');
      expect(text).toContain('시작');
      // 시작하기 전에는 문제 · 개념 이름 · 해설이 HTML 어디에도 없다
      expect(html).not.toContain('PROMPT-');
      expect(html).not.toContain('제목-');
      expect(html).not.toContain('WHY-');
    });

    it('시작: 겨뤄 본 개념이 10개보다 적으면 시험 범위 전체가 골라져 있고, 지난 기록이 있으면 지난번 점수를 보여 준다', async () => {
      const { MockExam } = await import('./MockExam');
      const few = chapters([25, 15]).map((entry, at) => ({ ...entry, met: at < 5 }));
      const html = renderToString(createElement(MockExam, { concepts: few, history: [record(1, { right: 3, total: 10 }), record(2)], estimate: { met: 0.68 }, onFinish: noop, onClose: noop }));
      const text = textOf(html);
      expect(radio(html, 'all')).toContain('checked');
      expect(radio(html, 'met')).not.toContain('checked');
      expect(radio(html, 'met')).not.toContain('disabled');
      expect(text).toContain('만난 개념만 (5개)');
      expect(text).toContain('시험 범위 전체 (40개)');
      expect(radio(html, '20')).toContain('checked');
      expect(radio(html, '30')).not.toContain('disabled');
      expect(text).toContain('30문제');
      expect(text).toContain('제한 시간 10:00 · 문제당 30초');
      // 가장 최근 기록
      expect(text).toContain('지난번 14/20 · 70%');
    });

    it('시작: 겨뤄 본 개념이 없으면 만난 개념만은 못 고른다', async () => {
      const { MockExam } = await import('./MockExam');
      const html = renderToString(createElement(MockExam, { concepts: chapters([12], false), onFinish: noop, onClose: noop }));
      expect(radio(html, 'met')).toContain('disabled');
      expect(radio(html, 'all')).toContain('checked');
      expect(textOf(html)).toContain('만난 개념만 (0개)');
      expect(textOf(html)).toContain('12문제 (전부)');
    });

    it('시작: 낼 문제가 없으면 안내와 닫기만 나온다', async () => {
      const { MockExam } = await import('./MockExam');
      for (const concepts of [[], [concept('empty', 1, true, 0)]]) {
        const html = renderToString(createElement(MockExam, { concepts, onFinish: noop, onClose: noop }));
        const text = textOf(html);
        expect(text).toContain('낼 수 있는 문제가 아직 없어요.');
        expect(html).not.toContain('type="radio"');
        expect(text).not.toContain('시작');
        expect(text).not.toContain('제한 시간');
        expect(html.match(/<button/g)).toHaveLength(2);
        expect(text).toContain('닫기');
      }
    });

    it('풀기: 문제만 보이고 개념 이름 · 해설은 없다. 고른 답 · 자신 없어요 · 번호판 · 남은 시간이 상태대로 나온다', async () => {
      const { MockExamPaper } = await import('./MockExam');
      const questions = [question('a', 1, true), question('b', 1, false), question('c', 2, true)];
      const answers = new Map<string, MockAnswer>([['a', { choice: true, unsure: false }], ['b', { choice: false, unsure: true }], ['c', { choice: null, unsure: true }]]);
      const handlers = { onChoose: noop, onToggleUnsure: noop, onGo: noop, onAskSubmit: noop, onSubmit: noop, onKeepGoing: noop, onClose: noop };
      const html = renderToString(createElement(MockExamPaper, { questions, index: 1, answers, left: 75, confirm: null, ...handlers }));
      const text = textOf(html);
      expect(text).toContain('2/3');
      expect(text).toContain('PROMPT-b');
      expect(html).not.toContain('PROMPT-a');
      expect(html).not.toContain('제목-');
      expect(html).not.toContain('WHY-');
      expect(html).toMatch(/role="timer"[^>]*>1:15</);
      expect(html).not.toContain('mm-mock-timer is-low');
      // 2번은 X를 자신 없이 골랐다
      expect(html).toMatch(/<button[^>]*aria-pressed="false"[^>]*>O</);
      expect(html).toMatch(/<button[^>]*aria-pressed="true"[^>]*>X</);
      expect(html).toMatch(/<button[^>]*aria-pressed="true"[^>]*>자신 없어요</);
      expect(html).toContain('aria-label="1번 문제, 답함"');
      expect(html).toContain('aria-label="2번 문제, 답함"');
      // 자신 없어요만 누른 문제는 안 푼 것이다
      expect(html).toContain('aria-label="3번 문제, 안 품"');
      expect(html.match(/aria-current="true"/g)).toHaveLength(1);
      expect(html).toMatch(/aria-label="2번 문제, 답함" aria-current="true"/);
      expect(text).toContain('답한 문제 2/3');
      expect(text).toContain('이전');
      expect(text).toContain('다음');
      expect(text).toContain('제출');
      expect(text).not.toContain('계속 풀기');

      // 마지막 1분은 눈에 띄게 하고, 처음 · 끝 문제에서는 이전 · 다음이 꺼진 것으로 읽힌다
      const lastOne = renderToString(createElement(MockExamPaper, { questions, index: 2, answers, left: 60, confirm: null, ...handlers }));
      expect(lastOne).toContain('mm-mock-timer is-low');
      expect(lastOne).toMatch(/aria-disabled="true"[^>]*>다음</);
      expect(lastOne).toMatch(/aria-disabled="false"[^>]*>이전</);
      expect(lastOne).toMatch(/<button[^>]*aria-pressed="false"[^>]*>X</);

      // 되묻는 줄
      const submit = textOf(renderToString(createElement(MockExamPaper, { questions, index: 0, answers, left: 75, confirm: 'submit', ...handlers })));
      expect(submit).toContain('안 푼 문제가 1개 있어요. 그래도 제출할까요?');
      expect(submit).toContain('계속 풀기');
      const close = textOf(renderToString(createElement(MockExamPaper, { questions, index: 0, answers, left: 75, confirm: 'close', ...handlers })));
      expect(close).toContain('지금 닫으면 이번 모의고사는 기록되지 않아요.');
      expect(close).toContain('계속 풀기');
      expect(close).toContain('닫기');
    });

    it('결과: 점수, 어림 · 지난번과 견줌, 장별 막대, 확신별 정답, 틀리거나 안 푼 문제와 해설이 나온다', async () => {
      const { MockExamResult } = await import('./MockExam');
      const questions = [question('a', 1, true), question('b', 1, false), question('c', 2, true), question('d', 2, false), question('e', 3, true)];
      const result = gradeMockExam(questions, new Map<string, MockAnswer>([
        ['a', { choice: true, unsure: false }], ['b', { choice: false, unsure: true }], ['c', { choice: false, unsure: false }], ['d', { choice: true, unsure: true }],
      ]));
      const html = renderToString(createElement(MockExamResult, {
        result, estimate: 0.68, previous: record(1, { right: 12, total: 20 }), timedOut: true,
        onOpenBoard: noop, readableNodeIds: new Set(['node-c']), onClose: noop,
      }));
      const text = textOf(html);
      expect(text).toContain('시간이 다 돼서 자동으로 제출했어요.');
      expect(text).toContain('2/5 · 40%');
      expect(text).toContain('맞음 2 · 틀림 2 · 안 품 1');
      expect(text).toContain('시험 준비도 어림은 68%였어요. 실제가 더 낮아요.');
      expect(text).toContain('지난번 60% → 이번 40%');
      expect(html.match(/role="meter"/g)).toHaveLength(3);
      expect(html).toContain('aria-label="1장 정답률"');
      expect(html).toContain('aria-valuetext="2문제 중 2문제 정답"');
      expect(text).toContain('확신한 답 2개 중 1개 정답 · 자신 없던 답 2개 중 1개 정답');
      expect(text).toContain('틀리거나 안 푼 문제');
      expect(html.match(/class="mm-mock-item"/g)).toHaveLength(3);
      // 맞힌 문제는 목록에 없다
      expect(html).not.toContain('PROMPT-a');
      expect(text).toContain('3번 PROMPT-c');
      expect(text).toContain('내 답 X 확신 정답 O');
      expect(text).toContain('내 답 O 자신 없음 정답 X');
      expect(text).toContain('내 답 안 품 정답 O');
      expect(text).toContain('WHY-c');
      expect(text).toContain('2장 제목-c');
      // 게시판 버튼은 읽을 수 있는 개념에만
      expect(html.match(/게시판 열기"/g)).toHaveLength(1);
      expect(html).toContain('aria-label="제목-c 게시판 열기"');
      expect(text).toContain('닫기');
    });

    it('결과: 모두 맞히면 목록 대신 한 줄, 어림과 5점 안이면 비슷하다고 하고, 넘겨받지 않은 줄은 그리지 않는다', async () => {
      const { MockExamResult } = await import('./MockExam');
      const questions = [question('a', 1, true), question('b', 2, false)];
      const perfect = gradeMockExam(questions, new Map<string, MockAnswer>([['a', { choice: true, unsure: false }], ['b', { choice: false, unsure: false }]]));
      const text = textOf(renderToString(createElement(MockExamResult, { result: perfect, estimate: 0.95, onOpenBoard: noop, readableNodeIds: new Set(['node-a']), onClose: noop })));
      expect(text).toContain('2/2 · 100%');
      expect(text).toContain('모든 문제를 맞혔어요.');
      expect(text).toContain('시험 준비도 어림은 95%였어요. 실제와 비슷해요.');
      expect(text).not.toContain('틀리거나 안 푼 문제');
      expect(text).not.toContain('지난번');
      expect(text).not.toContain('자동으로 제출');
      // 확신한 답만 있으면 확신별 줄은 없다
      expect(text).not.toContain('확신한 답');
      expect(text).not.toContain('게시판 열기');

      const higher = textOf(renderToString(createElement(MockExamResult, { result: perfect, estimate: 0.5, onClose: noop })));
      expect(higher).toContain('시험 준비도 어림은 50%였어요. 실제가 더 높아요.');
      const bare = textOf(renderToString(createElement(MockExamResult, { result: perfect, onClose: noop })));
      expect(bare).not.toContain('시험 준비도');
    });
  });
});
