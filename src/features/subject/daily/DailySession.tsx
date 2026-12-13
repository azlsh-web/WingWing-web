/**
 * 오늘의 학습 화면 (과목 안) — 길(DailyPath) ↔ 단계(읽기 · 문제) 를 오간다 (사용자 2026-12-14: 듀오링고처럼 그날그날 학습 플로우를 가이드).
 * 길은 풀이 기록에서 그때그때 센다(core/daily). 단계를 끝내면 길로 돌아와 다음 단계가 [시작]으로 바뀐다.
 * 과목 화면(index.tsx)이 홈 '오늘의 학습'에서 들어왔을 때 개념 · 문제집 대신 이 화면을 그린다. [자유 학습]을 누르면 원래 화면으로.
 */
import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { ArrowLeft } from 'lucide-react';
import { clockNow, dailyPlan, dday, isDroppedUnit, localDate, studyStreak, unitsInScope, workbookQuizzes, type DailyStep } from '../../../core';
import type { Exam, Id, MasteryStat, PetVoice, SubjectSnapshot, TreeNode } from '../../../types/schema';
import { Button } from '../../../ui';
import { unitsWithContent } from '../notes/content';
import { DailyPath } from './DailyPath';
import { DailyQuiz } from './DailyQuiz';
import { DailyRead } from './DailyRead';
import { toDailyUnits } from './dailyData';
import { extraToday, loadDaily, saveDaily, type DailyMemo } from './store';
import './daily.css';

type Props = {
  /** 시험 범위 문제만 남긴 스냅숏 (과목 화면과 같은 것) */
  snap: SubjectSnapshot;
  /** 시험 범위 목차 */
  scopeTree: TreeNode[];
  exam?: Exam;
  voice: PetVoice;
  urls: Map<string, string>;
  mastery: Map<Id, MasteryStat>;
  textScale: number;
  onHome: () => void;
  /** 개념 · 문제집을 자유롭게 보는 원래 과목 화면으로 */
  onFree: () => void;
};

type Stage =
  | { kind: 'path' }
  | { kind: 'read'; unitId: Id }
  | { kind: 'quiz'; key: string; title: string; quizIds: Id[] };
const PATH: Stage = { kind: 'path' };
const STEP_TITLE = { review: '복습', solve: '문제 풀기', retry: '틀린 문제 다시' } as const;

/** 날짜가 바뀔 때만 새 값 (자정을 넘기면 길을 다시 센다) */
function useToday() {
  const [now, setNow] = useState(clockNow);
  useEffect(() => {
    const timer = window.setInterval(() => {
      const next = clockNow();
      setNow((prev) => (localDate(prev) === localDate(next) ? prev : next));
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}

export function DailySession({ snap, scopeTree, exam, voice, urls, mastery, textScale, onHome, onFree }: Props) {
  const subjectId = snap.subject.id;
  const now = useToday();
  const today = localDate(now);
  const [memo, setMemo] = useState<DailyMemo>(() => loadDaily(subjectId));
  const [stage, setStage] = useState<Stage>(PATH);
  const keep = (next: DailyMemo) => { setMemo(next); saveDaily(subjectId, next); };

  // 수업에서 뺀 단원은 하루치에 올리지 않는다 (문제도 없다)
  const units = useMemo(() => unitsWithContent(unitsInScope(scopeTree).filter((node) => !isDroppedUnit(node)), snap.blocks, snap.revisions, voice),
    [scopeTree, snap.blocks, snap.revisions, voice]);
  const dailyUnits = useMemo(() => toDailyUnits(units, snap.blocks), [units, snap.blocks]);
  const quizzes = useMemo(() => workbookQuizzes(snap.quizzes), [snap.quizzes]);
  const left = exam ? dday(exam, now) : null;
  const daysLeft = left != null && left >= 0 ? left : null; // 지난 시험은 날짜 없는 것과 같다
  const extra = extraToday(memo, today);
  const plan = useMemo(() => dailyPlan({
    units: dailyUnits, quizzes, attempts: snap.attempts, now, daysLeft,
    readMarks: new Map(Object.entries(memo.reads)), extra,
  }), [dailyUnits, quizzes, snap.attempts, now, daysLeft, memo.reads, extra]);
  const streak = useMemo(() => studyStreak(snap.attempts, now), [snap.attempts, now]);

  // 홈 '오늘의 학습' 카드가 읽을 오늘 진행 (단계 수 · 끝낸 단계 수)
  const steps = plan.steps.length;
  const doneSteps = plan.steps.filter((s) => s.done).length;
  useEffect(() => {
    const saved = loadDaily(subjectId);
    if (saved.summary?.date === today && saved.summary.steps === steps && saved.summary.done === doneSteps) return;
    saveDaily(subjectId, { ...saved, summary: { date: today, steps, done: doneSteps } });
  }, [subjectId, today, steps, doneSteps]);

  const labels = useMemo(() => new Map(snap.nodes.map((n) => [n.id, n.label])), [snap.nodes]);
  const unitLabel = (id: Id) => labels.get(id) ?? '';

  function start(step: DailyStep) {
    if (step.kind === 'read') { if (step.unitId) setStage({ kind: 'read', unitId: step.unitId }); return; }
    setStage({ kind: 'quiz', key: step.key, title: STEP_TITLE[step.kind], quizIds: step.left.length ? step.left : step.quizIds });
  }
  function finishRead(unitId: Id) {
    keep({ ...loadDaily(subjectId), reads: { ...memo.reads, [unitId]: today } });
    // 읽었으면 그 단원 문제로 바로 (문제가 없거나 이미 풀었으면 길로)
    const solve = plan.steps.find((s) => s.key === `solve:${unitId}` && !s.done);
    if (solve) start(solve);
    else setStage(PATH);
  }
  const more = () => keep({ ...loadDaily(subjectId), reads: memo.reads, extra: { date: today, n: extra + 1 } });

  const readUnit = stage.kind === 'read' ? units.find((u) => u.node.id === stage.unitId) : undefined;
  const dateText = new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', weekday: 'long' }).format(now);
  const atPath = stage.kind === 'path' || (stage.kind === 'read' && !readUnit);
  return (
    <div className="dy" style={{ '--text-scale': textScale } as CSSProperties}>
      <header className="dy-top">
        {atPath
          ? <button type="button" className="dy-back" onClick={onHome}><ArrowLeft size={18} aria-hidden /> 홈</button>
          : <button type="button" className="dy-back" onClick={() => setStage(PATH)}><ArrowLeft size={18} aria-hidden /> 오늘의 학습</button>}
        <b className="dy-top-name">{snap.subject.name}</b>
        <Button size="small" variant="ghost" onClick={onFree}>자유 학습</Button>
      </header>
      {/* 단계가 바뀌면 칸을 새로 만든다 — 스크롤이 맨 위에서 시작한다 */}
      <main className="dy-pane col-scroll" key={stage.kind === 'quiz' ? stage.key : stage.kind === 'read' ? `read:${stage.unitId}` : 'path'}>
        <div className="dy-col">
          {atPath && <DailyPath plan={plan} unitLabel={unitLabel} voice={voice} streak={streak} dateText={dateText} examName={daysLeft != null ? exam?.name : undefined}
            canMore={plan.unitsLeft > plan.lessons.length} onStart={start} onMore={more} onFree={onFree} onHome={onHome} />}
          {stage.kind === 'read' && readUnit && <DailyRead snap={snap} unit={readUnit} urls={urls} mastery={mastery}
            quizCount={plan.steps.find((s) => s.key === `solve:${stage.unitId}`)?.left.length ?? 0} onDone={() => finishRead(stage.unitId)} />}
          {stage.kind === 'quiz' && <DailyQuiz snap={snap} urls={urls} quizIds={stage.quizIds} title={stage.title} onDone={() => setStage(PATH)} />}
        </div>
      </main>
    </div>
  );
}
