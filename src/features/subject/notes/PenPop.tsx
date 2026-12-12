/**
 * 달아 둔 펜 표시를 누르면 그 줄 바로 위(자리가 없으면 아래)에 뜨는 작은 펜툴 — 색 · 밑줄 · 형광펜을 바로 바꾸고 지운다.
 * 바꾼 뒤에도 열려 있어 이어서 또 바꿀 수 있다. 바깥을 누르거나 스크롤 · Esc면 닫힌다.
 */
import { useEffect, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Eraser, Highlighter, Underline } from 'lucide-react';
import type { MarkColor, MarkStyle } from '../../../types/schema';
import { PEN_COLORS, PEN_COLOR_LABEL } from './pen';

export type PenPopAt = {
  key: string; quote: string; occurrence: number; style: MarkStyle; color: MarkColor;
  /** 누른 x, 누른 줄의 위 · 아래 (화면 px) */
  x: number; top: number; bottom: number;
};
const STYLES = [
  { id: 'highlight', label: '형광펜', icon: Highlighter },
  { id: 'underline', label: '밑줄', icon: Underline },
] as const;
const GAP = 8;

export function PenPop({ at, canPaint, onChange, onErase, onClose }: {
  at: PenPopAt;
  /** 칠하기가 막힌 과목이면 지우개만 */
  canPaint: boolean;
  onChange: (style: MarkStyle, color: MarkColor) => void; onErase: () => void; onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const { x, top, bottom } = at;

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const { width, height } = el.getBoundingClientRect();
    el.style.left = `${Math.max(GAP, Math.min(x - width / 2, document.documentElement.clientWidth - width - GAP))}px`;
    el.style.top = `${top - height - GAP >= GAP ? top - height - GAP : bottom + GAP}px`;
  }, [x, top, bottom, canPaint]);

  useEffect(() => {
    const outside = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) onClose(); };
    // 펜툴의 Esc(도구 내려놓기)보다 먼저 받는다
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); onClose(); } };
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('scroll', onClose, { capture: true, passive: true });
    window.addEventListener('resize', onClose);
    return () => {
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('scroll', onClose, true);
      window.removeEventListener('resize', onClose);
    };
  }, [onClose]);

  return createPortal(
    <div ref={ref} className="pen-pop" role="toolbar" aria-label="펜 표시 바꾸기" data-pen-color={at.color}>
      {/* 끌어 고를 때 뜨는 펜툴과 같은 줄: [지우개] | [네 색] | [형광펜] [밑줄] */}
      <button type="button" aria-label="지우개" onClick={onErase}><Eraser size={18} aria-hidden /></button>
      {canPaint && <>
        <span className="pen-sep" aria-hidden />
        {PEN_COLORS.map((c) => <button key={c} type="button" data-pen-color={c} aria-pressed={at.color === c}
          aria-label={`${PEN_COLOR_LABEL[c]} 펜`} onClick={() => onChange(at.style, c)}><span className="pen-swatch" aria-hidden /></button>)}
        <span className="pen-sep" aria-hidden />
        {STYLES.map(({ id, label, icon: Icon }) => <button key={id} type="button" data-pen-style={id} aria-label={label}
          aria-pressed={at.style === id} onClick={() => onChange(id, at.color)}><Icon size={18} aria-hidden /></button>)}
      </>}
    </div>, document.body);
}
