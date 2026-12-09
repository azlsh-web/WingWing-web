import type { Asset, Material } from '../../../../types/schema';
import { ReadingPiece } from '../../notes/ReadingPiece';
import { supplementLabel } from '../../notes/content';
import type { MapBoard } from './mapLayout';
import './BoardReading.css';

/** 게시판 글: 개념 화면과 같은 부품으로 항목과 고른 쌤의 풀어 설명을 읽는다 */
export function BoardReading({ board, materials = [], assets = [], urls }: {
  board: MapBoard; materials?: Material[]; assets?: Asset[]; urls: Map<string, string>;
}) {
  const { node, nodeId } = board;
  const pieceProps = { assets, materials, urls, showSources: true };
  return <article className="board-reading" data-node={nodeId}>
    <header className="board-intro">
      <p className="board-location">{board.regionTitle}</p>
      <h2>{node.title}</h2>
      {node.out && <p>{node.out}</p>}
    </header>
    {node.game?.why && <section className="board-note board-game-why">
      <h3>왜 배울까?</h3>
      <p>{node.game.why}</p>
    </section>}
    {node.readings.map(({ block, rev, supplements }) => <section key={block.id} className="board-item">
      <ReadingPiece rev={rev} {...pieceProps} concept />
      {supplements.map((s) => <aside className="board-note" key={s.block.id}>
        <h3>{supplementLabel(s.block)}</h3>
        <ReadingPiece rev={s.rev} {...pieceProps} />
      </aside>)}
    </section>)}
    {!!board.unitSummary?.length && <section className="board-item board-unit-summary">
      <h3>1쪽 정리</h3>
      <ul>{board.unitSummary.map((point, index) => <li key={index}>{point}</li>)}</ul>
    </section>}
  </article>;
}
