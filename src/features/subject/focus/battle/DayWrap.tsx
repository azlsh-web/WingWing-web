/**
 * 오늘 마무리 창 — 오늘 한 일과 그 개념들의 지금 기억 상태, 내일 돌아올 것을 보여 주고 되돌아보는 한 줄을 받는다
 * (숫자를 모으는 규칙은 dayWrap.ts, 한 줄을 남기는 곳은 dayNotes.ts). 저장은 부르는 쪽 몫이다.
 * 남긴 한 줄은 다음에 공부를 시작할 때 LastNoteStrip으로 먼저 보여 준다.
 */
import { useEffect, useId, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { Button, Modal } from '../../../../ui';
import type { DailyLog } from './dailyLog';
import { DAY_NOTE_MAX, tidyDayNote } from './dayNotes';
import { dayWrap, reflectionPrompt, wrapHeadline, type WrapConcept } from './dayWrap';
import { dueLabel, memoryState, type ConceptMemory } from './memory';
import { MemoryPips } from './MemoryPips';
import type { ReviewEntry } from './review';
import './DayWrap.css';

/** 목록마다 이만큼만 보여 주고 나머지는 수로 적는다 */
const LIST_LIMIT = 8;

/** 개념 목록 한 묶음. 비어 있으면 그리지 않는다 */
function ConceptList({ title, concepts, memories, now }: {
  title: string;
  concepts: readonly WrapConcept[];
  memories: ReadonlyMap<string, ConceptMemory | undefined>;
  now: number;
}) {
  const headingId = useId();
  if (concepts.length === 0) return null;
  const rest = concepts.length - LIST_LIMIT;
  return (
    <section className="mm-wrap-section" aria-labelledby={headingId}>
      <h3 id={headingId} className="mm-wrap-heading">{title}</h3>
      <ul className="mm-wrap-list">
        {concepts.slice(0, LIST_LIMIT).map((concept) => (
          <li key={concept.nodeId} className="mm-wrap-row">
            <MemoryPips box={concept.box} tone={memoryState(memories.get(concept.nodeId))} />
            <span className="mm-wrap-title"><span className="mm-wrap-chapter">{`${concept.chapterNumber}장`}</span>{concept.title}</span>
            {concept.misconception && <span className="mm-wrap-tag">착각</span>}
            {concept.dueAt !== undefined && (
              <span className="mm-wrap-when">{concept.dueAt <= now ? '복습할 때' : `다음 복습 ${dueLabel(concept.dueAt, now)}`}</span>
            )}
          </li>
        ))}
      </ul>
      {rest > 0 && <p className="mm-wrap-more">{`외 ${rest}개`}</p>}
    </section>
  );
}

/** 창: 오늘 마무리 */
export function DayWrap({ entries, log, now, note, onSaveNote, onClose }: {
  entries: readonly ReviewEntry[];
  log: DailyLog;
  now: number;
  /** 오늘 이미 남긴 한 줄 (있으면 칸에 채워 둔다) */
  note?: string;
  /** 한 줄 저장 (저장은 부르는 쪽 몫). 빈 글이면 지운다 */
  onSaveNote: (text: string) => void;
  onClose: () => void;
}) {
  const [text, setText] = useState(note ?? '');
  const inputId = useId();
  const hintId = useId();
  const shakyId = useId();
  const topRef = useRef<HTMLElement>(null);

  // 열자마자 입력칸으로 가면 폰에서 자판이 올라와 요약을 가린다. 맨 위 요약부터 읽게 한다
  useEffect(() => { topRef.current?.focus(); }, []);

  const summary = dayWrap(entries, log, now);
  const memories = new Map(entries.map((entry) => [entry.nodeId, entry.memory]));
  const { shaky, dueTomorrow, dueNow, streak } = summary;
  const tomorrowLine = [
    dueTomorrow > 0 ? `내일 복습할 때가 오는 개념 ${dueTomorrow}개` : '',
    dueNow > 0 ? `지금 복습할 수 있는 개념 ${dueNow}개` : '',
  ].filter(Boolean).join(' · ');

  const line = tidyDayNote(text);
  // 저장된 한 줄과 같으면 저장할 게 없다
  const unchanged = line === tidyDayNote(note ?? '');
  const saveAndClose = () => {
    if (!unchanged) onSaveNote(line);
    onClose();
  };

  return <Modal open title="오늘 마무리" onClose={onClose} aside={
    <button type="button" className="mm-wrap-close" aria-label="오늘 마무리 닫기" title="닫기" onClick={onClose}><X size={18} aria-hidden /></button>
  }>
    <div className="mm-wrap">
      <section ref={topRef} tabIndex={-1} className="mm-wrap-summary" aria-label="오늘 한 일">
        <p className="mm-wrap-headline">{wrapHeadline(summary)}</p>
        {streak >= 2 && <p className="mm-wrap-streak">{`${streak}일째 이어 가는 중`}</p>}
      </section>

      <ConceptList title="오늘 만난 개념" concepts={summary.met} memories={memories} now={now} />
      <ConceptList title="오늘 복습한 개념" concepts={summary.reviewed} memories={memories} now={now} />

      {shaky.length > 0 && <section className="mm-wrap-section mm-wrap-shaky" aria-labelledby={shakyId}>
        <h3 id={shakyId} className="mm-wrap-heading">내일 먼저 볼 것</h3>
        <ul className="mm-wrap-shaky-list">
          {shaky.map((concept) => (
            <li key={concept.nodeId}><span className="mm-wrap-chapter">{`${concept.chapterNumber}장`}</span>{concept.title}</li>
          ))}
        </ul>
        <p className="mm-wrap-note">1단계이거나 착각으로 표시된 개념이에요. 내일 복습에서 먼저 나와요.</p>
      </section>}

      {tomorrowLine && <p className="mm-wrap-tomorrow">{tomorrowLine}</p>}

      <section className="mm-wrap-reflect" aria-label="되돌아보기">
        <label className="mm-wrap-prompt" htmlFor={inputId}>{reflectionPrompt(summary)}</label>
        <textarea id={inputId} className="mm-wrap-input" rows={2} maxLength={DAY_NOTE_MAX} value={text}
          aria-describedby={hintId} onChange={(event) => setText(event.target.value)} />
        <div className="mm-wrap-under">
          <p id={hintId} className="mm-wrap-hint">다음에 공부를 시작할 때 이 줄을 먼저 보여 드려요.</p>
          <p className="mm-wrap-counter">
            <span aria-hidden>{`${text.length}/${DAY_NOTE_MAX}`}</span>
            <span className="sr-only">{`${DAY_NOTE_MAX}자 중 ${text.length}자`}</span>
          </p>
        </div>
        <div className="mm-wrap-actions">
          {!unchanged && <Button onClick={onClose}>그냥 닫기</Button>}
          <Button variant="primary" onClick={saveAndClose}>{unchanged ? '닫기' : '저장하고 닫기'}</Button>
        </div>
      </section>
    </div>
  </Modal>;
}

/** 오늘 할 일 위에 두는 띠: 지난번에 남긴 한 줄 (내용만 그린다, 창 아님). last가 없으면 null을 돌려준다 */
export function LastNoteStrip({ last }: { last?: { key: string; text: string; daysAgo: number } }) {
  if (!last) return null;
  return (
    <aside className="mm-wrap-last" aria-label="지난번에 남긴 한 줄">
      <span className="mm-wrap-last-label">{last.daysAgo === 1 ? '어제 남긴 한 줄' : `${last.daysAgo}일 전에 남긴 한 줄`}</span>
      <p className="mm-wrap-last-text">{last.text}</p>
      <p className="mm-wrap-last-hint">이 내용을 지금 설명할 수 있는지 떠올려 보세요.</p>
    </aside>
  );
}
