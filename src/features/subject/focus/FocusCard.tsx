/** 개념 노드 하나: 브릿지 → 제목 · 문제 → 모양(layout) → 함정 → 비유 */
import { memo, useState, type MouseEvent, type ReactNode } from 'react';
import { ArrowDown, Check, Lightbulb, PawPrint, Swords, TriangleAlert } from 'lucide-react';
import { Markdown } from '../../../ui';
import { Blank, FocusText } from './blank';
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

/** 빈 곳을 눌렀을 때만 — 안의 가린 답 · 링크를 누른 것과 글을 끌어 고른 것은 뺀다 */
const plainClick = (e: MouseEvent) => !(e.target instanceof Element && e.target.closest('button, a, [role="button"]')) && !window.getSelection()?.toString();

type StepProps = { /** 지금 스텝 (-1 = 이 노드가 아님) */ step: number; /** 스텝이 있는 노드만 */ onStep?: (i: number) => void };

function Items({ items, resolve, step, onStep }: { items?: FocusItem[]; resolve: Resolve } & StepProps) {
  if (!items?.length) return null;
  return (
    <ol className="fm-items">
      {items.map((item, i) => (
        <li key={i} className={onStep && 'fm-stepper'} data-step={onStep && i} aria-current={step === i ? 'step' : undefined} onClick={onStep && ((e) => { if (plainClick(e)) onStep(i); })}>
          {onStep ? <button type="button" className="fm-item-no" aria-label={`${circled(i)} 설명 보기`} onClick={() => onStep(i)}>{circled(i)}</button> : <span className="fm-item-no" aria-hidden>{circled(i)}</span>}
          <div>
            {item.cue ? <b><Cue text={item.text} /></b> : <FocusText text={item.text} whole="auto" resolve={resolve} />}
            {item.sub && <ul className="fm-sub">{item.sub.map((s, k) => <li key={k}><FocusText text={s} whole="auto" resolve={resolve} /></li>)}</ul>}
          </div>
        </li>
      ))}
    </ol>
  );
}

export function FocusTable({ corner, head, rows, caption, kind, resolve }: { corner?: string; head: string[]; rows: FocusRow[]; caption?: string; kind: 'matrix' | 'compare'; resolve: Resolve }) {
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

function Body({ node, resolve, step, onStep }: { node: FocusNode; resolve: Resolve } & StepProps) {
  switch (node.layout) {
    case 'matrix': return <><FocusTable kind="matrix" corner={node.corner} head={node.cols} rows={node.rows} caption={node.caption} resolve={resolve} /><Items items={node.items} resolve={resolve} step={step} onStep={onStep} /></>;
    case 'compare': return <><FocusTable kind="compare" corner={node.corner} head={node.targets} rows={node.rows} caption={node.caption} resolve={resolve} /><Items items={node.items} resolve={resolve} step={step} onStep={onStep} /></>;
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
      <Items items={node.items} resolve={resolve} step={step} onStep={onStep} />
    </>;
    case 'hier-svg': return <Items items={node.items} resolve={resolve} step={step} onStep={onStep} />;
  }
}

export const FocusCard = memo(function FocusCard({ node, urls, myTraps, current, count, o, peek, x, onOpen, step, onStep, battle }: {
  node: FocusNode;
  urls: Map<string, string>;
  /** 내가 틀린 선지의 해설 (TRAP_SEP로 이은 글 — 같은 값이면 다시 그리지 않게) */
  myTraps: string;
  current: boolean;
  count: number;
  onOpen: (id: string) => void;
  /** 지금 스텝 (-1 = 다른 노드) */
  step: number;
  onStep: (id: string, i: number) => void;
  /** 치탁 개념 소보스전 진입 정보 (선택) */
  battle?: { cleared: boolean; onStart: () => void };
} & Tally) {
  const resolve = (key: string) => urls.get(key);
  const pick = node.stepTalks ? (i: number) => onStep(node.id, i) : undefined;
  const trapStep = node.items?.length ?? 0;
  const traps = [...(node.traps ?? []), ...(myTraps ? myTraps.split(TRAP_SEP) : [])];
  return (
    <article className={`fm-card is-${node.layout}${node.diagrams?.some((d) => d.kind === 'shapes') ? ' has-shapes' : ''}${node.stepTalks ? ' is-made' : ''}${step >= 0 ? ' is-active' : ''}${current ? ' current' : ''}`} data-focus-id={node.id}>
      <Slot label="브릿지" icon={<PawPrint size={14} aria-hidden />} text={node.bridge} resolve={resolve} />
      {node.topic && <div className="fm-topic"><Cue text={node.topic} /></div>}
      <header className="fm-card-head">
        <h3><Cue text={node.title} /></h3>
        {node.out && <span className="fm-out" role="img" title={node.out} aria-label={node.out}>⊘</span>}
        {battle && (
          <button type="button" className={`fm-battle-btn${battle.cleared ? ' is-cleared' : ''}`} onClick={battle.onStart} aria-label={battle.cleared ? 'OX 대결 완료 · 다시 도전' : 'OX 대결 도전'}>
            {battle.cleared ? <><Check size={13} aria-hidden /> 완료</> : <><Swords size={13} aria-hidden /> OX 대결</>}
          </button>
        )}
        <QuizButton id={node.id} count={count} o={o} peek={peek} x={x} onOpen={onOpen} />
      </header>
      {node.summary && <div className="fm-summary"><FocusText text={node.summary} resolve={resolve} /></div>}
      <div className="fm-body">
        <Diagram node={node} urls={urls} />
        <div className="fm-main">
          <Body node={node} resolve={resolve} step={step} onStep={pick} />
          {node.extra && <Blank block><div className="fm-extra"><Markdown markdown={node.extra} resolveAsset={resolve} /></div></Blank>}
          {traps.length > 0 && <aside className={`fm-trap${pick && node.traps?.length ? ' fm-stepper' : ''}`} aria-label="시험 함정" data-step={pick && trapStep} aria-current={step === trapStep && pick ? 'step' : undefined} onClick={pick && node.traps?.length ? (e) => { if (plainClick(e)) pick(trapStep); } : undefined}>
            {pick && node.traps?.length ? <button type="button" className="fm-trap-no" aria-label="함정 설명 보기" onClick={() => pick(trapStep)}><TriangleAlert size={16} aria-hidden /></button> : <TriangleAlert size={16} aria-hidden />}
            <div>{node.stepTalks && <b>스톱! 여기 낚시 포인트.</b>}{traps.map((t, i) => <Markdown key={i} markdown={t} resolveAsset={resolve} />)}</div>
          </aside>}
        </div>
      </div>
      <Slot label="비유" icon={<Lightbulb size={14} aria-hidden />} text={node.analogy} resolve={resolve} />
    </article>
  );
});
