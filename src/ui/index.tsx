/* eslint-disable react-refresh/only-export-components -- 공용 부품 묶음 */
/**
 * 공용 UI 부품.
 */
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import ReactMarkdown, { defaultUrlTransform } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import 'katex/dist/katex.min.css';
import { ringOf, type Ring } from '../core';
import type { MasteryStat } from '../types/schema';
import './ui.css';
import { Figure } from './Figure';
export { Figure, FIG_REF } from './Figure';
export { TreeCheck } from './TreeCheck';

// ── Button
type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'default' | 'primary' | 'ghost' | 'danger';
  size?: 'normal' | 'small';
};
export function Button({ variant = 'default', size = 'normal', className = '', type = 'button', ...rest }: ButtonProps) {
  return <button type={type} className={`ui-button ${variant} ${size === 'small' ? 'small' : ''} ${className}`} {...rest} />;
}

// ── Modal (네이티브 <dialog>: Esc·포커스 가두기를 브라우저가 처리)
export function Modal({ open, title, onClose, children, actions }: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  actions?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} className="ui-modal" onClose={onClose} aria-labelledby={titleId}>
      <div className="ui-modal-body">
        <h2 id={titleId} className="ui-modal-title">{title}</h2>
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

// ── 터미널 기록(```console): 실습을 따라 할 때 명령과 출력을 한눈에 가르게 bash 창처럼 색칠한다
const PROMPT = /^([~/][^\s$]*)\$ ?(.*)$/;
const ERROR = /^(-?bash: |cat: |ls: |cp: |rm: |mkdir: |Command '.*' not found|fatal: |error: )/;
type HastNode = { type: string; tagName?: string; value?: string; properties?: { className?: unknown }; children?: HastNode[] };
const textOf = (n: HastNode): string => n.value ?? (n.children ?? []).map(textOf).join('');

function Terminal({ text }: { text: string }) {
  const lines = text.replace(/\n$/, '').split('\n');
  return (
    <pre className="ui-term">
      <code>
        {lines.map((line, i) => {
          const m = PROMPT.exec(line);
          if (m) {
            const cmd = m[2] ?? '';
            return (
              <span key={i} className="t-line t-cmd-line">
                <span className="t-path">{m[1]}</span>$ <span className={cmd.startsWith('#') ? 't-comment' : 't-cmd'}>{cmd}</span>
              </span>
            );
          }
          return <span key={i} className={`t-line ${ERROR.test(line) ? 't-err' : ''}`}>{line || ' '}</span>;
        })}
      </code>
    </pre>
  );
}

export function Markdown({ markdown, resolveAsset }: { markdown: string; resolveAsset?: (key: string) => string | undefined }) {
  return (
    <div className="ui-markdown">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath, remarkMark]}
        rehypePlugins={[[rehypeKatex, { throwOnError: false, strict: false }]]}
        urlTransform={(url) => (url.startsWith('fig:') ? url : defaultUrlTransform(url))}
        components={{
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
}
