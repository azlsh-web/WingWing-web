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
  const id = useId();
  useEffect(() => {
    if (!open) return;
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
        <div id={id} className="ui-edhelp-pop" role="note" aria-label="쓰는 법">
          <dl>
            <dt><kbd>/</kbd></dt><dd>점 목록 · 번호 목록 · 표 · {math ? '수식 · ' : ''}구분선 넣기</dd>
            <dt><kbd>-</kbd> <kbd>1.</kbd> + 빈칸</dt><dd>점 · 번호 목록. Enter로 다음 줄, 빈 줄에서 Enter면 목록 끝</dd>
            <dt>글 끌어 고르기</dt><dd>글자 색 · 굵게 · 기울임 · 취소선 · 형식 초기화</dd>
            <dt><kbd>**굵게**</kbd> <kbd>==형광==</kbd>{math && <> <kbd>$수식$</kbd></>}</dt><dd>닫는 기호를 치면 바로 그 모양</dd>
            <dt>표</dt><dd>Tab 다음 칸(마지막 칸이면 줄 추가) · 오른쪽 + 칸 · 아래 + 줄</dd>
            <dt><kbd>Ctrl</kbd>+<kbd>B</kbd> · <kbd>I</kbd> · <kbd>Shift</kbd>+<kbd>X</kbd></dt><dd>굵게 · 기울임 · 취소선</dd>
            <dt><kbd>Ctrl</kbd>+<kbd>Enter</kbd> · <kbd>Esc</kbd></dt><dd>저장 · 취소</dd>
          </dl>
        </div>
      )}
    </span>
  );
}
