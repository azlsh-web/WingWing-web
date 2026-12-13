/**
 * 용어 퀴즈 — 개념의 뜻을 보고, 헷갈리기 쉬운 가까운 개념 넷 가운데 맞는 용어를 고른다.
 * 맞고 틀림만 가리는 OX 전투와 달리 비슷한 개념을 서로 가려내는 연습이다.
 * 여기에는 계산만 둔다 (화면은 TermQuiz, 헷갈린 짝 저장은 confusions.ts). 시각과 난수는 부르는 쪽이 넘긴다.
 * - 용어와 뜻: 게시판 글 첫 줄 `**용어(English)** — 뜻`에서 읽는다.
 * - 보기: 같은 장에서 배열상 가까운 개념 (가까울수록 헷갈린다). 전에 헷갈린 짝의 상대는 꼭 넣는다.
 */
import { dueConcepts, weakestConcepts, type AnswerOutcome } from './memory';
import type { ReviewEntry } from './review';

/** 개념의 용어와 뜻 (게시판 첫 줄에서 읽는다) */
export interface TermCard {
  nodeId: string;
  title: string;
  chapterNumber: number;
  /** 보기에 쓰는 짧은 용어 (끝에 붙은 영어 · 연도 괄호는 뗐다) */
  term: string;
  /** 줄표 뒤의 뜻. 굵은 글 · 수식 표기가 그대로 남아 있다 (한 줄 마크다운으로 그린다) */
  meaning: string;
}

/** 가린 자리에 넣는 글자 */
const MASK = '○○';
/** `**용어** — 뜻`. 줄표 자리에는 —, –, 띄어 쓴 -, 쌍점을 받는다. 굵은 글이 둘로 나뉜 줄은 용어 줄로 보지 않는다 */
const DEFINITION = /^\s*(?:▸\s*)?\*\*((?:(?!\*\*).)+)\*\*\s*(?:[—–:：]|-(?=\s))\s*(.*)$/;
const FENCE = /^\s*(?:```|~~~)/;
const IMAGE = /!\[[^\]]*\]\([^)]*\)/g;
const FIG_LINK = /\[([^\]]*)\]\(fig:[^)]*\)/g;
/** 맨 끝의 괄호 하나 */
const TRAILING_NOTE = /\s*[(（]([^()（）]*)[)）]\s*$/;
/** 글 안의 괄호 (겹친 괄호는 보지 않는다) */
const NOTE = /([(（])([^()（）]*)([)）])/g;
const LATIN = /[A-Za-z]/;
/** 숫자와 구분 기호만 든 괄호 (연도) */
const YEARS = /^(?=.*\d)[\d\s~\-–.,·]+$/;

/** 그림을 지우고 공백을 정리한다 */
const tidy = (text: string) => text.replace(IMAGE, ' ').replace(FIG_LINK, '$1').replace(/\s+/g, ' ').trim();

/** 용어 끝에 붙은 영어 · 연도 괄호를 뗀다. 떼고 나면 남는 글이 없을 때는 그대로 둔다 */
function shortTerm(term: string): string {
  const whole = term.trim();
  const note = TRAILING_NOTE.exec(whole);
  if (!note) return whole;
  const inner = note[1] ?? '';
  if (!LATIN.test(inner) && !YEARS.test(inner)) return whole;
  return whole.slice(0, note.index).trim() || whole;
}

/** 첫 줄에서 읽은 것. raw는 괄호까지 적힌 그대로의 용어다 (가릴 때 쓴다) */
interface Definition {
  raw: string;
  term: string;
  meaning: string;
}

function definitionOf(markdown: string): Definition | null {
  let inFence = false;
  for (const line of markdown.replace(/\r\n?/g, '\n').split('\n')) {
    if (FENCE.test(line)) { inFence = !inFence; continue; }
    if (inFence) continue;
    const match = DEFINITION.exec(line);
    if (!match) continue;
    const raw = tidy(match[1] ?? '');
    const meaning = tidy(match[2] ?? '');
    const term = shortTerm(raw);
    if (term && meaning) return { raw, term, meaning };
  }
  return null;
}

const markdownOf = (entry: Pick<ReviewEntry, 'concept'>) => entry.concept.node.readings[0]?.rev.markdown ?? '';

/** 게시판 글 첫 줄 `**용어** — 뜻`에서 읽는다. 그런 줄이 없으면 null */
export function termCard(entry: Pick<ReviewEntry, 'nodeId' | 'title' | 'chapterNumber' | 'concept'>): TermCard | null {
  const definition = definitionOf(markdownOf(entry));
  if (!definition) return null;
  return { nodeId: entry.nodeId, title: entry.title, chapterNumber: entry.chapterNumber, term: definition.term, meaning: definition.meaning };
}

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * 뜻 안에 용어가 그대로 들어 있으면 가린다 (답이 보이지 않게).
 * 용어(괄호째 · 짧은 꼴)와 개념 이름을 가리고, 괄호 안 글은 용어에 붙은 영어 괄호와 똑같을 때만 가린다. 그 밖의 글은 건드리지 않는다.
 * 영문은 대소문자를 가리지 않는다.
 */
export function maskTerm(meaning: string, term: string, title: string): string {
  const raw = term.trim();
  // 긴 것부터 가려야 짧은 꼴이 먼저 걸려 괄호만 남는 일이 없다
  const words = [...new Set([raw, shortTerm(raw), title.trim()])].filter(Boolean).sort((a, b) => b.length - a.length);
  let masked = meaning;
  for (const word of words) masked = masked.replace(new RegExp(escaped(word), 'gi'), MASK);
  const notes = new Set<string>();
  for (const note of raw.matchAll(NOTE)) {
    const inner = (note[2] ?? '').trim();
    if (LATIN.test(inner)) notes.add(inner.toLowerCase());
  }
  if (!notes.size) return masked;
  return masked.replace(NOTE, (whole, open: string, inner: string, close: string) => (notes.has(inner.trim().toLowerCase()) ? `${open}${MASK}${close}` : whole));
}

/** 한 판에 묻는 개념 수 */
export const TERM_ROUND_SIZE = 8;
/** 문제 하나의 보기 수 (정답 포함) */
export const TERM_CHOICES = 4;
/** 보기를 뽑는 범위: 배열에서 가장 가까운 개념 수 (앞 4 · 뒤 4, 장 끝에서는 한쪽으로 넓힌다) */
const NEAR_POOL = 8;

export interface TermQuestion {
  nodeId: string;
  chapterNumber: number;
  /** 보여 줄 뜻 (용어는 가렸다) */
  meaning: string;
  /** 고를 용어들 (정답 포함, 섞은 순서) */
  choices: { nodeId: string; term: string }[];
}

/** 헷갈린 짝 (두 개념 id, 순서 없음) */
export interface ConfusedPair {
  a: string;
  b: string;
}

/** 용어를 읽을 수 있는 개념 하나와 배열에서의 자리 */
interface Slot {
  entry: ReviewEntry;
  index: number;
  card: TermCard;
  raw: string;
}

/** 0 이상 count 미만의 정수. 난수가 범위를 벗어나도 자리를 넘지 않는다 */
function randomIndex(random: () => number, count: number): number {
  const value = Math.floor(random() * count);
  return Number.isFinite(value) ? Math.min(count - 1, Math.max(0, value)) : 0;
}

/** 앞에서부터 count개를 무작위로 골라 둔다 (받은 배열은 그대로 둔다) */
function sample<T>(list: readonly T[], count: number, random: () => number): T[] {
  const pool = [...list];
  const take = Math.min(count, pool.length);
  for (let at = 0; at < take; at += 1) {
    const other = at + randomIndex(random, pool.length - at);
    const held = pool[at]!;
    pool[at] = pool[other]!;
    pool[other] = held;
  }
  return pool.slice(0, take);
}

/**
 * 한 판을 고른다. 한 번이라도 겨뤄 본 개념(기록이 있거나 몹을 이긴 개념)만 묻는다.
 * 순서: 헷갈린 짝에 든 개념 → 복습할 때가 된 개념 → 기억 단계가 낮은 개념. 보기는 같은 장에서 배열상 가까운 개념으로 채우고,
 * 헷갈린 짝의 상대는 반드시 보기에 넣는다.
 */
export function pickTermRound(
  entries: readonly ReviewEntry[],
  now: number,
  random: () => number,
  confused: readonly ConfusedPair[] = [],
  size: number = TERM_ROUND_SIZE,
): TermQuestion[] {
  const limit = Math.floor(size);
  if (!(limit > 0)) return [];

  const byId = new Map<string, Slot>();
  const byChapter = new Map<number, Slot[]>();
  entries.forEach((entry, index) => {
    if (byId.has(entry.nodeId)) return;
    const definition = definitionOf(markdownOf(entry));
    if (!definition) return;
    const card: TermCard = { nodeId: entry.nodeId, title: entry.title, chapterNumber: entry.chapterNumber, term: definition.term, meaning: definition.meaning };
    const slot: Slot = { entry, index, card, raw: definition.raw };
    byId.set(entry.nodeId, slot);
    const chapter = byChapter.get(entry.chapterNumber);
    if (chapter) chapter.push(slot); else byChapter.set(entry.chapterNumber, [slot]);
  });

  /** 개념마다 헷갈린 상대 (최근에 헷갈린 것부터) */
  const partners = new Map<string, string[]>();
  const pairUp = (from: string, to: string) => {
    const list = partners.get(from);
    if (!list) partners.set(from, [to]);
    else if (!list.includes(to)) list.push(to);
  };
  for (const { a, b } of confused) {
    if (!a || !b || a === b) continue;
    pairUp(a, b);
    pairUp(b, a);
  }

  /** 이 개념을 묻는 문제. 보기를 채울 개념이 모자라면 null */
  const questionOf = (slot: Slot): TermQuestion | null => {
    const chapter = byChapter.get(slot.entry.chapterNumber) ?? [];
    const terms = new Set([slot.card.term]);
    const others: Slot[] = [];
    // 헷갈린 상대부터 (같은 장에 있고 보기 글자가 겹치지 않을 때)
    for (const partnerId of partners.get(slot.entry.nodeId) ?? []) {
      if (others.length >= TERM_CHOICES - 1) break;
      const partner = byId.get(partnerId);
      if (!partner || partner === slot || partner.entry.chapterNumber !== slot.entry.chapterNumber || terms.has(partner.card.term)) continue;
      terms.add(partner.card.term);
      others.push(partner);
    }
    // 나머지는 배열에서 가까운 개념 가운데서 뽑는다. 보기 글자가 같은 개념은 가까운 쪽만 남긴다
    const near: Slot[] = [];
    const nearby = chapter
      .filter((other) => other !== slot && !others.includes(other))
      .sort((left, right) => Math.abs(left.index - slot.index) - Math.abs(right.index - slot.index) || left.index - right.index);
    for (const other of nearby) {
      if (near.length >= NEAR_POOL) break;
      if (terms.has(other.card.term)) continue;
      terms.add(other.card.term);
      near.push(other);
    }
    const need = TERM_CHOICES - 1 - others.length;
    if (near.length < need) return null;
    const picked = [slot, ...others, ...sample(near, need, random)];
    return {
      nodeId: slot.entry.nodeId,
      chapterNumber: slot.entry.chapterNumber,
      meaning: maskTerm(slot.card.meaning, slot.raw, slot.card.title),
      choices: sample(picked, picked.length, random).map((choice) => ({ nodeId: choice.entry.nodeId, term: choice.card.term })),
    };
  };

  const met = [...byId.values()].filter((slot) => slot.entry.memory || slot.entry.cleared).map((slot) => slot.entry);
  const order = [
    ...confused.flatMap(({ a, b }) => [a, b]),
    ...dueConcepts(met, now).map((entry) => entry.nodeId),
    ...weakestConcepts(met).map((entry) => entry.nodeId),
  ];
  const metIds = new Set(met.map((entry) => entry.nodeId));
  const asked = new Set<string>();
  const round: TermQuestion[] = [];
  for (const nodeId of order) {
    if (round.length >= limit) break;
    if (asked.has(nodeId) || !metIds.has(nodeId)) continue;
    asked.add(nodeId);
    const slot = byId.get(nodeId);
    const question = slot && questionOf(slot);
    if (question) round.push(question);
  }
  return round;
}

export interface TermAnswer {
  nodeId: string;
  pickedId: string;
  correct: boolean;
  outcome: AnswerOutcome;
}

/** 맞히면 'unsure-right', 틀리면 'unsure-wrong' (확신도를 묻지 않는 퀴즈라 애매한 답으로 친다) */
export function gradeTerm(question: TermQuestion, pickedId: string): TermAnswer {
  const correct = pickedId === question.nodeId;
  return { nodeId: question.nodeId, pickedId, correct, outcome: correct ? 'unsure-right' : 'unsure-wrong' };
}
