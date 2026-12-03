/** 검사 · 로컬 확인용: 과목/생명과학/Work의 뼈대 · 문제 원고를 사이트 데이터 모양으로. `npx vite --mode bio`와 테스트에서만 읽는다 */
import { buildTree, quizHash } from '../../core';
import { parseQuizzes, parseSkeleton, type WfHeading } from '../../core/workflow';
import type { BlockRevision, ContentBlock, Quiz, TreeNodeRow } from '../../types/schema';

const skeletons = import.meta.glob<string>('/과목/생명과학/Work/*장/뼈대.md', { query: '?raw', import: 'default', eager: true });
const drafts = import.meta.glob<string>('/과목/생명과학/Work/*장/문제*.md', { query: '?raw', import: 'default', eager: true });

export function bioFixture(chapter: number, subjectId = 's') {
  const nodes: TreeNodeRow[] = [], blocks: ContentBlock[] = [], quizzes: Quiz[] = [];
  const revisions: Record<string, BlockRevision> = {};
  const unitOf = new Map<string, string>();
  const folder = `/과목/생명과학/Work/${chapter}장/`;
  const pos = (i: number) => `a${String(i).padStart(4, '0')}`;
  const walk = (h: WfHeading, parentId: string | null, i: number) => {
    const id = `bio${chapter}-n${nodes.length}`;
    nodes.push({ id, subjectId, parentId, position: pos(chapter * 100 + i), kind: h.items.length ? 'unit' : h.level === 1 ? 'chapter' : 'section', label: h.label });
    h.items.forEach((item, k) => {
      const block = `bio${chapter}-${item.key}`;
      unitOf.set(item.key, id);
      blocks.push({ id: block, nodeId: id, kind: 'concept', position: pos(k), currentRevisionId: `r${block}` });
      revisions[block] = { id: `r${block}`, blockId: block, markdown: item.markdown, mediaKeys: [], source: 'skeleton', createdAt: '' };
    });
    h.children.forEach((c, k) => walk(c, id, k));
  };
  parseSkeleton(skeletons[`${folder}뼈대.md`]!).chapters.forEach((h, i) => walk(h, null, i));
  for (const [path, text] of Object.entries(drafts)) if (path.startsWith(folder)) for (const q of parseQuizzes(text).quizzes) {
    const answerIndex = q.choices.findIndex((c) => c.answer);
    const choices = q.choices.map(({ text: t, explanation }) => ({ text: t, explanation }));
    const nodeId = unitOf.get(q.keys[0] ?? '');
    if (nodeId) quizzes.push({ id: `bio${chapter}-q${quizzes.length}`, subjectId, nodeId, coveredNodeIds: [nodeId], blockIds: q.keys.map((k) => `bio${chapter}-${k}`), format: q.format, source: 'ai', question: q.question, choices, answerIndex, explanation: q.explanation, contentHash: quizHash({ question: q.question, choices, answerIndex }), retired: false, createdAt: '2026-12-01T00:00:00Z' });
  }
  return { nodes, tree: buildTree(nodes), blocks, revisions, quizzes };
}

/** 전용 데이터가 있는 다섯 장을 담은 과목. id는 목 데이터 형식(UUID)이 아니어도 된다 */
export function bioSubject(subjectId: string) {
  const all = [7, 8, 9, 12, 13].map((c) => bioFixture(c, subjectId));
  return {
    nodes: all.flatMap((b) => b.nodes),
    blocks: all.flatMap((b) => b.blocks),
    revisions: all.flatMap((b) => Object.values(b.revisions)),
    quizzes: all.flatMap((b) => b.quizzes),
  };
}
