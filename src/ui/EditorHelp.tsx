/**
 * 노션식 입력칸 쓰는 법 — 작은 ? 버튼을 누르면 뜨는 판. 버튼 줄(취소 · 저장)을 늘 차지하는 안내 줄 대신 (사용자 2026-12-01).
 * 바깥을 누르거나 Esc로 닫힌다(모든 팝업 규칙).
 */
import { useContext, useEffect, useId, useRef, useState } from 'react';
import { CircleHelp } from 'lucide-react';
import { MathContext } from './mathContext';

export function EditorHelp() {
  const math = useContext(MathContext);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    // 화면 끝에서 열면 판이 잘린다 — 다 보이게 한 번만 옮긴다
    pop.current?.scrollIntoView?.({ block: 'nearest' });
    const outside = (e: PointerEvent) => { if (e.target instanceof Node && !box.current?.contains(e.target)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); } };
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('keydown', esc, true);
    return () => { document.removeEventListener('pointerdown', outside, true); document.removeEventListener('keydown', esc, true); };
  }, [open]);
  return (
    <span ref={box} className="ui-edhelp">
      <button type="button" className="ui-edhelp-btn" aria-label="쓰는 법" title="쓰는 법" aria-expanded={open} aria-controls={id}
        onMouseDown={(e) => e.preventDefault()} onClick={() => setOpen(!open)}>
        <CircleHelp size={16} aria-hidden />
      </button>
      {open && (
        <div ref={pop} id={id} className="ui-edhelp-pop" role="note" aria-label="쓰는 법">
          {/* 짧게 네 줄만 (사용자 2026-12-01: 설명이 번잡하다). 단축키는 막대 버튼에 올리면 보인다 */}
          <ul>
            <li><kbd>/</kbd> 목록 · 표{math ? ' · 수식' : ''}</li>
            <li>글을 끌어 고르면 색 · 굵게 · 기울임 · 취소선</li>
            <li>표 마지막 칸에서 <kbd>Tab</kbd> → 줄 추가</li>
            <li><kbd>Ctrl</kbd>+<kbd>Enter</kbd> 저장 · <kbd>Esc</kbd> 취소</li>
          </ul>
        </div>
      )}
    </span>
  );
}
