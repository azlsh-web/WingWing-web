/**
 * 빈칸 판 (설계 지도 F8 둘째 장면, 사용자 2026-11-27): 범위 → 판 색 [빨강] [초록] [파랑] [주황] → 시작.
 * 문제 고르기와 같은 자리(왼쪽 줄 옆, 폰은 내용 칸 전체)에 뜬다. 범위는 처음엔 보던 장, 다음부턴 지난 값 — 색과 함께 이 기기에 기억(celloFilm.ts).
 * 범위는 TreeCheck로만 고른다. [시작]을 누르면 개념 칸 위에 그 색 셀로판지 판이 뜬다(Cello.tsx).
 */
import type { CSSProperties } from 'react';
import type { Id, TreeNode } from '../../../types/schema';
import { Button, TreeCheck } from '../../../ui';
import { useSolveFocus } from '../quiz/useSolveFocus';
import { CELLO_COLORS, CELLO_LABEL, type CelloColor } from './celloFilm';
import './CelloPick.css';

export function CelloPick({ tree, scopeIds, color, onScope, onColor, onStart }: {
  tree: TreeNode[];
  scopeIds: Id[];
  color: CelloColor;
  onScope: (ids: Id[]) => void;
  onColor: (c: CelloColor) => void;
  onStart: () => void;
}) {
  const panel = useSolveFocus();
  return (
    <section className="qp cp" aria-label="빈칸 고르기" ref={panel}>
      <p className="cp-label">범위</p>
      <div className="cp-scope">
        <TreeCheck tree={tree} value={scopeIds} onChange={onScope} label="빈칸 범위" />
      </div>
      <p className="cp-label" id="cp-color">판 색</p>
      <div className="cp-colors" role="group" aria-labelledby="cp-color">
        {CELLO_COLORS.map((c) => (
          <button key={c} type="button" className={`cp-color ${c === color ? 'on' : ''}`} aria-pressed={c === color} onClick={() => onColor(c)}
            style={{ '--sw-ink': `var(--cello-${c})`, '--sw-film': `var(--cello-${c}-film)` } as CSSProperties}>
            {/* 판 조각 위에 그 색 글자 — 고르면 이런 색으로 칠해진다 */}
            <span className="cp-swatch" aria-hidden><b>가</b></span>
            {CELLO_LABEL[c]}
          </button>
        ))}
      </div>
      <Button variant="primary" className="cp-start" disabled={!scopeIds.length} onClick={onStart}>{scopeIds.length ? '시작' : '범위를 골라 주세요'}</Button>
    </section>
  );
}
