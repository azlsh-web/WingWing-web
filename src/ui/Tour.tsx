/* eslint-disable react-refresh/only-export-components -- 안내 부품과 "봤는지" 기록을 한 파일에 */
/**
 * 처음 한 번 뜨는 사용법 안내 — 실제 화면의 자리를 하나씩 비추며 설명한다(홈·학습 화면이 각자 steps를 준다).
 * 끝내거나 건너뛰면 이 브라우저에서는 다시 안 뜬다. ⚙️ 설정의 ❔ 사용법으로 다시 볼 수 있다.
 */
import { useLayoutEffect, useRef, useState } from 'react';
import { Button } from './index';

export type TourStep = { target: string; title: string; body: string };

/** 이 브라우저에서 봤는지 (저장이 막힌 브라우저는 매번 뜬다) */
export function tourSeen(key: string): boolean {
  try {
    return localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}
export function markTourSeen(key: string) {
  try {
    localStorage.setItem(key, '1');
  } catch {
    // 저장이 막혀도 안내는 닫는다
  }
}

type Box = { top: number; left: number; bottom: number; right: number; width: number; height: number };
const M = 12; // 화면 가장자리 여백

/** 자리 중 화면 안에 보이는 부분 */
function visible(r: DOMRect): Box {
  const top = Math.max(r.top, 0), left = Math.max(r.left, 0);
  const bottom = Math.min(r.bottom, window.innerHeight), right = Math.min(r.right, window.innerWidth);
  return { top, left, bottom: Math.max(bottom, top), right: Math.max(right, left), width: Math.max(0, right - left), height: Math.max(0, bottom - top) };
}

/** 설명 카드 자리: 비춘 자리를 가리지 않으면서 가장 넓게 남는 쪽(아래·위·오른쪽·왼쪽). 어디에도 안 들어가면 비춘 자리 안쪽 아래 */
function placeCard(b: Box, w: number, h: number, gap: number): { top: number; left: number } {
  const vw = window.innerWidth, vh = window.innerHeight;
  const cx = (x: number) => Math.min(Math.max(M, x), vw - w - M);
  const cy = (y: number) => Math.min(Math.max(M, y), vh - h - M);
  const room = [
    { fits: b.bottom + gap + h <= vh - M, space: vh - b.bottom, at: { top: b.bottom + gap, left: cx(b.left) } },
    { fits: b.top - gap - h >= M, space: b.top, at: { top: b.top - gap - h, left: cx(b.left) } },
    { fits: b.right + gap + w <= vw - M, space: vw - b.right, at: { top: cy(b.top), left: b.right + gap } },
    { fits: b.left - gap - w >= M, space: b.left, at: { top: cy(b.top), left: b.left - gap - w } },
  ].filter((r) => r.fits).sort((x, y) => y.space - x.space);
  return room[0]?.at ?? { top: cy(b.bottom - h - gap), left: cx(b.right - w - gap) };
}

/** 열릴 때마다 새로 만든다(부모가 열 때만 그린다). 화면에 없는 자리(펫쌤 설명 없는 단원 등)는 처음부터 뺀다 */
export function Tour({ steps: all, seenKey, onClose }: { steps: TourStep[]; seenKey: string; onClose: () => void }) {
  // 매번 화면에서 다시 찾는다 — 처음 그릴 때는 2열이 아직 없을 수 있다
  // 화면에 실제로 그려진 자리만 (접혀 숨은 것은 크기가 0이라 뺀다)
  const steps = all.filter((s) => { const el = document.querySelector(s.target); const r = el?.getBoundingClientRect(); return !!r && r.width > 0 && r.height > 0; });
  const [at, setAt] = useState(0);
  const [box, setBox] = useState<Box | null>(null);
  const card = useRef<HTMLDivElement>(null);
  const [cardSize, setCardSize] = useState({ w: 332, h: 200 });

  const target = steps[Math.min(at, steps.length - 1)]?.target;
  useLayoutEffect(() => {
    const el = target ? document.querySelector(target) : null;
    if (!el) return;
    // 화면 밖이거나 잘려 있으면 가운데로 (안쪽 스크롤 칸까지 함께 움직인다)
    const r = el.getBoundingClientRect();
    if (r.top < 0 || r.bottom > window.innerHeight || r.left < 0 || r.right > window.innerWidth)
      el.scrollIntoView({ block: r.height > window.innerHeight * 0.8 ? 'start' : 'center', inline: 'nearest', behavior: 'smooth' });
    // 보이는 부분만 비춘다 — 단원 상자처럼 화면보다 큰 자리도 잘린 만큼만
    const update = () => setBox(visible(el.getBoundingClientRect()));
    // 부드러운 스크롤이 끝날 때까지 몇 프레임 동안 따라가며 다시 잰다
    let frames = 0, raf = 0;
    const follow = () => { update(); if (++frames < 45) raf = window.requestAnimationFrame(follow); };
    follow();
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true); // 안쪽 칸 스크롤도
    return () => { window.cancelAnimationFrame(raf); window.removeEventListener('resize', update); window.removeEventListener('scroll', update, true); };
  }, [target]);

  // 카드 실제 크기로 자리를 잡는다 (글 길이마다 높이가 다르다)
  useLayoutEffect(() => {
    const el = card.current;
    if (el && (el.offsetWidth !== cardSize.w || el.offsetHeight !== cardSize.h)) setCardSize({ w: el.offsetWidth, h: el.offsetHeight });
  }, [at, box, cardSize.w, cardSize.h]);

  function finish() {
    markTourSeen(seenKey);
    onClose();
  }

  if (!steps.length || !box) return null;
  const step = steps[Math.min(at, steps.length - 1)]!;
  const pad = 6;
  const place = placeCard(box, cardSize.w, cardSize.h, pad + 10);

  return (
    <div className="tour" role="dialog" aria-modal="true" aria-label="사용법 안내">
      <div className="tour-hole" style={{ top: box.top - pad, left: box.left - pad, width: box.width + pad * 2, height: box.height + pad * 2 }} />
      <div className="tour-card" ref={card} style={place}>
        <p className="tour-step muted">{at + 1} / {steps.length}</p>
        <strong>{step.title}</strong>
        <p>{step.body}</p>
        <div className="tour-row">
          <Button size="small" variant="ghost" onClick={finish}>건너뛰기</Button>
          <span className="tour-spacer" />
          {at > 0 && <Button size="small" onClick={() => setAt(at - 1)}>이전</Button>}
          {at < steps.length - 1
            ? <Button size="small" variant="primary" onClick={() => setAt(at + 1)}>다음</Button>
            : <Button size="small" variant="primary" onClick={finish}>시작하기</Button>}
        </div>
      </div>
    </div>
  );
}

