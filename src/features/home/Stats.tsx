/** 전체 학습 통계. 저장하지 않고 풀이 기록에서 계산한다. */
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

export function StatsView({ snapshots }: { snapshots: SubjectSnapshot[] }) {
  const now = clockNow();
  const all = snapshots.map((snap) => ({ snap, b: quizBuckets(snap) }));
  const sum = all.reduce((acc, { b }) => ({ c: acc.c + b.correct.length, w: acc.w + b.wrong.length, u: acc.u + b.unsolved.length }), { c: 0, w: 0, u: 0 });
  const total = sum.c + sum.w + sum.u;
  const days = activityByDay(snapshots.flatMap((s) => s.attempts), 14, now);
  const max = Math.max(1, ...days.map((d) => d.solved));
  const week = days.slice(-7).reduce((n, d) => n + d.solved, 0);

  return (
    <div className="st">
      <h1 className="home-title">전체 학습 통계</h1>
      <div className="st-tiles">
        <div className="st-tile"><span>마스터한 문제</span><strong>{total ? Math.round((sum.c / total) * 100) : 0}%</strong><em>{sum.c} / {total}문제</em></div>
        <div className="st-tile"><span>남은 오답</span><strong>{sum.w}</strong><em>최근 풀이가 틀린 문제</em></div>
        <div className="st-tile"><span>최근 7일 풀이</span><strong>{week}</strong><em>회</em></div>
      </div>

      <section className="st-card">
        <div className="st-head"><h2>과목별 숙련도</h2><Legend /></div>
        {all.map(({ snap, b }) => (
          <div key={snap.subject.id} className="st-row">
            <span className="st-name">{snap.subject.name}</span>
            <Stack correct={b.correct.length} wrong={b.wrong.length} unsolved={b.unsolved.length} />
            <span className="st-num">{b.correct.length + b.wrong.length + b.unsolved.length}문제</span>
          </div>
        ))}
      </section>

      {all.map(({ snap }) => {
        const chapters = buildTree(snap.nodes);
        if (!chapters.length) return null;
        return (
          <section key={snap.subject.id} className="st-card">
            <div className="st-head"><h2>{snap.subject.name} · 장별</h2></div>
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
        );
      })}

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
