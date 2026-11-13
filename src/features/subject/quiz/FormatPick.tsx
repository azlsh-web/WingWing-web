/** ⚔️ 문제 도전 첫 화면: 범위 안 문제를 유형(OX·3지·5지)별로 세어 보여 주고 고르게 한다 */
import { X } from 'lucide-react';
import { quizBuckets } from '../../../core';
import type { Id, QuizFormat, SubjectSnapshot } from '../../../types/schema';
import { QUIZ_FORMAT_LABEL } from '../../../types/schema';
import { Button } from '../../../ui';

const FORMATS: QuizFormat[] = ['ox', 'mc3', 'mc5'];

export function FormatPick({ snap, unitIds, scopeTitle, onPick, onClose, onMake }: {
  snap: SubjectSnapshot;
  unitIds?: Set<Id>;
  scopeTitle: string;
  onPick: (format: QuizFormat | null) => void;
  onClose: () => void;
  /** ➕ 내 문제 만들기 */
  onMake?: () => void;
}) {
  const count = (f: QuizFormat | null) => {
    const b = quizBuckets(snap, unitIds, f);
    return { all: b.unsolved.length + b.wrong.length + b.correct.length, left: b.unsolved.length + b.wrong.length };
  };
  const total = count(null);
  return (
    <section className="qp" aria-label="문제 유형 고르기">
      <header className="qp-head">
        <div className="qp-title"><strong>⚔️ 문제 도전</strong><span className="muted">{scopeTitle}</span></div>
        <Button size="small" variant="ghost" aria-label="문제 닫기" onClick={onClose}><X size={16} aria-hidden /></Button>
      </header>
      {total.all === 0 ? (
        <div className="qp-empty"><p>이 범위에는 아직 문제가 없어요.</p>{onMake && <Button variant="primary" onClick={onMake}>➕ 내 문제 만들기</Button>}</div>
      ) : (
        <div className="fp-list">
          <p className="muted">어떤 유형을 풀까요? (안 푼 문제·틀린 문제부터 나와요)</p>
          {FORMATS.map((f) => {
            const c = count(f);
            return (
              <button key={f} className="fp-btn" disabled={!c.all} onClick={() => onPick(f)}>
                <strong>{QUIZ_FORMAT_LABEL[f]}</strong>
                <span className="muted">{c.all}문제{c.left ? ` · 남은 ${c.left}` : ' · 다 맞힘'}</span>
              </button>
            );
          })}
          <button className="fp-btn" onClick={() => onPick(null)}>
            <strong>전부 섞어서</strong>
            <span className="muted">{total.all}문제</span>
          </button>
          {onMake && <button className="fp-btn fp-make" onClick={onMake}><strong>➕ 내 문제 만들기</strong><span className="muted">AI로 · 직접</span></button>}
        </div>
      )}
    </section>
  );
}
