/**
 * 포스트잇 문구 콜아웃 → 본문 밑줄로 가기. 포스트잇(3열)과 밑줄 칠하기(NoteAnchors)가 서로 import하지 않게 창 이벤트로 잇는다.
 */
import type { Id } from '../../../types/schema';

const EVENT = 'wingwing:note-anchor-jump';

export function jumpToAnchor(noteId: Id) {
  window.dispatchEvent(new CustomEvent<Id>(EVENT, { detail: noteId }));
}

export function onAnchorJump(handler: (noteId: Id) => void): () => void {
  const listener = (e: Event) => handler((e as CustomEvent<Id>).detail);
  window.addEventListener(EVENT, listener);
  return () => window.removeEventListener(EVENT, listener);
}
