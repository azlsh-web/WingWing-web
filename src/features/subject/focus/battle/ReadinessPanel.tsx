/**
 * 시험 준비도 — 지금 시험을 보면 OX 문제를 얼마나 맞힐지 장별 · 전체로 보여 준다.
 * 숫자는 기억 기록으로 셈한 어림이다 (규칙은 readiness.ts). 창 안에 들어가는 내용만 그린다.
 */
import type { ReactNode } from 'react';
import { BookOpen } from 'lucide-react';
import { percent, type Readiness } from './readiness';
import './ReadinessPanel.css';

/** 막대 색: 80% 이상 · 65% 이상 · 그 아래 */
const toneOf = (value: number) => (value >= 80 ? 'ok' : value >= 65 ? 'warn' : 'danger');

export function ReadinessPanel({ readiness, chapterTitles, currentChapter, daysLeft, onOpenBoard, children }: {
  readiness: Readiness;
  /** 장 번호 → 장 이름 (없으면 번호만) */
  chapterTitles?: ReadonlyMap<number, string>;
  currentChapter: number;
  /** 시험까지 남은 날 (달력 기준). 없으면 시험 문구를 숨긴다 */
  daysLeft: number | null;
  /** 약한 개념의 게시판 열기 (지금 장의 개념에만 버튼을 둔다) */
  onOpenBoard?: (nodeId: string) => void;
  /** 어림 바로 아래에 둘 것 (모의고사 · 약점 요약지 버튼) */
  children?: ReactNode;
}) {
  const score = percent(readiness.score);
  const atExam = readiness.scoreAtExam === undefined ? null : percent(readiness.scoreAtExam);
  // 시험 날 점수는 지금 점수와 1%p 이상 다를 때만 따로 적는다
  const showExam = daysLeft !== null && atExam !== null && Math.abs(atExam - score) >= 1;

  return <div className="mm-ready">
    <section className="mm-ready-now">
      {readiness.met > 0 ? <>
        <p className="mm-ready-headline">지금 시험을 보면 OX 문제의 약 <strong className="mm-ready-big">{`${score}%`}</strong>를 맞힐 것 같아요</p>
        {showExam && <p className="mm-ready-exam">
          {`더 공부하지 않으면 ${daysLeft === 0 ? '오늘 시험 때는' : '시험 날에는'} 약 ${atExam}%예요`}
          {daysLeft > 0 && <span>{` · 시험까지 ${daysLeft}일`}</span>}
        </p>}
      </> : <p className="mm-ready-empty">아직 겨뤄 본 개념이 없어요. 몹을 이기면 여기에 준비도가 쌓여요.</p>}
    </section>

    {children}

    {readiness.chapters.length > 0 && <section className="mm-ready-section">
      <h3 className="mm-ready-heading">장별 준비도</h3>
      <ul className="mm-ready-chapters">
        {readiness.chapters.map((chapter) => {
          const value = percent(chapter.score);
          const title = chapterTitles?.get(chapter.chapterNumber);
          const current = chapter.chapterNumber === currentChapter;
          return <li key={chapter.chapterNumber} className="mm-ready-chapter" aria-current={current ? 'true' : undefined}>
            <span className="mm-ready-name">
              <span className="mm-ready-name-text">{title ? `${chapter.chapterNumber}장 · ${title}` : `${chapter.chapterNumber}장`}</span>
              {current && <span className="mm-ready-tag">지금 장</span>}
            </span>
            <span className="mm-ready-value">{`${value}%`}</span>
            <div
              className={`mm-ready-bar is-${toneOf(value)}`}
              role="meter"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={value}
              aria-valuetext={`약 ${value}%`}
              aria-label={`${chapter.chapterNumber}장 준비도`}
            >
              <span className="mm-ready-fill" style={{ width: `${value}%` }} />
              <span className="mm-ready-mark" aria-hidden />
            </div>
            <span className="mm-ready-met">{`만난 개념 ${chapter.met}/${chapter.total}`}</span>
          </li>;
        })}
      </ul>
      <p className="mm-ready-legend"><span className="mm-ready-legend-mark" aria-hidden />막대의 세로선: 50% = 찍었을 때</p>
    </section>}

    {readiness.weakest.length > 0 && <section className="mm-ready-section">
      <h3 className="mm-ready-heading">점수를 가장 깎는 개념</h3>
      <ol className="mm-ready-weak">
        {readiness.weakest.map((spot) => <li key={spot.nodeId} className="mm-ready-weak-row">
          <span className="mm-ready-weak-title">
            <span className="mm-ready-weak-chapter">{`${spot.chapterNumber}장`}</span>
            {spot.title}
          </span>
          <span className="mm-ready-weak-chance">{`맞힐 확률 약 ${percent(spot.chance)}%`}</span>
          {onOpenBoard && (spot.chapterNumber === currentChapter
            ? <button type="button" className="mm-ready-read" aria-label={`${spot.title} 게시판 열기`} title="게시판 열기" onClick={() => onOpenBoard(spot.nodeId)}><BookOpen size={15} aria-hidden /></button>
            : <span className="mm-ready-read" aria-hidden />)}
        </li>)}
      </ol>
    </section>}

    <details className="mm-ready-help">
      <summary>이 숫자는 이렇게 어림해요</summary>
      <ul>
        <li>개념마다 기억 단계와 마지막으로 푼 때를 보고, 지금 떠올릴 확률을 어림해요. 오래 안 볼수록 낮아져요.</li>
        <li>떠올리면 맞히고, 못 떠올리면 찍는다고 봐요. 그래서 아직 안 만난 개념은 50%로 쳐요.</li>
        <li>착각으로 표시된 개념은 더 낮게 쳐요.</li>
        <li>실제 시험 점수를 재서 맞춘 숫자가 아니라서, 실제 점수와 다를 수 있어요.</li>
      </ul>
    </details>
  </div>;
}
