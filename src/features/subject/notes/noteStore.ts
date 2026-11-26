/**
 * 포스트잇 창 하나: 본문 문구(점선 밑줄) 바로 옆, 또는 단원 제목 📝 옆에 뜬다.
 * 여는 곳(밑줄 누르기·펜툴 [포스트잇으로]·제목 📝)과 그리는 곳(NotePop)이 서로 다른 컴포넌트라 작은 저장소로 잇는다.
 * - anchor가 있으면: 그 문구에 붙은 포스트잇들. adding이면 빈 입력칸을 연다(적기 전에는 저장하지 않는다).
 * - anchor가 없으면: 그 단원의 문구 없는 포스트잇(＋로 붙인 것, 본문을 다시 써서 문구를 못 찾는 것).
 */
import { useSyncExternalStore } from 'react';
import type { Id, NoteAnchor } from '../../../types/schema';

export type NotePopState = { nodeId: Id; anchor?: NoteAnchor; adding?: boolean };

const store = <T,>(initial: T) => {
  let value = initial;
  const listeners = new Set<() => void>();
  const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
  return {
    get: () => value,
    set: (next: T) => { value = next; listeners.forEach((l) => l()); },
    use: () => useSyncExternalStore(subscribe, () => value),
  };
};

const pop = store<NotePopState | null>(null);
export const openNotePop = (next: NotePopState | null) => pop.set(next);
export const useNotePop = pop.use;

/** 본문에서 문구를 찾아 밑줄을 그린 포스트잇 id (NoteAnchors가 채운다). 여기 없는 내 포스트잇은 단원 제목 📝로 모인다 */
const placed = store<ReadonlySet<Id>>(new Set());
export const setPlacedNotes = (ids: ReadonlySet<Id>) => {
  const prev = placed.get();
  if (prev.size === ids.size && [...ids].every((id) => prev.has(id))) return; // 같으면 다시 그리지 않는다
  placed.set(ids);
};
export const usePlacedNotes = placed.use;

export const sameAnchor = (a: NoteAnchor, b: { blockId?: Id; quote?: string; occurrence?: number }) =>
  a.blockId === b.blockId && a.quote === b.quote && a.occurrence === b.occurrence;
