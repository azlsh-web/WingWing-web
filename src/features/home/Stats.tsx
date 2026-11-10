/** 과목별 학습 통계(홈 3열 📊). 저장하지 않고 풀이 기록에서 계산한다. */
import { activityByDay, clockNow, buildTree, quizBuckets } from '../../core';
import type { SubjectSnapshot } from '../../types/schema';

function Stack({ correct, wrong, unsolved }: { correct: number; wrong: number; unsolved: number }) {
  const total = correct + wrong + unsolved;
  if (!total) return <div className="st-stack empty" aria-label="문제 없음" />;
  const seg = (n: number, cls: string, label: string) =>
    n > 0 && <span className={cls} style={{ flexGrow: n }} title={`${label} ${n}개 (${Math.round((n / total) * 100)}%)`} />;
  return (
    <div className="st-stack" role="img" aria-label={`정답 ${correct}, 오답 ${wrong}, 미풀이 ${unsolved}`}>
      {seg(correct, 'ok', '정답')}{seg(wrong, 'warn', '오답')}{seg(unsolved, 'none', '미풀이')}
    </div>
  );
}

const Legend = () => (
  <div className="st-legend" aria-hidden>
    <span><i className="ok" />정답</span><span><i className="warn" />오답</span><span><i className="none" />미풀이</span>
  </div>
);

/** 홈 3열: 한 과목의 학습 통계. 저장하지 않고 풀이 기록에서 계산한다 */
export function SubjectStats({ snap, onClose }: { snap: SubjectSnapshot; onClose: () => void }) {
  const now = clockNow();
  const b = quizBuckets(snap);
  const total = b.correct.length + b.wrong.length + b.unsolved.length;
  const days = activityByDay(snap.attempts, 14, now);
  const max = Math.max(1, ...days.map((d) => d.solved));
  const week = days.slice(-7).reduce((n, d) => n + d.solved, 0);
  const chapters = buildTree(snap.nodes);

  return (
    <div className="st">
      <div className="col3-top">
        <span className="col3-title">📊 {snap.subject.name} 학습 통계</span>
        <button className="st-close" onClick={onClose} aria-label="통계 닫기">✕</button>
      </div>
      <div className="st-tiles">
        <div className="st-tile"><span>맞힌 문제</span><strong>{total ? Math.round((b.correct.length / total) * 100) : 0}%</strong><em>{b.correct.length} / {total}문제</em></div>
        <div className="st-tile"><span>남은 오답</span><strong>{b.wrong.length}</strong><em>최근 풀이가 틀림</em></div>
        <div className="st-tile"><span>최근 7일</span><strong>{week}</strong><em>회 풀이</em></div>
      </div>

      {chapters.length > 0 && (
        <section className="st-card">
          <div className="st-head"><h2>장별 숙련도</h2><Legend /></div>
          {chapters.map((ch) => {
            const ids = new Set<string>();
            const walk = (n: typeof ch) => { if (n.kind === 'unit') ids.add(n.id); n.children.forEach(walk); };
            walk(ch);
            const cb = quizBuckets(snap, ids);
            return (
              <div key={ch.id} className="st-row">
                <span className="st-name">{ch.label}</span>
                <Stack correct={cb.correct.length} wrong={cb.wrong.length} unsolved={cb.unsolved.length} />
                <span className="st-num">{cb.correct.length + cb.wrong.length + cb.unsolved.length}문제</span>
              </div>
            );
          })}
        </section>
      )}

      <section className="st-card">
        <div className="st-head"><h2>최근 14일 풀이</h2></div>
        <div className="st-bars" role="img" aria-label={`최근 14일 풀이 ${days.reduce((n, d) => n + d.solved, 0)}회`}>
          {days.map((d) => (
            <div key={d.date} className="st-bar" title={`${d.date} · ${d.solved}회 풀이, ${d.correct}회 정답`}>
              <span style={{ height: `${(d.solved / max) * 100}%` }} />
              <em>{Number(d.date.slice(8))}</em>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
