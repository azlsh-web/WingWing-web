/**
 * 📒 오답노트 판 (설계 지도 F9, 사용자 2026-11-27): 범위 → 시작. 문제 고르기와 같은 자리(왼쪽 줄 옆, 폰은 내용 칸 전체)에 뜬다.
 * 범위는 처음엔 보던 장, 다음부턴 지난 값(pickMemory.ts loadNotesScope). 범위는 TreeCheck로만 고른다.
 * [시작]을 누르면 개념 칸 자리에 그 범위의 문제 목록(Workbook)이 나온다.
 */
import type { Id, TreeNode } from '../../../types/schema';
import { Button, TreeCheck } from '../../../ui';
import { useSolveFocus } from './useSolveFocus';
import './NotesPick.css';

export function NotesPick({ tree, value, onChange, count, onStart }: {
  tree: TreeNode[];
  value: Id[];
  onChange: (ids: Id[]) => void;
  /** 고른 범위의 문제 수 */
  count: number;
  onStart: () => void;
}) {
  const panel = useSolveFocus();
  return (
    <section className="qp np" aria-label="오답노트 범위 고르기" ref={panel}>
      <p className="np-label">범위</p>
      <div className="np-scope">
        <TreeCheck tree={tree} value={value} onChange={onChange} label="오답노트 범위" />
      </div>
      <Button variant="primary" className="np-start" disabled={!value.length} onClick={onStart}>{value.length ? `시작 · 문제 ${count}개` : '범위를 골라 주세요'}</Button>
    </section>
  );
}
