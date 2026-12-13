/**
 * 오늘 할 일 — 새 개념 · 복습 · 오답 노트 세 줄로 오늘 몫과 지금까지 한 만큼을 보여 준다 (몫을 정하는 규칙은 dailyPlan.ts).
 * 창 안의 탭에 들어가는 내용만 그린다. 창은 부르는 쪽이 띄운다.
 */
import type { ReactNode } from 'react';
import { Check } from 'lucide-react';
import { Button } from '../../../../ui';
import type { DailyPlan } from './dailyPlan';
import './TodayPlan.css';

function headlineOf(plan: DailyPlan): string {
  if (plan.phase === 'learn' && plan.daysLeft !== null) return `시험까지 ${plan.daysLeft}일 · 오늘 몫`;
  if (plan.phase === 'wrap-up') return '시험 전날이에요. 새 개념보다 복습을 먼저 해요';
  if (plan.phase === 'exam-day') return '오늘 시험이에요. 착각과 오답 노트만 가볍게 봐요';
  return '오늘 몫';
}

/** 진행 막대. 몫이 없으면(max 0) 그리지 않는다 */
function Bar({ value, max, label, unit }: { value: number; max: number; label: string; unit: string }) {
  if (max <= 0) return null;
  const now = Math.max(0, Math.min(value, max));
  return (
    <span className={`mm-today-bar${now >= max ? ' is-full' : ''}`} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={now} aria-valuetext={`${max}${unit} 중 ${now}${unit}`}>
      <span style={{ width: `${(now / max) * 100}%` }} />
    </span>
  );
}

/** 한 줄: 상태 표시(끝났으면 체크, 아니면 남은 수) · 제목과 상태 글 · 오른쪽 버튼 */
function Row({ finished, left, title, status, bar, actions }: { finished: boolean; left: number; title: string; status: string; bar?: ReactNode; actions?: ReactNode }) {
  return (
    <li className={`mm-today-row${finished ? ' is-done' : ''}`}>
      {finished
        ? <span className="mm-today-mark is-done" role="img" aria-label="오늘 남은 것 없음"><Check size={16} aria-hidden /></span>
        : <span className="mm-today-mark" aria-hidden>{left}</span>}
      <div className="mm-today-body">
        <strong className="mm-today-title">{title}</strong>
        <span className="mm-today-status">{status}</span>
        {bar}
      </div>
      {actions && <div className="mm-today-actions">{actions}</div>}
    </li>
  );
}

export function TodayPlan({ plan, streak, onStartNew, onStartReview, onStartNotes, onStartRecall }: {
  plan: DailyPlan;
  /** 연속으로 공부한 날 수 */
  streak: number;
  /** 새 개념 만나러 가기 (지도의 다음 목표로). 없으면 버튼을 숨긴다 */
  onStartNew?: () => void;
  onStartReview: () => void;
  onStartNotes: () => void;
  /** 백지 복습 시작 (없으면 숨긴다) */
  onStartRecall?: () => void;
}) {
  const { newDone, newTarget, newLeft, nextChapter, reviewDue, reviewDone, notes, notesCleared } = plan;

  // 시험 날에는 새 개념 줄을 두지 않는다 (오늘 이미 만난 게 있을 때만 그만큼을 보여 준다)
  const showNew = !(plan.phase === 'exam-day' && newDone === 0);
  const newFinished = newDone >= newTarget;
  const allMet = newLeft === 0;
  const canStartNew = Boolean(onStartNew) && !allMet;
  const newStatus = allMet && newDone === 0
    ? '모든 개념을 한 번씩 만났어요'
    : newDone > newTarget
      ? `${newDone}개 만났어요 · 오늘 몫 ${newTarget}개${allMet ? ' · 모든 개념을 한 번씩 만났어요' : ''}`
      : `${newDone}/${newTarget}개${nextChapter !== undefined ? ` · ${nextChapter}장에서 이어 가요` : allMet ? ' · 모든 개념을 한 번씩 만났어요' : ''}`;
  const reviewStatus = `${reviewDue > 0 ? `지금 ${reviewDue}개` : '지금 복습할 개념이 없어요'}${reviewDone > 0 ? ` · 오늘 ${reviewDone}개 했어요` : ''}`;
  const notesStatus = `${notes > 0 ? `${notes}문제 남음` : '남은 문제가 없어요'}${notesCleared > 0 ? ` · 오늘 ${notesCleared}문제 뗐어요` : ''}`;

  // 강조 버튼은 하나만: 복습할 게 있으면 복습, 없으면 새 개념, 그것도 끝났으면 오답 노트
  const lead = reviewDue > 0 ? 'review' : showNew && canStartNew && !newFinished ? 'new' : notes > 0 ? 'notes' : null;
  const variantOf = (row: 'new' | 'review' | 'notes') => (lead === row ? 'primary' : 'default');

  return (
    <section className="mm-today" aria-label="오늘 할 일">
      <header className="mm-today-head">
        <p className="mm-today-headline">{headlineOf(plan)}</p>
        {streak >= 2 && <span className="mm-today-streak">{`${streak}일째 이어 가는 중`}</span>}
      </header>

      <ul className="mm-today-rows">
        {showNew && <Row
          finished={newFinished}
          left={newTarget - newDone}
          title="새 개념 만나기"
          status={newStatus}
          bar={<Bar value={newDone} max={newTarget} label="오늘 새로 만난 개념" unit="개" />}
          actions={canStartNew ? <Button className="mm-today-btn" variant={variantOf('new')} aria-label="새 개념 만나러 지도로 가기" onClick={onStartNew}>지도로 가기</Button> : null}
        />}
        <Row
          finished={reviewDue === 0}
          left={reviewDue}
          title="복습"
          status={reviewStatus}
          bar={<Bar value={reviewDone} max={reviewDone + reviewDue} label="오늘 복습한 개념" unit="개" />}
          actions={reviewDue > 0 || onStartRecall ? <>
            {reviewDue > 0 && <Button className="mm-today-btn" variant={variantOf('review')} aria-label={`복습 시작 (지금 ${reviewDue}개)`} onClick={onStartReview}>복습 시작</Button>}
            {onStartRecall && <Button className="mm-today-btn is-minor" aria-label="백지 복습 시작" onClick={onStartRecall}>백지 복습</Button>}
          </> : null}
        />
        <Row
          finished={notes === 0}
          left={notes}
          title="오답 노트"
          status={notesStatus}
          bar={<Bar value={notesCleared} max={notesCleared + notes} label="오늘 오답 노트에서 뗀 문제" unit="문제" />}
          actions={notes > 0 ? <Button className="mm-today-btn" variant={variantOf('notes')} aria-label={`오답 노트 다시 풀기 (${notes}문제)`} onClick={onStartNotes}>다시 풀기</Button> : null}
        />
      </ul>

      {/* 오늘 한 게 있을 때만 마무리 말을 한다 (할 게 없던 날에 '다 했어요'라고 하지 않게) */}
      {plan.done && newDone + reviewDone + notesCleared > 0 && <p className="mm-today-closing">오늘 몫을 다 했어요. 내일 다시 올 개념은 '기억 상태'에서 볼 수 있어요.</p>}
    </section>
  );
}
