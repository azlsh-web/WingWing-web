/**
 * 원형 아이리스 와이프 씬 전환 커튼 컴포넌트.
 * - SVG 마스크를 써서 가로·세로 어떤 화면 비율에서도 정원으로 어두워졌다가 다시 넓어진다.
 */
import { useId } from 'react';
import type { IrisPhase } from './useIrisTransition';
import './IrisCurtain.css';

export function IrisCurtain({ phase, zIndex = 120 }: { phase: IrisPhase; zIndex?: number }) {
  const rawId = useId();
  const maskId = `iris-mask-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;

  if (phase === 'idle') return null;

  return (
    <div
      className={`iris-curtain is-${phase}`}
      style={{ zIndex }}
      aria-hidden="true"
    >
      <svg
        className="iris-curtain-svg"
        viewBox="0 0 100 100"
        preserveAspectRatio="xMidYMid slice"
        focusable="false"
      >
        <defs>
          <mask id={maskId}>
            <rect x="0" y="0" width="100" height="100" fill="white" />
            <circle className="iris-curtain-hole" cx="50" cy="50" r="72" fill="black" />
          </mask>
        </defs>
        <rect x="0" y="0" width="100" height="100" fill="#060b14" mask={`url(#${maskId})`} />
      </svg>
    </div>
  );
}
