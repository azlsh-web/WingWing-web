/**
 * 그림 하나 — 모든 그림을 "같은 배율"로 줄여 그린다. 그래서 그림 안 글씨 크기가 교재처럼 서로 같다.
 *   교재 그림은 같은 확대율로 캡처한다(쪽 한 단 폭 ≈ 600px, 쪽 전체 폭 ≈ 1300px).
 *   화면 폭 = 원본 폭 / FIG_REF × 본문 폭 (컨테이너 쿼리 cqw) → 본문이 넓든 좁든 비율이 같다.
 * 누르면 그 그림만 크게 띄운다(원본 크기, 화면을 넘으면 맞춤). Esc·바깥 누르기로 닫는다.
 */
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

/** 본문 폭 전체에 해당하는 원본 픽셀 — 크게 잡을수록 그림이 작게 놓인다 */
export const FIG_REF = 1800;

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
      {open && createPortal(<Zoom src={src} alt={alt} onClose={() => setOpen(false)} />, document.body)}
    </>
  );
}

function Zoom({ src, alt, onClose }: { src: string; alt: string; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); }, []);
  return (
    // 어디를 눌러도 닫힌다 (그림만 보는 창이라 다른 조작이 없다)
    <dialog ref={ref} className="ui-zoom" onClose={onClose} onClick={onClose} aria-label={alt || '그림'}>
      <img src={src} alt={alt} />
      {alt && <p className="ui-zoom-cap">{alt}</p>}
    </dialog>
  );
}
