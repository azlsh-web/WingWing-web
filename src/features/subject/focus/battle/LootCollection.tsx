import { useState } from 'react';
import { LockKeyhole, X } from 'lucide-react';
import { Button, Modal } from '../../../../ui';
import type { ChapterLoot } from './loot';
import { dueLabel, type MemoryMark } from './memory';
import { MemoryPips } from './MemoryPips';
import './LootCollection.css';

export function LootCollection({ chapters, current, cleared, urls, marks, now, onClose, onReset }: {
  chapters: readonly ChapterLoot[];
  current: number;
  cleared: ReadonlySet<string>;
  urls: ReadonlyMap<string, string>;
  /** 개념별 기억 표시 (개념 id 기준). 복습할 때가 된 개념의 전리품은 빛이 바랜다 — 복습하면 돌아온다 */
  marks?: ReadonlyMap<string, MemoryMark>;
  now?: number;
  onClose: () => void;
  onReset: () => boolean;
}) {
  const [number, setNumber] = useState(current);
  const [selected, setSelected] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetFailed, setResetFailed] = useState(false);
  const chapter = chapters.find((entry) => entry.number === number) ?? chapters[0];
  if (!chapter) return null;
  const item = chapter.items.find((entry) => entry.key === selected);
  const earned = chapter.items.filter((entry) => cleared.has(entry.key)).length;
  const markOf = (key: string) => (key.startsWith('node:') && cleared.has(key) ? marks?.get(key.slice(5)) : undefined);
  /** 기억 기록이 있는 개념만 빛이 바랜다. 기록 없이 예전에 얻어 둔 전리품은 그대로 둔다 */
  const isFaded = (key: string) => { const mark = markOf(key); return Boolean(mark && mark.box > 0 && mark.due); };
  const faded = chapter.items.filter((entry) => isFaded(entry.key)).length;
  const itemMark = item ? markOf(item.key) : undefined;
  if (confirmReset) return <Modal open title="탐험 기록 초기화" onClose={onClose} actions={<>
    <Button onClick={() => { setConfirmReset(false); setResetFailed(false); }}>취소</Button>
    <Button variant="danger" onClick={() => { if (!onReset()) setResetFailed(true); }}>초기화하고 다시 시작</Button>
  </>}>
    <p>이 브라우저의 탐험 진행, 전리품, 기억 단계, 마지막 위치와 탐험 출제 이력을 지울까요?</p>
    {resetFailed && <p role="alert">탐험 기록을 지울 수 없어요. 브라우저 저장소를 확인해 주세요.</p>}
  </Modal>;
  return <Modal open title="전리품 도감" onClose={onClose} actions={
    <Button variant="ghost" size="small" onClick={() => setConfirmReset(true)}>탐험 기록 초기화</Button>
  } aside={
    <button type="button" className="mm-loot-close" aria-label="도감 닫기" onClick={onClose}><X size={18} aria-hidden /></button>
  }>
    <div className="mm-loot">
      <div className="mm-loot-tools">
        <select aria-label="도감 장 선택" value={chapter.number} onChange={(event) => { setNumber(Number(event.target.value)); setSelected(null); }}>
          {chapters.map((entry) => <option key={entry.number} value={entry.number}>{entry.number}장 · {entry.title}</option>)}
        </select>
        <span>{earned}/{chapter.items.length} 획득{faded > 0 && ` · 빛바랜 것 ${faded}`}</span>
      </div>
      <ul className="mm-loot-grid">
        {chapter.items.map((entry) => {
          const unlocked = cleared.has(entry.key);
          const image = unlocked && entry.figureKey ? urls.get(entry.figureKey) : undefined;
          const mark = markOf(entry.key);
          return <li key={entry.key}>
            <button type="button" className={isFaded(entry.key) ? 'is-faded' : undefined} aria-pressed={selected === entry.key} onClick={() => setSelected(entry.key)}>
              <span className="mm-loot-icon" aria-hidden>{image ? <img src={image} alt="" loading="lazy" /> : unlocked ? entry.loot.emoji : <LockKeyhole size={19} />}</span>
              <strong>{unlocked ? entry.loot.name : entry.title}</strong>
              <span className="mm-loot-rarity">{!unlocked ? '미획득' : isFaded(entry.key) ? '빛바램 · 복습할 때' : entry.loot.rarity}</span>
              {mark && mark.box > 0 && <MemoryPips box={mark.box} tone={mark.state} />}
            </button>
          </li>;
        })}
      </ul>
      {item && <section className="mm-loot-detail" aria-live="polite">
        <h3>{cleared.has(item.key) ? item.loot.name : item.title}</h3>
        <p>{cleared.has(item.key) ? item.loot.summary : `획득 조건은 ${item.opponent} 격파예요.`}</p>
        {itemMark && itemMark.box > 0 && <p className="mm-loot-memory">
          {itemMark.due
            ? `‘${item.title}’ 기억이 흐려질 때가 됐어요. 복습에서 다시 맞히면 빛이 돌아와요.`
            : itemMark.dueAt !== undefined && now !== undefined ? `‘${item.title}’ 기억 단계 ${itemMark.box}/5 · 다음 복습 ${dueLabel(itemMark.dueAt, now)}` : null}
        </p>}
      </section>}
    </div>
  </Modal>;
}
