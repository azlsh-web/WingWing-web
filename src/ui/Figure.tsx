/**
 * 그림 하나 — 모든 그림을 "같은 배율"로 줄여 그린다. 그래서 그림 안 글씨 크기가 교재처럼 서로 같다.
 *   교재 그림은 같은 확대율로 캡처한다(쪽 한 단 폭 ≈ 600px, 쪽 전체 폭 ≈ 1300px).
 *   화면 폭 = 원본 폭 / FIG_REF × 본문 폭 (컨테이너 쿼리 cqw) → 본문이 넓든 좁든 비율이 같다.
 * 누르면 그 그림만 크게 띄운다. 작은 원본은 화면에 맞춰 키우고(최대 2배), 폰에서도 원본보다 작게 줄이지 않는다(창 안에서 밀어 본다, zoomSize.ts).
 *   × · Esc · 그림 밖 누르기로 닫는다 (2026-12-13: 닫기 단추가 없었다).
 * 학습 그림은 FigureStrip — 개념 끝에 이어진 것을 한 줄 띠로 (figureStrip.ts). 학습 화면 개념 본문은 교재 그림·도식까지 모두 띠로.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { StripItem } from './figureStrip';
import { zoomScale } from './zoomSize';

/** 본문 폭 전체에 해당하는 원본 픽셀 — 크게 잡을수록 그림이 작게 놓인다 */
export const FIG_REF = 1800;

type Shown = { src: string; alt: string };

export function Figure({ src, alt }: { src: string; alt: string }) {
  const [natural, setNatural] = useState<number | null>(null);
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="ui-fig" onClick={(e) => { e.stopPropagation(); setOpen(true); }} title="눌러서 크게 보기"
        aria-label={alt ? `${alt} 크게 보기` : '그림 크게 보기'}
        style={natural ? { width: `min(100%, ${(natural / FIG_REF) * 100}cqw)` } : undefined}>
        <img src={src} alt={alt} loading="lazy" onLoad={(e) => setNatural(e.currentTarget.naturalWidth)} />
      </button>
      {open && createPortal(<Zoom items={[{ src, alt }]} index={0} onIndex={() => {}} onClose={() => setOpen(false)} />, document.body)}
    </>
  );
}

/** 띠 넘기기 단추의 꺾쇠 — 글자 ‹ ›는 글꼴마다 작고 가늘어서 잘 안 보였다 (2026-12-13) */
const Chevron = ({ dir }: { dir: -1 | 1 }) => (
  <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true" focusable="false">
    <path d={dir < 0 ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'} fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/**
 * 그림 띠 — 작은 그림을 가로 한 줄로 놓고 밑에 키워드. 넘쳐서 숨은 쪽이 있으면 가장자리에 큰 ‹ › 단추(폰도 보인다, 밀어도 넘어간다).
 * 누르면 크게 보고, 크게 본 채로 ←/→ · 단추 · 밀기로 같은 띠의 앞뒤 그림으로 넘어간다.
 */
export function FigureStrip({ items }: { items: StripItem[] }) {
  const row = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ left: false, right: false });
  const [open, setOpen] = useState<number | null>(null);
  const shown: Shown[] = items.flatMap((it) => (it.src ? [{ src: it.src, alt: it.alt }] : []));

  const measure = useCallback(() => {
    const el = row.current;
    if (!el) return;
    const left = el.scrollLeft > 4;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
    setEdge((e) => (e.left === left && e.right === right ? e : { left, right }));
  }, []);
  useEffect(() => {
    const el = row.current;
    measure();
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [measure]);
  const slide = (dir: -1 | 1) => { const el = row.current; if (el) el.scrollBy({ left: dir * el.clientWidth * 0.8, behavior: 'smooth' }); };

  let n = -1;
  return (
    <div className="ui-fig-strip">
      <div className="ui-fig-strip-row" ref={row} onScroll={measure}>
        {items.map((it, i) => {
          if (!it.src) return <span key={`${it.key}-${i}`} className="ui-missing-figure">[그림 없음: {it.alt || it.key}]</span>;
          const at = ++n;
          return (
            <figure key={`${it.key}-${i}`} className="ui-fig-thumb">
              <button type="button" onClick={(e) => { e.stopPropagation(); setOpen(at); }} title="눌러서 크게 보기"
                aria-label={it.alt ? `${it.alt} 크게 보기` : '그림 크게 보기'}>
                <img src={it.src} alt={it.alt} loading="lazy" onLoad={measure} />
              </button>
              {it.alt && <figcaption>{it.alt}</figcaption>}
            </figure>
          );
        })}
      </div>
      {edge.left && <button type="button" className="ui-fig-strip-nav is-prev" aria-label="앞 그림 보기" onClick={(e) => { e.stopPropagation(); slide(-1); }}><Chevron dir={-1} /></button>}
      {edge.right && <button type="button" className="ui-fig-strip-nav is-next" aria-label="뒤 그림 보기" onClick={(e) => { e.stopPropagation(); slide(1); }}><Chevron dir={1} /></button>}
      {open !== null && shown[open] && createPortal(<Zoom items={shown} index={open} onIndex={setOpen} onClose={() => setOpen(null)} />, document.body)}
    </div>
  );
}

/** 크게 보기 창 안 그림 자리 (창 여백 · 아래 설명 줄을 뺀 화면) */
function zoomBox(): { width: number; height: number } {
  if (typeof window === 'undefined') return { width: 0, height: 0 };
  return { width: window.innerWidth * 0.96 - 16, height: window.innerHeight * 0.94 - 72 };
}

function Zoom({ items, index, onIndex, onClose }: { items: Shown[]; index: number; onIndex: (i: number) => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const startX = useRef<number | null>(null);
  const swiped = useRef(false);
  /** 그림 원본 크기 (그림마다 — 넘기면 새로 잰다) */
  const [natural, setNatural] = useState<{ src: string; width: number; height: number } | null>(null);
  const [box, setBox] = useState(zoomBox);
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); }, []);
  useEffect(() => {
    const onResize = () => setBox(zoomBox());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  const it = items[index] ?? items[0];
  const go = (to: number) => { if (to >= 0 && to < items.length) onIndex(to); };
  if (!it) return null;
  const size = natural?.src === it.src ? natural : null;
  const scale = size ? zoomScale(size.width, size.height, box.width, box.height) : 1;
  return (
    // 그림 밖 · 그림을 누르면 닫힌다 (그림만 보는 창이라 다른 조작이 없다). 여러 장이면 ←/→ · ‹ › · 밀기로 넘긴다
    <dialog ref={ref} className="ui-zoom" onClose={onClose} aria-label={it.alt || '그림'}
      onClick={() => { if (swiped.current) { swiped.current = false; return; } onClose(); }}
      onKeyDown={(e) => { if (e.key === 'ArrowLeft') go(index - 1); else if (e.key === 'ArrowRight') go(index + 1); }}
      onPointerDown={(e) => { startX.current = e.clientX; }}
      onPointerUp={(e) => {
        const dx = startX.current === null ? 0 : e.clientX - startX.current;
        startX.current = null;
        if (items.length > 1 && Math.abs(dx) > 50) { swiped.current = true; go(dx < 0 ? index + 1 : index - 1); }
      }}>
      <img key={it.src} src={it.src} alt={it.alt} draggable={false}
        onLoad={(e) => setNatural({ src: it.src, width: e.currentTarget.naturalWidth, height: e.currentTarget.naturalHeight })}
        style={size && size.width > 0 ? { width: `${Math.round(size.width * scale)}px`, height: 'auto', maxWidth: 'none', maxHeight: 'none' } : undefined} />
      {it.alt && <p className="ui-zoom-cap">{it.alt}</p>}
      <button type="button" className="ui-zoom-close" aria-label="닫기" title="닫기 (Esc)" onClick={(e) => { e.stopPropagation(); onClose(); }}>
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">
          <path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
        </svg>
      </button>
      {index > 0 && <button type="button" className="ui-zoom-nav is-prev" aria-label="앞 그림" onClick={(e) => { e.stopPropagation(); go(index - 1); }}>‹</button>}
      {index < items.length - 1 && <button type="button" className="ui-zoom-nav is-next" aria-label="다음 그림" onClick={(e) => { e.stopPropagation(); go(index + 1); }}>›</button>}
    </dialog>
  );
}
