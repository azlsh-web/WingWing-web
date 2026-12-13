/**
 * 과목 스냅숏 → 오늘의 학습 계산(core/daily)에 넣을 재료, 그리고 길의 한 줄 한 줄에 쓸 글자.
 * 화면 없이 셀 수 있는 것만 둔다 (검사: dailyData.test.ts).
 */
import type { DailyPlan, DailyStep, DailyUnit } from '../../../core';
import type { ContentBlock, Id, IsoDate } from '../../../types/schema';
import type { Unit } from '../notes/content';

/**
 * 읽는 순서의 단원 → 길에 올릴 단원.
 * 수업한 날 = 그 단원에 붙은 수업 블록(🪄 "MM/DD 수업")의 lectureDate 중 가장 이른 날.
 * 다음 학기에 수업한 날마다 그 날짜로 블록을 넣으면, 그 단원이 그날의 하루치가 된다.
 */
export function toDailyUnits(units: Unit[], blocks: ContentBlock[]): DailyUnit[] {
  const lectured = new Map<Id, IsoDate>();
  for (const block of blocks) {
    const date = block.note?.lectureDate;
    if (!date) continue;
    const first = lectured.get(block.nodeId);
    if (!first || date < first) lectured.set(block.nodeId, date);
  }
  return units.map(({ node, blocks: own }) => {
    const lectureDate = lectured.get(node.id);
    return { id: node.id, hasContent: own.items.length > 0, ...(lectureDate ? { lectureDate } : {}) };
  });
}

/** 길 한 줄에 쓸 글자 */
/** unit = 단원 이름 (제목 뒤에 따로 그린다 — 수업에서 뺀 단원 표시를 살리려고) */
export type StepText = { title: string; unit?: string; detail: string };

/** 단계 하나의 제목 · 설명. unitLabel = 단원 이름 */
export function stepText(step: DailyStep, plan: DailyPlan, unitLabel: (id: Id) => string): StepText {
  const n = step.quizIds.length;
  const left = step.left.length;
  const progress = step.done ? '끝' : left < n ? `${n - left}/${n}문제` : `${n}문제`;
  if (step.kind === 'review') {
    const wrong = plan.review.filter((r) => r.why === 'wrong').length;
    const due = plan.review.length - wrong;
    const parts = [wrong ? `틀렸던 문제 ${wrong}개` : '', due ? `다시 볼 때가 된 문제 ${due}개` : ''].filter(Boolean);
    return { title: '복습', detail: `${parts.join(' · ')} · ${progress}` };
  }
  if (step.kind === 'retry') return { title: '틀린 문제 다시', detail: `오늘 틀린 문제를 한 번 더 · ${progress}` };
  const label = step.unitId ? unitLabel(step.unitId) : '';
  if (step.kind === 'read') {
    const lesson = plan.lessons.find((x) => x.unitId === step.unitId);
    const when = lesson?.why === 'lecture' && lesson.lectureDate ? `${lectureDay(lesson.lectureDate, plan.date)} 수업한 단원 · ` : '';
    return { title: '개념 읽기', unit: label, detail: `${when}${step.done ? '끝' : '읽고 나서 바로 문제로'}` };
  }
  return { title: '문제 풀기', unit: label, detail: progress };
}

const lectureDay = (date: IsoDate, today: IsoDate) => (date === today ? '오늘' : '어제');

/** 길 위 한마디 (펫쌤 말풍선). 숫자는 모두 기록에서 센 것 */
export function pathLine(plan: DailyPlan, streak: number): string {
  if (plan.empty) return '오늘 길에 올릴 것이 없어요. 자유 학습에서 보고 싶은 곳을 골라 보세요.';
  const total = plan.steps.length;
  const done = plan.steps.filter((s) => s.done).length;
  if (plan.done) return streak > 1 ? `오늘 몫 끝! ${streak}일째 이어 가고 있어요.` : '오늘 몫 끝! 내일 또 만나요.';
  if (plan.daysLeft === 0) return '오늘이 시험이에요. 틀렸던 것부터 가볍게 보고 가요.';
  if (done === 0) {
    if (plan.daysLeft != null && plan.daysLeft <= 3) return `시험까지 ${plan.daysLeft}일. 오늘은 ${total}단계만 하면 돼요.`;
    return `오늘은 ${total}단계예요. 위에서부터 하나씩 가요.`;
  }
  return total - done === 1 ? '마지막 한 단계 남았어요.' : `${done}단계 끝, ${total - done}단계 남았어요.`;
}

/** 시험까지 남은 날 글자: D-3 · D-day. 지났거나 날짜가 없으면 빈 글자 */
export const ddayText = (daysLeft: number | null) => (daysLeft == null ? '' : daysLeft === 0 ? 'D-day' : `D-${daysLeft}`);
