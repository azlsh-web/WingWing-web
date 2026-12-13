/**
 * 모의고사 추이 — 기록을 점으로 바꾸는 셈(mockTrend.ts)과 화면(MockTrend.tsx)을 함께 본다.
 * 화면은 브라우저 없이 서버 렌더로 글과 표시만 확인한다 (배치는 e2e 몫).
 */
import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import type { MockRecord } from './mockExamLog';
import { biasLine, mockTrend, type MockTrendSummary } from './mockTrend';
import { MockTrend } from './MockTrend';

/** 쓰는 사람 시간대의 시각 (달은 1부터) */
const at = (year: number, month: number, date: number, hour = 12, minute = 0) => new Date(year, month - 1, date, hour, minute).getTime();
const record = (patch: Partial<MockRecord> = {}): MockRecord => ({ at: at(2026, 12, 10), total: 20, right: 10, scope: 'met', byChapter: [], ...patch });
/** 20문제 중 맞은 수와 어림(0~1)만 다른 기록 */
const scored = (date: number, right: number, estimate?: number): MockRecord =>
  record({ at: at(2026, 12, date), right, ...(estimate === undefined ? {} : { estimate }) });

describe('모의고사 기록을 점으로 바꾸기', () => {
  it('적힌 순서(오래된 것부터) 그대로 돌려준다', () => {
    const summary = mockTrend([scored(1, 10), scored(5, 14), scored(9, 12)]);
    expect(summary.points.map((point) => point.at)).toEqual([at(2026, 12, 1), at(2026, 12, 5), at(2026, 12, 9)]);
    expect(summary.points.map((point) => point.score)).toEqual([50, 70, 60]);
  });

  it('맞은 수 · 문제 수 · 범위를 그대로 옮긴다', () => {
    const [point] = mockTrend([record({ total: 30, right: 21, scope: 'all', estimate: 0.66 })]).points;
    expect(point).toEqual({ at: at(2026, 12, 10), score: 70, estimate: 66, total: 30, right: 21, scope: 'all', dateLabel: '12월 10일' });
  });

  it('가장 최근 10개만 남긴다', () => {
    const records = Array.from({ length: 12 }, (_, index) => scored(index + 1, index));
    const summary = mockTrend(records);
    expect(summary.points).toHaveLength(10);
    expect(summary.points[0]?.at).toBe(at(2026, 12, 3));
    expect(summary.points.at(-1)?.at).toBe(at(2026, 12, 12));
  });

  it('점수와 어림을 0~100 정수로 반올림한다', () => {
    const points = mockTrend([
      record({ total: 3, right: 2, estimate: 0.675 }),
      record({ total: 3, right: 1, estimate: 0.684 }),
      record({ total: 8, right: 1, estimate: 0.004 }),
      record({ total: 7, right: 7, estimate: 0.996 }),
      record({ total: 9, right: 0 }),
    ]).points;
    expect(points.map((point) => point.score)).toEqual([67, 33, 13, 100, 0]);
    expect(points.map((point) => point.estimate)).toEqual([68, 68, 0, 100, undefined]);
    expect('estimate' in points[4]!).toBe(false);
  });

  it('날짜는 현지 날짜로 적는다 (자정 앞뒤 · 해가 바뀔 때)', () => {
    const labels = mockTrend([
      record({ at: at(2026, 12, 13, 23, 55) }),
      record({ at: at(2026, 12, 14, 0, 5) }),
      record({ at: at(2026, 12, 31, 23, 59) }),
      record({ at: at(2027, 1, 1, 0, 0) }),
      record({ at: at(2027, 3, 8, 12) }),
    ]).points.map((point) => point.dateLabel);
    expect(labels).toEqual(['12월 13일', '12월 14일', '12월 31일', '1월 1일', '3월 8일']);
  });

  it('쓸 수 없는 기록은 건너뛴다', () => {
    const summary = mockTrend([
      record({ total: 0, right: 0 }),
      record({ total: -4 }),
      record({ total: 0.5 }),
      record({ total: Number.NaN }),
      record({ total: Number.POSITIVE_INFINITY }),
      record({ at: Number.NaN }),
      record({ at: Number.POSITIVE_INFINITY }),
      // 날짜로 읽을 수 없을 만큼 큰 시각
      record({ at: 9e15 }),
      scored(7, 15),
    ]);
    expect(summary.points).toHaveLength(1);
    expect(summary.points[0]).toMatchObject({ at: at(2026, 12, 7), score: 75 });
    expect(summary.change).toBeUndefined();
  });

  it('이상한 값은 셀 수 있는 만큼만 센다', () => {
    const points = mockTrend([
      record({ total: 10, right: 14 }),
      record({ total: 10, right: -3 }),
      record({ total: 10, right: Number.NaN }),
      record({ total: 10.9, right: 5.9 }),
      record({ estimate: Number.NaN }),
      record({ estimate: 1.4 }),
      record({ estimate: -0.2 }),
    ]).points;
    expect(points.map((point) => [point.right, point.total, point.score])).toEqual([[10, 10, 100], [0, 10, 0], [0, 10, 0], [5, 10, 50], [10, 20, 50], [10, 20, 50], [10, 20, 50]]);
    expect(points.map((point) => point.estimate)).toEqual([undefined, undefined, undefined, undefined, undefined, 100, 0]);
  });

  it('기록이 없으면 빈 요약이다', () => {
    const summary = mockTrend([]);
    expect(summary).toEqual({ points: [], chapters: [] });
    expect('bias' in summary || 'change' in summary || 'best' in summary).toBe(false);
  });

  it('받은 기록을 바꾸지 않는다', () => {
    const records = [record({ estimate: 0.6, byChapter: [{ chapterNumber: 2, total: 5, right: 3 }] }), scored(11, 12, 0.7)];
    const before = JSON.stringify(records);
    mockTrend(records);
    expect(JSON.stringify(records)).toBe(before);
  });
});

describe('어림과 실제의 차이', () => {
  it('어림이 있는 기록이 2개 미만이면 셈하지 않는다', () => {
    expect(mockTrend([scored(1, 10, 0.7)]).bias).toBeUndefined();
    expect(mockTrend([scored(1, 10, 0.7), scored(2, 12), scored(3, 14)]).bias).toBeUndefined();
    expect('bias' in mockTrend([scored(1, 10), scored(2, 12)])).toBe(false);
  });

  it('(실제 − 어림)의 평균이다', () => {
    // 50 − 70 = −20, 60 − 70 = −10
    expect(mockTrend([scored(1, 10, 0.7), scored(2, 12, 0.7)]).bias).toBe(-15);
    // 80 − 60 = 20, 90 − 80 = 10, 70 − 70 = 0
    expect(mockTrend([scored(1, 16, 0.6), scored(2, 18, 0.8), scored(3, 14, 0.7)]).bias).toBe(10);
  });

  it('어림이 없는 기록은 빼고 센다', () => {
    // 어림이 있는 둘만: 50 − 60 = −10, 70 − 60 = 10
    expect(mockTrend([scored(1, 2), scored(2, 10, 0.6), scored(3, 20), scored(4, 14, 0.6)]).bias).toBe(0);
    expect(mockTrend([scored(1, 10, 0.6), scored(2, 20), scored(3, 12, 0.8)]).bias).toBe(-15);
  });

  it('평균은 0에서 먼 쪽으로 반올림한다', () => {
    // −5, −6 → −5.5 → −6
    expect(mockTrend([scored(1, 13, 0.7), scored(2, 13, 0.71)]).bias).toBe(-6);
    // 5, 6 → 5.5 → 6
    expect(mockTrend([scored(1, 14, 0.65), scored(2, 14, 0.64)]).bias).toBe(6);
    // 0, −1, 0 → −0.33 → 0 (−0이 아니다)
    expect(Object.is(mockTrend([scored(1, 14, 0.7), scored(2, 14, 0.71), scored(3, 14, 0.7)]).bias, 0)).toBe(true);
  });

  it('보여 주는 10개 안에서만 센다', () => {
    const old = [scored(1, 0, 1), scored(2, 0, 1)];
    const recent = Array.from({ length: 10 }, (_, index) => scored(index + 3, 14, 0.7));
    expect(mockTrend([...old, ...recent]).bias).toBe(0);
  });
});

describe('지난번과 견줌 · 가장 높은 점수', () => {
  it('가장 최근 점수에서 그 앞 점수를 뺀다', () => {
    expect(mockTrend([scored(1, 4), scored(2, 10), scored(3, 14)]).change).toBe(20);
    expect(mockTrend([scored(1, 18), scored(2, 14), scored(3, 11)]).change).toBe(-15);
    expect(mockTrend([scored(1, 12), scored(2, 12)]).change).toBe(0);
  });

  it('기록이 하나면 견줄 것이 없다', () => {
    const summary = mockTrend([scored(1, 12)]);
    expect(summary.change).toBeUndefined();
    expect('change' in summary).toBe(false);
  });

  it('가장 높은 점수의 기록을 알려 준다', () => {
    expect(mockTrend([scored(1, 10), scored(2, 17), scored(3, 12)]).best).toMatchObject({ at: at(2026, 12, 2), score: 85 });
    expect(mockTrend([scored(4, 3)]).best).toMatchObject({ at: at(2026, 12, 4), score: 15 });
  });

  it('가장 높은 점수가 여럿이면 더 최근 것이다', () => {
    expect(mockTrend([scored(1, 16), scored(2, 10), scored(3, 16), scored(4, 9)]).best?.at).toBe(at(2026, 12, 3));
  });
});

describe('장별로 합친 정답률', () => {
  const chapter = (chapterNumber: number, total: number, right: number) => ({ chapterNumber, total, right });

  it('최근 3번의 기록만 장마다 더한다 (장 번호 순)', () => {
    const summary = mockTrend([
      record({ at: at(2026, 12, 1), byChapter: [chapter(8, 10, 0), chapter(7, 10, 0)] }),
      record({ at: at(2026, 12, 2), byChapter: [chapter(9, 4, 2), chapter(8, 6, 6)] }),
      record({ at: at(2026, 12, 3), byChapter: [chapter(8, 5, 4), chapter(10, 3, 1)] }),
      record({ at: at(2026, 12, 4), byChapter: [chapter(10, 3, 3), chapter(9, 8, 4), chapter(8, 1, 0)] }),
    ]);
    expect(summary.chapters).toEqual([
      { chapterNumber: 8, total: 12, right: 10, score: 83 },
      { chapterNumber: 9, total: 12, right: 6, score: 50 },
      { chapterNumber: 10, total: 6, right: 4, score: 67 },
    ]);
  });

  it('기록이 3번보다 적으면 있는 만큼만 본다', () => {
    expect(mockTrend([record({ byChapter: [chapter(3, 4, 1)] })]).chapters).toEqual([{ chapterNumber: 3, total: 4, right: 1, score: 25 }]);
    expect(mockTrend([record()]).chapters).toEqual([]);
  });

  it('쓸 수 없는 기록은 3번에 넣지 않는다', () => {
    const summary = mockTrend([
      record({ byChapter: [chapter(1, 4, 4)] }),
      record({ byChapter: [chapter(1, 4, 2)] }),
      record({ total: 0, byChapter: [chapter(1, 100, 0)] }),
      record({ byChapter: [chapter(2, 5, 1)] }),
    ]);
    expect(summary.chapters).toEqual([{ chapterNumber: 1, total: 8, right: 6, score: 75 }, { chapterNumber: 2, total: 5, right: 1, score: 20 }]);
  });

  it('이상한 줄은 버리거나 바로잡는다', () => {
    const summary = mockTrend([record({
      byChapter: [chapter(Number.NaN, 5, 5), chapter(4, 0, 0), chapter(4, Number.NaN, 2), chapter(5, 4, 9), chapter(5, 4, -1), chapter(6, 2.9, Number.NaN)],
    })]);
    expect(summary.chapters).toEqual([{ chapterNumber: 5, total: 8, right: 4, score: 50 }, { chapterNumber: 6, total: 2, right: 0, score: 0 }]);
  });
});

describe('어림과 실제의 차이를 한 줄로', () => {
  const withBias = (bias?: number): MockTrendSummary => ({ points: [], chapters: [], ...(bias === undefined ? {} : { bias }) });

  it('기록이 모자라면 줄이 없다', () => {
    expect(biasLine(withBias())).toBeNull();
    expect(biasLine(mockTrend([]))).toBeNull();
    expect(biasLine(mockTrend([scored(1, 10, 0.9)]))).toBeNull();
    expect(biasLine(withBias(Number.NaN))).toBeNull();
    expect(biasLine(withBias(Number.POSITIVE_INFINITY))).toBeNull();
  });

  it('5%p 안에서 다르면 비슷하다고 한다', () => {
    for (const bias of [0, 3, -3, 5, -5]) expect(biasLine(withBias(bias))).toBe('어림과 실제 점수가 비슷했어요.');
  });

  it('실제가 더 낮았으면 얼마나 낮았는지와 함께 낮춰 보라고 한다', () => {
    expect(biasLine(withBias(-6))).toBe('실제 점수가 어림보다 평균 6%p 낮았어요. 준비도 숫자를 조금 낮춰 보세요.');
    expect(biasLine(mockTrend([scored(1, 10, 0.7), scored(2, 12, 0.7)]))).toBe('실제 점수가 어림보다 평균 15%p 낮았어요. 준비도 숫자를 조금 낮춰 보세요.');
  });

  it('실제가 더 높았으면 얼마나 높았는지만 적는다', () => {
    expect(biasLine(withBias(6))).toBe('실제 점수가 어림보다 평균 6%p 높았어요.');
    expect(biasLine(mockTrend([scored(1, 16, 0.6), scored(2, 18, 0.8), scored(3, 14, 0.7)]))).toBe('실제 점수가 어림보다 평균 10%p 높았어요.');
  });
});

describe('모의고사 추이 화면 그려 보기', () => {
  const textOf = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  const itemsOf = (html: string) => [...html.matchAll(/<li\b[^>]*>/g)].map((match) => match[0]);
  const labelOf = (tag: string) => /aria-label="([^"]*)"/.exec(tag)?.[1];
  const datesOf = (html: string) => [...html.matchAll(/<span class="mm-trend-date"[^>]*>([^<]*)<\/span>/g)].map((match) => match[1]);
  const linesOf = (html: string) => [...html.matchAll(/<p class="mm-trend-line">([^<]*)<\/p>/g)].map((match) => match[1]);
  const render = (records: readonly MockRecord[]) => renderToString(createElement(MockTrend, { records }));
  const three: MockRecord[] = [
    record({ at: at(2026, 12, 12, 21), total: 20, right: 11, scope: 'met', estimate: 0.74, byChapter: [{ chapterNumber: 8, total: 10, right: 7 }, { chapterNumber: 9, total: 10, right: 4 }] }),
    record({ at: at(2026, 12, 13, 9), total: 10, right: 6, scope: 'all', byChapter: [{ chapterNumber: 8, total: 4, right: 4 }, { chapterNumber: 9, total: 2, right: 2 }, { chapterNumber: 10, total: 4, right: 0 }] }),
    record({ at: at(2026, 12, 14, 0, 10), total: 20, right: 14, scope: 'met', estimate: 0.68, byChapter: [{ chapterNumber: 8, total: 10, right: 9 }, { chapterNumber: 10, total: 10, right: 5 }] }),
  ];

  it('쓸 기록이 없으면 아무것도 그리지 않는다', () => {
    expect(render([])).toBe('');
    expect(render([record({ total: 0 }), record({ at: Number.NaN })])).toBe('');
  });

  it('이름 붙은 구역 안에 제목과 기록 수만큼의 칸이 나온다', () => {
    const html = render(three);
    expect(html).toMatch(/^<section class="mm-trend" aria-label="모의고사 추이">/);
    expect(html).toMatch(/<h3[^>]*>모의고사 추이<\/h3>/);
    expect(itemsOf(html)).toHaveLength(3);
    expect(html).toContain('grid-template-columns:repeat(3, minmax(0, 1fr))');
    expect(html).not.toMatch(/<dialog|role="dialog"/);
  });

  it('칸마다 날짜 · 맞은 수 · 점수 · 어림 · 범위를 읽어 준다 (어림이 없으면 뺀다)', () => {
    const labels = itemsOf(render(three)).map(labelOf);
    expect(labels).toEqual([
      '12월 12일: 11/20, 55%, 어림 74%, 만난 개념만',
      '12월 13일: 6/10, 60%, 시험 범위 전체',
      '12월 14일: 14/20, 70%, 어림 68%, 만난 개념만',
    ]);
  });

  it('눈으로 보는 숫자 · 막대 · 날짜는 읽어 주지 않는다', () => {
    const inner = [...render(three).matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/g)].map((match) => match[1] ?? '');
    expect(inner).toHaveLength(3);
    for (const children of inner) expect(children.match(/<span class="mm-trend-(score|track|date)" aria-hidden="true"/g)).toHaveLength(3);
  });

  it('막대 높이는 점수, 가로선 높이는 어림이다', () => {
    const html = render(three);
    expect([...html.matchAll(/<span class="mm-trend-bar" style="height:(\d+)%"/g)].map((match) => match[1])).toEqual(['55', '60', '70']);
    expect([...html.matchAll(/<span class="mm-trend-tick" style="bottom:(\d+)%"/g)].map((match) => match[1])).toEqual(['74', '68']);
    expect([...html.matchAll(/<span class="mm-trend-score"[^>]*>([^<]*)<\/span>/g)].map((match) => match[1])).toEqual(['55', '60', '70']);
  });

  it('막대 색은 점수 구간을 따른다 (80 이상 · 65 이상 · 그 아래)', () => {
    const tones = itemsOf(render([scored(1, 20), scored(2, 16), scored(3, 15), scored(4, 13), scored(5, 12), scored(6, 0)])).map((tag) => /is-(\w+)/.exec(tag)?.[1]);
    expect(tones).toEqual(['ok', 'ok', 'warn', 'warn', 'danger', 'danger']);
  });

  it('날짜는 첫 칸 · 마지막 칸 · 앞 칸과 날이 다른 칸에만 적는다', () => {
    expect(datesOf(render(three))).toEqual(['12월 12일', '12월 13일', '12월 14일']);
    const sameDays = [
      record({ at: at(2026, 12, 12, 9) }), record({ at: at(2026, 12, 12, 13) }), record({ at: at(2026, 12, 12, 23, 59) }),
      record({ at: at(2026, 12, 13, 0, 1) }), record({ at: at(2026, 12, 13, 8) }), record({ at: at(2026, 12, 13, 20) }),
    ];
    expect(datesOf(render(sameDays))).toEqual(['12월 12일', '', '', '12월 13일', '', '12월 13일']);
    // 해만 다른 같은 날짜는 다른 날이다
    expect(datesOf(render([record({ at: at(2025, 12, 12) }), record({ at: at(2026, 12, 12) }), record({ at: at(2026, 12, 12, 18) })]))).toEqual(['12월 12일', '12월 12일', '12월 12일']);
    expect(datesOf(render([record()]))).toEqual(['12월 10일']);
  });

  it('막대와 가로선이 무엇인지 적는다', () => {
    expect(render(three)).toContain('<p class="mm-trend-legend">막대: 실제 점수 · 가로선: 그때의 어림</p>');
  });

  it('어림이 하나도 없으면 가로선 설명을 뺀다', () => {
    const html = render([scored(1, 10), scored(2, 12)]);
    expect(html).toContain('<p class="mm-trend-legend">막대: 실제 점수</p>');
    expect(html).not.toContain('mm-trend-tick');
    expect(textOf(html)).not.toContain('가로선');
  });

  it('어림과의 차이 · 지난번과 견줌 · 가장 낮은 장을 한 줄씩 적는다', () => {
    // 어림과의 차이: 55 − 74 = −19, 70 − 68 = 2 → −8.5 → −9
    // 장별: 8장 20/24, 9장 6/12, 10장 5/14
    expect(linesOf(render(three))).toEqual([
      '실제 점수가 어림보다 평균 9%p 낮았어요. 준비도 숫자를 조금 낮춰 보세요.',
      '지난번보다 10%p 올랐어요.',
      '최근 모의고사에서 가장 낮은 장: 10장 (5/14)',
    ]);
  });

  it('지난번보다 내렸거나 같을 때의 줄', () => {
    expect(linesOf(render([scored(1, 14), scored(2, 11)]))).toEqual(['지난번보다 15%p 내렸어요.']);
    expect(linesOf(render([scored(1, 14), scored(2, 14)]))).toEqual(['지난번과 같아요.']);
    expect(linesOf(render([scored(1, 14, 0.72), scored(2, 15, 0.71)]))).toEqual(['어림과 실제 점수가 비슷했어요.', '지난번보다 5%p 올랐어요.']);
    expect(linesOf(render([scored(1, 18, 0.7), scored(2, 18, 0.72)]))).toEqual(['실제 점수가 어림보다 평균 19%p 높았어요.', '지난번과 같아요.']);
  });

  it('기록이 하나뿐이면 견주는 줄이 없다', () => {
    const html = render([scored(3, 14, 0.7)]);
    expect(itemsOf(html)).toHaveLength(1);
    expect(linesOf(html)).toEqual([]);
    expect(html).toContain('막대: 실제 점수 · 가로선: 그때의 어림');
  });

  it('가장 낮은 장은 장이 둘 이상이고 정답률이 서로 다를 때만 짚는다', () => {
    const withChapters = (...byChapter: MockRecord['byChapter']) => linesOf(render([record({ byChapter })])).filter((line) => line?.includes('가장 낮은 장'));
    expect(withChapters({ chapterNumber: 9, total: 12, right: 6 })).toEqual([]);
    expect(withChapters({ chapterNumber: 8, total: 4, right: 4 }, { chapterNumber: 9, total: 6, right: 6 })).toEqual([]);
    expect(withChapters({ chapterNumber: 8, total: 4, right: 3 }, { chapterNumber: 9, total: 12, right: 6 })).toEqual(['최근 모의고사에서 가장 낮은 장: 9장 (6/12)']);
    // 정답률이 같으면 문제를 더 많이 푼 장, 그것도 같으면 앞 장
    expect(withChapters({ chapterNumber: 7, total: 4, right: 2 }, { chapterNumber: 8, total: 10, right: 5 }, { chapterNumber: 9, total: 5, right: 5 })).toEqual(['최근 모의고사에서 가장 낮은 장: 8장 (5/10)']);
    expect(withChapters({ chapterNumber: 7, total: 4, right: 2 }, { chapterNumber: 8, total: 4, right: 2 }, { chapterNumber: 9, total: 5, right: 5 })).toEqual(['최근 모의고사에서 가장 낮은 장: 7장 (2/4)']);
  });

  it('기록이 10개를 넘으면 최근 10칸만 그린다', () => {
    const html = render(Array.from({ length: 12 }, (_, index) => scored(index + 1, index + 5)));
    const items = itemsOf(html);
    expect(items).toHaveLength(10);
    expect(labelOf(items[0]!)).toBe('12월 3일: 7/20, 35%, 만난 개념만');
    expect(labelOf(items[9]!)).toBe('12월 12일: 16/20, 80%, 만난 개념만');
    expect(html).toContain('grid-template-columns:repeat(10, minmax(0, 1fr))');
  });
});
