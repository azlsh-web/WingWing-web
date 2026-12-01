import { useRef, useState, type PointerEvent } from 'react';
import type { MarkColor } from '../../../types/schema';
import { isTap, TAP_MOVE, type Press } from './noteTap';
import { zoomOf } from './noteUnits';
import './NotePin.css';

type Point = { x: number; y: number };
type Gesture = Press & { id: number; moved: boolean };

const STEPS: Record<string, Point> = {
  ArrowUp: { x: 0, y: -12 }, ArrowDown: { x: 0, y: 12 },
  ArrowLeft: { x: -12, y: 0 }, ArrowRight: { x: 12, y: 0 },
};

const pressAt = (e: PointerEvent): Press => ({ x: e.clientX, y: e.clientY, t: e.timeStamp });

/**
 * 눌러 펼친 뒤 브라우저가 이어 보내는 click 하나를 삼킨다 — 펼친 종이(가장자리에서 안쪽으로 밀린 종이의 − 접기 버튼 등)가
 * 손가락·마우스 자리에 오면 그 click이 방금 편 종이를 바로 접어 버린다(폰 오른쪽 끝에서 실제로 일어남).
 */
function swallowNextClick() {
  const stop = (e: Event) => { e.preventDefault(); e.stopPropagation(); done(); };
  // click이 안 오는 경우(누른 버튼이 사라짐 등)엔 다음 누르기부터는 그대로 둔다
  const done = () => {
    document.removeEventListener('click', stop, true);
    document.removeEventListener('pointerdown', done, true);
    window.clearTimeout(timer);
  };
  const timer = window.setTimeout(done, 600);
  document.addEventListener('click', stop, true);
  document.addEventListener('pointerdown', done, true);
}

export function NotePin({ at, ids, names, colors, onOpen, limitDrag, onMove }: {
  at: Point;
  ids: string[];
  names: string[];
  colors: MarkColor[];
  onOpen: () => void;
  /** 끈 거리를 여유 규칙 안으로 맞춘 거리 (NoteBoard — fitBox) */
  limitDrag: (dx: number, dy: number) => Point;
  onMove: (dx: number, dy: number) => void;
}) {
  const gesture = useRef<Gesture | null>(null);
  const [drag, setDrag] = useState<Point | null>(null);

  function cancel() {
    gesture.current = null;
    setDrag(null);
  }

  function offset(e: PointerEvent<HTMLButtonElement>) {
    const down = gesture.current;
    if (!down || down.id !== e.pointerId) return;
    const delta = { x: e.clientX - down.x, y: e.clientY - down.y };
    down.moved ||= Math.hypot(delta.x, delta.y) >= TAP_MOVE;
    // 화면에서 끈 거리 → 본문 px (글자 크기 zoom이 걸린 본문 안이라 그대로 쓰면 배율만큼 덜·더 간다)
    const z = zoomOf(e.currentTarget);
    delta.x /= z;
    delta.y /= z;
    return { down, at: limitDrag(delta.x, delta.y) };
  }

  return (
    <button type="button" className="note-pin" data-dragging={drag ? '' : undefined}
      style={{ left: at.x, top: at.y, translate: drag ? drag.x + 'px ' + drag.y + 'px' : undefined }}
      data-note={ids.join(',')} aria-expanded={false}
      aria-label={'포스트잇 ' + ids.length + '장 펴기' + (names[0] ? ' · ' + names[0] : '')}
      aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight"
      title={(names.join(' · ') || '포스트잇') + ' — 끌거나 방향키로 옮기기'}
      onPointerDown={(e) => {
        if (!e.isPrimary || e.button !== 0) return;
        gesture.current = { ...pressAt(e), id: e.pointerId, moved: false };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        const move = offset(e);
        if (move?.down.moved) setDrag(move.at);
      }}
      onPointerUp={(e) => {
        const move = offset(e);
        if (!move) return;
        cancel();
        if (move.down.moved) onMove(move.at.x, move.at.y);
        else if (isTap(move.down, pressAt(e))) { swallowNextClick(); onOpen(); }
      }}
      onPointerCancel={cancel}
      onLostPointerCapture={cancel}
      onClick={(e) => { if (e.detail === 0) onOpen(); }}
      onKeyDown={(e) => {
        if (e.altKey || e.ctrlKey || e.metaKey) return;
        const delta = STEPS[e.key];
        if (!delta) return;
        e.preventDefault();
        const at = limitDrag(delta.x, delta.y);
        onMove(at.x, at.y);
      }}>
      {colors.slice(0, 3).map((color, i) => (
        <i key={i} className={'paper-' + color} style={{ zIndex: 3 - i, translate: i ? (i * 2) + 'px ' + (i * 2) + 'px' : undefined }} />
      ))}
    </button>
  );
}
