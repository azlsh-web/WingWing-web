/** 시험 준비도 어림 — 셈 규칙(readiness.ts)과, 준비도 화면이 오류 없이 그려지고 맞는 글이 나오는지 본다. */
import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { BOX_INTERVALS, MAX_BOX, type ConceptMemory } from './memory';
import { answerChance, examReadiness, percent, recallChance, type ReadinessInput } from './readiness';
import { ReadinessPanel } from './ReadinessPanel';
import type { ReviewEntry } from './review';

const MINUTE = 60_000;
const DAY = 86_400_000;
/** 시각은 늘 정해 둔 값으로 넣는다 */
const NOW = 1_800_000_000_000;

const memory = (patch: Partial<ConceptMemory>): ConceptMemory => ({
  box: 1, dueAt: NOW, lastAt: NOW, misconception: false, seen: 1, right: 1, sure: 1, sureRight: 1, hints: 0, missed: [], ...patch,
});
const entry = (nodeId: string, chapterNumber: number, patch: Partial<ReadinessInput> = {}): ReadinessInput => ({
  nodeId, title: nodeId, chapterNumber, cleared: false, ...patch,
});

describe('recallChance — 떠올릴 확률', () => {
  it('단계별 복습 간격이 지나면 딱 0.9다', () => {
    for (let box = 1; box <= MAX_BOX; box += 1) {
      const interval = BOX_INTERVALS[box - 1]!;
      expect(recallChance(memory({ box, lastAt: NOW - interval }), true, NOW)).toBeCloseTo(0.9, 10);
      // 간격의 두 배가 지나면 0.9²
      expect(recallChance(memory({ box, lastAt: NOW - 2 * interval }), true, NOW)).toBeCloseTo(0.81, 10);
    }
  });

  it('방금 풀었으면 1이고, 시간이 갈수록 줄어든다', () => {
    const record = memory({ box: 3, lastAt: NOW });
    expect(recallChance(record, true, NOW)).toBe(1);
    const chances = [0, 1, 3, 7, 30, 365].map((days) => recallChance(record, true, NOW + days * DAY));
    for (let index = 1; index < chances.length; index += 1) expect(chances[index]!).toBeLessThan(chances[index - 1]!);
  });

  it('같은 시간이 지나도 단계가 높으면 더 많이 남는다', () => {
    const at = NOW + 2 * DAY;
    expect(recallChance(memory({ box: 4 }), true, at)).toBeGreaterThan(recallChance(memory({ box: 2 }), true, at));
  });

  it('착각 표시가 있으면 절반이다', () => {
    const lastAt = NOW - 3 * DAY;
    expect(recallChance(memory({ box: 3, lastAt, misconception: true }), true, NOW)).toBeCloseTo(0.45, 10);
    expect(recallChance(memory({ box: 3, lastAt: NOW, misconception: true }), true, NOW)).toBe(0.5);
  });

  it('기록 없이 깬 개념은 0.5, 안 만난 개념은 0', () => {
    expect(recallChance(undefined, true, NOW)).toBe(0.5);
    expect(recallChance(undefined, false, NOW)).toBe(0);
  });

  it('이상한 기록에도 0~1을 벗어나지 않는다', () => {
    const odd: ConceptMemory[] = [
      memory({ lastAt: NOW + 30 * DAY }),
      memory({ lastAt: Number.NaN }),
      memory({ lastAt: Number.NEGATIVE_INFINITY }),
      memory({ lastAt: Number.POSITIVE_INFINITY }),
      memory({ box: 0 }),
      memory({ box: 99, lastAt: NOW - DAY }),
      memory({ box: Number.NaN, lastAt: NOW - DAY }),
      memory({ box: 2.4, lastAt: NOW - DAY, misconception: true }),
    ];
    for (const record of odd) {
      for (const at of [NOW, NOW - 400 * DAY, NOW + 400 * DAY]) {
        const chance = recallChance(record, false, at);
        expect(Number.isNaN(chance)).toBe(false);
        expect(chance).toBeGreaterThanOrEqual(0);
        expect(chance).toBeLessThanOrEqual(1);
      }
    }
    // 마지막으로 푼 시각이 미래면 방금 푼 것으로 친다
    expect(recallChance(memory({ lastAt: NOW + 30 * DAY }), true, NOW)).toBe(1);
  });
});

describe('answerChance — OX 한 문제를 맞힐 확률', () => {
  it('떠올리면 맞히고, 못 떠올리면 반반으로 찍는다', () => {
    expect(answerChance(0, false)).toBe(0.5);
    expect(answerChance(1, false)).toBe(1);
    expect(answerChance(0.9, false)).toBeCloseTo(0.95, 10);
    expect(answerChance(0.5, false)).toBeCloseTo(0.75, 10);
  });

  it('착각이면 찍을 때 0.3으로 본다', () => {
    expect(answerChance(0, true)).toBe(0.3);
    expect(answerChance(1, true)).toBe(1);
    expect(answerChance(0.45, true)).toBeCloseTo(0.615, 10);
  });

  it('범위를 벗어난 값은 0~1로 자른다', () => {
    expect(answerChance(-1, false)).toBe(0.5);
    expect(answerChance(2, true)).toBe(1);
    expect(answerChance(Number.NaN, false)).toBe(0.5);
  });
});

describe('percent', () => {
  it('0~100 정수로 바꾼다', () => {
    expect(percent(0)).toBe(0);
    expect(percent(1)).toBe(100);
    expect(percent(0.763)).toBe(76);
    expect(percent(0.615)).toBe(62);
    expect(percent(-0.2)).toBe(0);
    expect(percent(1.7)).toBe(100);
    expect(percent(Number.NaN)).toBe(0);
  });
});

/**
 * 섞인 상태 (손으로 셈한 값):
 * - 2장 '삼투' 2단계, 하루 전에 풂 → 떠올릴 0.9 → 맞힐 0.95
 * - 2장 '확산' 안 만남 → 0.5
 * - 1장 '핵' 기록 없이 깸 → 0.5 → 0.75
 * - 1장 '리보솜' 1단계, 10분 전에 풂, 착각 → 0.45 → 0.45 + 0.55 × 0.3 = 0.615
 * - 1장 '세포막' 3단계, 방금 풂 → 1 → 1
 */
const mixed: ReadinessInput[] = [
  entry('n-osmosis', 2, { title: '삼투', memory: memory({ box: 2, lastAt: NOW - DAY }) }),
  entry('n-diffusion', 2, { title: '확산' }),
  entry('n-nucleus', 1, { title: '핵', cleared: true }),
  entry('n-ribosome', 1, { title: '리보솜', cleared: true, memory: memory({ box: 1, lastAt: NOW - 10 * MINUTE, misconception: true }) }),
  entry('n-membrane', 1, { title: '세포막', cleared: true, memory: memory({ box: 3, lastAt: NOW }) }),
];

describe('examReadiness — 장별 · 전체 준비도', () => {
  it('개념이 없으면 모두 0이고 NaN이 없다', () => {
    expect(examReadiness([], NOW)).toEqual({ total: 0, met: 0, score: 0, chapters: [], weakest: [] });
    const withExam = examReadiness([], NOW, NOW + DAY);
    expect(withExam.score).toBe(0);
    expect(withExam.scoreAtExam).toBe(0);
  });

  it('한 번도 안 만났으면 찍는 점수 0.5다', () => {
    const fresh = examReadiness([entry('a', 1), entry('b', 1), entry('c', 2)], NOW, NOW + 7 * DAY);
    expect(fresh.met).toBe(0);
    expect(fresh.score).toBe(0.5);
    expect(fresh.scoreAtExam).toBe(0.5);
    expect(fresh.weakest).toEqual([]);
  });

  it('섞인 상태의 점수가 손으로 셈한 값과 같다', () => {
    const result = examReadiness(mixed, NOW);
    expect(result.total).toBe(5);
    expect(result.met).toBe(4);
    expect(result.score).toBeCloseTo((0.95 + 0.5 + 0.75 + 0.615 + 1) / 5, 10);
    expect(result.scoreAtExam).toBeUndefined();
    // 장 번호 순
    expect(result.chapters.map((chapter) => chapter.chapterNumber)).toEqual([1, 2]);
    const [first, second] = result.chapters;
    expect(first).toMatchObject({ total: 3, met: 3 });
    expect(first!.score).toBeCloseTo((0.75 + 0.615 + 1) / 3, 10);
    expect(second).toMatchObject({ total: 2, met: 1 });
    expect(second!.score).toBeCloseTo((0.95 + 0.5) / 2, 10);
    expect(first!.scoreAtExam).toBeUndefined();
  });

  it('시험이 앞날이면 시험 날 점수를 셈하고, 지금보다 낮다', () => {
    // 3일 뒤: 삼투 0.9⁴ = 0.6561 → 0.82805, 리보솜 거의 0 → 0.3, 세포막 0.9 → 0.95, 나머지는 그대로
    const result = examReadiness(mixed, NOW, NOW + 3 * DAY);
    expect(result.scoreAtExam).toBeCloseTo((0.82805 + 0.5 + 0.75 + 0.3 + 0.95) / 5, 10);
    expect(result.scoreAtExam!).toBeLessThan(result.score);
    const [first, second] = result.chapters;
    expect(first!.scoreAtExam).toBeCloseTo((0.75 + 0.3 + 0.95) / 3, 10);
    expect(second!.scoreAtExam).toBeCloseTo((0.82805 + 0.5) / 2, 10);
    // 지금 점수는 시험 날짜와 상관없다
    expect(result.score).toBe(examReadiness(mixed, NOW).score);
  });

  it('시험이 지났거나 날짜가 없으면 시험 날 점수가 없다', () => {
    for (const examAt of [undefined, NOW, NOW - DAY, Number.NaN, Number.POSITIVE_INFINITY]) {
      const result = examReadiness(mixed, NOW, examAt);
      expect('scoreAtExam' in result).toBe(false);
      expect(result.chapters.every((chapter) => !('scoreAtExam' in chapter))).toBe(true);
    }
  });

  it('약한 개념은 만난 개념만, 맞힐 확률이 낮은 순으로 담는다', () => {
    const { weakest } = examReadiness(mixed, NOW);
    expect(weakest.map((spot) => spot.title)).toEqual(['리보솜', '핵', '삼투', '세포막']);
    expect(weakest[0]).toEqual({ nodeId: 'n-ribosome', title: '리보솜', chapterNumber: 1, chance: expect.closeTo(0.615, 10) });
    expect(weakest.some((spot) => spot.nodeId === 'n-diffusion')).toBe(false);
  });

  it('약한 개념은 많아야 5개, 확률이 같으면 이름 순이다', () => {
    const titles = ['사', '다', '바', '가', '마', '나', '라'];
    const many = [
      ...titles.map((title, index) => entry(`same-${index}`, 1 + (index % 2), { title, cleared: true })),
      entry('never', 1, { title: '아' }),
      entry('worst', 3, { title: '하', memory: memory({ box: 1, lastAt: NOW - DAY, misconception: true }) }),
    ];
    const { weakest } = examReadiness(many, NOW);
    expect(weakest).toHaveLength(5);
    expect(weakest.map((spot) => spot.title)).toEqual(['하', '가', '나', '다', '라']);
    for (let index = 1; index < weakest.length; index += 1) expect(weakest[index]!.chance).toBeGreaterThanOrEqual(weakest[index - 1]!.chance);
  });

  it('복습 후보(ReviewEntry)를 그대로 넣을 수 있다', () => {
    // 타입 검사용: review.ts의 후보 목록이 입력 타입에 맞아야 한다
    const fromReview = (entries: readonly ReviewEntry[]) => examReadiness(entries, NOW);
    expect(fromReview([]).total).toBe(0);
  });

  it('입력 순서가 달라도 결과가 같다', () => {
    expect(examReadiness([...mixed].reverse(), NOW, NOW + 3 * DAY).chapters.map((chapter) => chapter.chapterNumber)).toEqual([1, 2]);
    expect(examReadiness([...mixed].reverse(), NOW).weakest).toEqual(examReadiness(mixed, NOW).weakest);
  });
});

/** 태그를 떼고 글만 남긴다 (태그 사이에 빈칸을 넣지 않아 한 문장이 이어진다) */
const textOf = (html: string) => html.replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, '');
const count = (html: string, pattern: RegExp) => html.match(pattern)?.length ?? 0;
const noop = () => {};

describe('준비도 화면 그려 보기', () => {
  const chapterTitles = new Map([[1, '세포의 구조'], [2, '물질의 이동']]);

  it('아직 만난 개념이 없으면 안내 글과 장 목록만 보인다', () => {
    const readiness = examReadiness([entry('a', 1), entry('b', 1), entry('c', 2)], NOW, NOW + 7 * DAY);
    const html = renderToString(createElement(ReadinessPanel, { readiness, chapterTitles, currentChapter: 1, daysLeft: 7, onOpenBoard: noop }));
    const text = textOf(html);
    expect(text).toContain('아직 겨뤄 본 개념이 없어요. 몹을 이기면 여기에 준비도가 쌓여요.');
    expect(text).not.toContain('지금 시험을 보면');
    expect(text).not.toContain('더 공부하지 않으면');
    expect(text).not.toContain('점수를 가장 깎는 개념');
    expect(count(html, /role="meter"/g)).toBe(2);
    expect(text).toContain('만난 개념 0/2');
    expect(text).toContain('어림');
    expect(html).not.toContain('<button');
  });

  it('섞인 상태: 머리글 · 장별 막대 · 약한 개념 · 어림 설명이 나온다', () => {
    const readiness = examReadiness(mixed, NOW, NOW + 3 * DAY);
    const html = renderToString(createElement(ReadinessPanel, { readiness, chapterTitles, currentChapter: 1, daysLeft: 3, onOpenBoard: noop }));
    const text = textOf(html);
    // 전체 0.763 → 76%, 시험 날 0.66561 → 67%
    expect(text).toContain('지금 시험을 보면 OX 문제의 약 76%를 맞힐 것 같아요');
    expect(text).toContain('더 공부하지 않으면 시험 날에는 약 67%');
    expect(text).toContain('시험까지 3일');
    // 장마다 막대 하나
    expect(count(html, /role="meter"/g)).toBe(2);
    expect(html).toContain('aria-label="1장 준비도"');
    expect(html).toContain('aria-label="2장 준비도"');
    expect(html).toMatch(/aria-valuemin="0"[^>]*aria-valuemax="100"[^>]*aria-valuenow="79"/);
    expect(text).toContain('1장 · 세포의 구조');
    expect(text).toContain('만난 개념 3/3');
    expect(text).toContain('만난 개념 1/2');
    expect(text).toContain('50% = 찍었을 때');
    // 지금 장 표시는 한 곳
    expect(count(html, /mm-ready-tag/g)).toBe(1);
    // 약한 개념 4개, 게시판 버튼은 지금 장(1장) 개념 3개에만
    expect(text).toContain('점수를 가장 깎는 개념');
    expect(count(html, /mm-ready-weak-row/g)).toBe(4);
    expect(text).toContain('맞힐 확률 약 62%');
    expect(count(html, /<button/g)).toBe(3);
    expect(html).toContain('aria-label="리보솜 게시판 열기"');
    expect(html).not.toContain('aria-label="삼투 게시판 열기"');
    expect(text).toContain('이 숫자는 이렇게 어림해요');
    expect(html).not.toContain('<details open');
  });

  it('시험 날짜가 없거나 점수가 같으면 시험 문구를 숨기고, 게시판 버튼도 받은 때만 둔다', () => {
    const noDays = renderToString(createElement(ReadinessPanel, { readiness: examReadiness(mixed, NOW, NOW + 3 * DAY), currentChapter: 2, daysLeft: null }));
    expect(textOf(noDays)).not.toContain('더 공부하지 않으면');
    expect(textOf(noDays)).not.toContain('시험까지');
    expect(noDays).not.toContain('<button');
    // 장 이름이 없으면 번호만
    expect(textOf(noDays)).toContain('1장');
    expect(textOf(noDays)).not.toContain('1장 ·');
    // 기록 없이 깬 개념뿐이면 시험 날에도 점수가 같다 → 둘째 줄이 없다
    const flat = examReadiness([entry('a', 1, { cleared: true }), entry('b', 1)], NOW, NOW + 3 * DAY);
    const same = textOf(renderToString(createElement(ReadinessPanel, { readiness: flat, currentChapter: 1, daysLeft: 3 })));
    expect(same).toContain('지금 시험을 보면 OX 문제의 약 63%를 맞힐 것 같아요');
    expect(same).not.toContain('더 공부하지 않으면');
  });
});
