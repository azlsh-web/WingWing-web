import { Markdown } from '../../../../ui';
import type { Asset, Material } from '../../../../types/schema';
import { ReadingPiece } from '../../notes/ReadingPiece';
import { supplementLabel } from '../../notes/content';
import { Diagram } from '../Diagram';
import { FocusTable } from '../FocusCard';
import { FocusHideContext } from '../blankState';
import { REVISED_EXPLANATIONS } from './data/nodeExplanations';
import { CHAPTER_LESSONS } from './data/chapterLearning';
import { WorkedExample } from '../../notes/WorkedExample';
import type { NodeStudy } from './learning';
import type { MapBoard } from './mapLayout';
import './BoardReading.css';

export function BoardReading({ board, study, chapterNumber, materials = [], assets = [], urls, stepNotes, onOpen }: {
  board: MapBoard; study?: NodeStudy; chapterNumber: number; materials?: Material[]; assets?: Asset[];
  urls: Map<string, string>; stepNotes?: string[]; onOpen: (id: string) => void;
}) {
  const { node, nodeId } = board;
  const readings = node.readings ?? [];
  const resolve = (key: string) => urls.get(key);
  const pieceProps = { assets, materials, urls, showSources: true };
  // 필기에 이미 붙은 그림은 해당 항목에서만 보여 준다.
  const attached = new Set(readings.flatMap(({ rev }) => [
    ...rev.mediaKeys, ...Array.from(rev.markdown.matchAll(/!\[[^\]]*\]\(fig:([^)\s]+)\)/g), (m) => m[1]),
  ]));
  const diagrams = node.diagrams?.filter((d) => d.kind === 'fig'
    ? urls.has(d.key) && !attached.has(d.key)
    : !(nodeId === '7-early-evidence' && urls.has('bio-7-01')));
  const trapNotes = new Set(readings.flatMap((r) => r.supplements.map((s) => s.rev.markdown)));
  const traps = node.traps?.filter((trap) => !trapNotes.has(trap));
  return <FocusHideContext.Provider value={0}><article className="board-reading" data-node={nodeId}>
    <header className="board-intro">
      <p className="board-location">{board.regionTitle}</p>
      <h2>{node.title.replace(/\\/g, '')}</h2>
      {node.out && <p>{node.out}</p>}
      {study && <p className="board-lead">{REVISED_EXPLANATIONS[nodeId] ?? study.why}</p>}
    </header>
    {readings.map(({ block, rev, supplements }) => <section key={block.id} className="board-item">
      <ReadingPiece rev={rev} {...pieceProps} concept />
      {supplements.map((s) => <aside className="board-note" key={s.block.id}>
        <h3>{supplementLabel(s.block)}</h3>
        <ReadingPiece rev={s.rev} {...pieceProps} />
      </aside>)}
    </section>)}
    {diagrams?.map((diagram, i) => <figure className="board-diagram" key={i}>
      <Diagram node={{ ...node, diagrams: [diagram] }} urls={urls} />
      {diagram.kind === 'shapes' && <figcaption>{diagram.label}</figcaption>}
    </figure>)}
    {node.layout === 'matrix' && <FocusTable kind="matrix" head={node.cols} rows={node.rows} corner={node.corner} caption={node.caption} resolve={resolve} />}
    {node.layout === 'compare' && <FocusTable kind="compare" head={node.targets} rows={node.rows} corner={node.corner} caption={node.caption} resolve={resolve} />}
    {!trapNotes.size && (stepNotes?.length ? stepNotes : node.stepTalks)?.map((line, i) =>
      line && <Markdown key={i} markdown={line} resolveAsset={resolve} />)}
    {!readings.length && !stepNotes?.length && !node.stepTalks?.length &&
      [node.summary, node.extra, ...(node.items ?? []).flatMap((it) => [it.text, ...(it.sub ?? [])])].map((line, i) =>
        line && <Markdown key={i} markdown={line} resolveAsset={resolve} />)}
    {CHAPTER_LESSONS[chapterNumber]?.caseNodeId === nodeId && <WorkedExample chapter={chapterNumber} rev={readings.find((item) => item.rev.sources?.length)?.rev} materials={materials} />}
    {!!traps?.length && <aside className="board-check"><h3>헷갈리기 쉬운 점</h3>
      {traps.map((trap, i) => <Markdown key={i} markdown={trap} resolveAsset={resolve} />)}
    </aside>}
    {!!study?.relations.length && <nav className="board-related" aria-label="연결된 개념">
      <h3>이어서 읽기</h3>
      {study.relations.map((r) => <p key={r.nodeId + r.label}>{r.label} · <button type="button" onClick={() => onOpen(r.nodeId)}>{r.title}</button></p>)}
    </nav>}
  </article></FocusHideContext.Provider>;
}
