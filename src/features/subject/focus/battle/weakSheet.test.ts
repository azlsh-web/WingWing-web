/**
 * 약점 요약지 — 고르는 순서 · 뽑힌 까닭 · 장별 묶음(weakSheet.ts)과, 창(WeakSheet)이 오류 없이 그려지는지 본다.
 * 화면은 브라우저 없이 서버 렌더로 글만 확인한다 (누르는 동작 · 배치 · 인쇄는 여기서 못 본다).
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { bioNewSubject } from '../../../../data/mock/bioFixture';
import type { SubjectSnapshot } from '../../../../types/schema';
import { gameChapters } from '../game';
import { resolveReviewBattle, type ReviewConcept } from './adapter';
import type { ConceptMemory, MemoryBook } from './memory';
import { answerChance, recallChance } from './readiness';
import { reviewEntries, type ReviewEntry } from './review';
import { byChapter, weakSheet, WEAK_SHEET_SIZE, type WeakCard } from './weakSheet';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const NOW = Date.UTC(2026, 11, 13, 3);
const memory = (patch: Partial<ConceptMemory>): ConceptMemory => ({
  box: 3, dueAt: NOW + DAY, lastAt: NOW - DAY, misconception: false, seen: 1, right: 1, sure: 1, sureRight: 1, hints: 0, missed: [], ...patch,
});
const textOf = (html: string) => html.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const noop = () => {};

const bio = bioNewSubject('bio-new');
const snapshot = {
  subject: { id: 'bio-new', name: '생명과학 NEW' },
  nodes: bio.nodes,
  blocks: bio.blocks,
  revisions: Object.fromEntries(bio.revisions.map((r) => [r.blockId, r])),
  quizzes: bio.quizzes,
} as unknown as SubjectSnapshot;
const chapters = gameChapters(snapshot, 'ttak');
const pool: ReviewConcept[] = chapters.flatMap((entry) => entry.units.flatMap((unit) => unit.nodes
  .filter((node) => !node.out)
  .map((node) => ({ node, quizzes: entry.quizzes.get(node.id) ?? [], chapterNumber: entry.number }))
  .filter((concept) => concept.quizzes.length > 0 || Boolean(concept.node.game?.ox.length))));
const ids = pool.map((concept) => concept.node.id);

/** 풀의 index번째 개념으로 후보 하나를 손으로 만든다 (이름 · 장 번호는 바꿔 끼울 수 있다) */
const entryOf = (index: number, patch: Partial<Omit<ReviewEntry, 'nodeId' | 'concept'>> = {}): ReviewEntry => {
  const concept = pool[index]!;
  return { nodeId: concept.node.id, title: concept.node.title, chapterNumber: concept.chapterNumber, concept, cleared: false, ...patch };
};
/** 그 개념의 문제 id (오답 노트에 넣을 것) */
const questionIds = (index: number) => resolveReviewBattle('probe', '복습', [pool[index]!])!.questions.map((question) => question.id);
const titles = (cards: readonly WeakCard[]) => cards.map((card) => card.title);

describe('약점 요약지 고르기', () => {
  it('착각 → 오답 노트가 남은 개념 → 맞힐 확률이 낮은 순으로 싣는다', () => {
    const entries = [
      entryOf(0, { title: '단단함', memory: memory({ box: 5, lastAt: NOW - HOUR }) }),
      entryOf(1, { title: '오래됨', memory: memory({ box: 2, lastAt: NOW - 20 * DAY }) }),
      entryOf(2, { title: '오답', memory: memory({ box: 4, lastAt: NOW - HOUR, missed: questionIds(2).slice(0, 1) }) }),
      entryOf(3, { title: '착각', memory: memory({ box: 3, lastAt: NOW - HOUR, misconception: true }) }),
      entryOf(4, { title: '기록 없음', cleared: true }),
    ];
    const cards = weakSheet(entries, NOW);
    // 오답 노트 개념은 맞힐 확률이 높아도 확률만 낮은 개념보다 앞에 온다
    expect(titles(cards)).toEqual(['착각', '오답', '오래됨', '기록 없음', '단단함']);
    expect(cards[1]!.chance).toBeGreaterThan(cards[2]!.chance);
    expect(cards[0]).toMatchObject({ nodeId: ids[3], chapterNumber: pool[3]!.chapterNumber, box: 3, misconception: true });
    for (const [index, entry] of [entries[3]!, entries[2]!, entries[1]!, entries[4]!, entries[0]!].entries()) {
      expect(cards[index]!.chance).toBe(answerChance(recallChance(entry.memory, entry.cleared, NOW), Boolean(entry.memory?.misconception)));
    }
    // 기록이 없으면 단계는 0, 떠올릴 확률 0.5 → 맞힐 확률 0.75
    expect(cards[3]).toMatchObject({ box: 0, misconception: false, chance: 0.75, notes: [] });
  });

  it('착각끼리는 오답 노트가 남은 쪽이 먼저, 확률이 같으면 장 → 이름 순이다', () => {
    const slip = { box: 2, lastAt: NOW - DAY, misconception: true };
    const entries = [
      entryOf(0, { title: '나', chapterNumber: 3, cleared: true }),
      entryOf(1, { title: '가', chapterNumber: 3, cleared: true }),
      entryOf(2, { title: '다', chapterNumber: 2, cleared: true }),
      entryOf(3, { title: '착각만', memory: memory(slip) }),
      entryOf(4, { title: '착각과 오답', memory: memory({ ...slip, box: 5, missed: questionIds(4).slice(0, 1) }) }),
    ];
    expect(titles(weakSheet(entries, NOW))).toEqual(['착각과 오답', '착각만', '다', '가', '나']);
  });

  it('size개만 싣고, 0 이하면 비운다', () => {
    const entries = pool.slice(0, 8).map((_, index) => entryOf(index, { cleared: true }));
    expect(WEAK_SHEET_SIZE).toBe(10);
    expect(weakSheet(entries, NOW)).toHaveLength(8);
    expect(weakSheet(entries, NOW, 3)).toHaveLength(3);
    expect(titles(weakSheet(entries, NOW, 3))).toEqual(titles(weakSheet(entries, NOW)).slice(0, 3));
    expect(weakSheet(entries, NOW, 0)).toEqual([]);
    expect(weakSheet(entries, NOW, -2)).toEqual([]);
    expect(weakSheet(entries, NOW, Number.NaN)).toEqual([]);
  });

  it('한 번도 겨뤄 보지 않은 개념은 싣지 않는다', () => {
    const entries = [entryOf(0), entryOf(1, { cleared: true }), entryOf(2, { memory: memory({}) }), entryOf(3)];
    expect(weakSheet(entries, NOW).map((card) => card.nodeId).sort()).toEqual([ids[1]!, ids[2]!].sort());
    expect(weakSheet([entryOf(0), entryOf(3)], NOW)).toEqual([]);
    expect(weakSheet([], NOW)).toEqual([]);
  });

  it('핵심 줄도 틀린 문제도 없는 개념은 건너뛰고 다음 개념으로 채운다', () => {
    const blank = pool[0]!;
    const noReading: ReviewConcept = { ...blank, node: { ...blank.node, readings: [] } };
    const empty: ReviewEntry = { ...entryOf(0, { title: '글 없음', memory: memory({ box: 1, misconception: true }) }), concept: noReading };
    const cards = weakSheet([empty, entryOf(1, { cleared: true }), entryOf(2, { cleared: true })], NOW, 2);
    expect(cards).toHaveLength(2);
    expect(titles(cards)).not.toContain('글 없음');
    // 글이 없어도 오답 노트가 남아 있으면 싣는다 (핵심 줄은 빈 배열)
    const noted: ReviewEntry = { ...empty, memory: memory({ missed: questionIds(0).slice(0, 2) }) };
    const [card] = weakSheet([noted], NOW);
    expect(card).toMatchObject({ title: '글 없음', points: [] });
    expect(card!.notes.length).toBeGreaterThan(0);
  });

  it('오답 노트 문제는 최근에 틀린 것부터, 문제 풀에서 없어진 문제는 뺀다', () => {
    const [first, second] = questionIds(0);
    expect(second).toBeDefined();
    const [card] = weakSheet([entryOf(0, { memory: memory({ missed: [first!, 'gone', second!] }) })], NOW);
    expect(card!.notes.map((note) => note.id)).toEqual([second, first]);
    for (const note of card!.notes) {
      expect(Object.keys(note).sort()).toEqual(['answer', 'explanation', 'id', 'prompt']);
      expect(note.prompt).not.toBe('');
      expect(typeof note.answer).toBe('boolean');
    }
    expect(card!.reason).toBe('오답 노트에 2문제가 남아 있어요');
    // 노트의 문제가 모두 없어졌으면 오답 노트 개념으로 치지 않는다
    const [stale] = weakSheet([entryOf(0, { memory: memory({ box: 1, missed: ['gone'] }) })], NOW);
    expect(stale).toMatchObject({ notes: [], reason: '아직 1단계예요' });
  });

  it('뽑힌 까닭은 착각 → 오답 노트 → 기록 없음 → 1단계 → 지난 시간 순으로 처음 맞는 것이다', () => {
    const reason = (patch: Partial<Omit<ReviewEntry, 'nodeId' | 'concept'>>) => weakSheet([entryOf(0, patch)], NOW)[0]!.reason;
    const missed = questionIds(0).slice(0, 1);
    expect(reason({ memory: memory({ box: 1, misconception: true, missed }) })).toBe('확신하고 틀린 적이 있어요');
    expect(reason({ memory: memory({ box: 1, missed }) })).toBe('오답 노트에 1문제가 남아 있어요');
    expect(reason({ cleared: true })).toBe('깬 뒤로 다시 확인한 적이 없어요');
    expect(reason({ cleared: true, memory: memory({ box: 1 }) })).toBe('아직 1단계예요');
    expect(reason({ memory: memory({ box: 2, lastAt: NOW - 3 * DAY - HOUR }) })).toBe('마지막으로 푼 지 3일 됐어요');
    expect(reason({ memory: memory({ box: 2, lastAt: NOW - DAY }) })).toBe('마지막으로 푼 지 1일 됐어요');
    expect(reason({ memory: memory({ box: 2, lastAt: NOW - DAY + 1 }) })).toBe('마지막으로 푼 지 23시간 됐어요');
    expect(reason({ memory: memory({ box: 2, lastAt: NOW - HOUR }) })).toBe('마지막으로 푼 지 1시간 됐어요');
    expect(reason({ memory: memory({ box: 2, lastAt: NOW - HOUR + 1 }) })).toBe('방금 풀었어요');
    // 마지막으로 푼 시각이 미래면 방금 푼 것으로, 읽을 수 없으면 모른다고 적는다
    expect(reason({ memory: memory({ box: 2, lastAt: NOW + DAY }) })).toBe('방금 풀었어요');
    expect(reason({ memory: memory({ box: 2, lastAt: Number.NaN }) })).toBe('마지막으로 푼 때를 알 수 없어요');
  });

  it('받은 기록을 바꾸지 않는다', () => {
    const entries = [entryOf(0, { memory: memory({ missed: questionIds(0).slice(0, 1) }) }), entryOf(1, { cleared: true })];
    const before = JSON.stringify(entries.map(({ memory: record, cleared }) => ({ record, cleared })));
    const order = entries.map((entry) => entry.nodeId);
    weakSheet(entries, NOW);
    expect(JSON.stringify(entries.map(({ memory: record, cleared }) => ({ record, cleared })))).toBe(before);
    expect(entries.map((entry) => entry.nodeId)).toEqual(order);
  });

  it('장별 묶음: 장 번호 순이고 장 안에서는 받은 순서(약한 순)를 지킨다', () => {
    const entries = [
      entryOf(0, { title: '7장 보통', chapterNumber: 7, memory: memory({ box: 2, lastAt: NOW - 5 * DAY }) }),
      entryOf(1, { title: '3장 착각', chapterNumber: 3, memory: memory({ misconception: true }) }),
      entryOf(2, { title: '7장 착각', chapterNumber: 7, memory: memory({ misconception: true, lastAt: NOW - 2 * DAY }) }),
      entryOf(3, { title: '5장 기록 없음', chapterNumber: 5, cleared: true }),
      entryOf(4, { title: '3장 단단함', chapterNumber: 3, memory: memory({ box: 5, lastAt: NOW - HOUR }) }),
    ];
    const cards = weakSheet(entries, NOW);
    const groups = byChapter(cards);
    expect(groups.map((group) => group.chapterNumber)).toEqual([3, 5, 7]);
    expect(groups.map((group) => titles(group.cards))).toEqual([['3장 착각', '3장 단단함'], ['5장 기록 없음'], ['7장 착각', '7장 보통']]);
    expect(groups.flatMap((group) => group.cards)).toHaveLength(cards.length);
    expect(byChapter([])).toEqual([]);
  });
});

describe('약점 요약지: 실제 과목 자료', () => {
  it('깬 개념이 12개면 10개를 싣고, 개념마다 그림 표기가 없는 핵심 줄이 있다', () => {
    const cleared = new Set(ids.slice(0, 12).map((id) => `node:${id}`));
    const cards = weakSheet(reviewEntries(pool, {}, cleared), NOW);
    expect(cards).toHaveLength(10);
    expect(new Set(cards.map((card) => card.nodeId)).size).toBe(10);
    for (const card of cards) {
      expect(ids.slice(0, 12)).toContain(card.nodeId);
      expect(card.points.length).toBeGreaterThan(0);
      expect(card.reason).toBe('깬 뒤로 다시 확인한 적이 없어요');
      for (const point of card.points) {
        expect(point.text).not.toContain('![');
        expect(point.text).not.toContain('fig:');
      }
    }
  });
});

describe('약점 요약지 창 그려 보기', () => {
  const store = new Map<string, string>();
  beforeAll(() => {
    vi.stubGlobal('location', { search: '', href: 'http://localhost/', pathname: '/' });
    vi.stubGlobal('navigator', { userAgent: 'node', maxTouchPoints: 0 });
    vi.stubGlobal('document', { addEventListener: noop, removeEventListener: noop, documentElement: { style: {}, dataset: {} }, body: {} });
    vi.stubGlobal('window', {
      localStorage: { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => { store.set(key, value); }, removeItem: (key: string) => { store.delete(key); } },
      matchMedia: () => ({ matches: false, addEventListener: noop, removeEventListener: noop }),
      innerWidth: 390, innerHeight: 800, devicePixelRatio: 2, addEventListener: noop, removeEventListener: noop,
    });
  });
  afterAll(() => vi.unstubAllGlobals());

  it('겨뤄 본 개념이 없으면 빈 화면 안내와 닫기 버튼만 나온다', async () => {
    const { WeakSheet } = await import('./WeakSheet');
    const html = renderToString(createElement(WeakSheet, { entries: reviewEntries(pool, {}, new Set<string>()), now: NOW, currentChapter: chapters[0]!.number, onOpenBoard: noop, onClose: noop }));
    const text = textOf(html);
    expect(text).toContain('약점 요약지');
    expect(text).toContain('아직 겨뤄 본 개념이 없어요. 몹을 이기면 약한 개념이 여기에 모여요.');
    expect(html).toMatch(/<button[^>]*class="ui-button primary[^"]*"[^>]*>닫기<\/button>/);
    expect(html).toContain('aria-label="약점 요약지 닫기"');
    expect(text).not.toContain('인쇄');
    expect(text).not.toContain('맞힐 확률');
    expect(html).not.toContain('type="radio"');
  });

  it('섞인 상태: 개수 · 장 제목 · 개념 카드 · 접힌 정답 · 어림 안내가 나온다', async () => {
    const { WeakSheet } = await import('./WeakSheet');
    // 서로 다른 장의 개념을 하나씩 고른다
    const firstChapter = chapters[0]!.number;
    const otherIndex = pool.findIndex((concept) => concept.chapterNumber !== firstChapter);
    expect(otherIndex).toBeGreaterThan(2);
    const noteIds = questionIds(1).slice(0, 1);
    const book: MemoryBook = {
      [ids[0]!]: memory({ box: 1, lastAt: NOW - HOUR, misconception: true }),
      [ids[1]!]: memory({ box: 2, lastAt: NOW - 2 * DAY, missed: noteIds }),
      [ids[otherIndex]!]: memory({ box: 4, lastAt: NOW - 6 * DAY }),
    };
    const cleared = new Set([ids[2]!, ids[otherIndex + 1]!].map((id) => `node:${id}`));
    const entries = reviewEntries(pool, book, cleared);
    const cards = weakSheet(entries, NOW);
    expect(cards).toHaveLength(5);
    const html = renderToString(createElement(WeakSheet, { entries, now: NOW, currentChapter: firstChapter, onOpenBoard: noop, onClose: noop }));
    const text = textOf(html);

    expect(text).toContain('지금 가장 틀리기 쉬운 개념 5개의 핵심만 모았어요.');
    // 개수는 5 · 10 · 20 중에 고르고 처음에는 10이다
    expect(html.match(/type="radio"/g)).toHaveLength(3);
    expect(html).toMatch(/<input[^>]*type="radio"[^>]*checked=""[^>]*value="10"|<input[^>]*type="radio"[^>]*value="10"[^>]*checked=""/);
    expect(html.match(/checked=""/g)).toHaveLength(1);
    expect(html).toContain('role="radiogroup"');
    expect(text).toContain('개수');
    expect(text).toContain('인쇄');

    // 장마다 묶음 하나
    const groups = byChapter(cards);
    expect(groups.length).toBeGreaterThan(1);
    expect(html.match(/<section/g)).toHaveLength(groups.length);
    for (const group of groups) expect(html).toMatch(new RegExp(`<h3[^>]*>${group.chapterNumber}장</h3>`));

    expect(html.match(/class="mm-weak-card[ "]/g)).toHaveLength(5);
    for (const card of cards) expect(html).toContain(`<h4 class="mm-weak-title">${card.title}</h4>`.replace(/&/g, '&amp;'));
    expect(text).toContain('맞힐 확률 약');
    for (const card of cards) expect(text).toContain(`맞힐 확률 약 ${Math.round(card.chance * 100)}%`);
    expect(html.match(/기억 단계 \d\/5/g)).toHaveLength(5);

    // 착각 카드가 맨 앞이고 까닭이 적혀 있다
    expect(cards[0]).toMatchObject({ nodeId: ids[0], misconception: true });
    expect(html.match(/class="mm-weak-card is-slip"/g)).toHaveLength(1);
    expect(text).toContain('확신하고 틀린 적이 있어요');
    expect(text).toContain('오답 노트에 1문제가 남아 있어요');
    expect(text).toContain('깬 뒤로 다시 확인한 적이 없어요');
    expect(text).toContain('마지막으로 푼 지 6일 됐어요');

    // 전에 틀린 문제: 답은 접혀 있다
    const noted = cards.find((card) => card.nodeId === ids[1])!;
    expect(noted.notes).toHaveLength(1);
    expect(text).toContain('전에 틀린 문제');
    expect(html.match(/<details/g)).toHaveLength(1);
    expect(html).not.toContain('<details open');
    expect(text).toContain('정답과 해설 보기');

    // 게시판 버튼은 지금 장의 개념에만 둔다
    const here = cards.filter((card) => card.chapterNumber === firstChapter);
    expect(here.length).toBeLessThan(cards.length);
    expect(html.match(/class="mm-weak-read"/g)).toHaveLength(here.length);
    for (const card of here) expect(html).toContain(`aria-label="${card.title} 게시판 열기"`.replace(/&/g, '&amp;'));

    expect(text).toContain('확률은 기억 기록으로 셈한 어림이에요.');
    expect(text.match(/어림/g)).toHaveLength(1);
  });

  it('게시판을 여는 함수를 주지 않으면 게시판 버튼을 두지 않는다', async () => {
    const { WeakSheet } = await import('./WeakSheet');
    const cleared = new Set(ids.slice(0, 3).map((id) => `node:${id}`));
    const html = renderToString(createElement(WeakSheet, { entries: reviewEntries(pool, {}, cleared), now: NOW, currentChapter: chapters[0]!.number, onClose: noop }));
    expect(textOf(html)).toContain('지금 가장 틀리기 쉬운 개념 3개의 핵심만 모았어요.');
    expect(html).not.toContain('게시판 열기');
  });
});
