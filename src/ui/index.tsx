/* eslint-disable react-refresh/only-export-components -- 공용 부품 묶음 */
/**
 * 공용 UI 부품.
 */
import { Suspense, createContext, lazy, memo, useCallback, useContext, useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import ReactMarkdown, { defaultUrlTransform } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import 'katex/dist/katex.min.css';
import { ringOf, type Ring } from '../core';
import type { MasteryStat } from '../types/schema';
import './ui.css';
import { Figure } from './Figure';
import { remarkTextColor } from './textColor';
import { MathContext } from './mathContext';
export { MathContext } from './mathContext';
export { EditorHelp } from './EditorHelp';
export { TEXT_COLORS, type TextColor } from './textColor';
export { Figure, FIG_REF } from './Figure';
export { TreeCheck } from './TreeCheck';
export { NodeLabel } from './NodeLabel';
export { OnOff } from './OnOff';
export { ThemePicker } from './ThemePicker';
export { ThemeLive } from './ThemeLive';
export { Loading, Skel, SkelLines, SkelRows } from './Skeleton';
export { THEMES, THEME_IDS, isThemeId, setTheme, useTheme, type ThemeId } from './themes';
import { SkelLines } from './Skeleton';
import type { MarkdownEditorProps } from './editor/MarkdownEditor';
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
export function Modal({ open, title, onClose, children, actions, aside }: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  actions?: ReactNode;
  /** 제목 줄 오른쪽에 함께 둘 것 */
  aside?: ReactNode;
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
  return (
    <dialog ref={ref} className="ui-modal" onClose={onClose} aria-labelledby={titleId}
      onMouseDown={(e) => { downOutside.current = e.target === e.currentTarget; }}
      onClick={(e) => { if (downOutside.current && e.target === e.currentTarget) onClose(); }}>
      <div className="ui-modal-body">
        {aside ? <div className="ui-modal-head"><h2 id={titleId} className="ui-modal-title">{title}</h2>{aside}</div>
          : <h2 id={titleId} className="ui-modal-title">{title}</h2>}
        {children}
        {actions && <div className="ui-modal-actions">{actions}</div>}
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
/** AI가 남긴 출처 표시([cite: 6], [cite_start])는 학습에 필요 없어서 보여 주지 않는다 (예전에 저장된 글 포함) */
export const stripCites = (md: string) => md.replace(/\[cite_start\]/gi, '').replace(/\s*\[cite(?:_end)?(?::[^\]]*)?\]/gi, '');
type MdNode = { type: string; value?: string; children?: MdNode[]; data?: { hName?: string } };

function splitMarks(node: MdNode) {
  if (!node.children) return;
  const out: MdNode[] = [];
  for (const child of node.children) {
    if (child.type === 'text' && child.value?.includes('==')) {
      child.value.split(/==(.+?)==/g).forEach((part, i) => {
        if (!part) return;
        out.push(i % 2 === 1 ? { type: 'mark', data: { hName: 'mark' }, children: [{ type: 'text', value: part }] } : { type: 'text', value: part });
      });
    } else {
      splitMarks(child);
      out.push(child);
    }
  }
  node.children = out;
}
const remarkMark = () => (tree: MdNode) => splitMarks(tree);
/** 포스트잇: 문단 안 줄바꿈 한 번도 줄바꿈으로 (입력한 그대로 보이게 — 편집기의 lineBreaks와 같은 규칙) */
function splitBreaks(node: MdNode) {
  if (!node.children) return;
  const out: MdNode[] = [];
  for (const child of node.children) {
    if (child.type === 'text' && child.value?.includes('\n')) child.value.split('\n').forEach((part, i) => { if (i) out.push({ type: 'break' }); if (part) out.push({ type: 'text', value: part }); });
    else { splitBreaks(child); out.push(child); }
  }
  node.children = out;
}
const remarkBreaks = () => (tree: MdNode) => splitBreaks(tree);



// ── 터미널 기록(```console): 실제로 다시 한 기록에 담긴 터미널 색(ANSI SGR)을 그대로 그린다 — 수업 화면(Git Bash에서 ssh)과 같은 색 조합
type HastNode = { type: string; tagName?: string; value?: string; properties?: { className?: unknown }; children?: HastNode[] };
const textOf = (n: HastNode): string => n.value ?? (n.children ?? []).map(textOf).join('');
type Pen = { fg?: number; bg?: number; bold: boolean };
type Seg = { text: string; pen: Pen };
const SGR = new RegExp(`${String.fromCharCode(27)}\\[([0-9;]*)m`, 'g'); // ESC[…m (색·굵게)

/** 한 줄을 색 조각으로. 굵게 + 기본 8색은 밝은 색으로(Git Bash의 mintty처럼) */
export function ansiSegments(line: string): Seg[] {
  const out: Seg[] = [];
  let pen: Pen = { bold: false };
  let at = 0;
  for (const m of line.matchAll(SGR)) {
    if (m.index > at) out.push({ text: line.slice(at, m.index), pen });
    at = m.index + m[0].length;
    const codes = (m[1] || '0').split(';').map(Number);
    pen = { ...pen };
    for (const c of codes) {
      if (c === 0) pen = { bold: false };
      else if (c === 1) pen.bold = true;
      else if (c === 22) pen.bold = false;
      else if (c >= 30 && c <= 37) pen.fg = c - 30;
      else if (c >= 90 && c <= 97) pen.fg = c - 90 + 8;
      else if (c === 39) pen.fg = undefined;
      else if (c >= 40 && c <= 47) pen.bg = c - 40;
      else if (c >= 100 && c <= 107) pen.bg = c - 100 + 8;
      else if (c === 49) pen.bg = undefined;
    }
  }
  if (at < line.length) out.push({ text: line.slice(at), pen });
  return out;
}

const penClass = ({ fg, bg, bold }: Pen) =>
  [fg !== undefined && `t-fg${bold && fg < 8 ? fg + 8 : fg}`, bg !== undefined && `t-bg${bg}`, bold && 't-bold'].filter(Boolean).join(' ');

function Terminal({ text }: { text: string }) {
  const lines = text.replace(/\n$/, '').split('\n');
  return (
    <pre className="ui-term">
      <code>
        {lines.map((line, i) => (
          <span key={i} className="t-line">
            {line ? ansiSegments(line).map((s, j) => (penClass(s.pen) ? <span key={j} className={penClass(s.pen)}>{s.text}</span> : s.text)) : ' '}
          </span>
        ))}
      </code>
    </pre>
  );
}

/** 빈칸(셀로판지 판) 범위 안 블록의 글에 알린다 — 그 블록의 핵심어(==형광== · **굵게**)를 판 색 글자로 */
export const BlankContext = createContext(false);

/** 빈칸 핵심어: 글자는 그대로 두고(펜 위치가 어긋나지 않게) 판 색 글자로만 칠한다. 누르기는 없다 —
 *  판 아래로 들면 숨기는 건 학습 화면의 판이 한다(data-under). 2026-11-27 셀로판지 판으로 바뀌며 눌러서 확인하기는 없앴다 */
function BlankMark({ children, as: Tag = 'mark' }: { children?: ReactNode; as?: 'mark' | 'strong' }) {
  return <Tag className="ui-blank">{children}</Tag>;
}

type MarkdownProps = { markdown: string; resolveAsset?: (key: string) => string | undefined; blank?: boolean; math?: boolean; lineBreaks?: boolean };
const FIG = /\]\(fig:([^)\s]+)\)/g;
/** 글 · 설정이 같고 이 글에 든 그림의 주소도 같으면 같은 것 — resolveAsset은 부를 때마다 새 함수라 함수끼리는 비교하지 않는다 */
function sameMarkdown(a: MarkdownProps, b: MarkdownProps): boolean {
  if (a.markdown !== b.markdown || a.blank !== b.blank || a.math !== b.math || a.lineBreaks !== b.lineBreaks) return false;
  if (a.resolveAsset === b.resolveAsset) return true;
  for (const m of b.markdown.matchAll(FIG)) if (a.resolveAsset?.(m[1]!) !== b.resolveAsset?.(m[1]!)) return false;
  return true;
}
/**
 * 마크다운 · 수식을 그리는 데 블록마다 수 ms — 과목 하나(블록 500여 개)를 통째로 다시 그리면 폰에서 1~2초 멈췄다.
 * 읽던 단원이 바뀌거나 펜 · 포스트잇을 쓸 때 과목 화면이 다시 그려져도, 글이 같으면 다시 만들지 않는다 (2026-12-01).
 * 셀로판지 · 수식 스위치(문맥 값)가 바뀌면 그대로 다시 그린다.
 */
export const Markdown = memo(function Markdown({ markdown, resolveAsset, blank: blankProp, math: mathProp, lineBreaks = false }: MarkdownProps) {
  const inBlank = useContext(BlankContext);
  const inMath = useContext(MathContext);
  const math = mathProp ?? inMath;
  const blank = blankProp ?? inBlank;
  return (
    <div className="ui-markdown">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, ...(math ? [remarkMath] : []), remarkTextColor, remarkMark, ...(lineBreaks ? [remarkBreaks] : [])]}
        rehypePlugins={math ? [[rehypeKatex, { throwOnError: false, strict: false }]] : []}
        urlTransform={(url) => (url.startsWith('fig:') ? url : defaultUrlTransform(url))}
        components={{
          ...(blank ? { mark: ({ children }) => <BlankMark>{children}</BlankMark>, strong: ({ children }) => <BlankMark as="strong">{children}</BlankMark> } : {}),
          pre: ({ node, children }) => {
            const code = (node as HastNode | undefined)?.children?.find((c) => c.tagName === 'code');
            const cls = code?.properties?.className;
            if (code && Array.isArray(cls) && cls.includes('language-console')) return <Terminal text={textOf(code)} />;
            return <pre>{children}</pre>;
          },
          img:({ src, alt }) => {
            const key = typeof src === 'string' && src.startsWith('fig:') ? src.slice(4) : null;
            const resolved = key ? resolveAsset?.(key) : src;
            if (!resolved) return <span className="ui-missing-figure">[그림 없음: {alt || key}]</span>;
            return <Figure src={resolved} alt={alt ?? ''} />;
          },
        }}
      >
        {stripCites(markdown)}
      </ReactMarkdown>
    </div>
  );
}, sameMarkdown);
