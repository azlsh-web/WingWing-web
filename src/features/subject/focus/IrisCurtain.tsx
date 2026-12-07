/**
 * 원형 아이리스 와이프 씬 전환 커튼 컴포넌트.
 * - 현재 뷰포트 픽셀 크기에 맞춘 정원 SVG 마스크와 은은한 달빛 조리개 링을 함께 그려,
 *   화면 모서리에서 빈 구간 없이 곧바로 조여들고 열리며 어떤 비율에서도 완벽한 정원을 유지한다.
 */
import { useId } from 'react';
import { DEFAULT_IRIS_ORIGIN, type IrisOrigin, type IrisPhase } from './useIrisTransition';
import './IrisCurtain.css';

export function IrisCurtain({
  phase,
  origin = DEFAULT_IRIS_ORIGIN,
  zIndex = 120,
}: {
  phase: IrisPhase;
  origin?: IrisOrigin;
  zIndex?: number;
}) {
  const rawId = useId();
  const maskId = `iris-mask-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;

  if (phase === 'idle') return null;

  const vw = typeof window !== 'undefined' ? Math.max(320, Math.round(window.innerWidth)) : 1440;
  const vh = typeof window !== 'undefined' ? Math.max(240, Math.round(window.innerHeight)) : 900;
  const cx = Math.round(vw * Math.max(0.14, Math.min(0.86, origin.x)));
  const cy = Math.round(vh * Math.max(0.14, Math.min(0.86, origin.y)));
  // 중심에서 가장 먼 화면 모서리까지의 정확한 대각 거리 — 0% 프레임부터 즉시 모서리가 닫히기 시작한다
  const maxR = Math.ceil(Math.hypot(Math.max(cx, vw - cx), Math.max(cy, vh - cy))) + 10;
  const originCss = `${cx}px ${cy}px`;

  return (
    <div
      className={`iris-curtain is-${phase}`}
      style={{ zIndex }}
      aria-hidden="true"
    >
      <svg
        className="iris-curtain-svg"
        viewBox={`0 0 ${vw} ${vh}`}
        preserveAspectRatio="xMidYMid slice"
        focusable="false"
      >
        <defs>
          <mask id={maskId}>
            <rect x="0" y="0" width={vw} height={vh} fill="white" />
            <circle
              className="iris-curtain-hole"
              cx={cx}
              cy={cy}
              r={maxR}
              fill="black"
              style={{ transformOrigin: originCss }}
            />
          </mask>
        </defs>
        <rect x="0" y="0" width={vw} height={vh} fill="#050914" mask={`url(#${maskId})`} />
        <circle
          className="iris-curtain-aura"
          cx={cx}
          cy={cy}
          r={maxR}
          fill="none"
          stroke="rgba(56, 189, 248, 0.2)"
          strokeWidth="12"
          vectorEffect="non-scaling-stroke"
          style={{ transformOrigin: originCss }}
        />
        <circle
          className="iris-curtain-ring"
          cx={cx}
          cy={cy}
          r={maxR}
          fill="none"
          stroke="rgba(186, 230, 253, 0.5)"
          strokeWidth="2.2"
          vectorEffect="non-scaling-stroke"
          style={{ transformOrigin: originCss }}
        />
        {phase === 'closed' && (
          <g className="iris-curtain-wait" transform={`translate(${cx}, ${cy})`}>
            <circle className="iris-curtain-wait-ring" cx="0" cy="0" r="14" fill="none" stroke="rgba(125, 211, 252, 0.55)" strokeWidth="2" />
            <circle className="iris-curtain-wait-dot" cx="0" cy="0" r="4" fill="#bae6fd" />
          </g>
        )}
      </svg>
    </div>
  );
}
