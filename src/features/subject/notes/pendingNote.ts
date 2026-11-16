/**
 * 펜툴 → 3열 포스트잇 사이의 "적을 자리" 하나.
 * 펜툴에서 포스트잇을 누르면 바로 저장하지 않고 여기에 문구 자리만 맡겨 둔다.
 * 그 단원 포스트잇이 빈 입력칸을 열고, 적고 벗어나면 그때 문구 자리와 함께 저장한다(비우면 버린다).
 * 펜툴과 포스트잇은 서로 다른 곳(2열 안·3열)에 그려져 props로 잇기 어려워 작은 저장소로 둔다.
 */
import { useSyncExternalStore } from 'react';
import type { Id, NoteAnchor } from '../../../types/schema';

export type PendingNote = { nodeId: Id; anchor: NoteAnchor };

let current: PendingNote | null = null;
const listeners = new Set<() => void>();

export function setPendingNote(next: PendingNote | null) {
  current = next;
  listeners.forEach((l) => l());
}

export function usePendingNote(): PendingNote | null {
  return useSyncExternalStore(
    (l) => { listeners.add(l); return () => { listeners.delete(l); }; },
    () => current,
  );
}
