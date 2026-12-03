/** 셀로판지로 가리는 자리 — 가린 동안 답은 화면 읽기 프로그램에도 들리지 않고, 누르면 그것 하나만 보인다 */
import type { ReactNode } from 'react';
import { Markdown } from '../../../ui';
import { blankParts } from './text';
import { useBlank } from './blankState';

export function Blank({ children, block }: { children: ReactNode; block?: boolean }) {
  const { on, hidden, toggle } = useBlank();
  if (!on) return <>{children}</>;
  return (
    <button type="button" className={`blank fm-blank${block ? ' is-block' : ''}`} aria-pressed={!hidden} aria-label={hidden ? '가린 답 보기' : undefined} onClick={toggle}>
      <span className="fm-answer" aria-hidden={hidden || undefined}>{children}</span>
    </button>
  );
}

/** SVG 안에서 가리는 글자 (전용 데이터 .tsx에서도 쓴다). 안에 class="fm-hit" 네모를 넣으면 그 자리가 판이 된다 */
export function SvgBlank({ children }: { children: ReactNode }) {
  const { on, hidden, toggle } = useBlank();
  if (!on) return <>{children}</>;
  return (
    <g className="blank fm-svg-blank" role="button" tabIndex={0} aria-pressed={!hidden} aria-label={hidden ? '가린 답 보기' : undefined}
      onClick={toggle} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } }}>
      <g className="fm-answer" aria-hidden={hidden || undefined}>{children}</g>
    </g>
  );
}

type Resolve = (key: string) => string | undefined;
/** 줄 맨 앞의 기호가 목록 · 제목으로 바뀌지 않게 */
const inline = (text: string) => (/^([-+*>#]|\d+[.)])(\s|$)/.test(text) ? `\u200b${text}` : text);

/**
 * 한 줄 글. whole = 'always' 통째로 가림(표 값 · 단계), 'auto' 핵심어가 없으면 통째로(위계 칩), 'never' 핵심어만(정의)
 */
export function FocusText({ text, whole = 'never', resolve }: { text: string; whole?: 'always' | 'auto' | 'never'; resolve?: Resolve }) {
  const { on } = useBlank();
  if (!text) return null;
  const md = (t: string) => <span className="fm-text"><Markdown markdown={inline(t)} resolveAsset={resolve} /></span>;
  if (!on) return md(text);
  const parts = blankParts(text);
  if (whole === 'always' || (whole === 'auto' && !parts.some((p) => p.blank))) return <Blank>{md(text)}</Blank>;
  return <>{parts.map((p, i) => {
    if (p.blank) return <Blank key={i}>{md(p.text)}</Blank>;
    // 조각으로 나누면 마크다운이 앞뒤 빈칸을 없애서 따로 넣는다
    const body = p.text.trim();
    return <span key={i}>{/^\s/.test(p.text) && ' '}{body && md(body)}{/\s$/.test(p.text) && ' '}</span>;
  })}</>;
}
