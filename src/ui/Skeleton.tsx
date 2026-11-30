/**
 * 스켈레톤 로딩 — 데이터를 기다리는 동안 "불러오는 중…" 글자 대신 화면 모양을 닮은 회색 상자를 보여 준다.
 * 눈에는 모양만, 화면 읽기 프로그램에는 숨긴 "○○ 불러오는 중"만 들린다.
 */
import type { CSSProperties, ReactNode } from 'react';
import './Skeleton.css';

type Size = number | string;
const px = (v: Size | undefined) => (typeof v === 'number' ? `${v}px` : v);

/** 기다리는 자리 하나. 안에는 Skel · SkelLines로 화면 모양을 그린다. className으로 실제 화면의 틀(예: subject)을 그대로 빌려 쓴다 */
export function Loading({ what, className = '', children }: {
  /** 무엇을 기다리는지 — "12쪽"이면 "12쪽 불러오는 중"으로 읽힌다 */
  what?: string;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <div className={`ui-loading ${className}`} role="status" aria-busy="true">
      <span className="ui-sr">{what ? `${what} 불러오는 중` : '불러오는 중'}</span>
      {children}
    </div>
  );
}

/** 회색 상자 하나 (둘레를 혜성 테두리가 돈다). 숫자는 px, 글자는 그대로('60%') */
export function Skel({ w, h = 14, round, className = '', style }: { w?: Size; h?: Size; round?: boolean; className?: string; style?: CSSProperties }) {
  return <span aria-hidden className={`ui-skel ${round ? 'round' : ''} ${className}`} style={{ width: px(w), height: px(h), ...style }} />;
}

/** 글 문단 모양 — 줄 길이를 조금씩 달리하고 마지막 줄은 짧게 */
const WIDTHS = ['96%', '88%', '92%', '80%', '90%', '84%'];
export function SkelLines({ n = 3, h = 14 }: { n?: number; h?: Size }) {
  return (
    <span className="ui-skel-lines" aria-hidden>
      {Array.from({ length: n }, (_, i) => <Skel key={i} h={h} w={i === n - 1 && n > 1 ? '58%' : WIDTHS[i % WIDTHS.length]} />)}
    </span>
  );
}

/** 목록 줄 모양 — 앞 동그라미 + 한 줄 글 (관리 목록 · 기록 목록) */
export function SkelRows({ n = 4 }: { n?: number }) {
  return (
    <span className="ui-skel-rows" aria-hidden>
      {Array.from({ length: n }, (_, i) => (
        <span key={i} className="ui-skel-row"><Skel w={18} h={18} round /><Skel h={14} w={WIDTHS[(i + 2) % WIDTHS.length]} /></span>
      ))}
    </span>
  );
}
