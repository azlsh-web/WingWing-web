/* eslint-disable react-refresh/only-export-components -- 공용 부품 묶음 */
/**
 * 공용 UI 부품. 이름과 props는 계약(Lead), 모양은 C1이 다듬는다.
 */
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import ReactMarkdown, { defaultUrlTransform } from 'react-markdown';
import remarkGfm from 'remark-gfm';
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

// ── Badge (숙련도)
export function MasteryBadge({ stat }: { stat: MasteryStat | undefined }) {
  if (!stat || stat.status === 'empty') return <span className="ui-badge empty" aria-label="문제 없음">–</span>;
  const total = stat.correct + stat.wrong + stat.unsolved;
  const pct = Math.round((stat.correct / total) * 100);
  const icon = stat.status === 'warn' ? '⚠️ ' : stat.status === 'done' ? '✅ ' : '';
  const label = `정답 ${stat.correct}, 오답 ${stat.wrong}, 미풀이 ${stat.unsolved}`;
  return <span className={`ui-badge ${stat.status}`} title={label} aria-label={label}>{icon}{pct}%</span>;
}

// ── Markdown (HTML은 렌더링하지 않는다. ![설명](fig:key), ==형광펜== 지원)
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
        remarkPlugins={[remarkGfm, remarkMark]}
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
        {markdown}
      </ReactMarkdown>
    </div>
  );
}
