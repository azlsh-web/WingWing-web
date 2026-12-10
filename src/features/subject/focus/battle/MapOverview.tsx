import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { ArrowLeft, ChevronRight, MoveUpRight, X } from 'lucide-react';
import type { MapBranch } from './conceptMap';
import type { MapBoard, TopDownWorld } from './mapLayout';
import './MapOverview.css';

export function MapOverview({ world, onClose, onTravel, onOpenBoard, onReturnToPlaza }: {
  world: TopDownWorld;
  onClose: () => void;
  onTravel: (branch: MapBranch) => void;
  onOpenBoard: (board: MapBoard) => void;
  onReturnToPlaza: () => void;
}) {
  const close = useRef<HTMLButtonElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const [selection, setSelection] = useState<MapBranch | null>(null);
  useEffect(() => (selection ? back : close).current?.focus(), [selection]);

  const byUnit = new Map(world.branches.flatMap((branch) => branch.unitIds.map((id) => [id, branch] as const)));
  const unitsByBoard = new Map(world.boards.map((board) => [board.nodeId, board.unitId]));
  const marker = Math.max(world.width, world.height) * 0.011;

  function keepFocus(event: KeyboardEvent<HTMLElement>) {
    if (event.key !== 'Tab') return;
    const buttons = event.currentTarget.querySelectorAll('button');
    const end = event.shiftKey ? buttons[0] : buttons[buttons.length - 1];
    if (document.activeElement !== end) return;
    event.preventDefault();
    (event.shiftKey ? buttons[buttons.length - 1] : buttons[0])?.focus();
  }

  return <section className="mm-overview" role="dialog" aria-modal="true" aria-label="장 전체 지도" onPointerDown={(event) => event.stopPropagation()} onKeyDown={keepFocus}>
    <header>
      <h2>{world.chapterNumber}장 · 전체 지도</h2>
      <button ref={close} type="button" className="mm-vn-close" onClick={onClose} aria-label="전체 지도 닫기"><X size={16} aria-hidden /></button>
    </header>
    <div className="mm-overview-content">
      <div className="mm-overview-diagram">
        <svg viewBox={`0 0 ${world.width} ${world.height}`} aria-label="주 광장과 주제별 갈림길, 개념을 잇는 길" role="img">
          {world.edges.map((edge) => {
            const fromUnit = unitsByBoard.get(edge.fromId);
            const toUnit = unitsByBoard.get(edge.toId);
            const fromBranch = fromUnit && byUnit.get(fromUnit);
            const toBranch = toUnit && byUnit.get(toUnit);
            const connectsSelection = selection && (fromBranch === selection || toBranch === selection);
            const showRelation = edge.relation && (selection ? connectsSelection : fromUnit !== toUnit);
            return <polyline key={edge.id} points={edge.roadSamples.map(([x, y]) => `${x},${y}`).join(' ')} className={showRelation ? 'mm-overview-relation' : 'mm-overview-route'} opacity={selection && !connectsSelection ? 0.55 : 1} vectorEffect="non-scaling-stroke">
              {edge.relation && <title>{edge.relation}</title>}
            </polyline>;
          })}
          {world.boards.map((board) => {
            const group = byUnit.get(board.unitId);
            return <circle key={board.nodeId} cx={board.x} cy={board.y} r={marker * 0.46} fill={group?.color} opacity={!selection || group === selection ? 1 : 0.33}><title>{board.node.title}</title></circle>;
          })}
          {world.branches.map((branch) => <circle key={branch.id} cx={branch.x} cy={branch.y} r={marker} fill={branch.color} opacity={!selection || branch === selection ? 1 : 0.45}><title>{branch.title}</title></circle>)}
          <circle cx={world.spawnX} cy={world.spawnY} r={marker * 1.15} className="mm-overview-plaza"><title>장 광장</title></circle>
          <circle cx={world.finalPortal.x} cy={world.finalPortal.y} r={marker * 1.15} className="mm-overview-boss"><title>{world.finalPortal.title}</title></circle>
        </svg>
        <div className="mm-overview-legend">
          <span><i className="mm-overview-plaza-dot" aria-hidden />장 광장</span>
          <span><i className="mm-overview-boss-dot" aria-hidden />장 보스</span>
          <span><i className="mm-overview-link-key" aria-hidden />개념 사이 연결</span>
        </div>
      </div>
      {selection ? <section className="mm-overview-details" aria-label={selection.title}>
        <div className="mm-overview-actions">
          <button ref={back} type="button" onClick={() => setSelection(null)}><ArrowLeft size={14} aria-hidden />모든 갈림길</button>
          <button type="button" onClick={() => onTravel(selection)}>이 구역에서 걷기<MoveUpRight size={14} aria-hidden /></button>
        </div>
        <h3>{selection.title}</h3>
        <div className="mm-overview-units">
          {selection.unitIds.map((id) => {
            const boards = world.boards.filter((board) => board.unitId === id);
            return <section key={id}>
              <h4>{boards[0]?.regionTitle}</h4>
              <ul>{boards.map((board) => <li key={board.nodeId}>
                <button type="button" onClick={() => onOpenBoard(board)}><span>{board.node.title}</span><ChevronRight size={14} aria-hidden /></button>
              </li>)}</ul>
            </section>;
          })}
        </div>
      </section> : <nav className="mm-overview-branches" aria-label="주제별 갈림길">
        {world.branches.map((branch) => <button type="button" key={branch.id} onClick={() => setSelection(branch)}>
          <span className="mm-overview-key" style={{ backgroundColor: branch.color }} aria-hidden />
          <span>{branch.title}</span>
          <ChevronRight size={16} aria-hidden />
        </button>)}
        <button className="mm-overview-return" type="button" onClick={onReturnToPlaza}>장 광장으로 이동<MoveUpRight size={14} aria-hidden /></button>
      </nav>}
    </div>
  </section>;
}
