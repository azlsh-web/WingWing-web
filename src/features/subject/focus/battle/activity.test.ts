/**
 * 공부 기록 — 날마다 센 수(activity.ts)와 화면(ActivityStrip.tsx)을 함께 본다.
 * 화면은 브라우저 없이 서버 렌더로 글과 표시만 확인한다 (배치는 e2e 몫).
 */
import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { ACTIVITY_DAYS, activityDays, activitySummary } from './activity';
import { ActivityStrip } from './ActivityStrip';
import { EMPTY_DAY, dayKey, type DailyLog, type DayRecord } from './dailyLog';

/** 쓰는 사람 시간대의 시각 (달은 1부터). 날짜 칸이 넘치면 앞뒤 달로 넘어간다 */
const at = (year: number, month: number, date: number, hour = 12, minute = 0) => new Date(year, month - 1, date, hour, minute).getTime();
/** 2026-12-13은 일요일 */
const NOW = at(2026, 12, 13, 15);
/** 오늘에서 며칠 전 날의 키 */
const daysAgo = (days: number) => dayKey(at(2026, 12, 13 - days));
const day = (patch: Partial<DayRecord> = {}): DayRecord => ({ ...EMPTY_DAY, ...patch });
const ids = (prefix: string, length: number) => Array.from({ length }, (_, index) => `${prefix}${index}`);

describe('최근 며칠을 날마다 세기', () => {
  it('14일을 오래된 날부터 오늘까지 돌려준다', () => {
    const days = activityDays({}, NOW);
    expect(ACTIVITY_DAYS).toBe(14);
    expect(days).toHaveLength(14);
    expect(days.map((entry) => entry.key)).toEqual(Array.from({ length: 14 }, (_, index) => daysAgo(13 - index)));
    expect(days[0]?.key).toBe('2026-11-30');
    expect(days[13]?.key).toBe('2026-12-13');
    expect(days[13]?.key).toBe(dayKey(NOW));
  });

  it('달이 바뀌는 곳에서 날짜가 이어진다', () => {
    const days = activityDays({}, NOW);
    expect(days.map((entry) => entry.date)).toEqual([30, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
    expect(days[1]?.key).toBe('2026-12-01');
  });

  it('해가 바뀌는 곳에서도 이어진다', () => {
    const days = activityDays({}, at(2027, 1, 3, 9));
    expect(days.map((entry) => entry.key)).toEqual([
      '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27',
      '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03',
    ]);
    expect(days.map((entry) => entry.date).slice(10)).toEqual([31, 1, 2, 3]);
  });

  it('윤년 2월 29일을 건너뛰지 않는다', () => {
    expect(activityDays({}, at(2028, 3, 2), 4).map((entry) => entry.key)).toEqual(['2028-02-28', '2028-02-29', '2028-03-01', '2028-03-02']);
  });

  it('요일을 한 글자로 적는다', () => {
    expect(activityDays({}, NOW).map((entry) => entry.weekday).join('')).toBe('월화수목금토일월화수목금토일');
    // 2027-01-01은 금요일
    expect(activityDays({}, at(2027, 1, 3), 3).map((entry) => entry.weekday)).toEqual(['금', '토', '일']);
  });

  it('오늘은 마지막 칸 하나뿐이다', () => {
    const days = activityDays({}, NOW);
    expect(days.filter((entry) => entry.isToday)).toHaveLength(1);
    expect(days[13]?.isToday).toBe(true);
  });

  it('자정 바로 앞뒤로 오늘이 바뀐다', () => {
    expect(activityDays({}, at(2026, 12, 13, 23, 59)).at(-1)?.key).toBe('2026-12-13');
    expect(activityDays({}, at(2026, 12, 14, 0, 0)).at(-1)?.key).toBe('2026-12-14');
  });

  it('하루 길이가 다른 날(서머타임)이 끼어도 날짜를 하나씩 센다', () => {
    // 미국은 2026-03-08에 하루가 23시간, 2026-11-01에 25시간이다. 자정 직후와 직전에서 24시간씩 빼면 날짜가 어긋난다
    for (const now of [at(2026, 3, 9, 0, 30), at(2026, 3, 20, 0, 30), at(2026, 11, 1, 23, 30), at(2026, 11, 10, 23, 30)]) {
      const today = new Date(now);
      const expected = Array.from({ length: 14 }, (_, index) => dayKey(new Date(today.getFullYear(), today.getMonth(), today.getDate() - (13 - index), 12).getTime()));
      const keys = activityDays({}, now).map((entry) => entry.key);
      expect(keys).toEqual(expected);
      expect(new Set(keys).size).toBe(14);
    }
    expect(activityDays({}, at(2026, 3, 9, 0, 30), 3).map((entry) => entry.key)).toEqual(['2026-03-07', '2026-03-08', '2026-03-09']);
    expect(activityDays({}, at(2026, 11, 2, 23, 30), 3).map((entry) => entry.key)).toEqual(['2026-10-31', '2026-11-01', '2026-11-02']);
  });

  it('기록이 없는 날은 모두 0이다', () => {
    const days = activityDays({ [daysAgo(2)]: day({ met: ['a'] }) }, NOW);
    const empty = days.filter((entry) => entry.key !== daysAgo(2));
    expect(empty).toHaveLength(13);
    for (const entry of empty) expect(entry).toMatchObject({ met: 0, reviewed: 0, recalled: 0, notesCleared: 0, total: 0, level: 0 });
  });

  it('칸마다 제 수를 적는다', () => {
    const log: DailyLog = { [daysAgo(0)]: day({ met: ['a', 'b', 'c'], reviewed: ids('r', 5), recalled: ['x'], notesCleared: 2 }) };
    expect(activityDays(log, NOW).at(-1)).toMatchObject({ met: 3, reviewed: 5, recalled: 1, notesCleared: 2, total: 11 });
  });

  it('복습도 하고 백지 복습도 한 개념은 합에 한 번만 넣는다', () => {
    const log: DailyLog = { [daysAgo(1)]: day({ met: ['m'], reviewed: ['a', 'b', 'c'], recalled: ['b', 'c', 'd'], notesCleared: 2 }) };
    const entry = activityDays(log, NOW).at(-2);
    // 복습 3 · 백지 복습 3이지만 겹치는 둘을 빼면 4개, 거기에 새 개념 1 + 오답 노트 2
    expect(entry).toMatchObject({ met: 1, reviewed: 3, recalled: 3, notesCleared: 2, total: 7 });
  });

  it('가장 많이 한 날을 4단계로 보고 나머지를 거기에 맞춘다', () => {
    const log: DailyLog = {
      [daysAgo(0)]: day({ met: ids('a', 20) }),
      [daysAgo(1)]: day({ met: ['a'] }),
      [daysAgo(2)]: day({ met: ids('a', 5) }),
      [daysAgo(3)]: day({ met: ids('a', 6) }),
      [daysAgo(4)]: day({ met: ids('a', 10) }),
      [daysAgo(5)]: day({ met: ids('a', 11) }),
      [daysAgo(6)]: day({ met: ids('a', 15) }),
      [daysAgo(7)]: day({ met: ids('a', 16) }),
    };
    const levels = new Map(activityDays(log, NOW).map((entry) => [entry.key, entry.level]));
    expect(levels.get(daysAgo(0))).toBe(4);
    expect(levels.get(daysAgo(1))).toBe(1);
    expect(levels.get(daysAgo(2))).toBe(1);
    expect(levels.get(daysAgo(3))).toBe(2);
    expect(levels.get(daysAgo(4))).toBe(2);
    expect(levels.get(daysAgo(5))).toBe(3);
    expect(levels.get(daysAgo(6))).toBe(3);
    expect(levels.get(daysAgo(7))).toBe(4);
    expect(levels.get(daysAgo(8))).toBe(0);
  });

  it('한 일이 하루뿐이면 그날이 4단계다', () => {
    const days = activityDays({ [daysAgo(3)]: day({ notesCleared: 1 }) }, NOW);
    expect(days.map((entry) => entry.level)).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 4, 0, 0, 0]);
  });

  it('단계는 보여 주는 기간 안에서만 견준다', () => {
    const log: DailyLog = { [daysAgo(20)]: day({ met: ids('a', 100) }), [daysAgo(0)]: day({ met: ['a', 'b'] }) };
    expect(activityDays(log, NOW).at(-1)).toMatchObject({ total: 2, level: 4 });
  });

  it('이상한 기록은 셀 수 있는 것만 센다', () => {
    const odd = (value: unknown): DailyLog => JSON.parse(JSON.stringify({ [daysAgo(0)]: value }));
    const last = (log: DailyLog) => activityDays(log, NOW).at(-1);
    expect(last({ [daysAgo(0)]: day({ met: ['a'], notesCleared: Number.NaN }) })).toMatchObject({ notesCleared: 0, total: 1, level: 4 });
    expect(last({ [daysAgo(0)]: day({ notesCleared: Number.POSITIVE_INFINITY }) })).toMatchObject({ notesCleared: 0, total: 0, level: 0 });
    expect(last({ [daysAgo(0)]: day({ notesCleared: -3 }) })).toMatchObject({ notesCleared: 0, total: 0, level: 0 });
    expect(last({ [daysAgo(0)]: day({ notesCleared: 2.9 }) })).toMatchObject({ notesCleared: 2, total: 2 });
    // 같은 id가 두 번 적혀 있어도 한 번만 센다
    expect(last({ [daysAgo(0)]: day({ met: ['a', 'a', 'b'], reviewed: ['c', 'c'] }) })).toMatchObject({ met: 2, reviewed: 1, total: 3 });
    // 저장소에서 잘못 읽힌 모양
    expect(last(odd(null))).toMatchObject({ met: 0, reviewed: 0, recalled: 0, notesCleared: 0, total: 0, level: 0 });
    expect(last(odd('어제'))).toMatchObject({ total: 0, level: 0 });
    expect(last(odd({ met: 'abc', reviewed: [1, null, '', 'r'], notesCleared: '4' }))).toMatchObject({ met: 0, reviewed: 1, recalled: 0, notesCleared: 0, total: 1 });
  });

  it('날 수를 달리 줄 수 있고, 이상한 날 수는 바로잡는다', () => {
    expect(activityDays({}, NOW, 7).map((entry) => entry.key)).toEqual(Array.from({ length: 7 }, (_, index) => daysAgo(6 - index)));
    expect(activityDays({}, NOW, 1).map((entry) => entry.key)).toEqual([dayKey(NOW)]);
    expect(activityDays({}, NOW, 0)).toHaveLength(1);
    expect(activityDays({}, NOW, -5)).toHaveLength(1);
    expect(activityDays({}, NOW, 3.8)).toHaveLength(3);
    expect(activityDays({}, NOW, Number.NaN)).toHaveLength(14);
    expect(activityDays({}, NOW, Number.POSITIVE_INFINITY)).toHaveLength(14);
    expect(activityDays({}, NOW, 100_000)).toHaveLength(366);
  });

  it('날짜로 읽을 수 없는 시각이면 빈 목록이다', () => {
    expect(activityDays({ [daysAgo(0)]: day({ met: ['a'] }) }, Number.NaN)).toEqual([]);
    expect(activityDays({}, Number.POSITIVE_INFINITY)).toEqual([]);
  });

  it('받은 기록을 바꾸지 않는다', () => {
    const log: DailyLog = { [daysAgo(0)]: day({ met: ['a'], reviewed: ['b'], recalled: ['b'], notesCleared: 1 }) };
    const before = JSON.stringify(log);
    activityDays(log, NOW);
    activitySummary(log, NOW);
    expect(JSON.stringify(log)).toBe(before);
  });
});

describe('최근 7일 합계', () => {
  const log: DailyLog = {
    [daysAgo(0)]: day({ met: ['a', 'b'], reviewed: ['c'], notesCleared: 1 }),
    [daysAgo(2)]: day({ reviewed: ['a', 'b', 'c'], recalled: ['b', 'x'] }),
    [daysAgo(6)]: day({ met: ids('m', 4), notesCleared: 3 }),
    // 7일 밖
    [daysAgo(7)]: day({ met: ids('old', 30), recalled: ids('old', 9), notesCleared: 9 }),
    [daysAgo(12)]: day({ reviewed: ids('old', 8) }),
  };

  it('7일 안의 날만 더한다', () => {
    expect(activitySummary(log, NOW)).toMatchObject({ activeDays: 3, met: 6, reviewed: 4, recalled: 2, notesCleared: 4 });
  });

  it('가장 많이 한 날을 알려 준다', () => {
    expect(activitySummary(log, NOW).best).toEqual({ key: daysAgo(6), total: 7 });
    expect(activitySummary(log, NOW, 14).best).toEqual({ key: daysAgo(7), total: 48 });
  });

  it('가장 많이 한 날이 여럿이면 더 가까운 날이다', () => {
    const tied: DailyLog = { [daysAgo(4)]: day({ met: ['a', 'b'] }), [daysAgo(1)]: day({ notesCleared: 2 }), [daysAgo(0)]: day({ met: ['a'] }) };
    expect(activitySummary(tied, NOW).best).toEqual({ key: daysAgo(1), total: 2 });
  });

  it('날 수를 달리 줄 수 있다', () => {
    expect(activitySummary(log, NOW, 14)).toMatchObject({ activeDays: 5, met: 36, reviewed: 12, recalled: 11, notesCleared: 13 });
    expect(activitySummary(log, NOW, 1)).toEqual({ activeDays: 1, met: 2, reviewed: 1, recalled: 0, notesCleared: 1, best: { key: daysAgo(0), total: 4 } });
  });

  it('기록이 없으면 모두 0이고 가장 많이 한 날도 없다', () => {
    const summary = activitySummary({}, NOW);
    expect(summary).toEqual({ activeDays: 0, met: 0, reviewed: 0, recalled: 0, notesCleared: 0 });
    expect('best' in summary).toBe(false);
    // 기록이 7일 밖에만 있을 때도 같다
    expect(activitySummary({ [daysAgo(7)]: day({ met: ['a'] }) }, NOW)).toEqual({ activeDays: 0, met: 0, reviewed: 0, recalled: 0, notesCleared: 0 });
  });
});

describe('공부 기록 화면 그려 보기', () => {
  const textOf = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  const itemsOf = (html: string) => [...html.matchAll(/<li\b[^>]*>/g)].map((match) => match[0]);
  const labelOf = (tag: string) => /aria-label="([^"]*)"/.exec(tag)?.[1];
  const render = (log: DailyLog, now = NOW) => renderToString(createElement(ActivityStrip, { log, now }));
  const log: DailyLog = {
    [daysAgo(0)]: day({ met: ['a', 'b', 'c'], reviewed: ids('r', 5), recalled: ['x'], notesCleared: 2 }),
    [daysAgo(1)]: day({ reviewed: ['a'] }),
    [daysAgo(3)]: day({ met: ids('m', 9), reviewed: ids('r', 14), recalled: ['r0', 'q'] }),
    [daysAgo(5)]: day({ notesCleared: 3 }),
    [daysAgo(10)]: day({ met: ids('old', 40) }),
  };

  it('이름 붙은 구역 안에 제목과 14칸이 나온다', () => {
    const html = render(log);
    expect(html).toMatch(/<section class="mm-act" aria-label="공부 기록">/);
    expect(html).toMatch(/<h3[^>]*>최근 2주<\/h3>/);
    expect(itemsOf(html)).toHaveLength(14);
    expect(html).not.toMatch(/<dialog|role="dialog"/);
  });

  it('오늘 칸 하나에만 표시가 붙는다', () => {
    const items = itemsOf(render(log));
    const today = items.filter((tag) => tag.includes('aria-current="date"'));
    expect(today).toHaveLength(1);
    expect(items[13]).toContain('aria-current="date"');
    expect(items[13]).toContain('is-today');
    expect(items.filter((tag) => tag.includes('is-today'))).toHaveLength(1);
  });

  it('칸마다 날짜와 한 일을 읽어 준다 (0인 것은 뺀다)', () => {
    const labels = itemsOf(render(log)).map(labelOf);
    expect(labels[13]).toBe('12월 13일 일요일: 새 개념 3개, 복습 5개, 백지 복습 1개, 오답 노트 2문제');
    expect(labels[12]).toBe('12월 12일 토요일: 복습 1개');
    expect(labels[10]).toBe('12월 10일 목요일: 새 개념 9개, 복습 14개, 백지 복습 2개');
    expect(labels[8]).toBe('12월 8일 화요일: 오답 노트 3문제');
    expect(labels[11]).toBe('12월 11일 금요일: 한 일 없음');
    expect(labels[0]).toBe('11월 30일 월요일: 한 일 없음');
    expect(labels[3]).toBe('12월 3일 목요일: 새 개념 40개');
  });

  it('눈으로 보는 막대와 글자는 읽어 주지 않는다', () => {
    const html = render(log);
    const inner = [...html.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/g)].map((match) => match[1] ?? '');
    expect(inner).toHaveLength(14);
    for (const children of inner) {
      // 칸 바로 아래 자식 셋(막대 자리 · 요일 · 날짜)이 모두 가려져 있다
      expect(children.match(/<span class="mm-act-(track|weekday|date)" aria-hidden="true"/g)).toHaveLength(3);
    }
  });

  it('막대 높이 단계가 칸에 붙는다', () => {
    const items = itemsOf(render(log));
    const levelOf = (tag: string) => /is-l(\d)/.exec(tag)?.[1];
    // 가장 많이 한 날은 열흘 전(40) — 사흘 전 24는 3단계, 오늘 11은 2단계, 닷새 전 3과 어제 1은 1단계
    expect(items.map(levelOf).join('')).toBe('00040000103012');
  });

  it('날짜 숫자는 첫 칸 · 1일 · 오늘에만 적는다', () => {
    const html = render(log);
    const dates = [...html.matchAll(/<span class="mm-act-date"[^>]*>([^<]*)<\/span>/g)].map((match) => match[1]);
    expect(dates).toEqual(['30', '1', '', '', '', '', '', '', '', '', '', '', '', '13']);
    const weekdays = [...html.matchAll(/<span class="mm-act-weekday"[^>]*>([^<]*)<\/span>/g)].map((match) => match[1]);
    expect(weekdays.join('')).toBe('월화수목금토일월화수목금토일');
  });

  it('최근 7일 합계를 한 줄로 적는다', () => {
    const html = render(log);
    expect(html).toContain('<p class="mm-act-summary">최근 7일: 4일 공부 · 새 개념 12개 · 복습 20개 · 백지 복습 3개 · 오답 노트 5문제</p>');
    expect(textOf(html)).not.toContain('없어요');
  });

  it('합계에서도 0인 것은 뺀다', () => {
    expect(render({ [daysAgo(1)]: day({ reviewed: ['a', 'b'] }) })).toContain('>최근 7일: 1일 공부 · 복습 2개</p>');
    expect(render({ [daysAgo(6)]: day({ notesCleared: 1 }), [daysAgo(0)]: day({ recalled: ['a'] }) })).toContain('>최근 7일: 2일 공부 · 백지 복습 1개 · 오답 노트 1문제</p>');
  });

  it('기록이 없으면 없다고만 적는다', () => {
    const html = render({});
    expect(itemsOf(html)).toHaveLength(14);
    expect(itemsOf(html).every((tag) => tag.includes('is-l0') && labelOf(tag)?.endsWith(': 한 일 없음'))).toBe(true);
    expect(html).toContain('<p class="mm-act-summary">최근 7일 동안 남은 기록이 없어요.</p>');
    expect(textOf(html)).not.toContain('최근 7일:');
  });

  it('기록이 7일 밖에만 있으면 막대는 있고 합계는 없다고 적는다', () => {
    const html = render({ [daysAgo(9)]: day({ met: ['a'] }) });
    expect(itemsOf(html)[4]).toContain('is-l4');
    expect(html).toContain('최근 7일 동안 남은 기록이 없어요.');
  });

  it('해가 바뀐 뒤에도 달과 날짜를 맞게 읽어 준다', () => {
    const labels = itemsOf(render({}, at(2027, 1, 3, 9))).map(labelOf);
    expect(labels[10]).toBe('12월 31일 목요일: 한 일 없음');
    expect(labels[11]).toBe('1월 1일 금요일: 한 일 없음');
    expect(labels[13]).toBe('1월 3일 일요일: 한 일 없음');
  });
});
