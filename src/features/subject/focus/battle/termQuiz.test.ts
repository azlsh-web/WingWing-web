/**
 * 용어 퀴즈 — 용어와 뜻 읽기 · 가리기 · 한 판 고르기(termQuiz.ts), 헷갈린 짝 저장(confusions.ts)과
 * 창(TermQuiz)이 오류 없이 그려지는지 본다.
 * 화면은 브라우저 없이 서버 렌더로 글만 확인한다 (누르는 동작 · 글쇠 · 초점 · 배치는 여기서 못 본다).
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { bioNewSubject } from '../../../../data/mock/bioFixture';
import type { SubjectSnapshot } from '../../../../types/schema';
import { gameChapters } from '../game';
import type { ReviewConcept } from './adapter';
import {
  CONFUSION_CLEAR_STREAK, CONFUSION_LIMIT, CONFUSIONS_STORAGE_KEY, loadConfusions, pairKey, recordTermAnswer, resetConfusions, withTermAnswer,
  type Confusion,
} from './confusions';
import type { ConceptMemory, MemoryBook } from './memory';
import { reviewEntries, type ReviewEntry } from './review';
import {
  TERM_CHOICES, TERM_ROUND_SIZE, gradeTerm, maskTerm, pickTermRound, termCard,
  type TermCard, type TermQuestion,
} from './termQuiz';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const NOW = Date.UTC(2026, 11, 13, 3);
const memory = (patch: Partial<ConceptMemory>): ConceptMemory => ({
  box: 3, dueAt: NOW + DAY, lastAt: NOW - DAY, misconception: false, seen: 1, right: 1, sure: 1, sureRight: 1, hints: 0, missed: [], ...patch,
});
/** 태그를 뗀 글. 서버 렌더가 글 조각 사이에 넣는 빈 주석은 띄어 쓰지 않고 지운다 */
const textOf = (html: string) => html.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<!-- -->/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const noop = () => {};
/** 정해진 순서의 난수 (같은 씨앗이면 늘 같은 순서) */
const seeded = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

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
const indexOf = (nodeId: string) => ids.indexOf(nodeId);
const chapterOf = (nodeId: string) => pool[indexOf(nodeId)]!.chapterNumber;
/** 실제 자료로 만든 후보: 깬 개념과 기억 기록을 골라 넣는다 */
const fixture = (clearedIndexes: readonly number[], book: MemoryBook = {}) =>
  reviewEntries(pool, book, new Set(clearedIndexes.map((index) => `node:${ids[index]!}`)));
/** 첫 장의 개념 수 (실제 자료에서 첫 장은 배열 맨 앞에 이어져 있다) */
const firstChapterSize = pool.filter((concept) => concept.chapterNumber === pool[0]!.chapterNumber).length;

/** 풀의 index번째 개념에 게시판 글 · 이름 · 장 번호를 바꿔 끼운 후보 (손으로 쓴 글을 읽히는 데 쓴다) */
const made = (index: number, markdown: string, patch: Partial<Omit<ReviewEntry, 'nodeId' | 'concept'>> = {}): ReviewEntry => {
  const concept = pool[index]!;
  const reading = concept.node.readings[0]!;
  const node = { ...concept.node, readings: [{ ...reading, rev: { ...reading.rev, markdown } }] };
  return { nodeId: node.id, title: node.title, chapterNumber: 99, concept: { ...concept, node }, cleared: false, ...patch };
};
const cardOf = (markdown: string, title = '이름') => termCard(made(0, markdown, { title }));

/** 문제 하나가 규칙에 맞는지: 보기 넷 · 정답 포함 · 개념과 글자가 겹치지 않음 (같은 장인지는 실제 자료로 따로 본다) */
const expectSound = (question: TermQuestion) => {
  expect(question.choices).toHaveLength(TERM_CHOICES);
  expect(question.choices.map((choice) => choice.nodeId)).toContain(question.nodeId);
  expect(new Set(question.choices.map((choice) => choice.nodeId)).size).toBe(TERM_CHOICES);
  expect(new Set(question.choices.map((choice) => choice.term)).size).toBe(TERM_CHOICES);
  expect(question.choices.every((choice) => choice.term.length > 0)).toBe(true);
  expect(question.meaning.length).toBeGreaterThan(0);
};

describe('용어와 뜻 읽기', () => {
  it('첫 줄의 굵은 글이 용어, 줄표 뒤가 뜻이다', () => {
    const card = cardOf('**자연신학(natural theology)** — 14세기까지 유럽에서 형성된 **세계관**이다.\n- 목록 줄\n![그림](fig:a)', '자연신학');
    expect(card).toEqual({ nodeId: ids[0], title: '자연신학', chapterNumber: 99, term: '자연신학', meaning: '14세기까지 유럽에서 형성된 **세계관**이다.' });
  });

  it('용어 끝에 붙은 영어 · 연도 괄호만 뗀다', () => {
    const term = (written: string) => cardOf(`**${written}** — 뜻이다.`)?.term;
    expect(term('아리스토텔레스(Aristoteles, 384~322 B.C.)')).toBe('아리스토텔레스');
    expect(term('비글호의 항해 경로(1831~1836)')).toBe('비글호의 항해 경로');
    expect(term('해면동물(측생동물, Phylum Porifera)')).toBe('해면동물');
    // 한글로 풀어 쓴 괄호와 가운데 괄호는 용어의 일부다
    expect(term('정량적 변이와 정성적 변이(다형성)')).toBe('정량적 변이와 정성적 변이(다형성)');
    expect(term('돌연변이(mutation)의 종류와 역할')).toBe('돌연변이(mutation)의 종류와 역할');
    expect(term('계통(phylogeny)과 분류학(taxonomy)')).toBe('계통(phylogeny)과 분류학');
    // 떼고 나면 남는 글이 없으면 그대로 둔다
    expect(term('(DNA)')).toBe('(DNA)');
    expect(term('  시냅스（synapse） ')).toBe('시냅스');
  });

  it('줄표는 — · – · 띄어 쓴 - · 쌍점을 받는다', () => {
    expect(cardOf('**용어** – 뜻 하나.')?.meaning).toBe('뜻 하나.');
    expect(cardOf('**용어** - 뜻 둘.')?.meaning).toBe('뜻 둘.');
    expect(cardOf('**용어**: 뜻 셋.')?.meaning).toBe('뜻 셋.');
    expect(cardOf('▸ **용어** — 뜻 넷.')?.meaning).toBe('뜻 넷.');
    // 용어 안의 줄표는 용어의 일부다
    expect(cardOf('**생명의 계통수 — 변화를 수반한 계승(descent with modification)** — 모형이다.')).toMatchObject({ term: '생명의 계통수 — 변화를 수반한 계승', meaning: '모형이다.' });
  });

  it('뜻의 수식 · 굵은 글은 그대로 두고 그림은 지운다', () => {
    expect(cardOf('**배수성(polyploidy)** — 염색체가 $3n$, $4n$이 되는 **변화**다. ![그림](fig:x) [그림 1](fig:y) 참고.')?.meaning)
      .toBe('염색체가 $3n$, $4n$이 되는 **변화**다. 그림 1 참고.');
  });

  it('그런 줄이 없으면 null이다', () => {
    expect(cardOf('')).toBeNull();
    expect(cardOf('그냥 문단이다.\n- 목록')).toBeNull();
    expect(cardOf('**용어만 있다**')).toBeNull();
    expect(cardOf('**용어** — ')).toBeNull();
    expect(cardOf('**용어** 줄표 없이 이어지는 글')).toBeNull();
    // 목록 줄 · 코드 블록 안 · 굵은 글이 둘로 나뉜 줄은 용어 줄이 아니다
    expect(cardOf('- **목록 용어** — 뜻')).toBeNull();
    expect(cardOf('```\n**코드** — 뜻\n```')).toBeNull();
    expect(cardOf('**하나** 그리고 **둘** — 뜻')).toBeNull();
  });

  it('첫 줄이 아니어도 처음 나오는 용어 줄을 읽는다', () => {
    expect(cardOf('# 제목\n\n**용어** — 뜻이다.\n**다른 용어** — 다른 뜻.')).toMatchObject({ term: '용어', meaning: '뜻이다.' });
  });

  it('실제 자료: 모든 개념에서 용어와 뜻이 읽히고 비어 있지 않다', () => {
    const cards = fixture([]).map((entry) => termCard(entry));
    expect(cards).toHaveLength(pool.length);
    expect(cards.every((card) => card !== null && card.term.trim().length > 0 && card.meaning.trim().length > 0)).toBe(true);
    // 끝에 붙은 영어 괄호는 남지 않는다
    expect(cards.filter((card) => /\([^()]*[A-Za-z][^()]*\)$/.test(card?.term ?? ''))).toEqual([]);
    expect(cards.find((card) => card?.title === '자연신학')?.term).toBe('자연신학');
    expect(cards.find((card) => card?.title === '아리스토텔레스')?.term).toBe('아리스토텔레스');
  });
});

describe('뜻에서 용어 가리기', () => {
  it('용어(괄호째 · 짧은 꼴)와 개념 이름을 가린다', () => {
    expect(maskTerm('자연신학(natural theology)은 세계관이다. 자연신학은 14세기까지 이어졌다.', '자연신학(natural theology)', '자연신학'))
      .toBe('○○은 세계관이다. ○○은 14세기까지 이어졌다.');
    // 이름이 용어와 다르면 이름도 가린다. 용어의 일부만 같은 글은 그대로 둔다
    expect(maskTerm('돌연변이의 종류와 역할을 다룬다. 돌연변이는 변이의 근원이다.', '돌연변이(mutation)의 종류와 역할', '돌연변이의 종류와 역할'))
      .toBe('○○을 다룬다. 돌연변이는 변이의 근원이다.');
    // 짧은 꼴을 넘겨도 같다
    expect(maskTerm('소뇌는 운동을 조정한다.', '소뇌', '소뇌')).toBe('○○는 운동을 조정한다.');
  });

  it('괄호 안 영어는 용어의 괄호와 똑같을 때만 가린다', () => {
    expect(maskTerm('이 현상(Gene Flow)은 개체의 이동이다 (gene pool과는 다르다).', '유전자 확산(gene flow)', '유전자 확산'))
      .toBe('이 현상(○○)은 개체의 이동이다 (gene pool과는 다르다).');
    // 괄호 밖의 영어와 다른 괄호는 건드리지 않는다
    expect(maskTerm('gene flow라고 부르며 자연사(natural history)와는 관계없다.', '유전자 확산(gene flow)', '유전자 확산'))
      .toBe('gene flow라고 부르며 자연사(natural history)와는 관계없다.');
    // 가운데 괄호의 영어도 용어의 괄호다
    expect(maskTerm('DNA의 변화(mutation)다.', '돌연변이(mutation)의 종류와 역할', '돌연변이의 종류와 역할')).toBe('DNA의 변화(○○)다.');
  });

  it('영문 용어는 대소문자를 가리지 않고, 특수 문자가 든 용어도 그대로 찾는다', () => {
    expect(maskTerm('hiv는 HIV 감염을 일으킨다.', 'HIV', 'HIV')).toBe('○○는 ○○ 감염을 일으킨다.');
    expect(maskTerm('C++ 언어와 c++ 컴파일러.', 'C++', 'C++')).toBe('○○ 언어와 ○○ 컴파일러.');
    expect(maskTerm('f(x)는 함수다.', 'f(x)', '함수 표기')).toBe('○○는 함수다.');
  });

  it('용어가 들어 있지 않으면 그대로다', () => {
    const meaning = '자연사(natural history) 연구를 시작한 고대 그리스 철학자다.';
    expect(maskTerm(meaning, '아리스토텔레스(Aristoteles, 384~322 B.C.)', '아리스토텔레스')).toBe(meaning);
    expect(maskTerm(meaning, '', '')).toBe(meaning);
  });

  it('실제 자료: 가린 뜻에는 용어가 남지 않는다', () => {
    // 한 판을 크게 뽑아 모든 개념의 문제를 본다
    const entries = fixture(ids.map((_, index) => index));
    const round = pickTermRound(entries, NOW, seeded(3), [], pool.length);
    expect(round).toHaveLength(pool.length);
    const cards = new Map(entries.map((entry) => [entry.nodeId, termCard(entry)!]));
    for (const question of round) {
      const card = cards.get(question.nodeId)!;
      expect(question.meaning).not.toContain(card.term);
      expect(question.meaning.toLowerCase()).not.toContain(card.title.toLowerCase());
      expect(question.meaning.length).toBeGreaterThan(0);
    }
  });
});

describe('한 판 고르기', () => {
  it('한 번이라도 겨뤄 본 개념만 묻는다', () => {
    const entries = fixture([0, 1, 2, 3, 4], { [ids[60]!]: memory({ box: 2 }) });
    const round = pickTermRound(entries, NOW, seeded(1));
    expect(round.map((question) => question.nodeId).sort()).toEqual([ids[0], ids[1], ids[2], ids[3], ids[4], ids[60]].sort());
    round.forEach(expectSound);
    // 아무것도 안 만났으면 낼 문제가 없다
    expect(pickTermRound(fixture([]), NOW, seeded(1))).toEqual([]);
  });

  it('보기는 정답을 포함해 넷이고, 모두 같은 장의 가까운 개념이다', () => {
    const middle = 20;
    const entries = fixture([0, middle, firstChapterSize - 1]);
    for (let seed = 1; seed <= 20; seed += 1) {
      const round = pickTermRound(entries, NOW, seeded(seed));
      expect(round).toHaveLength(3);
      for (const question of round) {
        expectSound(question);
        expect(question.choices.every((choice) => chapterOf(choice.nodeId) === question.chapterNumber)).toBe(true);
        const at = indexOf(question.nodeId);
        const gaps = question.choices.filter((choice) => choice.nodeId !== question.nodeId).map((choice) => indexOf(choice.nodeId) - at);
        // 가운데 개념은 앞뒤 넷씩, 장의 처음 · 끝 개념은 한쪽으로 여덟까지
        if (at === middle) expect(gaps.every((gap) => Math.abs(gap) <= 4)).toBe(true);
        else if (at === 0) expect(gaps.every((gap) => gap >= 1 && gap <= 8)).toBe(true);
        else expect(gaps.every((gap) => gap <= -1 && gap >= -8)).toBe(true);
      }
    }
  });

  it('보기에는 아직 안 만난 개념도 나온다', () => {
    const round = pickTermRound(fixture([20]), NOW, seeded(5));
    expect(round).toHaveLength(1);
    expect(round[0]!.choices.filter((choice) => choice.nodeId !== ids[20])).toHaveLength(3);
  });

  it('헷갈린 짝에 든 개념을 먼저 묻고, 짝의 상대를 보기에 넣는다', () => {
    // 2번과 30번은 같은 장이지만 배열에서 멀다 (가까운 여덟에 들지 않는다)
    const entries = fixture([0, 1, 2, 30], { [ids[5]!]: memory({ box: 1, dueAt: NOW - DAY, misconception: true }) });
    const confused = [{ a: ids[30]!, b: ids[2]! }];
    for (let seed = 1; seed <= 10; seed += 1) {
      const round = pickTermRound(entries, NOW, seeded(seed), confused);
      expect(round.slice(0, 2).map((question) => question.nodeId)).toEqual([ids[30], ids[2]]);
      expect(round[0]!.choices.map((choice) => choice.nodeId)).toContain(ids[2]);
      expect(round[1]!.choices.map((choice) => choice.nodeId)).toContain(ids[30]);
      round.forEach(expectSound);
      expect(round).toHaveLength(5);
    }
  });

  it('짝의 상대를 아직 안 만났어도 보기에는 넣고, 묻지는 않는다', () => {
    const round = pickTermRound(fixture([0, 10]), NOW, seeded(2), [{ a: ids[10]!, b: ids[33]! }]);
    expect(round.map((question) => question.nodeId)).toEqual([ids[10], ids[0]]);
    expect(round[0]!.choices.map((choice) => choice.nodeId)).toContain(ids[33]);
  });

  it('헷갈린 상대가 여럿이면 최근 것부터 셋까지 넣는다', () => {
    const confused = [31, 33, 35, 37].map((index) => ({ a: ids[index]!, b: ids[10]! }));
    const round = pickTermRound(fixture([10]), NOW, seeded(4), confused);
    expect(round).toHaveLength(1);
    expect(round[0]!.choices.map((choice) => choice.nodeId).sort()).toEqual([ids[10], ids[31], ids[33], ids[35]].sort());
  });

  it('다른 장의 상대 · 없는 개념 · 자기 자신과의 짝은 보기에 넣지 않는다', () => {
    const other = firstChapterSize + 3;
    const confused = [{ a: ids[10]!, b: ids[other]! }, { a: ids[10]!, b: '없는-개념' }, { a: ids[10]!, b: ids[10]! }];
    const round = pickTermRound(fixture([10]), NOW, seeded(6), confused);
    expect(round).toHaveLength(1);
    expectSound(round[0]!);
    expect(round[0]!.choices.every((choice) => chapterOf(choice.nodeId) === round[0]!.chapterNumber)).toBe(true);
  });

  it('복습할 때가 된 개념을 먼저, 그다음은 기억 단계가 낮은 개념부터 묻는다', () => {
    const entries = fixture([], {
      [ids[3]!]: memory({ box: 1, dueAt: NOW + HOUR }),
      [ids[12]!]: memory({ box: 2, dueAt: NOW + HOUR }),
      [ids[20]!]: memory({ box: 4, dueAt: NOW - 1 }),
      [ids[28]!]: memory({ box: 5, dueAt: NOW - DAY }),
    });
    const order = pickTermRound(entries, NOW, seeded(1)).map((question) => question.nodeId);
    // 때가 된 것(단계 4 · 5)이 때가 안 된 약한 것(단계 1 · 2)보다 앞이다
    expect(order).toEqual([ids[20], ids[28], ids[3], ids[12]]);
    // 기록 없이 깨기만 한 개념은 복습할 때가 된 것으로 친다
    expect(pickTermRound(fixture([30], { [ids[3]!]: memory({ box: 1, dueAt: NOW + HOUR }) }), NOW, seeded(1)).map((question) => question.nodeId)).toEqual([ids[30], ids[3]]);
  });

  it('한 판에서 같은 개념을 두 번 묻지 않는다', () => {
    const entries = fixture([0, 1, 2, 3], { [ids[1]!]: memory({ box: 1, dueAt: NOW - 1 }) });
    const confused = [{ a: ids[1]!, b: ids[2]! }, { a: ids[2]!, b: ids[1]! }, { a: ids[1]!, b: ids[3]! }];
    const asked = pickTermRound(entries, NOW, seeded(9), confused).map((question) => question.nodeId);
    expect(asked).toHaveLength(4);
    expect(new Set(asked).size).toBe(4);
    // 후보 배열에 같은 개념이 두 번 들어 있어도 마찬가지다
    const doubled = [...entries, ...entries];
    expect(pickTermRound(doubled, NOW, seeded(9), confused).map((question) => question.nodeId)).toEqual(asked);
  });

  it('문제 수: 기본은 여덟, 넘긴 수만큼, 0 이하 · NaN이면 없다', () => {
    const entries = fixture(ids.slice(0, 30).map((_, index) => index));
    expect(TERM_ROUND_SIZE).toBe(8);
    expect(pickTermRound(entries, NOW, seeded(1))).toHaveLength(8);
    expect(pickTermRound(entries, NOW, seeded(1), [], 3)).toHaveLength(3);
    expect(pickTermRound(entries, NOW, seeded(1), [], 2.9)).toHaveLength(2);
    expect(pickTermRound(entries, NOW, seeded(1), [], 100)).toHaveLength(30);
    expect(pickTermRound(entries, NOW, seeded(1), [], 0)).toEqual([]);
    expect(pickTermRound(entries, NOW, seeded(1), [], -2)).toEqual([]);
    expect(pickTermRound(entries, NOW, seeded(1), [], Number.NaN)).toEqual([]);
    // 적게 뽑은 판은 많이 뽑은 판의 앞부분과 같은 개념이다
    expect(pickTermRound(entries, NOW, seeded(1), [], 3).map((question) => question.nodeId))
      .toEqual(pickTermRound(entries, NOW, seeded(1)).slice(0, 3).map((question) => question.nodeId));
  });

  it('같은 난수면 늘 같은 판이고, 난수가 달라도 묻는 개념과 순서는 같다', () => {
    const entries = fixture(ids.slice(0, 30).map((_, index) => index), { [ids[7]!]: memory({ box: 1, dueAt: NOW - 1 }) });
    const confused = [{ a: ids[4]!, b: ids[6]! }];
    const first = pickTermRound(entries, NOW, seeded(42), confused);
    expect(pickTermRound(entries, NOW, seeded(42), confused)).toEqual(first);
    const second = pickTermRound(entries, NOW, seeded(43), confused);
    expect(second.map((question) => question.nodeId)).toEqual(first.map((question) => question.nodeId));
    expect(second).not.toEqual(first);
  });

  it('난수가 범위를 벗어나도 보기가 깨지지 않는다', () => {
    const entries = fixture([0, 20]);
    for (const random of [() => 1, () => 0, () => Number.NaN, () => -3, () => 7]) {
      const round = pickTermRound(entries, NOW, random);
      expect(round).toHaveLength(2);
      round.forEach(expectSound);
    }
  });

  it('장에 용어가 넷보다 적으면 그 장에서는 문제를 내지 않는다', () => {
    const line = (term: string) => `**${term}** — ${term}의 뜻이다.`;
    const three = ['가', '나', '다'].map((term, index) => made(index, line(term), { title: term, cleared: true }));
    expect(pickTermRound(three, NOW, seeded(1))).toEqual([]);
    const four = [...three, made(3, line('라'), { title: '라' })];
    const round = pickTermRound(four, NOW, seeded(1));
    // 넷째는 안 만난 개념이라 묻지 않지만 보기로는 쓴다
    expect(round.map((question) => question.nodeId)).toEqual(three.map((entry) => entry.nodeId));
    round.forEach(expectSound);
    // 용어 줄이 없는 개념은 묻지도 않고 보기로도 쓰지 않는다
    const broken = [...three, made(3, '용어 줄이 없는 글', { title: '라', cleared: true })];
    expect(pickTermRound(broken, NOW, seeded(1))).toEqual([]);
    // 다른 장의 개념으로 채우지 않는다
    const apart = [...three, made(3, line('라'), { title: '라', chapterNumber: 100, cleared: true })];
    expect(pickTermRound(apart, NOW, seeded(1))).toEqual([]);
  });

  it('보기에 같은 글자의 용어를 둘 넣지 않는다', () => {
    const line = (term: string) => `**${term}** — 뜻이다.`;
    // 영어 괄호를 떼면 같은 글자가 되는 두 개념
    const entries = [
      made(0, line('가'), { cleared: true }), made(1, line('나(alpha)'), { cleared: true }), made(2, line('나(beta)'), { cleared: true }),
      made(3, line('다'), { cleared: true }),
    ];
    // 서로 다른 글자가 셋뿐이라 어느 개념도 보기 넷을 채우지 못한다
    expect(pickTermRound(entries, NOW, seeded(1))).toEqual([]);
    const round = pickTermRound([...entries, made(4, line('라'))], NOW, seeded(1), [{ a: entries[1]!.nodeId, b: entries[2]!.nodeId }]);
    expect(round).toHaveLength(4);
    round.forEach(expectSound);
  });

  it('뜻에 든 용어는 가려서 보여 준다', () => {
    const entries = [
      made(0, '**소뇌(cerebellum)** — 소뇌는 운동을 조정한다 (cerebellum).', { title: '소뇌', cleared: true }),
      ...['대뇌', '간뇌', '연수'].map((term, index) => made(index + 1, `**${term}** — ${term}의 뜻.`, { title: term })),
    ];
    const round = pickTermRound(entries, NOW, seeded(1));
    expect(round).toHaveLength(1);
    expect(round[0]!.meaning).toBe('○○는 운동을 조정한다 (○○).');
    expect(round[0]!.choices.map((choice) => choice.term).sort()).toEqual(['간뇌', '대뇌', '소뇌', '연수']);
  });
});

describe('채점', () => {
  const question: TermQuestion = { nodeId: 'a', chapterNumber: 1, meaning: '뜻', choices: ['a', 'b', 'c', 'd'].map((nodeId) => ({ nodeId, term: nodeId })) };

  it('맞히면 애매하게 맞힘, 틀리면 애매하게 틀림으로 친다', () => {
    expect(gradeTerm(question, 'a')).toEqual({ nodeId: 'a', pickedId: 'a', correct: true, outcome: 'unsure-right' });
    expect(gradeTerm(question, 'c')).toEqual({ nodeId: 'a', pickedId: 'c', correct: false, outcome: 'unsure-wrong' });
    // 보기에 없는 것을 골라도 틀린 답이다
    expect(gradeTerm(question, '없음')).toMatchObject({ correct: false, outcome: 'unsure-wrong' });
  });
});

describe('헷갈린 짝 (계산)', () => {
  const wrong = (nodeId: string, pickedId: string) => ({ nodeId, pickedId, correct: false });
  const right = (nodeId: string) => ({ nodeId, pickedId: nodeId, correct: true });

  it('짝의 키는 순서와 상관없다', () => {
    expect(pairKey('b', 'a')).toBe(pairKey('a', 'b'));
    expect(pairKey('a', 'b')).not.toBe(pairKey('a', 'c'));
    expect(pairKey('bnew-7', 'bnew-5')).toBe('bnew-5|bnew-7');
  });

  it('틀리면 (묻는 개념, 고른 개념) 짝을 적고, 다시 틀리면 횟수를 올린다', () => {
    const first = withTermAnswer([], wrong('b', 'a'), 1000);
    expect(first).toEqual([{ a: 'a', b: 'b', count: 1, lastAt: 1000, streak: 0 }]);
    // 거꾸로 헷갈려도 같은 짝이다
    const second = withTermAnswer(first, wrong('a', 'b'), 2000);
    expect(second).toEqual([{ a: 'a', b: 'b', count: 2, lastAt: 2000, streak: 0 }]);
    // 받은 목록은 건드리지 않는다
    expect(first).toEqual([{ a: 'a', b: 'b', count: 1, lastAt: 1000, streak: 0 }]);
  });

  it('최근에 헷갈린 짝이 앞에 온다', () => {
    let list = withTermAnswer([], wrong('a', 'b'), 1000);
    list = withTermAnswer(list, wrong('c', 'd'), 2000);
    expect(list.map((pair) => pairKey(pair.a, pair.b))).toEqual(['c|d', 'a|b']);
    list = withTermAnswer(list, wrong('a', 'b'), 3000);
    expect(list.map((pair) => pairKey(pair.a, pair.b))).toEqual(['a|b', 'c|d']);
  });

  it('맞히면 묻는 개념이 든 짝마다 이어 맞힌 횟수가 오르고, 다른 짝은 그대로다', () => {
    const list: Confusion[] = [
      { a: 'a', b: 'b', count: 2, lastAt: 3000, streak: 0 },
      { a: 'b', b: 'c', count: 1, lastAt: 2000, streak: 0 },
      { a: 'c', b: 'd', count: 1, lastAt: 1000, streak: 0 },
    ];
    expect(withTermAnswer(list, right('b'), 4000)).toEqual([
      { a: 'a', b: 'b', count: 2, lastAt: 3000, streak: 1 },
      { a: 'b', b: 'c', count: 1, lastAt: 2000, streak: 1 },
      { a: 'c', b: 'd', count: 1, lastAt: 1000, streak: 0 },
    ]);
    expect(list[0]!.streak).toBe(0);
    // 짝에 없는 개념을 맞히면 달라지는 게 없다
    expect(withTermAnswer(list, right('z'), 4000)).toEqual(list);
  });

  it('이어서 CONFUSION_CLEAR_STREAK번 맞히면 뗀다', () => {
    expect(CONFUSION_CLEAR_STREAK).toBe(2);
    let list = withTermAnswer([], wrong('a', 'b'), 1000);
    list = withTermAnswer(list, right('a'), 2000);
    expect(list).toEqual([{ a: 'a', b: 'b', count: 1, lastAt: 1000, streak: 1 }]);
    // 짝의 어느 쪽을 맞혀도 센다
    expect(withTermAnswer(list, right('b'), 3000)).toEqual([]);
    expect(withTermAnswer(list, right('a'), 3000)).toEqual([]);
  });

  it('맞히다가 다시 헷갈리면 이어 맞힌 횟수가 0으로 돌아간다', () => {
    let list = withTermAnswer([], wrong('a', 'b'), 1000);
    list = withTermAnswer(list, right('a'), 2000);
    list = withTermAnswer(list, wrong('b', 'a'), 3000);
    expect(list).toEqual([{ a: 'a', b: 'b', count: 2, lastAt: 3000, streak: 0 }]);
    // 다른 개념과 헷갈린 것은 이 짝을 건드리지 않는다
    list = withTermAnswer(withTermAnswer(list, right('a'), 4000), wrong('a', 'c'), 5000);
    expect(list).toEqual([{ a: 'a', b: 'c', count: 1, lastAt: 5000, streak: 0 }, { a: 'a', b: 'b', count: 2, lastAt: 3000, streak: 1 }]);
  });

  it('많아야 CONFUSION_LIMIT개만 남기고 오래된 것부터 버린다', () => {
    let list: Confusion[] = [];
    for (let at = 1; at <= CONFUSION_LIMIT + 5; at += 1) list = withTermAnswer(list, wrong(`n${at}`, 'x'), at * 1000);
    expect(list).toHaveLength(CONFUSION_LIMIT);
    expect(list[0]).toMatchObject({ a: `n${CONFUSION_LIMIT + 5}`, b: 'x' });
    expect(list.some((pair) => pair.a === 'n5')).toBe(false);
    expect(list.some((pair) => pair.a === 'n6')).toBe(true);
  });

  it('말이 안 되는 답은 적지 않는다', () => {
    const list = withTermAnswer([], wrong('a', 'b'), 1000);
    expect(withTermAnswer(list, wrong('a', 'a'), 2000)).toEqual(list);
    expect(withTermAnswer(list, wrong('a', ''), 2000)).toEqual(list);
    expect(withTermAnswer(list, wrong('', 'b'), 2000)).toEqual(list);
    expect(withTermAnswer(list, wrong('a', 'c'), Number.NaN)).toEqual(list);
  });
});

describe('브라우저가 있어야 하는 것', () => {
  const store = new Map<string, string>();
  const localStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => { store.set(key, value); },
    removeItem: (key: string) => { store.delete(key); },
  };
  const browser = { matchMedia: () => ({ matches: false, addEventListener: noop, removeEventListener: noop }), innerWidth: 390, innerHeight: 800, devicePixelRatio: 2, addEventListener: noop, removeEventListener: noop };
  beforeAll(() => {
    vi.stubGlobal('location', { search: '', href: 'http://localhost/', pathname: '/' });
    vi.stubGlobal('navigator', { userAgent: 'node', maxTouchPoints: 0 });
    vi.stubGlobal('document', { addEventListener: noop, removeEventListener: noop, documentElement: { style: {}, dataset: {} }, body: {} });
    vi.stubGlobal('window', { localStorage, ...browser });
  });
  afterAll(() => vi.unstubAllGlobals());
  beforeEach(() => store.clear());

  describe('헷갈린 짝 (저장)', () => {
    it('적은 답을 그대로 다시 읽는다 (최근 것부터)', () => {
      expect(loadConfusions()).toEqual([]);
      recordTermAnswer({ nodeId: 'b', pickedId: 'a', correct: false }, 1000);
      const saved = recordTermAnswer({ nodeId: 'c', pickedId: 'd', correct: false }, 2000);
      expect(saved).toEqual([{ a: 'c', b: 'd', count: 1, lastAt: 2000, streak: 0 }, { a: 'a', b: 'b', count: 1, lastAt: 1000, streak: 0 }]);
      expect(loadConfusions()).toEqual(saved);
      expect(JSON.parse(store.get(CONFUSIONS_STORAGE_KEY)!)).toEqual({ pairs: saved });
      // 이어서 맞히면 떼어지고, 그것도 저장된다
      recordTermAnswer({ nodeId: 'a', pickedId: 'a', correct: true }, 3000);
      expect(recordTermAnswer({ nodeId: 'b', pickedId: 'b', correct: true }, 4000)).toEqual([{ a: 'c', b: 'd', count: 1, lastAt: 2000, streak: 0 }]);
      expect(loadConfusions()).toEqual([{ a: 'c', b: 'd', count: 1, lastAt: 2000, streak: 0 }]);
    });

    it('헷갈린 짝이 없을 때 맞힌 답은 아무것도 적지 않는다', () => {
      expect(recordTermAnswer({ nodeId: 'a', pickedId: 'a', correct: true }, 1000)).toEqual([]);
      expect(store.has(CONFUSIONS_STORAGE_KEY)).toBe(false);
    });

    it('깨진 값 · 잘못된 칸은 버리고 살릴 것만 읽는다', () => {
      for (const raw of ['', '{', 'null', '[]', '3', '"글자"', '{"pairs":"x"}', '{"pairs":{}}', '{"records":[]}']) {
        store.set(CONFUSIONS_STORAGE_KEY, raw);
        expect(loadConfusions()).toEqual([]);
      }
      store.set(CONFUSIONS_STORAGE_KEY, JSON.stringify({ pairs: [
        { a: 'b', b: 'a', count: 2.7, lastAt: 1000, streak: 1 },
        { a: 'c', b: 'd', count: 1, lastAt: 5000 },
        null, 7, 'x', [],
        { a: 'e', b: 'e', count: 1, lastAt: 1000, streak: 0 },
        { a: '', b: 'f', count: 1, lastAt: 1000, streak: 0 },
        { a: 1, b: 'f', count: 1, lastAt: 1000, streak: 0 },
        { a: 'g', b: 'h', count: 0, lastAt: 1000, streak: 0 },
        { a: 'g', b: 'h', count: 'x', lastAt: 1000, streak: 0 },
        { a: 'i', b: 'j', count: 1, lastAt: 'x', streak: 0 },
        { a: 'i', b: 'j', count: 1, lastAt: -1, streak: 0 },
        { a: 'k', b: 'l', count: 1, lastAt: 1000, streak: CONFUSION_CLEAR_STREAK },
        { a: 'a', b: 'b', count: 9, lastAt: 500, streak: 0 },
      ] }));
      // 순서를 바로잡고(a < b), 최근 것부터 놓고, 같은 짝은 최근 것만 남긴다
      expect(loadConfusions()).toEqual([
        { a: 'c', b: 'd', count: 1, lastAt: 5000, streak: 0 },
        { a: 'a', b: 'b', count: 2, lastAt: 1000, streak: 1 },
      ]);
      // 잘못된 값이 있어도 다음 답은 살린 것 위에 적는다
      expect(recordTermAnswer({ nodeId: 'a', pickedId: 'b', correct: false }, 6000)[0]).toEqual({ a: 'a', b: 'b', count: 3, lastAt: 6000, streak: 0 });
    });

    it('한도보다 많이 적혀 있어도 최근 CONFUSION_LIMIT개만 읽는다', () => {
      const pairs = Array.from({ length: CONFUSION_LIMIT + 10 }, (_, at) => ({ a: `n${at}`, b: 'x', count: 1, lastAt: at + 1, streak: 0 }));
      store.set(CONFUSIONS_STORAGE_KEY, JSON.stringify({ pairs }));
      const loaded = loadConfusions();
      expect(loaded).toHaveLength(CONFUSION_LIMIT);
      expect(loaded[0]!.lastAt).toBe(CONFUSION_LIMIT + 10);
    });

    it('지우면 처음부터다', () => {
      recordTermAnswer({ nodeId: 'a', pickedId: 'b', correct: false }, 1000);
      resetConfusions();
      expect(store.has(CONFUSIONS_STORAGE_KEY)).toBe(false);
      expect(loadConfusions()).toEqual([]);
    });

    it('저장소를 못 써도 던지지 않는다', () => {
      const blocked = () => { throw new Error('막힘'); };
      vi.stubGlobal('window', { localStorage: { getItem: blocked, setItem: blocked, removeItem: blocked }, ...browser });
      try {
        expect(loadConfusions()).toEqual([]);
        // 이번 답을 반영한 목록은 그대로 돌려준다
        expect(recordTermAnswer({ nodeId: 'a', pickedId: 'b', correct: false }, 1000)).toEqual([{ a: 'a', b: 'b', count: 1, lastAt: 1000, streak: 0 }]);
        expect(() => resetConfusions()).not.toThrow();
      } finally {
        vi.stubGlobal('window', { localStorage, ...browser });
      }
    });
  });

  describe('용어 퀴즈 창 그려 보기', () => {
    const choiceButtons = (html: string) => html.match(/<button[^>]*class="mm-term-choice[ "][^>]*>/g) ?? [];
    const meaningOf = (html: string) => textOf(/<p class="mm-term-meaning"[^>]*>([\s\S]*?)<\/p>/.exec(html)?.[1] ?? '').trim();
    const cardsOf = (entries: readonly ReviewEntry[]) => new Map(entries.flatMap((entry): [string, TermCard][] => {
      const card = termCard(entry);
      return card ? [[entry.nodeId, card]] : [];
    }));

    it('첫 문제: 물음 · 뜻 · 보기 넷이 나오고, 고르기 전에는 설명이 없다', async () => {
      const { TermQuiz } = await import('./TermQuiz');
      const entries = fixture(ids.slice(0, 30).map((_, index) => index));
      const expected = pickTermRound(entries, NOW, seeded(11))[0]!;
      const html = renderToString(createElement(TermQuiz, { entries, now: NOW, onAnswer: noop, onOpenBoard: noop, readableNodeIds: new Set(ids), onClose: noop, random: seeded(11) }));
      const text = textOf(html);
      expect(html).toContain('<div class="mm-term">');
      expect(html).toContain('aria-label="용어 퀴즈 닫기"');
      expect(html).toContain('aria-label="문제"');
      expect(text).toContain('용어 퀴즈');
      expect(text).toContain('1/8');
      expect(text).toContain('8문제 중 1번째');
      expect(text).toContain('이 뜻에 맞는 용어는?');
      expect(meaningOf(html)).toBe(expected.meaning);
      const buttons = choiceButtons(html);
      expect(buttons).toHaveLength(4);
      expect(buttons.some((button) => /aria-disabled|is-right|is-wrong|disabled=/.test(button))).toBe(false);
      for (const choice of expected.choices) expect(text).toContain(choice.term);
      // 고르기 전: 정답 표시 · 설명 · 다음 버튼이 없다
      expect(html).toContain('<div class="mm-term-feedback" aria-live="polite"></div>');
      expect(html).not.toContain('mm-term-mark');
      expect(html).not.toContain('mm-term-actions');
      expect(text).not.toContain('맞았어요');
      expect(text).not.toContain('가려 보기');
      expect(text).not.toContain('게시판 열기');
    });

    it('뜻에 든 용어는 가려서 보여 준다', async () => {
      const { TermQuiz } = await import('./TermQuiz');
      const entries = [
        made(0, '**소뇌(cerebellum)** — 소뇌는 운동을 조정한다.', { title: '소뇌', cleared: true }),
        ...['대뇌', '간뇌', '연수'].map((term, index) => made(index + 1, `**${term}** — ${term}의 뜻.`, { title: term })),
      ];
      const html = renderToString(createElement(TermQuiz, { entries, now: NOW, onAnswer: noop, onClose: noop, random: seeded(1) }));
      expect(meaningOf(html)).toBe('○○는 운동을 조정한다.');
      expect(textOf(html)).toContain('1/1');
      expect(choiceButtons(html)).toHaveLength(4);
    });

    it('헷갈린 짝을 넘기면 그 개념이 첫 문제로 나온다', async () => {
      const { TermQuiz } = await import('./TermQuiz');
      const entries = fixture(ids.slice(0, 30).map((_, index) => index));
      const confusions: Confusion[] = [{ a: ids[25]!, b: ids[27]!, count: 1, lastAt: NOW - HOUR, streak: 0 }];
      const cards = cardsOf(entries);
      const html = renderToString(createElement(TermQuiz, { entries, now: NOW, confusions, onAnswer: noop, onClose: noop, random: seeded(2) }));
      expect(meaningOf(html)).toBe(pickTermRound(entries, NOW, seeded(2), confusions)[0]!.meaning);
      expect(textOf(html)).toContain(cards.get(ids[25]!)!.term);
      expect(textOf(html)).toContain(cards.get(ids[27]!)!.term);
    });

    it('낼 문제가 없으면 안내와 닫기만 나온다', async () => {
      const { TermQuiz } = await import('./TermQuiz');
      const html = renderToString(createElement(TermQuiz, { entries: fixture([]), now: NOW, onAnswer: noop, onClose: noop }));
      const text = textOf(html);
      expect(text).toContain('아직 낼 문제가 없어요. 몹을 이기면 그 개념의 용어가 여기에 나와요.');
      expect(text).toContain('닫기');
      expect(choiceButtons(html)).toHaveLength(0);
      expect(text).not.toContain('이 뜻에 맞는 용어는?');
    });

    it('맞힌 뒤: 보기가 잠기고 정답 표시와 가리지 않은 용어 · 뜻, 다음 버튼이 나온다', async () => {
      const { TermQuizPaper } = await import('./TermQuiz');
      const entries = fixture([20]);
      const cards = cardsOf(entries);
      const question = pickTermRound(entries, NOW, seeded(3))[0]!;
      const html = renderToString(createElement(TermQuizPaper, { question, index: 0, total: 3, answer: gradeTerm(question, question.nodeId), cards, onChoose: noop, onNext: noop, onOpenBoard: noop }));
      const text = textOf(html);
      const buttons = choiceButtons(html);
      expect(buttons).toHaveLength(4);
      expect(buttons.every((button) => button.includes('aria-disabled="true"') && !/\sdisabled=/.test(button))).toBe(true);
      expect(buttons.filter((button) => button.includes('is-right'))).toHaveLength(1);
      expect(buttons.filter((button) => button.includes('is-wrong'))).toHaveLength(0);
      expect(html.match(/mm-term-mark/g)).toHaveLength(1);
      expect(text).toContain('정답');
      expect(text).not.toContain('내 답');
      expect(text).toContain('맞았어요.');
      const card = cards.get(question.nodeId)!;
      expect(text).toContain(`${card.term} : ${card.meaning}`);
      expect(text).not.toContain('가려 보기');
      expect(text).not.toContain('게시판 열기');
      expect(text).toContain('다음');
      expect(text).not.toContain('결과 보기');
    });

    it('틀린 뒤: 정답과 내가 고른 것의 뜻을 나란히 보여 준다', async () => {
      const { TermQuizPaper } = await import('./TermQuiz');
      const entries = fixture([20]);
      const cards = cardsOf(entries);
      const question = pickTermRound(entries, NOW, seeded(3))[0]!;
      const pickedId = question.choices.find((choice) => choice.nodeId !== question.nodeId)!.nodeId;
      const props = { question, index: 2, total: 3, answer: gradeTerm(question, pickedId), cards, onChoose: noop, onNext: noop };
      const html = renderToString(createElement(TermQuizPaper, { ...props, onOpenBoard: noop }));
      const text = textOf(html);
      const buttons = choiceButtons(html);
      expect(buttons.filter((button) => button.includes('is-right'))).toHaveLength(1);
      expect(buttons.filter((button) => button.includes('is-wrong'))).toHaveLength(1);
      expect(html.match(/mm-term-mark/g)).toHaveLength(2);
      expect(text).toContain('내 답');
      expect(text).not.toContain('맞았어요');
      expect(text).toContain('가려 보기');
      const rightCard = cards.get(question.nodeId)!;
      const pickedCard = cards.get(pickedId)!;
      expect(text).toMatch(new RegExp(`정답\\s+${escapeRegExp(rightCard.term)}\\s+${escapeRegExp(rightCard.meaning)}`));
      expect(text).toMatch(new RegExp(`내가 고른 것\\s+${escapeRegExp(pickedCard.term)}\\s+${escapeRegExp(pickedCard.meaning)}`));
      expect(html).toContain(`aria-label="${rightCard.title} 게시판 열기"`);
      // 마지막 문제에서는 결과 보기
      expect(text).toContain('결과 보기');
      // 게시판을 열 수 없는 개념이면 버튼을 두지 않는다
      expect(textOf(renderToString(createElement(TermQuizPaper, props)))).not.toContain('게시판 열기');
    });

    it('결과: 맞힌 수와 헷갈린 짝을 보여 준다', async () => {
      const { TermQuizResult } = await import('./TermQuiz');
      const entries = fixture([0, 1, 2]);
      const cards = cardsOf(entries);
      const term = (index: number) => cards.get(ids[index]!)!.term;
      const answers = [
        { nodeId: ids[0]!, pickedId: ids[0]!, correct: true, outcome: 'unsure-right' as const },
        { nodeId: ids[1]!, pickedId: ids[3]!, correct: false, outcome: 'unsure-wrong' as const },
        { nodeId: ids[3]!, pickedId: ids[1]!, correct: false, outcome: 'unsure-wrong' as const },
        { nodeId: ids[2]!, pickedId: ids[4]!, correct: false, outcome: 'unsure-wrong' as const },
      ];
      const html = renderToString(createElement(TermQuizResult, { answers, cards, onClose: noop }));
      const text = textOf(html);
      expect(text).toContain('4문제 중 1문제를 맞혔어요');
      expect(text).toContain('헷갈린 짝');
      // 같은 짝은 한 번만 적는다
      expect(html.match(/class="mm-term-pair"/g)).toHaveLength(2);
      expect(text).toMatch(new RegExp(`${escapeRegExp(term(1))}\\s+↔\\s+${escapeRegExp(term(3))}`));
      expect(text).toMatch(new RegExp(`${escapeRegExp(term(2))}\\s+↔\\s+${escapeRegExp(term(4))}`));
      expect(text).toContain('다음 용어 퀴즈에서 이 짝이 먼저 나와요.');
      expect(text).not.toContain('모두 가려냈어요');
      expect(text).toContain('닫기');

      const perfect = textOf(renderToString(createElement(TermQuizResult, { answers: answers.slice(0, 1), cards, onClose: noop })));
      expect(perfect).toContain('1문제 중 1문제를 맞혔어요');
      expect(perfect).toContain('모두 가려냈어요.');
      expect(perfect).not.toContain('헷갈린 짝');
    });
  });
});

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
