/**
 * 홈 맨 위 — 이어서 공부하기 카드(주인공) + 최근 7일 푼 문제(조용히 옆에) (사용자 2026-12-11).
 * 들어오면 무엇을 할지(지난번 보던 단원 · [이어서])와 얼마나 했는지(날짜별 막대 · 푼 문제 · 정답률 · 연속 일수)가 바로 보이게.
 * 막대와 아래 숫자는 같은 최근 7일을 센다.
 * 보여 주는 값은 모두 기록에서 센 것이다(풀이 줄 · 지난번 보던 단원). 공부 시간 · 남은 분량처럼 기록이 없는 값은 넣지 않는다.
 * 상태는 글자가 아니라 막대와 색으로: 맞은 것 = O 색, 틀린 것 = X 색.
 */
import { Play } from 'lucide-react';
import type { SubjectTarget } from '../../app/contracts';
import type { QuizTally } from '../../core';
import type { HomeUnit, PetVoice, Subject } from '../../types/schema';
import { Loading, NodeLabel, Skel } from '../../ui';
import { DAYS } from './labels';
import { PET_IMG, petLine, type HomeSummary } from './today';
import './HomeToday.css';

type Props = {
  /** 과목 목록을 아직 받는 중 — 카드 자리에 뼈대 */
  pending: boolean;
  /** 맨 위에 올릴 과목. 없으면(과목이 하나도 없음) 아무것도 그리지 않는다 */
  subject?: Subject;
  /** 지난번 보던 단원의 이름. 기억이 없거나 이름을 못 받았으면 없다 */
  unit?: HomeUnit;
  /** 지난 단원이 기억돼 있는데 이름을 아직 받는 중 */
  unitPending: boolean;
  /** 그 과목의 맞은 · 틀린 문제 수 */
  tally?: QuizTally;
  /** 보이는 과목들의 풀이 요약. 받는 중이면 statsPending, 못 받았으면 null(오른쪽 칸을 그리지 않는다) */
  summary: HomeSummary | null;
  statsPending: boolean;
  pet: PetVoice;
  onOpen: (target: SubjectTarget) => void;
};

export function HomeToday({ pending, subject, unit, unitPending, tally, summary, statsPending, pet, onOpen }: Props) {
  if (pending) {
    return (
      <div className="ht">
        <Loading what="이어서 공부하기" className="hc hc-skel"><Skel w="28%" /><Skel h={26} w="62%" /><Skel h={38} w={148} /></Loading>
        <Loading what="최근 7일 풀이" className="hw"><WeekSkel /></Loading>
      </div>
    );
  }
  if (!subject) return null;
  const showWeek = statsPending || !!summary;
  return (
    <div className={showWeek ? 'ht' : 'ht solo'}>
      <section className="hc" aria-label="이어서 공부하기">
        <div className="hc-text">
          {/* 지난 단원이 없으면 제목이 과목 이름이다 — 같은 이름을 두 번 쓰지 않는다 */}
          {(unit || unitPending) && <p className="hc-subject">{subject.name}</p>}
          {unitPending
            ? <Loading what="지난번 보던 단원" className="hc-title"><Skel h={26} w="70%" /></Loading>
            : <h2 className="hc-title">{unit ? <NodeLabel label={unit.label} /> : subject.name}</h2>}
          {unit?.parentLabel && <p className="hc-parent"><NodeLabel label={unit.parentLabel} /></p>}
          <div className="hc-actions">
            <button className="hc-go" onClick={() => onOpen({ subjectId: subject.id })}>
              <Play size={14} aria-hidden /><span>{unit || unitPending ? '이어서 공부하기' : '공부 시작하기'}</span>
            </button>
            {!!tally?.wrong && (
              <button className="hc-wrong" onClick={() => onOpen({ subjectId: subject.id, quiz: 'wrong' })}>틀린 문제 {tally.wrong}개</button>
            )}
          </div>
        </div>
        <div className="hc-pet">
          <p className="hc-say">{petLine(tally, !!unit)}</p>
          <img src={PET_IMG[pet]} alt="" width={88} height={88} />
        </div>
      </section>

      {showWeek && (
        summary
          ? <Week summary={summary} onSolve={() => onOpen({ subjectId: subject.id, quiz: 'all' })} />
          : <Loading what="최근 7일 풀이" className="hw"><WeekSkel /></Loading>
      )}
    </div>
  );
}

function WeekSkel() {
  return (
    <>
      <Skel w={64} />
      <span className="hw-days hw-days-skel" aria-hidden>
        {[30, 55, 20, 70, 45, 10, 60].map((h, i) => <Skel key={i} w={14} h={`${h}%`} />)}
      </span>
      <Skel w="70%" />
    </>
  );
}

/** 최근 7일: 날마다 막대 하나(높이 = 푼 수, 아래 O 색 = 맞힌 것 · 위 X 색 = 틀린 것). 오늘은 요일 글자가 진하다 */
function Week({ summary, onSolve }: { summary: HomeSummary; onSolve: () => void }) {
  const { week, solved, right, streak, any } = summary;
  const max = Math.max(1, ...week.map((d) => d.solved));
  return (
    <section className="hw" aria-label="최근 7일 푼 문제">
      <h2 className="hw-title">최근 7일</h2>
      <ol className="hw-days">
        {week.map((d, i) => {
          const [, m, dd] = d.date.split('-').map(Number);
          const dow = DAYS[new Date(Number(d.date.slice(0, 4)), m! - 1, dd).getDay()]!;
          const today = i === week.length - 1;
          return (
            <li key={d.date} className={today ? 'today' : undefined} aria-current={today ? 'date' : undefined}
              aria-label={`${m}월 ${dd}일 ${dow}요일${today ? ' 오늘' : ''}, ${d.solved ? `${d.solved}문제 풀고 ${d.correct}문제 맞힘` : '푼 문제 없음'}`}>
              <span className="hw-n" aria-hidden>{d.solved || ''}</span>
              <span className="hw-col" aria-hidden>
                {d.solved > 0 && (
                  <span className="hw-bar" style={{ height: `${Math.max(6, (d.solved / max) * 100)}%` }}>
                    <i style={{ height: `${(d.correct / d.solved) * 100}%` }} />
                  </span>
                )}
              </span>
              <span className="hw-dow" aria-hidden>{dow}</span>
            </li>
          );
        })}
      </ol>
      {/* 아래 숫자도 위 막대와 같은 7일 (solved · right = 막대를 더한 값) */}
      {solved > 0 ? (
        <dl className="hw-nums">
          <div><dt>푼 문제</dt><dd>{solved}</dd></div>
          <div><dt>정답률</dt><dd>{Math.round((right / solved) * 100)}%</dd></div>
          {streak > 0 && <div><dt>연속</dt><dd>{streak}일</dd></div>}
        </dl>
      ) : any ? (
        <p className="hw-none">최근 7일엔 푼 문제가 없어요. <button className="hw-start" onClick={onSolve}>문제 풀어 보기</button></p>
      ) : (
        <p className="hw-none">아직 푼 문제가 없어요. <button className="hw-start" onClick={onSolve}>첫 문제 풀어 보기</button></p>
      )}
    </section>
  );
}
