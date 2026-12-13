/**
 * ✏️ 내 화면 글을 과목 데이터 위에 덮는다 — 누구 과목이든 글을 나만 고쳐 본다 (2026-11-30, 내 과목도 2026-12-02).
 * 공식 글(리비전·노드)은 그대로 두고 화면에 줄 사본만 바꾼다. 펜은 이 사본(내가 보는 글)에서 문구를 찾는다.
 */
import type { Id, SubjectSnapshot, TextEdit } from '../types/schema';

export function withTextEdits<T extends Pick<SubjectSnapshot, 'nodes' | 'revisions'>>(snap: T, edits: TextEdit[]): T {
  if (!edits.length) return snap;
  const blockText = new Map<Id, string>();
  const nodeLabel = new Map<Id, string>();
  for (const e of edits) {
    if (e.blockId) blockText.set(e.blockId, e.text);
    else if (e.nodeId) nodeLabel.set(e.nodeId, e.text);
  }
  const revisions = { ...snap.revisions };
  for (const [blockId, text] of blockText) {
    const rev = revisions[blockId];
    if (rev) revisions[blockId] = { ...rev, markdown: text };
  }
  const nodes = nodeLabel.size ? snap.nodes.map((n) => (nodeLabel.has(n.id) ? { ...n, label: nodeLabel.get(n.id)! } : n)) : snap.nodes;
  return { ...snap, revisions, nodes };
}

/** 내가 고친 자리(블록·노드 id) — 🕘에서 지금 보는 글이 내 버전인지 원래 글인지 가린다 */
export const editedIds = (edits: TextEdit[]) => new Set(edits.map((e) => e.blockId ?? e.nodeId ?? ''));
