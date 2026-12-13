/* eslint-disable react-refresh/only-export-components -- 공용 부품 묶음 */
/**
 * 공용 UI 부품.
 */
import { Suspense, createContext, lazy, memo, use, useCallback, useContext, useEffect, useId, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { ringOf, type Ring } from '../core';
import type { MasteryStat } from '../types/schema';
import './ui.css';
import { MathContext } from './mathContext';
export { MathContext } from './mathContext';
export { EditorHelp } from './EditorHelp';
export { TEXT_COLORS, type TextColor } from './textColor';
export { Figure, FIG_REF } from './Figure';
export { TreeCheck, TreeCheckBulk } from './TreeCheck';
export { NodeLabel } from './NodeLabel';
export { OnOff } from './OnOff';
export { ThemePicker } from './ThemePicker';
export { ThemeLive } from './ThemeLive';
export { Loading, Skel, SkelLines, SkelRows } from './Skeleton';
export { THEMES, THEME_IDS, isThemeId, setTheme, useTheme, type ThemeId } from './themes';
import { SkelLines } from './Skeleton';
import type { MarkdownEditorProps } from './editor/MarkdownEditor';
import type { FigureStripMode } from './figureStrip';
export type { MarkdownEditorHandle, MarkdownEditorProps } from './editor/MarkdownEditor';

// ── 노션식 입력칸: ProseMirror가 무거워서 ✏️·포스트잇을 열 때만 받는다 (첫 화면 크기에 안 들어감)
const loadEditor = () => import('./editor/MarkdownEditor');
const LazyEditor = lazy(loadEditor);
/** 곧 쓸 때 미리 받는다 (포스트잇 도구를 고른 순간 등) — 처음 누를 때 입력칸이 1초 넘게 늦게 떴다 (2026-12-01) */
export function preloadEditor() { void loadEditor().catch(() => {}); }
export function MarkdownEditor(props: MarkdownEditorProps) {
  const math = useContext(MathContext);
  return <Suspense fallback={<SkelLines n={3} />}><LazyEditor math={math} {...props} /></Suspense>;
}

// ── Button
type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'default' | 'primary' | 'ghost' | 'danger';
  size?: 'normal' | 'small';
};
export function Button({ variant = 'default', size = 'normal', className = '', type = 'button', ...rest }: ButtonProps) {
  return <button type={type} className={`ui-button ${variant} ${size === 'small' ? 'small' : ''} ${className}`} {...rest} />;
}

// ── Modal (네이티브 <dialog>: Esc·포커스 가두기를 브라우저가 처리). 바깥(허공)을 누르면 닫힌다
export function Modal({ open, title, onClose, children, actions, aside, closeButton = false }: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  actions?: ReactNode;
  /** 제목 줄 오른쪽에 함께 둘 것 */
  aside?: ReactNode;
  /** 제목 줄 오른쪽 끝에 × 닫기. 취소 · 확인 버튼이 없는 판(과목 관리 · 로그인 안내)에 — 바깥 누르기 · Esc를 모르는 사람도 닫게.
   *  누르면 onClose만 부른다(닫을지는 부르는 쪽이 정한다). 꼭 답해야 하는 창(닉네임 정하기)은 켜지 않는다 */
  closeButton?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  // 안에서 누르기 시작해 바깥에서 뗀 드래그(글자 고르기)는 닫지 않는다 — 누른 곳·뗀 곳 모두 바깥일 때만
  const downOutside = useRef(false);
  const titleId = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  // Esc는 브라우저가 창을 먼저 닫는다. 부르는 쪽이 닫지 않기로 했으면(꼭 답해야 하는 닉네임 정하기) 다시 띄운다 (2026-12-13)
  const openNow = useRef(open);
  useLayoutEffect(() => { openNow.current = open; }, [open]);
  const closed = () => {
    onClose();
    window.setTimeout(() => { const d = ref.current; if (d?.isConnected && openNow.current && !d.open) d.showModal(); }, 0);
  };
  const head = aside
    ? <div className="ui-modal-head"><h2 id={titleId} className="ui-modal-title">{title}</h2>{aside}</div>
    : <h2 id={titleId} className="ui-modal-title">{title}</h2>;
  return (
    <dialog ref={ref} className="ui-modal" onClose={closed} aria-labelledby={titleId}
      onMouseDown={(e) => { downOutside.current = e.target === e.currentTarget; }}
      onClick={(e) => { if (downOutside.current && e.target === e.currentTarget) onClose(); }}>
      <div className={`ui-modal-body${closeButton ? ' has-x' : ''}`}>
        {head}
        {children}
        {actions && <div className="ui-modal-actions">{actions}</div>}
        {/* 보이기는 제목 줄 오른쪽 끝, 순서는 맨 뒤 — 창이 열릴 때 첫 초점이 ×가 아니라 내용(로그인 버튼 등)에 가게 */}
        {closeButton && <button type="button" className="ui-modal-x" onClick={onClose} aria-label="닫기" title="닫기"><X size={18} aria-hidden /></button>}
      </div>
    </dialog>
  );
}

// ── Toast
type ToastItem = { id: number; text: string; tone: 'info' | 'error' };
const ToastContext = createContext<(text: string, tone?: ToastItem['tone']) => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const show = useCallback((text: string, tone: ToastItem['tone'] = 'info') => {
    const id = Date.now() + Math.random();
    setItems((prev) => [...prev, { id, text, tone }]);
    setTimeout(() => setItems((prev) => prev.filter((t) => t.id !== id)), 3000);
  }, []);
  return (
    <ToastContext.Provider value={show}>
      {children}
      <div className="ui-toasts" role="status" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className={`ui-toast ${t.tone}`}>{t.text}</div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
export const useToast = () => useContext(ToastContext);

// ── 숙련도 링 ●/◐/○
const RING_LABEL: Record<Ring, string> = { full: '모두 정답', half: '일부만 맞힘', none: '아직 안 풂', empty: '문제 없음' };
/** 글꼴마다 ◐ 모양이 달라 SVG로 그린다 */
export function MasteryRing({ stat }: { stat: MasteryStat | undefined }) {
  const ring = ringOf(stat);
  const detail = stat && ring !== 'empty' ? ` · 정답 ${stat.correct} 오답 ${stat.wrong} 미풀이 ${stat.unsolved}` : '';
  const warn = stat?.status === 'warn';
  return (
    <span className={`ui-ring ${ring} ${warn ? 'warn' : ''}`} title={RING_LABEL[ring] + detail} role="img" aria-label={RING_LABEL[ring] + detail}>
      <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden>
        <circle cx="6" cy="6" r="4.75" fill={ring === 'full' ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.5" />
        {ring === 'half' && <path d="M6 1.25 A4.75 4.75 0 0 1 6 10.75 Z" fill="currentColor" />}
      </svg>
    </span>
  );
}

// ── 칩(작은 상태 표시)
export function Chip({ tone = 'default', children }: { tone?: 'default' | 'live' | 'ok' | 'warn' | 'accent'; children: ReactNode }) {
  return <span className={`ui-chip ${tone}`}>{children}</span>;
}

// ── 시간 고르기: 15분 간격 한 칸("오후 1:30"). 오전/오후·시·분을 따로 고르지 않게
const pad2 = (n: number) => String(n).padStart(2, '0');
const toMin = (v: string) => { const [h = 0, m = 0] = v.split(':').map(Number); return h * 60 + m; };
const fromMin = (n: number) => `${pad2(Math.floor(n / 60))}:${pad2(n % 60)}`;
/** "13:30" → "오후 1:30" */
export const timeLabel = (v: string) => {
  const t = toMin(v);
  const h = Math.floor(t / 60);
  return `${h < 12 ? '오전' : '오후'} ${h % 12 || 12}:${pad2(t % 60)}`;
};
const SLOTS = Array.from({ length: (23 - 7) * 4 + 4 }, (_, i) => fromMin(7 * 60 + i * 15)); // 오전 7:00 ~ 오후 11:45

/** after가 있으면 그 시각 뒤만 보여 준다 (끝 시간 고르기) */
export function TimeSelect({ value, onChange, label, disabled, after }: { value: string; onChange: (v: string) => void; label: string; disabled?: boolean; after?: string }) {
  let options = after ? SLOTS.filter((v) => toMin(v) > toMin(after)) : SLOTS;
  // 15분 단위가 아닌 값으로 저장됐으면 그 값도 고를 수 있게 남긴다
  if (!options.includes(value)) options = [...options, value].sort((x, y) => toMin(x) - toMin(y));
  return (
    <select className="ui-time" aria-label={label} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
      {options.map((v) => <option key={v} value={v}>{timeLabel(v)}</option>)}
    </select>
  );
}

// ── Markdown (HTML은 렌더링하지 않는다. ![설명](fig:key), ==형광펜==, $수식$ 지원)
// 그리는 본체(react-markdown · KaTeX)는 MarkdownView.tsx — 홈 첫 화면에서 빼고 글을 처음 그릴 때 받는다 (2026-12-10, LCP)
export { stripCites } from './markdownText';
export { ansiSegments } from './ansi';

type MarkdownView = typeof import('./MarkdownView').MarkdownView;
let markdownView: MarkdownView | null = null;
let markdownLoad: Promise<void> | null = null;
/** 글을 그리기 전에 미리 받는다 (과목 화면 코드와 함께) — 받아 두면 Markdown이 기다림 없이 바로 그린다 */
export function preloadMarkdown(): Promise<void> {
  markdownLoad ??= import('./MarkdownView').then((m) => { markdownView = m.MarkdownView; }, (e: unknown) => { markdownLoad = null; throw e; });
  return markdownLoad;
}

/** 빈칸(셀로판지 판) 범위 안 블록의 글에 알린다 — 그 블록의 핵심어(==형광== · **굵게**)를 판 색 글자로 */
export const BlankContext = createContext(false);

type MarkdownProps = {
  markdown: string; resolveAsset?: (key: string) => string | undefined; blank?: boolean; math?: boolean; lineBreaks?: boolean;
  /** 그림 띠: 기본은 학습 그림만. 'concept'은 개념 본문 전용 — 그 개념의 그림을 모두 띠 하나로(교재 그림·도식 먼저) */
  figureStrip?: FigureStripMode;
  /** 한 줄 글(선지 · 말풍선 · 목록 한 줄): 버튼 · 문단 안에 넣을 수 있게 span으로 그린다 */
  inline?: boolean;
};
const FIG = /\]\(fig:([^)\s]+)\)/g;
/** 글 · 설정이 같고 이 글에 든 그림의 주소도 같으면 같은 것 — resolveAsset은 부를 때마다 새 함수라 함수끼리는 비교하지 않는다 */
function sameMarkdown(a: MarkdownProps, b: MarkdownProps): boolean {
  if (a.markdown !== b.markdown || a.blank !== b.blank || a.math !== b.math || a.lineBreaks !== b.lineBreaks || a.figureStrip !== b.figureStrip || a.inline !== b.inline) return false;
  if (a.resolveAsset === b.resolveAsset) return true;
  for (const m of b.markdown.matchAll(FIG)) if (a.resolveAsset?.(m[1]!) !== b.resolveAsset?.(m[1]!)) return false;
  return true;
}
type ViewProps = Parameters<MarkdownView>[0];
/** 본체가 아직 없을 때만 — 받을 때까지 기다린다(가장 가까운 Suspense가 자리를 그린다) */
function MarkdownWait(props: ViewProps) {
  if (!markdownView) use(preloadMarkdown());
  const View = markdownView;
  return View ? <View {...props} /> : null;
}
/**
 * 마크다운 · 수식을 그리는 데 블록마다 수 ms — 과목 하나(블록 500여 개)를 통째로 다시 그리면 폰에서 1~2초 멈췄다.
 * 읽던 단원이 바뀌거나 펜 · 포스트잇을 쓸 때 과목 화면이 다시 그려져도, 글이 같으면 다시 만들지 않는다 (2026-12-01).
 * 셀로판지 · 수식 스위치(문맥 값)가 바뀌면 그대로 다시 그린다.
 */
export const Markdown = memo(function Markdown({ markdown, resolveAsset, blank: blankProp, math: mathProp, lineBreaks = false, figureStrip = 'learning', inline = false }: MarkdownProps) {
  const inBlank = useContext(BlankContext);
  const inMath = useContext(MathContext);
  const props: ViewProps = { markdown, resolveAsset, blank: blankProp ?? inBlank, math: mathProp ?? inMath, lineBreaks, figureStrip, inline };
  const View = markdownView;
  if (View) return <View {...props} />;
  // 한 줄 글은 받는 동안 원래 글자를 잠깐 보여 준다 (버튼 안에 블록 스켈레톤을 넣지 않게)
  if (inline) return <Suspense fallback={<span>{markdown}</span>}><MarkdownWait {...props} /></Suspense>;
  return <Suspense fallback={<SkelLines n={Math.min(4, Math.max(1, Math.ceil(markdown.length / 120)))} />}><MarkdownWait {...props} /></Suspense>;
}, sameMarkdown);
