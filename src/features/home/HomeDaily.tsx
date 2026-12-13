/**
 * 홈 맨 위 '오늘의 학습' (2026-12-14) — 들어오자마자 오늘 어느 과목에서 무엇을 할지 한 줄씩.
 * 줄을 누르면 그 과목의 오늘의 학습(그날 할 공부를 한 단계씩 안내하는 화면)으로 간다.
 * 숫자는 모두 풀이 기록에서 센 것(homeDaily.ts). 오늘 할 것이 있는 과목이 없으면 아무것도 그리지 않는다.
 */
import { Check, Play } from 'lucide-react';
import type { SubjectTarget } from '../../app/contracts';
import { Loading, Skel } from '../../ui';
import { rowDetail, type HomeDailyRow } from './homeDaily';
import './HomeDaily.css';

type Props = {
  /** 과목 · 풀이 요약을 아직 받는 중 — 카드 자리에 뼈대 */
  pending: boolean;
  rows: HomeDailyRow[];
  /** "12월 14일 월요일" */
  dateText: string;
  onOpen: (target: SubjectTarget) => void;
};

const GO: Record<HomeDailyRow['state'], string> = { todo: '시작', going: '이어서', done: '다시 보기' };

export function HomeDaily({ pending, rows, dateText, onOpen }: Props) {
  if (pending) return <Loading what="오늘의 학습" className="hd hd-skel"><Skel w="24%" /><Skel h={44} w="100%" /><Skel h={44} w="100%" /></Loading>;
  if (!rows.length) return null;
  const left = rows.filter((row) => row.state !== 'done').length;
  return (
    <section className="hd" aria-label="오늘의 학습">
      <header className="hd-head">
        <h2 className="hd-title">오늘의 학습</h2>
        <span className="hd-date">{dateText}</span>
        <span className="hd-left">{left ? `${left}과목 남음` : '오늘 몫을 모두 끝냈어요'}</span>
      </header>
      <ul className="hd-list">
        {rows.map((row) => (
          <li key={row.subjectId} className={`hd-row is-${row.state}`}>
            <span className="hd-mark" aria-hidden>{row.state === 'done' ? <Check size={16} /> : null}</span>
            <span className="hd-text">
              <b className="hd-name">{row.name}{row.daysLeft != null && <span className="hd-dday">{row.examName ? `${row.examName} ` : ''}{row.daysLeft === 0 ? 'D-day' : `D-${row.daysLeft}`}</span>}</b>
              <span className="hd-detail">{rowDetail(row)}</span>
            </span>
            <button type="button" className={row.state === 'done' ? 'hd-go quiet' : 'hd-go'} onClick={() => onOpen({ subjectId: row.subjectId, daily: true })}
              aria-label={`${row.name} 오늘의 학습 ${GO[row.state]}`}>
              {row.state !== 'done' && <Play size={14} fill="currentColor" aria-hidden />}<span>{GO[row.state]}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
