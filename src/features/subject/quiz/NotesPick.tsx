/** 오답노트 풀기에서 고른 범위는 목록의 결과·유형 필터와 함께 적용한다. */
import { useState } from 'react';
import type { Id, TreeNode } from '../../../types/schema';
import { Button, OnOff, TreeCheck } from '../../../ui';
import { CloseIcon } from './SolveIcons';
import { useSolveFocus } from './useSolveFocus';
import './NotesPick.css';

export function NotesPick({ tree, value, onChange, count, openBook, onOpenBook, onStart, onClose, onBooks }: {
  tree: TreeNode[];
  value: Id[];
  onChange: (ids: Id[]) => void;
  count: number;
  openBook: boolean;
  onOpenBook: (openBook: boolean) => void;
  onStart: (shuffle: boolean) => void;
  onClose: () => void;
  onBooks?: () => void;
}) {
  const panel = useSolveFocus();
  const [shuffle, setShuffle] = useState(false);
  return (
    <section className="qp np" aria-label="오답노트 범위 고르기" ref={panel}>
      <header className="qp-head np-head">
        <h2 className="np-label">풀이 범위</h2>
        <Button size="small" variant="ghost" onClick={onClose} aria-label="범위 닫기"><CloseIcon /></Button>
      </header>
      <div className="np-scope">
        <TreeCheck tree={tree} value={value} onChange={onChange} label="오답노트 범위" />
      </div>
      <OnOff label="풀이 방식" names={['클로즈북', '오픈북']} on={openBook} onChange={onOpenBook} />
      <OnOff label="문제 순서" names={['개념 순', '무작위']} on={shuffle} onChange={setShuffle} />
      <Button variant="primary" className="np-start" disabled={!value.length || !count} onClick={() => onStart(shuffle)}>
        {value.length ? `시작 · 문제 ${count}개` : '범위를 골라 주세요'}
      </Button>
      {onBooks && <Button variant="ghost" disabled={!value.length} onClick={onBooks}>문제집 선택</Button>}
    </section>
  );
}
