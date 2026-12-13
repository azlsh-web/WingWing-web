/**
 * 오늘의 학습 길 — 그날 할 공부를 위에서부터 한 단계씩 (듀오링고처럼, 사용자 2026-12-14).
 * 다음 단계 하나만 크게 [시작]. 나머지 남은 단계도 누르면 먼저 할 수 있다. 끝낸 단계는 ✓.
 * 그리는 값은 모두 넘겨받는다 (계산은 core/daily, 글자는 dailyData).
 */
import { BookOpen, Check, Flame, PencilLine, RotateCcw, Repeat } from 'lucide-react';
import type { DailyPlan, DailyStep, DailyStepKind } from '../../../core';
import type { Id, PetVoice } from '../../../types/schema';
import { Button, NodeLabel } from '../../../ui';
import { PETS } from '../notes/pets';
import { ddayText, pathLine, stepText } from './dailyData';

type Props = {
  plan: DailyPlan;
  unitLabel: (id: Id) => string;
  voice: PetVoice;
  /** 연속으로 공부한 날 수 (오늘 포함) */
  streak: number;
  /** "12월 14일 월요일" */
  dateText: string;
  /** 다가오는 시험 이름 ("기말") — D-day 옆에 쓴다 */
  examName?: string;
  /** 오늘 몫 말고도 안 끝난 단원이 더 있다 → [하나 더 하기] */
  canMore: boolean;
  onStart: (step: DailyStep) => void;
  onMore: () => void;
  /** 개념 · 문제집을 자유롭게 보는 화면으로 */
  onFree: () => void;
  onHome: () => void;
};

const ICON: Record<DailyStepKind, typeof Check> = { review: Repeat, read: BookOpen, solve: PencilLine, retry: RotateCcw };

export function DailyPath({ plan, unitLabel, voice, streak, dateText, examName, canMore, onStart, onMore, onFree, onHome }: Props) {
  const pet = PETS[voice];
  const total = plan.steps.length;
  const done = plan.steps.filter((s) => s.done).length;
  const dday = ddayText(plan.daysLeft);
  return (
    <div className="dy-path">
      <header className="dy-hero">
        <div className="dy-hero-text">
          <p className="dy-date">{dateText}{dday && <span className="dy-dday">{examName ? `${examName} ` : ''}{dday}</span>}</p>
          <h1>오늘의 학습</h1>
          <p className="dy-say">{pathLine(plan, streak)}</p>
        </div>
        <img className="dy-pet" src={pet.img} alt={pet.name} width={72} height={72} />
      </header>

      {total > 0 && (
        <div className="dy-meter">
          <div className="dy-bar" role="progressbar" aria-label="오늘 끝낸 단계" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}>
            <i style={{ width: `${Math.round((done / total) * 100)}%` }} />
          </div>
          <span className="dy-meter-num">{done} / {total}단계</span>
        </div>
      )}

      {total > 0 && (
        <ol className="dy-steps" aria-label="오늘 할 것">
          {plan.steps.map((step, i) => {
            const text = stepText(step, plan, unitLabel);
            const current = plan.next?.key === step.key;
            const name = text.unit ? `${text.title} ${text.unit}` : text.title;
            const Icon = ICON[step.kind];
            return (
              <li key={step.key} className={`dy-step${step.done ? ' is-done' : ''}${current ? ' is-now' : ''}`}>
                <span className="dy-step-mark" aria-hidden>{step.done ? <Check size={18} /> : i + 1}</span>
                <span className="dy-step-text">
                  <b className="dy-step-title"><Icon size={16} aria-hidden /> {text.title}{text.unit && <> · <NodeLabel label={text.unit} /></>}</b>
                  <span className="dy-step-detail">{text.detail}</span>
                </span>
                {step.done ? <span className="dy-step-state">끝</span>
                  : current ? <Button variant="primary" onClick={() => onStart(step)} aria-label={`${name} 시작`}>시작</Button>
                  : <Button size="small" variant="ghost" onClick={() => onStart(step)} aria-label={`${name} 먼저 하기`}>먼저 하기</Button>}
              </li>
            );
          })}
        </ol>
      )}

      {plan.done && (
        <section className="dy-end" aria-label="오늘 학습 끝">
          <p className="dy-end-title"><Flame size={20} aria-hidden /> {streak > 0 ? `${streak}일째 공부 중` : '오늘 학습 끝'}</p>
          <p className="dy-end-num">오늘 푼 문제 {plan.solvedToday}개 · 그중 맞힌 문제 {plan.rightToday}개</p>
          {plan.reviewLater > 0 && <p className="dy-end-num">복습 {plan.reviewLater}문제는 내일로 넘겼어요</p>}
          <div className="dy-end-go">
            {canMore && <Button variant="primary" onClick={onMore}>단원 하나 더 하기</Button>}
            <Button onClick={onHome}>홈으로</Button>
          </div>
        </section>
      )}

      {plan.empty && (
        <section className="dy-end" aria-label="오늘 할 것 없음">
          <p className="dy-end-title">오늘은 길에 올릴 것이 없어요</p>
          <p className="dy-end-num">{plan.unitsLeft === 0 ? '범위 안 단원을 모두 끝냈고, 다시 볼 때가 된 문제도 없어요.' : '아직 수업하지 않은 단원만 남았어요.'}</p>
          <div className="dy-end-go"><Button variant="primary" onClick={onFree}>자유 학습으로</Button><Button onClick={onHome}>홈으로</Button></div>
        </section>
      )}

      {!plan.empty && (
        <p className="dy-foot">
          {plan.unitsLeft > 0 && <span>아직 안 끝난 단원 {plan.unitsLeft}개</span>}
          <button type="button" className="dy-link" onClick={onFree}>개념 · 문제집 자유롭게 보기</button>
        </p>
      )}
    </div>
  );
}
