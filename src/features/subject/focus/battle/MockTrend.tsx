/**
 * 모의고사 추이 — 지난 모의고사 점수를 막대로, 그때의 어림을 가로선으로 나란히 보여 준다 (셈은 mockTrend.ts).
 * 시험 준비도 어림 아래에 들어가는 내용만 그린다. 창은 부르는 쪽이 띄운다.
 */
import type { MockRecord } from './mockExamLog';
import { biasLine, mockTrend, type TrendChapter, type TrendPoint } from './mockTrend';
import './MockTrend.css';

/** 막대 색: 80% 이상 · 65% 이상 · 그 아래 (시험 준비도 막대와 같은 기준) */
const toneOf = (value: number) => (value >= 80 ? 'ok' : value >= 65 ? 'warn' : 'danger');

/** 현지 날짜가 같은지 가리는 키 (해가 달라도 섞이지 않게 연도까지) */
function dayOf(at: number): string {
  const date = new Date(at);
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

/** 화면 읽기 프로그램에 읽어 줄 한 번: '12월 14일: 14/20, 70%, 어림 68%, 만난 개념만' */
function pointLabel(point: TrendPoint): string {
  const parts = [`${point.right}/${point.total}`, `${point.score}%`];
  if (point.estimate !== undefined) parts.push(`어림 ${point.estimate}%`);
  parts.push(point.scope === 'all' ? '시험 범위 전체' : '만난 개념만');
  return `${point.dateLabel}: ${parts.join(', ')}`;
}

/** 지난번과 견준 한 줄 */
function changeLine(change: number): string {
  if (change > 0) return `지난번보다 ${change}%p 올랐어요.`;
  if (change < 0) return `지난번보다 ${-change}%p 내렸어요.`;
  return '지난번과 같아요.';
}

/** 정답률이 가장 낮은 장. 같으면 문제를 더 많이 푼 장, 그것도 같으면 앞 장. 장이 하나뿐이거나 모두 같으면 null */
function lowestChapter(chapters: readonly TrendChapter[]): TrendChapter | null {
  if (chapters.length < 2) return null;
  const ratio = (chapter: TrendChapter) => chapter.right / chapter.total;
  let lowest = chapters[0]!;
  let highest = lowest;
  for (const chapter of chapters) {
    if (ratio(chapter) < ratio(lowest) || (ratio(chapter) === ratio(lowest) && chapter.total > lowest.total)) lowest = chapter;
    if (ratio(chapter) > ratio(highest)) highest = chapter;
  }
  return ratio(lowest) < ratio(highest) ? lowest : null;
}

export function MockTrend({ records }: {
  /** 모의고사 기록 (오래된 것부터). 읽기만 한다 */
  records: readonly MockRecord[];
}) {
  const summary = mockTrend(records);
  const { points } = summary;
  if (points.length === 0) return null;
  const bias = biasLine(summary);
  const lowest = lowestChapter(summary.chapters);
  const hasEstimate = points.some((point) => point.estimate !== undefined);

  return (
    <section className="mm-trend" aria-label="모의고사 추이">
      <h3 className="mm-trend-heading">모의고사 추이</h3>
      <div className="mm-trend-chart">
        {/* 칸 수만큼 나눠 쓰되, 기록이 한두 개일 때 칸이 넓게 퍼지지 않게 전체 너비를 묶는다 */}
        <ol className="mm-trend-bars" style={{ gridTemplateColumns: `repeat(${points.length}, minmax(0, 1fr))`, maxWidth: `calc(${points.length} * var(--space-8) * 2)` }}>
          {points.map((point, index) => {
            const previous = points[index - 1];
            // 날짜는 첫 칸 · 마지막 칸 · 앞 칸과 날이 다른 칸에만 적는다
            const showDate = previous === undefined || index === points.length - 1 || dayOf(previous.at) !== dayOf(point.at);
            return (
              <li key={`${point.at}-${index}`} className={`mm-trend-col is-${toneOf(point.score)}`} aria-label={pointLabel(point)}>
                <span className="mm-trend-score" aria-hidden>{point.score}</span>
                <span className="mm-trend-track" aria-hidden>
                  <span className="mm-trend-bar" style={{ height: `${point.score}%` }} />
                  {point.estimate !== undefined && <span className="mm-trend-tick" style={{ bottom: `${point.estimate}%` }} />}
                </span>
                <span className="mm-trend-date" aria-hidden>{showDate ? point.dateLabel : ''}</span>
              </li>
            );
          })}
        </ol>
      </div>
      <p className="mm-trend-legend">{hasEstimate ? '막대: 실제 점수 · 가로선: 그때의 어림' : '막대: 실제 점수'}</p>
      {bias !== null && <p className="mm-trend-line">{bias}</p>}
      {summary.change !== undefined && <p className="mm-trend-line">{changeLine(summary.change)}</p>}
      {lowest && <p className="mm-trend-line">{`최근 모의고사에서 가장 낮은 장: ${lowest.chapterNumber}장 (${lowest.right}/${lowest.total})`}</p>}
    </section>
  );
}
