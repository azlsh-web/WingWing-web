/** 개념 노드 하나: 브릿지 → 제목 · 문제 → 모양(layout) → 함정 → 비유 */
import { memo, useState, type ReactNode } from 'react';
import { ArrowDown, Lightbulb, PawPrint, TriangleAlert } from 'lucide-react';
import { Markdown } from '../../../ui';
import { Blank, FocusText } from './blank';
import { Chitak } from './Chitak';
import { TRAP_SEP, type Tally } from './build';
import { Diagram } from './Diagram';
import { circled } from './text';
import type { FocusItem, FocusNode, FocusRow } from './types';

type Resolve = (key: string) => string | undefined;
const SYMBOL = { o: 'O', peek: '△', x: 'X' } as const;

export function QuizButton({ id, count, o, peek, x, onOpen }: { id: string; count: number; onOpen: (id: string) => void } & Tally) {
  if (!count) return null;
  const marks = ([['o', o], ['peek', peek], ['x', x]] as const).filter(([, n]) => n > 0);
  return (
    <button type="button" className="fm-quiz" data-quiz-of={id} onClick={() => onOpen(id)} aria-label={`문제 ${count}${marks.map(([k, n]) => ` ${SYMBOL[k]} ${n}`).join('')}`}>
      문제 {count}
      {marks.map(([k, n]) => <span key={k} className={`fm-mark ${k}`} aria-hidden>{SYMBOL[k]}{n}</span>)}
    </button>
  );
}

/** 자동 변환 노드의 브릿지 · 비유: 눌러 여닫는 자리 */
function Slot({ label, icon, text, resolve }: { label: string; icon: ReactNode; text?: string; resolve: Resolve }) {
  const [open, setOpen] = useState(false);
  if (!text) return null;
  return (
    <div className="fm-slot">
      <button type="button" className="fm-slot-btn" aria-expanded={open} onClick={() => setOpen(!open)}>{icon}{label}</button>
      {open && <div className="fm-slot-body"><Markdown markdown={text} resolveAsset={resolve} /></div>}
    </div>
  );
}

/** 제목 · 표의 열과 줄 이름은 실마리라 가리지 않는다 */
const Cue = ({ text }: { text: string }) => <span className="fm-text"><Markdown markdown={text} /></span>;

/** 치탁이 먼저 보라고 한 ①②③ */
const lookAt = (talk?: string) => { const m = talk && /[①②③]/.exec(talk); return m ? m[0].charCodeAt(0) - 0x2460 : -1; };

function Items({ items, resolve, look = -1 }: { items?: FocusItem[]; resolve: Resolve; look?: number }) {
  if (!items?.length) return null;
  return (
    <ol className="fm-items">
      {items.map((item, i) => (
        <li key={i} className={i === look ? 'is-look' : undefined}>
          <span className="fm-item-no" aria-hidden>{circled(i)}</span>
          <div>
            {item.cue ? <b><Cue text={item.text} /></b> : <FocusText text={item.text} whole="auto" resolve={resolve} />}
            {item.sub && <ul className="fm-sub">{item.sub.map((s, k) => <li key={k}><FocusText text={s} whole="auto" resolve={resolve} /></li>)}</ul>}
          </div>
        </li>
      ))}
    </ol>
  );
}

function Table({ corner, head, rows, caption, kind, resolve }: { corner?: string; head: string[]; rows: FocusRow[]; caption?: string; kind: 'matrix' | 'compare'; resolve: Resolve }) {
  const labeled = rows.some((r) => r.label);
  return (
    <div className="fm-table-wrap">
      <table className={`fm-table is-${kind}`}>
        {caption && <caption><Cue text={caption} /></caption>}
        <thead><tr>{labeled && (corner ? <th scope="col"><Cue text={corner} /></th> : <td />)}{head.map((h, i) => <th key={i} scope="col"><Cue text={h} /></th>)}</tr></thead>
        <tbody>{rows.map((r, i) => (
          <tr key={i}>
            {labeled && <th scope="row"><Cue text={r.label} /></th>}
            {head.map((_, k) => <td key={k}><FocusText text={r.values[k] ?? ''} whole="always" resolve={resolve} /></td>)}
          </tr>
        ))}</tbody>
      </table>
    </div>
  );
}

function Body({ node, resolve }: { node: FocusNode; resolve: Resolve }) {
  const look = lookAt(node.talk);
  switch (node.layout) {
    case 'matrix': return <><Table kind="matrix" corner={node.corner} head={node.cols} rows={node.rows} caption={node.caption} resolve={resolve} /><Items items={node.items} resolve={resolve} look={look} /></>;
    case 'compare': return <><Table kind="compare" corner={node.corner} head={node.targets} rows={node.rows} caption={node.caption} resolve={resolve} /><Items items={node.items} resolve={resolve} look={look} /></>;
    case 'flow-svg': return <>
      {node.flows.map((steps, f) => (
        <ol key={f} className="fm-flow">
          {steps.map((s, i) => (
            <li key={i}>
              {i > 0 && <ArrowDown size={14} aria-hidden />}
              <span className="fm-step"><b aria-hidden>{i + 1}</b><span><FocusText text={s} whole="always" resolve={resolve} /></span></span>
            </li>
          ))}
        </ol>
      ))}
      <Items items={node.items} resolve={resolve} look={look} />
    </>;
    case 'hier-svg': return <Items items={node.items} resolve={resolve} look={look} />;
  }
}

export const FocusCard = memo(function FocusCard({ node, urls, myTraps, current, count, o, peek, x, onOpen, onNext }: {
  node: FocusNode;
  urls: Map<string, string>;
  /** 내가 틀린 선지의 해설 (TRAP_SEP로 이은 글 — 같은 값이면 다시 그리지 않게) */
  myTraps: string;
  current: boolean;
  count: number;
  onOpen: (id: string) => void;
  /** 다음 노드로 (마지막이면 없음) */
  onNext?: (id: string) => void;
} & Tally) {
  const resolve = (key: string) => urls.get(key);
  const traps = [...(node.traps ?? []), ...(myTraps ? myTraps.split(TRAP_SEP) : [])];
  return (
    <article className={`fm-card is-${node.layout}${node.diagrams?.some((d) => d.kind === 'shapes') ? ' has-shapes' : ''}${node.talk ? ' is-made' : ''}${current ? ' current' : ''}`} data-focus-id={node.id} tabIndex={-1}>
      <Slot label="브릿지" icon={<PawPrint size={14} aria-hidden />} text={node.bridge} resolve={resolve} />
      {node.topic && <div className="fm-topic"><Cue text={node.topic} /></div>}
      <header className="fm-card-head">
        <h3><Cue text={node.title} /></h3>
        {node.out && <span className="fm-out" role="img" title={node.out} aria-label={node.out}>⊘</span>}
        <QuizButton id={node.id} count={count} o={o} peek={peek} x={x} onOpen={onOpen} />
      </header>
      {node.talk && <Chitak text={node.talk} />}
      {node.summary && <div className="fm-summary"><FocusText text={node.summary} resolve={resolve} /></div>}
      <div className="fm-body">
        <Diagram node={node} urls={urls} />
        <div className="fm-main">
          <Body node={node} resolve={resolve} />
          {node.extra && <Blank block><div className="fm-extra"><Markdown markdown={node.extra} resolveAsset={resolve} /></div></Blank>}
          {traps.length > 0 && <aside className="fm-trap" aria-label="시험 함정">
            <TriangleAlert size={16} aria-hidden />
            <div>{node.talk && <b>스톱! 여기 낚시 포인트.</b>}{traps.map((t, i) => <Markdown key={i} markdown={t} resolveAsset={resolve} />)}</div>
          </aside>}
        </div>
      </div>
      <Slot label="비유" icon={<Lightbulb size={14} aria-hidden />} text={node.analogy} resolve={resolve} />
      {node.next && <Chitak text={node.next} next={onNext && { label: '다음 개념으로', onClick: () => onNext(node.id) }} />}
    </article>
  );
});
