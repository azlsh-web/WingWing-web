/**
 * 처음 한 번 뜨는 사용법 안내 — 실제 화면의 자리를 하나씩 비추며 설명한다.
 * 끝내거나 건너뛰면 이 브라우저에서는 다시 안 뜬다. 머리줄 ❔로 다시 볼 수 있다.
 */
import { useLayoutEffect, useState } from 'react';
import { Button } from '../../ui';
import { markTourSeen } from './tourSeen';

type Step = { target: string; title: string; body: string };

const STEPS: Step[] = [
  { target: '[data-tour="toc"]', title: '목차', body: '장·절·단원을 누르면 가운데에 그 부분 필기가 나와요. 오른쪽 동그라미는 내 숙련도예요(초록 = 다 맞힘, 주황 = 틀린 문제 있음).' },
  { target: '.read-items', title: '필기', body: '강의노트와 교재로 정리한 필기예요. ▸ 항목 하나가 개념 하나예요.' },
  { target: '.read-supp', title: '🐾 펫쌤 설명', body: '수업 녹음에서 교수님이 실제로 하신 설명이에요. ⭐ 수업 강조는 교수님이 중요하다고 짚은 부분이에요.' },
  { target: '.read-src', title: '출처 쪽', body: '누르면 교재 원본의 그 쪽이 새 탭으로 열려요.' },
  { target: '[data-tour="read"]', title: '펜', body: '필기 글자를 드래그하면 펜 막대가 떠요. 형광펜·밑줄은 나만 보여요.' },
  { target: '.listen-main', title: '🎧 듣기', body: '펫쌤 설명을 소리로 읽어 줘요. 이동하면서 들을 때 좋아요.' },
  { target: '.pi', title: '포스트잇', body: '지금 단원에 내 생각·질문을 붙여 두는 곳이에요. 나만 보여요.' },
  { target: '[data-tour="challenge"]', title: '⚔️ 문제 도전', body: '목차에서 고른 범위(없으면 지금 단원)의 문제를 풀어요. OX·3지선다·5지선다 중 유형을 골라 풀고, 틀리면 다시 볼 항목을 알려 줘요.' },
  { target: '[data-tour="notes"]', title: '📒 오답노트', body: '틀린 문제와 별표한 문제가 모여요. 시험 전에 여기만 다시 풀어도 돼요.' },
];

/** 열릴 때마다 새로 만든다(부모가 열 때만 그린다). 화면에 없는 자리(펫쌤 설명 없는 단원 등)는 처음부터 뺀다 */
export function Tour({ onClose }: { onClose: () => void }) {
  // 매번 화면에서 다시 찾는다 — 처음 그릴 때는 2열이 아직 없을 수 있다
  const steps = STEPS.filter((s) => document.querySelector(s.target));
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
    markTourSeen();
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

