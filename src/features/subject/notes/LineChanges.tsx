/**
 * 🕘 버전 기록의 "달라진 줄" — 바로 앞 버전과 견줘 더한 줄은 초록 +, 뺀 줄은 빨강 -, 바뀐 곳에서 먼 같은 줄은 접어 개수만 (12-13).
 * 계산은 core(diffLines · foldSame), 모양은 Edit.css
 */
import { useMemo } from 'react';
import { diffLines, foldSame } from '../../../core';

const SIGN = { add: '+', del: '-', same: ' ' } as const;
const SAY = { add: '더한 줄', del: '뺀 줄', same: '같은 줄' } as const;

export function LineChanges({ before, after }: { before: string; after: string }) {
  const diff = useMemo(() => diffLines(before, after), [before, after]);
  const rows = useMemo(() => foldSame(diff), [diff]);
  if (!rows.length) return <p className="ed-diff-sum">바로 앞 버전과 글이 같아요.</p>;
  const added = diff.filter((l) => l.kind === 'add').length;
  const removed = diff.filter((l) => l.kind === 'del').length;
  return (
    <div className="ed-diff">
      <p className="ed-diff-sum">바로 앞 버전보다 <span className="ed-diff-add">{`더한 줄 ${added}개`}</span> · <span className="ed-diff-del">{`뺀 줄 ${removed}개`}</span></p>
      <ol className="ed-diff-lines" aria-label="달라진 줄">
        {rows.map((r, i) => r.kind === 'skip'
          ? <li key={i} className="ed-diff-skip">{`같은 줄 ${r.count}개`}</li>
          : <li key={i} className={`ed-diff-${r.kind}`}><span className="ed-diff-sign" aria-hidden>{SIGN[r.kind]}</span><span className="sr-only">{`${SAY[r.kind]}: `}</span>{r.text}</li>)}
      </ol>
    </div>
  );
}
