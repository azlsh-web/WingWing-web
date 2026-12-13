import { useState } from 'react';
import { LockKeyhole, X } from 'lucide-react';
import { Button, Modal } from '../../../../ui';
import type { ChapterLoot } from './loot';
import './LootCollection.css';

export function LootCollection({ chapters, current, cleared, urls, onClose, onReset }: {
  chapters: readonly ChapterLoot[];
  current: number;
  cleared: ReadonlySet<string>;
  urls: ReadonlyMap<string, string>;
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
        <span>{earned}/{chapter.items.length} 획득</span>
      </div>
      <ul className="mm-loot-grid">
        {chapter.items.map((entry) => {
          const unlocked = cleared.has(entry.key);
          const image = unlocked && entry.figureKey ? urls.get(entry.figureKey) : undefined;
          return <li key={entry.key}>
            <button type="button" aria-pressed={selected === entry.key} onClick={() => setSelected(entry.key)}>
              <span className="mm-loot-icon" aria-hidden>{image ? <img src={image} alt="" loading="lazy" /> : unlocked ? entry.loot.emoji : <LockKeyhole size={19} />}</span>
              <strong>{unlocked ? entry.loot.name : entry.title}</strong>
              <span className="mm-loot-rarity">{unlocked ? entry.loot.rarity : '미획득'}</span>
            </button>
          </li>;
        })}
      </ul>
      {item && <section className="mm-loot-detail" aria-live="polite">
        <h3>{cleared.has(item.key) ? item.loot.name : item.title}</h3>
        <p>{cleared.has(item.key) ? item.loot.summary : `획득 조건은 ${item.opponent} 격파예요.`}</p>
      </section>}
    </div>
  </Modal>;
}
