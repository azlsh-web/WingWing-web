/**
 * 📒 오답노트 = 문제집. 개념 탭처럼 목차 순서대로 쭉(1열에서 범위), 문제마다 번호 · 지문 한 줄 · 형식 · 내 기록(✔✖).
 * 누르면 3열에서 그 문제를 푼다.
 */
import { latestResults } from '../../../core';
import type { Id, Quiz, QuizFormat, SubjectSnapshot, TreeNode } from '../../../types/schema';

const FORMAT_SHORT: Record<QuizFormat, string> = { ox: 'OX', mc3: '3지', mc5: '5지', short: '단답' };
/** 지문 첫 줄을 마크다운 기호 없이 */
const firstLine = (md: string) => md.replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/[*_`#>=$]/g, '').split('\n').map((x) => x.trim()).find(Boolean) ?? '(지문 없음)';

export function Workbook({ snap, units, title, picked, onPick }: { snap: SubjectSnapshot; units: TreeNode[]; title: string; picked: Id | null; onPick: (quiz: Quiz) => void }) {
  const live = snap.quizzes.filter((q) => !q.retired);
  const attemptsOf = new Map<Id, boolean[]>();
  for (const a of [...snap.attempts].sort((x, y) => Date.parse(x.at) - Date.parse(y.at))) attemptsOf.set(a.quizId, [...(attemptsOf.get(a.quizId) ?? []), a.isCorrect]);
  const latest = latestResults(snap.attempts);
  const starred = new Set(snap.quizStates.filter((s) => s.bookmarked).map((s) => s.quizId));
  // 번호는 목차 순서대로 1부터 이어서
  const groups = units.map((u) => ({ unit: u, quizzes: live.filter((q) => q.nodeId === u.id) })).filter((g) => g.quizzes.length)
    .reduce<{ unit: TreeNode; quizzes: Quiz[]; from: number }[]>((acc, g) => [...acc, { ...g, from: (acc.at(-1)?.from ?? 1) + (acc.at(-1)?.quizzes.length ?? 0) }], []);

  return (
    <div className="wb">
      <h1 className="wb-title">{title}</h1>
      {!groups.length && <p className="muted">이 범위에는 아직 문제가 없어요. 문제가 들어오면 여기서 풀 수 있어요.</p>}
      {groups.map(({ unit, quizzes, from }) => (
        <section key={unit.id} className="wb-unit">
          <h2>{unit.label}</h2>
          <ol className="wb-list">
            {quizzes.map((q, i) => {
              const n = from + i;
              const tries = attemptsOf.get(q.id) ?? [];
              const last = latest.get(q.id);
              return (
                <li key={q.id}>
                  <button className={`wb-row ${picked === q.id ? 'on' : ''} ${last === false ? 'wrong' : ''}`} onClick={() => onPick(q)} aria-current={picked === q.id}>
                    <span className="wb-no">{n}.</span>
                    <span className="wb-q">{firstLine(q.question)}</span>
                    <span className="wb-fmt">{FORMAT_SHORT[q.format]}</span>
                    <span className="wb-rec" aria-label={tries.length ? `풀이 ${tries.length}번, 마지막 ${last ? '정답' : '오답'}` : '안 풀었음'}>
                      {starred.has(q.id) && <b className="wb-star">★</b>}
                      {tries.length ? tries.slice(-3).map((ok, i) => <i key={i} className={ok ? 'ok' : 'bad'}>{ok ? '✔' : '✖'}</i>) : <em>안 풀었음</em>}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </div>
  );
}
