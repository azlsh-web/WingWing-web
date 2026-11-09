import type { Id, MasteryStat, Quiz, QuizAttempt, TreeNode } from '../types/schema';

/** 시각 비교. 시간대 표기가 섞여도("Z"와 "+09:00") 맞게 비교하려고 문자열이 아니라 시각으로 바꾼다. */
function timeOf(at: string): number {
  const t = Date.parse(at);
  return Number.isNaN(t) ? -Infinity : t;
}

/** 문제별 가장 최근 시도의 정답 여부. 같은 시각이면 나중에 쌓인 행(append-only)이 이긴다. */
export function latestResults(attempts: QuizAttempt[]): Map<Id, boolean> {
  const latest = new Map<Id, { t: number; correct: boolean }>();
  for (const a of attempts) {
    const t = timeOf(a.at);
    const prev = latest.get(a.quizId);
    if (!prev || prev.t <= t) latest.set(a.quizId, { t, correct: a.isCorrect });
  }
  return new Map([...latest].map(([id, v]) => [id, v.correct]));
}

/** 문제가 덮는 unit 목록 (대표 unit 포함). */
export function quizUnits(q: Quiz): Id[] {
  return [...new Set([q.nodeId, ...q.coveredNodeIds])];
}

function statusOf(correct: number, wrong: number, unsolved: number): MasteryStat['status'] {
  if (correct + wrong + unsolved === 0) return 'empty';
  if (wrong > 0) return 'warn';
  if (unsolved > 0) return 'neutral';
  return 'done';
}

/**
 * 노드마다 숙련도. 상위 노드는 아래 unit을 덮는 문제를 중복 없이 센다
 * (5지선다 하나가 두 unit을 덮어도 장 단위에서는 한 문제).
 */
export function computeMastery(tree: TreeNode[], quizzes: Quiz[], attempts: QuizAttempt[]): Map<Id, MasteryStat> {
  const results = latestResults(attempts);
  const quizzesByUnit = new Map<Id, Id[]>();
  for (const q of quizzes) {
    if (q.retired) continue;
    // 같은 unit을 두 번 적어도 한 번만 (quizUnits가 중복 제거)
    for (const unitId of quizUnits(q)) {
      const list = quizzesByUnit.get(unitId) ?? [];
      list.push(q.id);
      quizzesByUnit.set(unitId, list);
    }
  }

  const out = new Map<Id, MasteryStat>();
  const visit = (node: TreeNode): Set<Id> => {
    const ids = new Set<Id>(node.kind === 'unit' ? (quizzesByUnit.get(node.id) ?? []) : []);
    for (const child of node.children) visit(child).forEach((id) => ids.add(id));
    let correct = 0;
    let wrong = 0;
    let unsolved = 0;
    for (const id of ids) {
      const r = results.get(id);
      if (r === undefined) unsolved++;
      else if (r) correct++;
      else wrong++;
    }
    out.set(node.id, { nodeId: node.id, correct, wrong, unsolved, status: statusOf(correct, wrong, unsolved) });
    return ids;
  };
  tree.forEach(visit);
  return out;
}

/** 배지 숫자: 정답 / 전체 × 100 (반올림). 문제가 없으면 null. */
export function masteryPercent(stat: MasteryStat | undefined): number | null {
  if (!stat) return null;
  const total = stat.correct + stat.wrong + stat.unsolved;
  return total === 0 ? null : Math.round((stat.correct / total) * 100);
}
