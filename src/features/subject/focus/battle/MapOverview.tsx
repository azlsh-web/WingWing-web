import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { ArrowLeft, ChevronRight, MoveUpRight, X } from 'lucide-react';
import type { MapBranch } from './conceptMap';
import type { MapBoard, TopDownWorld } from './mapLayout';
import type { MemoryMark } from './memory';
import { MemoryPips } from './MemoryPips';
import './MapOverview.css';


export function MapOverview({ world, marks, onClose, onTravel, onOpenBoard, onReturnToPlaza }: {
  world: TopDownWorld;
  marks?: ReadonlyMap<string, MemoryMark>;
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
  // 기억 기록이 있는 개념만 표시한다. 기록 없이 예전에 깨 둔 개념(첫 점검)은 복습 창에서만 알려 준다 — 지도가 한꺼번에 주황색이 되지 않게
  const markOf = (nodeId: string) => { const mark = marks?.get(nodeId); return mark && mark.box > 0 ? mark : undefined; };
  const hasMarks = world.boards.some((board) => markOf(board.nodeId));
  const dueByBranch = new Map<MapBranch, number>();
  if (marks) for (const board of world.boards) {
    const group = byUnit.get(board.unitId);
    if (group && markOf(board.nodeId)?.due) dueByBranch.set(group, (dueByBranch.get(group) ?? 0) + 1);
  }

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
            const mark = markOf(board.nodeId);
            const dim = !selection || group === selection ? 1 : 0.33;
            const ring = mark?.misconception ? 'is-misconception' : mark?.due ? 'is-due' : mark?.state === 'solid' ? 'is-solid' : null;
            const note = mark?.misconception ? ' · 확신하고 틀림' : mark?.due ? ' · 복습할 때' : mark?.state === 'solid' ? ' · 단단함' : '';
            return <g key={board.nodeId} opacity={dim}>
              {ring && <circle cx={board.x} cy={board.y} r={marker * 0.82} className={`mm-overview-ring ${ring}`} vectorEffect="non-scaling-stroke" />}
              <circle cx={board.x} cy={board.y} r={marker * 0.46} fill={group?.color}><title>{`${board.node.title}${note}`}</title></circle>
            </g>;
          })}
          {world.branches.map((branch) => <circle key={branch.id} cx={branch.x} cy={branch.y} r={marker} fill={branch.color} opacity={!selection || branch === selection ? 1 : 0.45}><title>{branch.title}</title></circle>)}
          <circle cx={world.spawnX} cy={world.spawnY} r={marker * 1.15} className="mm-overview-plaza"><title>장 광장</title></circle>
          <circle cx={world.finalPortal.x} cy={world.finalPortal.y} r={marker * 1.15} className="mm-overview-boss"><title>{world.finalPortal.title}</title></circle>
        </svg>
        <div className="mm-overview-legend">
          <span><i className="mm-overview-plaza-dot" aria-hidden />장 광장</span>
          <span><i className="mm-overview-boss-dot" aria-hidden />장 보스</span>
          <span><i className="mm-overview-link-key" aria-hidden />개념 사이 연결</span>
          {hasMarks && <>
            <span><i className="mm-overview-ring-key is-due" aria-hidden />복습할 때</span>
            <span><i className="mm-overview-ring-key is-misconception" aria-hidden />확신하고 틀림</span>
            <span><i className="mm-overview-ring-key is-solid" aria-hidden />단단함</span>
          </>}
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
              <ul>{boards.map((board) => {
                const mark = markOf(board.nodeId);
                return <li key={board.nodeId}>
                  <button type="button" className={mark ? 'has-mark' : undefined} onClick={() => onOpenBoard(board)}>
                    <span>{board.node.title}</span>
                    {mark && <span className="mm-overview-memory">
                      {mark.misconception ? <em className="is-misconception">착각</em> : mark.due ? <em className="is-due">복습</em> : null}
                      {mark.box > 0 && <MemoryPips box={mark.box} tone={mark.state} />}
                    </span>}
                    <ChevronRight size={14} aria-hidden />
                  </button>
                </li>;
              })}</ul>
            </section>;
          })}
        </div>
      </section> : <nav className="mm-overview-branches" aria-label="주제별 갈림길">
        {world.branches.map((branch) => <button type="button" key={branch.id} className={dueByBranch.has(branch) ? 'has-due' : undefined} onClick={() => setSelection(branch)}>
          <span className="mm-overview-key" style={{ backgroundColor: branch.color }} aria-hidden />
          <span>{branch.title}</span>
          {dueByBranch.has(branch) && <em className="mm-overview-due-count">복습 {dueByBranch.get(branch)}</em>}
          <ChevronRight size={16} aria-hidden />
        </button>)}
        <button className="mm-overview-return" type="button" onClick={onReturnToPlaza}>장 광장으로 이동<MoveUpRight size={14} aria-hidden /></button>
      </nav>}
    </div>
  </section>;
}
