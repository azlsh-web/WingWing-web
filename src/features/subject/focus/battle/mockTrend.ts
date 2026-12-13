/**
 * 모의고사 추이 — 남아 있는 모의고사 기록(mockExamLog.ts)을 읽어, 실제 점수와 그때의 어림을 나란히 놓는다.
 * 어림이 실제보다 높게 나왔는지 낮게 나왔는지 견줘 볼 수 있게 하는 셈만 한다. 기록은 읽기만 하고 고치지 않는다.
 * 점수와 어림은 화면에 적는 정수 %로 맞춘 뒤 견준다 (화면에 보이는 숫자로 그대로 따져 볼 수 있게).
 */
import type { MockRecord } from './mockExamLog';
import { percent } from './readiness';

/** 보여 주는 기록 수 (가장 최근 것부터 센다) */
const TREND_LIMIT = 10;
/** 장별 정답률을 합칠 때 보는 최근 기록 수 */
const CHAPTER_RECORDS = 3;
/** 어림과 실제가 이만큼 안에서 다르면 비슷하다고 한다 (%p). 모의고사 결과 화면과 같은 값 */
const CLOSE_POINTS = 5;

export interface TrendPoint {
  at: number;
  /** 실제 점수 0~100 (반올림) */
  score: number;
  /** 그때의 어림 0~100 (없으면 undefined) */
  estimate?: number;
  total: number;
  right: number;
  scope: 'met' | 'all';
  /** 'M월 D일' (현지 날짜) */
  dateLabel: string;
}

export interface TrendChapter {
  chapterNumber: number;
  total: number;
  right: number;
  /** 정답률 0~100 (반올림) */
  score: number;
}

export interface MockTrendSummary {
  /** 오래된 것부터, 많아야 10개 */
  points: TrendPoint[];
  /** 어림이 있는 기록에서 (실제 − 어림)의 평균, %p (반올림). 그런 기록이 2개 미만이면 undefined */
  bias?: number;
  /** 가장 최근 점수 − 그 앞 점수 (%p). 기록이 2개 미만이면 undefined */
  change?: number;
  /** 점수가 가장 높은 기록 (같으면 더 최근 것) */
  best?: TrendPoint;
  /** 장별로 합친 정답률 (최근 3번 기준, 장 번호 순): 가장 낮은 장을 짚어 주는 데 쓴다 */
  chapters: TrendChapter[];
}

/** 셀 수 있는 개수만 (음수 · 소수 · 읽을 수 없는 값은 0이나 내림으로) */
const count = (value: number) => (Number.isFinite(value) && value > 0 ? Math.floor(value) : 0);

/** 0에서 먼 쪽으로 반올림한다 (−5.5 → −6). 높았을 때와 낮았을 때를 똑같이 다루려고. −0은 0으로 */
const roundPoints = (value: number) => Math.sign(value) * Math.round(Math.abs(value)) + 0;

/** 기록 하나를 화면에 놓을 점으로. 쓸 수 없는 기록이면 null */
function pointOf(record: MockRecord): TrendPoint | null {
  const total = count(record.total);
  if (total < 1 || !Number.isFinite(record.at)) return null;
  const date = new Date(record.at);
  // 날짜로 읽을 수 없는 시각(너무 큰 값)은 버린다
  if (Number.isNaN(date.getTime())) return null;
  const right = Math.min(total, count(record.right));
  return {
    at: record.at,
    score: percent(right / total),
    ...(typeof record.estimate === 'number' && Number.isFinite(record.estimate) ? { estimate: percent(record.estimate) } : {}),
    total,
    right,
    scope: record.scope === 'all' ? 'all' : 'met',
    dateLabel: `${date.getMonth() + 1}월 ${date.getDate()}일`,
  };
}

/** 받은 기록들의 장별 맞은 수를 장마다 더한다 (장 번호 순) */
function chaptersOf(records: readonly MockRecord[]): TrendChapter[] {
  const sums = new Map<number, { total: number; right: number }>();
  for (const record of records) {
    if (!Array.isArray(record.byChapter)) continue;
    for (const row of record.byChapter) {
      if (!Number.isFinite(row.chapterNumber)) continue;
      const total = count(row.total);
      if (total < 1) continue;
      const right = Math.min(total, count(row.right));
      const sum = sums.get(row.chapterNumber);
      if (sum) { sum.total += total; sum.right += right; } else sums.set(row.chapterNumber, { total, right });
    }
  }
  return [...sums]
    .sort(([a], [b]) => a - b)
    .map(([chapterNumber, { total, right }]) => ({ chapterNumber, total, right, score: percent(right / total) }));
}

/** 기록은 적힌 순서(오래된 것부터) 그대로 읽는다. 쓸 수 없는 기록은 건너뛴다 */
export function mockTrend(records: readonly MockRecord[]): MockTrendSummary {
  const usable: { record: MockRecord; point: TrendPoint }[] = [];
  for (const record of records) {
    const point = pointOf(record);
    if (point) usable.push({ record, point });
  }
  const points = usable.slice(-TREND_LIMIT).map(({ point }) => point);

  const gaps: number[] = [];
  for (const point of points) if (point.estimate !== undefined) gaps.push(point.score - point.estimate);
  const bias = gaps.length >= 2 ? roundPoints(gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length) : undefined;

  const last = points.at(-1);
  const before = points.at(-2);
  const change = last && before ? last.score - before.score : undefined;

  let best: TrendPoint | undefined;
  for (const point of points) if (!best || point.score >= best.score) best = point;

  return {
    points,
    ...(bias === undefined ? {} : { bias }),
    ...(change === undefined ? {} : { change }),
    ...(best ? { best } : {}),
    chapters: chaptersOf(usable.slice(-CHAPTER_RECORDS).map(({ record }) => record)),
  };
}

/** 어림과 실제의 차이를 한 줄로 (기록이 모자라면 null) */
export function biasLine(summary: MockTrendSummary): string | null {
  const { bias } = summary;
  if (bias === undefined || !Number.isFinite(bias)) return null;
  const gap = Math.abs(roundPoints(bias));
  if (gap <= CLOSE_POINTS) return '어림과 실제 점수가 비슷했어요.';
  return bias < 0
    ? `실제 점수가 어림보다 평균 ${gap}%p 낮았어요. 준비도 숫자를 조금 낮춰 보세요.`
    : `실제 점수가 어림보다 평균 ${gap}%p 높았어요.`;
}
