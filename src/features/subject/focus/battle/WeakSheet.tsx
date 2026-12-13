/**
 * 약점 요약지 창 — 시험 직전에 훑어볼 한 장. 지금 가장 틀리기 쉬운 개념마다 게시판 핵심 줄과 전에 틀린 문제를 보여 준다.
 * 읽기만 하는 자료다. 기록은 바꾸지 않는다 (무엇을 어떤 순서로 싣는지는 weakSheet.ts).
 * 인쇄하면 이 창만 종이에 맞게 나오고, 접어 둔 정답과 해설은 펼쳐진 채로 찍힌다 (WeakSheet.css의 @media print).
 */
import { useId, useMemo, useState } from 'react';
import { BookOpen, Printer, X } from 'lucide-react';
import { Button, Markdown, Modal } from '../../../../ui';
import { memoryState } from './memory';
import { MemoryPips } from './MemoryPips';
import { percent } from './readiness';
import type { ReviewEntry } from './review';
import { byChapter, weakSheet, WEAK_SHEET_SIZE, type WeakCard } from './weakSheet';
import './WeakSheet.css';

/** 고를 수 있는 개수 */
const SIZES: readonly number[] = [5, WEAK_SHEET_SIZE, 20];

export function WeakSheet({ entries, now, currentChapter, onOpenBoard, onClose }: {
  entries: readonly ReviewEntry[];
  now: number;
  currentChapter: number;
  /** 지금 장의 개념에만 게시판 버튼을 둔다 */
  onOpenBoard?: (nodeId: string) => void;
  onClose: () => void;
}) {
  const [size, setSize] = useState(WEAK_SHEET_SIZE);
  const groupId = useId();
  const cards = useMemo(() => weakSheet(entries, now, size), [entries, now, size]);
  const chapters = useMemo(() => byChapter(cards), [cards]);
  // 단계 점의 색은 기록에서 읽는다 (카드에는 단계 숫자만 있다)
  const memories = useMemo(() => new Map(entries.map((entry) => [entry.nodeId, entry.memory])), [entries]);
  const print = () => { if (typeof window !== 'undefined') window.print(); };

  const card = (item: WeakCard) => (
    <li key={item.nodeId} className={`mm-weak-card${item.misconception ? ' is-slip' : ''}`}>
      <div className="mm-weak-card-head">
        <h4 className="mm-weak-title">{item.title}</h4>
        {onOpenBoard && item.chapterNumber === currentChapter && <button type="button" className="mm-weak-read"
          aria-label={`${item.title} 게시판 열기`} title="게시판 열기" onClick={() => onOpenBoard(item.nodeId)}><BookOpen size={16} aria-hidden /></button>}
      </div>
      <div className="mm-weak-meta">
        <MemoryPips box={item.box} tone={memoryState(memories.get(item.nodeId))} />
        <span className="mm-weak-chance">{`맞힐 확률 약 ${percent(item.chance)}%`}</span>
        <span className="mm-weak-reason">{item.reason}</span>
      </div>
      {item.points.length > 0 && <ul className="mm-weak-points">
        {item.points.map((point) => <li key={point.id}><span className="mm-weak-point"><Markdown inline markdown={point.text} /></span></li>)}
      </ul>}
      {item.notes.length > 0 && <div className="mm-weak-notes">
        <h5>전에 틀린 문제</h5>
        <ul>{item.notes.map((note) => <li key={note.id}>
          <p className="mm-weak-prompt"><Markdown inline markdown={note.prompt} /></p>
          <details>
            <summary>정답과 해설 보기</summary>
            <p><strong className={note.answer ? 'is-o' : 'is-x'}>{note.answer ? 'O' : 'X'}</strong> <Markdown inline markdown={note.explanation} /></p>
          </details>
          {/* 종이에서는 펼칠 수 없어서 인쇄할 때만 보이는 정답 줄을 따로 둔다 (화면에서는 숨긴다) */}
          <p className="mm-weak-print-answer"><strong>{note.answer ? 'O' : 'X'}</strong> <Markdown inline markdown={note.explanation} /></p>
        </li>)}</ul>
      </div>}
    </li>
  );

  return <Modal open title="약점 요약지" onClose={onClose} aside={
    <button type="button" className="mm-weak-close" aria-label="약점 요약지 닫기" title="닫기" onClick={onClose}><X size={18} aria-hidden /></button>
  }>
    <div className="mm-weak">
      {cards.length === 0 ? <>
        <p className="mm-weak-empty">아직 겨뤄 본 개념이 없어요. 몹을 이기면 약한 개념이 여기에 모여요.</p>
        <div className="mm-weak-actions">
          <Button variant="primary" onClick={onClose}>닫기</Button>
        </div>
      </> : <>
        <p className="mm-weak-lead" aria-live="polite">{`지금 가장 틀리기 쉬운 개념 ${cards.length}개의 핵심만 모았어요.`}</p>
        <div className="mm-weak-tools">
          <div className="mm-weak-sizes" role="radiogroup" aria-labelledby={`${groupId}-label`}>
            <span id={`${groupId}-label`} className="mm-weak-sizes-label">개수</span>
            {SIZES.map((value) => <label key={value} className="mm-weak-size">
              <input type="radio" name={groupId} value={value} checked={size === value} onChange={() => setSize(value)} />
              <span>{value}</span>
            </label>)}
          </div>
          <Button className="mm-weak-print" onClick={print}><Printer size={15} aria-hidden />인쇄</Button>
        </div>
        {chapters.map((chapter) => {
          const headingId = `${groupId}-chapter-${chapter.chapterNumber}`;
          return <section key={chapter.chapterNumber} className="mm-weak-chapter" aria-labelledby={headingId}>
            <h3 id={headingId} className="mm-weak-chapter-title">{`${chapter.chapterNumber}장`}</h3>
            <ul className="mm-weak-cards">{chapter.cards.map(card)}</ul>
          </section>;
        })}
        <p className="mm-weak-foot">확률은 기억 기록으로 셈한 어림이에요.</p>
      </>}
    </div>
  </Modal>;
}
