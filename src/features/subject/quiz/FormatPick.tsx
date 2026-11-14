/** ⚔️ 문제 도전 첫 화면: ① 유형(OX·3지·5지·섞어서)을 한 줄에서 고르고 ② 그 유형이 있는 문제집(공식 · ✍️ 친구별 · 전부)을 골라 바로 푼다 */
import { useState } from 'react';
import { X } from 'lucide-react';
import { quizBuckets, type QuizSet } from '../../../core';
import type { Id, QuizFormat, SubjectSnapshot } from '../../../types/schema';
import { QUIZ_FORMAT_LABEL } from '../../../types/schema';
import { Button } from '../../../ui';

const FORMATS: QuizFormat[] = ['ox', 'mc3', 'mc5'];
/** null = 전부 섞어서 */
type Pick = QuizFormat | null;

export function FormatPick({ snap, unitIds, scopeTitle, onPick, onClose, onMake }: {
  snap: SubjectSnapshot;
  unitIds?: Set<Id>;
  scopeTitle: string;
  onPick: (format: QuizFormat | null, set: QuizSet) => void;
  onClose: () => void;
  /** ➕ 내 문제 만들기 */
  onMake?: () => void;
}) {
  // undefined = 아직 유형을 안 고름
  const [format, setFormat] = useState<Pick | undefined>(undefined);
  const count = (f: Pick, set: QuizSet) => {
    const b = quizBuckets(snap, unitIds, f, set);
    return { all: b.unsolved.length + b.wrong.length + b.correct.length, left: b.unsolved.length + b.wrong.length };
  };
  const total = count(null, null);
  // 문제집: 범위 안 문제를 만든 사람별로 (공식 = 만든 사람 없음)
  const all = quizBuckets(snap, unitIds);
  const authors = [...new Set([...all.unsolved, ...all.wrong, ...all.correct].map((q) => q.authorId).filter((x): x is Id => !!x))];
  const setsFor = (f: Pick) => [
    { id: 'official' as QuizSet, label: 'WingWing 공식' },
    ...authors.map((id) => ({ id: id as QuizSet, label: `✍️ ${snap.authors?.find((a) => a.id === id)?.nickname ?? '친구'}` })),
    { id: null as QuizSet, label: '전부' },
  ].map((x) => ({ ...x, ...count(f, x.id) })).filter((x) => x.all > 0);
  const left = (c: { all: number; left: number }) => (c.left ? `남은 ${c.left}` : '다 맞힘');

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
          <p className="muted">① 어떤 유형을 풀까요? (안 푼 문제·틀린 문제부터 나와요)</p>
          <div className="fp-row" role="radiogroup" aria-label="유형">
            {[...FORMATS, null].map((f) => {
              const c = count(f, null);
              return (
                <button key={String(f)} role="radio" aria-checked={format === f} className={`fp-btn ${format === f ? 'on' : ''}`} disabled={!c.all} onClick={() => setFormat(f)}>
                  <strong>{f ? QUIZ_FORMAT_LABEL[f] : '섞어서'}</strong>
                  <span className="muted">{c.all}문제</span>
                  {c.all > 0 && <span className="muted">{left(c)}</span>}
                </button>
              );
            })}
          </div>
          {format !== undefined && (
            <>
              <p className="muted">② {format ? QUIZ_FORMAT_LABEL[format] : '섞어서'} — 어떤 문제집을 풀까요?</p>
              <div className="fp-sets" aria-label="문제집">
                {setsFor(format).map((x) => (
                  <button key={String(x.id)} onClick={() => onPick(format, x.id)}>
                    {x.label} <b>{x.all}</b> <span className="muted">· {left(x)}</span>
                  </button>
                ))}
                {onMake && <button className="fp-make" onClick={onMake}>➕ 만들기</button>}
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}
