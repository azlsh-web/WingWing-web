/**
 * 장마다 [다시 만들기] — 옛 범위·피드백 편집기(11-22)를 해체하고 남긴 것 (DECISIONS 2026-12-08).
 * 고를 것은 둘뿐: 무엇을(개념·설명·문제) + 피드백. 피드백은 과목에 하나로 남아 다음 만들기에도 쓴다(wb.learning.feedback).
 */
import { useState } from 'react';
import { Button } from '../../../ui';
import { submitOnShortcut } from '../submitShortcut';
import { MAKE_PARTS, type MakePart } from './generation';
import './Remake.css';

const PART_NAME: Record<MakePart, string> = { 개념: '개념', 설명: '설명', 문제: '문제' };

export function RemakeForm({ chapter, feedback, disabled, onSubmit }: { chapter: string; feedback: string; disabled: boolean; onSubmit: (parts: MakePart[], feedback: string) => void }) {
  const [parts, setParts] = useState<MakePart[]>([...MAKE_PARTS]);
  const [text, setText] = useState(feedback);
  const can = !disabled && parts.length > 0;
  const toggle = (p: MakePart) => setParts(parts.includes(p) ? parts.filter((x) => x !== p) : MAKE_PARTS.filter((x) => parts.includes(x) || x === p));
  return (
    <div className="rm-form">
      <div className="rm-parts" role="group" aria-label={`${chapter}에서 다시 만들 것`}>
        {MAKE_PARTS.map((p) => <button key={p} type="button" className="rm-part" aria-pressed={parts.includes(p)} onClick={() => toggle(p)}>{PART_NAME[p]}</button>)}
      </div>
      <textarea className="rm-text" rows={3} value={text} aria-label="고칠 점 (다음 만들기에도 계속 적용)" disabled={disabled}
        placeholder="고칠 점 · 예: 명령어마다 옵션의 뜻과 출력 줄의 의미를 풀어 줘"
        onChange={(e) => setText(e.target.value)} onKeyDown={(e) => submitOnShortcut(e, () => { if (can) onSubmit(parts, text); })} />
      <div className="rm-act"><Button variant="primary" disabled={!can} onClick={() => onSubmit(parts, text)}>{chapter} 다시 만들기</Button></div>
    </div>
  );
}
