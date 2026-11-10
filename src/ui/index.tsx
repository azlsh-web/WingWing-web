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

// ── 시간 고르기: 오전/오후 · 시 · 분(5분 단위). 브라우저 기본 시계는 순서·단위를 못 바꿔서 직접 만든다
const pad2 = (n: number) => String(n).padStart(2, '0');
const MINUTES = Array.from({ length: 12 }, (_, i) => i * 5);
export function TimeSelect({ value, onChange, label, disabled }: { value: string; onChange: (v: string) => void; label: string; disabled?: boolean }) {
  const [h = 9, m = 0] = value.split(':').map(Number);
  const pm = h >= 12;
  const hour12 = h % 12 || 12;
  const set = (nextPm: boolean, nextHour12: number, nextMin: number) =>
    onChange(`${pad2((nextHour12 % 12) + (nextPm ? 12 : 0))}:${pad2(nextMin)}`);
  // 예전에 5분 단위가 아닌 값으로 저장됐으면 그 값도 고를 수 있게 남긴다
  const minutes = MINUTES.includes(m) ? MINUTES : [...MINUTES, m].sort((a, b) => a - b);
  return (
    <span className="ui-time" role="group" aria-label={label}>
      <select aria-label={`${label} 오전/오후`} value={pm ? 'pm' : 'am'} disabled={disabled} onChange={(e) => set(e.target.value === 'pm', hour12, m)}>
        <option value="am">오전</option>
        <option value="pm">오후</option>
      </select>
      <select aria-label={`${label} 시`} value={hour12} disabled={disabled} onChange={(e) => set(pm, Number(e.target.value), m)}>
        {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}시</option>)}
      </select>
      <select aria-label={`${label} 분`} value={m} disabled={disabled} onChange={(e) => set(pm, hour12, Number(e.target.value))}>
        {minutes.map((n) => <option key={n} value={n}>{pad2(n)}분</option>)}
      </select>
    </span>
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

export function Markdown({ markdown, resolveAsset }: { markdown: string; resolveAsset?: (key: string) => string | undefined }) {
  return (
    <div className="ui-markdown">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath, remarkMark]}
        rehypePlugins={[[rehypeKatex, { throwOnError: false, strict: false }]]}
        urlTransform={(url) => (url.startsWith('fig:') ? url : defaultUrlTransform(url))}
        components={{
          img: ({ src, alt }) => {
            const key = typeof src === 'string' && src.startsWith('fig:') ? src.slice(4) : null;
            const resolved = key ? resolveAsset?.(key) : src;
            if (!resolved) return <span className="ui-missing-figure">[그림 없음: {alt || key}]</span>;
            return <img src={resolved} alt={alt ?? ''} loading="lazy" />;
          },
        }}
      >
        {stripCites(markdown)}
      </ReactMarkdown>
    </div>
  );
}
