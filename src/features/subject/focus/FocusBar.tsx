/** 집중모드 위쪽 얇은 줄: ☰ 목차 · 현재 장 › 현재 단원 ▾. 스크롤 상자 밖에 있어 늘 보인다 */
import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronRight, List } from 'lucide-react';
import type { Id } from '../../../types/schema';
import { NodeLabel } from '../../../ui';

export type Place = { id: Id; label: string };

export function FocusBar({ chapters, units, chapter, unit, tocOpen, onToc, onGo }: {
  chapters: Place[];
  /** 지금 장의 단원들 */
  units: Place[];
  chapter?: Place;
  unit?: Place;
  tocOpen: boolean;
  onToc: () => void;
  onGo: (id: Id) => void;
}) {
  const [open, setOpen] = useState<'chapter' | 'unit' | null>(null);
  const root = useRef<HTMLElement>(null);
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    if (!open) return;
    const on = list.current?.querySelector<HTMLElement>('[aria-current]') ?? list.current?.querySelector('button');
    on?.focus({ preventScroll: true });
    on?.scrollIntoView({ block: 'nearest' });
    const outside = (e: PointerEvent) => { if (e.target instanceof Node && !root.current?.contains(e.target)) setOpen(null); };
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      // 문제 드로어까지 함께 닫히지 않게 먼저 받는다
      e.stopPropagation();
      setOpen(null);
      root.current?.querySelector<HTMLElement>(`[data-menu="${open}"]`)?.focus();
    };
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('keydown', esc, true);
    return () => { document.removeEventListener('pointerdown', outside, true); document.removeEventListener('keydown', esc, true); };
  }, [open]);
  const rows = open === 'chapter' ? chapters : units;
  const current = open === 'chapter' ? chapter?.id : unit?.id;
  const crumb = (kind: 'chapter' | 'unit', label: string, disabled = false) => (
    <button type="button" className="fm-crumb" data-menu={kind} aria-expanded={open === kind} aria-haspopup="true" disabled={disabled} onClick={() => setOpen(open === kind ? null : kind)}>
      <span><NodeLabel label={label} /></span><ChevronDown size={14} aria-hidden />
    </button>
  );
  return (
    <nav className="fm-bar" aria-label="현재 위치" ref={root}>
      <button type="button" className="fm-tool fm-toc-btn" aria-expanded={tocOpen} onClick={() => { setOpen(null); onToc(); }}><List size={16} aria-hidden /> 목차</button>
      {crumb('chapter', chapter?.label ?? '장')}
      <ChevronRight className="fm-crumb-sep" size={14} aria-hidden />
      {crumb('unit', unit?.label ?? '단원', !units.length)}
      {open && <ul className="fm-crumb-menu" ref={list} aria-label={open === 'chapter' ? '장 고르기' : '단원 고르기'}>
        {rows.map((r) => <li key={r.id}><button type="button" aria-current={r.id === current ? 'location' : undefined} onClick={() => { setOpen(null); onGo(r.id); }}><NodeLabel label={r.label} /></button></li>)}
      </ul>}
    </nav>
  );
}
