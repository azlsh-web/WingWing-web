/* eslint-disable react-refresh/only-export-components -- 안내 부품과 "봤는지" 기록을 한 파일에 */
/**
 * 처음 한 번 뜨는 사용법 안내 — 실제 화면의 자리를 하나씩 비추며 설명한다(홈·학습 화면이 각자 steps를 준다).
 * 끝내거나 건너뛰면 이 브라우저에서는 다시 안 뜬다. 머리줄 ❔로 다시 볼 수 있다.
 */
import { useLayoutEffect, useState } from 'react';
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

/** 열릴 때마다 새로 만든다(부모가 열 때만 그린다). 화면에 없는 자리(펫쌤 설명 없는 단원 등)는 처음부터 뺀다 */
export function Tour({ steps: all, seenKey, onClose }: { steps: TourStep[]; seenKey: string; onClose: () => void }) {
  // 매번 화면에서 다시 찾는다 — 처음 그릴 때는 2열이 아직 없을 수 있다
  const steps = all.filter((s) => document.querySelector(s.target));
  const [at, setAt] = useState(0);
  const [box, setBox] = useState<DOMRect | null>(null);

  const target = steps[Math.min(at, steps.length - 1)]?.target;
  useLayoutEffect(() => {
    const el = target ? document.querySelector(target) : null;
    if (!el) return;
    el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    const update = () => setBox(el.getBoundingClientRect());
    const raf = window.requestAnimationFrame(update);
    const t = window.setTimeout(update, 350); // 부드러운 스크롤이 끝난 뒤 자리 다시 재기
    window.addEventListener('resize', update);
    return () => { window.cancelAnimationFrame(raf); window.clearTimeout(t); window.removeEventListener('resize', update); };
  }, [target]);

  function finish() {
    markTourSeen(seenKey);
    onClose();
  }

  if (!steps.length || !box) return null;
  const step = steps[Math.min(at, steps.length - 1)]!;
  const pad = 6;
  // 설명 카드는 비춘 자리 아래(공간이 없으면 위)에
  // 설명 카드: 아래 → 위 → 오른쪽 → 왼쪽 중 비춘 자리를 가리지 않는 곳
  const W = 332, H = 190, gap = pad + 10;
  const vw = window.innerWidth, vh = window.innerHeight;
  const clampX = (x: number) => Math.min(Math.max(12, x), vw - W);
  const clampY = (y: number) => Math.min(Math.max(12, y), vh - H);
  const place =
    box.bottom + gap + H < vh ? { top: box.bottom + gap, left: clampX(box.left) }
    : box.top - gap - H > 0 ? { top: box.top - gap - H, left: clampX(box.left) }
    : box.right + gap + W < vw ? { top: clampY(box.top), left: box.right + gap }
    : { top: clampY(box.top), left: Math.max(12, box.left - gap - W) };

  return (
    <div className="tour" role="dialog" aria-modal="true" aria-label="사용법 안내">
      <div className="tour-hole" style={{ top: box.top - pad, left: box.left - pad, width: box.width + pad * 2, height: box.height + pad * 2 }} />
      <div className="tour-card" style={place}>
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

