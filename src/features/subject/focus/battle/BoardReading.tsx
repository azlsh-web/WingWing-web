import type { Asset, Material } from '../../../../types/schema';
import { Markdown } from '../../../../ui';
import { ReadingPiece } from '../../notes/ReadingPiece';
import { supplementLabel } from '../../notes/content';
import type { MapBoard } from './mapLayout';
import type { BattleQuestion } from './types';
import './BoardReading.css';

/** 게시판 글: 개념 화면과 같은 부품으로 항목과 고른 쌤의 풀어 설명을 읽는다 */
export function BoardReading({ board, materials = [], assets = [], urls, related = [], onOpenRelated, missed = [] }: {
  board: MapBoard; materials?: Material[]; assets?: Asset[]; urls: Map<string, string>;
  /** 오답 노트: 이 개념에서 전에 틀린 OX. 답은 접어 두고, 다시 떠올려 본 뒤 펼쳐 확인한다 */
  missed?: readonly BattleQuestion[];
  related?: { board: MapBoard; label: string }[];
  onOpenRelated?: (board: MapBoard) => void;
}) {
  const { node, nodeId } = board;
  const pieceProps = { assets, materials, urls, showSources: true };
  return <article className="board-reading" data-node={nodeId}>
    <header className="board-intro">
      <p className="board-location">{board.regionTitle}</p>
      <h2>{node.title}</h2>
      {node.out && <p>{node.out}</p>}
    </header>
    {missed.length > 0 && <section className="board-missed" aria-label="전에 틀린 문제">
      <h3>전에 틀린 문제</h3>
      <p className="board-missed-guide">글을 읽기 전에 O인지 X인지 먼저 떠올려 보고, 펼쳐서 확인해 보세요.</p>
      <ul>{missed.map((question) => <li key={question.id}>
        <p className="board-missed-prompt"><Markdown inline markdown={question.prompt} /></p>
        <details>
          <summary>정답과 해설 보기</summary>
          <p><strong className={question.answer ? 'is-o' : 'is-x'}>{question.answer ? 'O' : 'X'}</strong> <Markdown inline markdown={question.explanation} /></p>
        </details>
      </li>)}</ul>
    </section>}
    {node.game?.why && <section className="board-note board-game-why">
      <h3>왜 배울까?</h3>
      <p>{node.game.why}</p>
    </section>}
    {related.length > 0 && onOpenRelated && <section className="board-related">
      <h3>연결된 개념</h3>
      <ul>{related.map(({ board: neighbor, label }) => <li key={neighbor.nodeId}>
        <button type="button" onClick={() => onOpenRelated(neighbor)}>
          <strong>{neighbor.node.title}</strong>
          <span>{label}</span>
        </button>
      </li>)}</ul>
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
