/** 검사 · 로컬 확인용: 과목 폴더의 Work 원고를 사이트 데이터 모양으로. `npx vite --mode bio`와 테스트에서만 읽는다 */
import { buildTree, quizHash } from '../../core';
import { GAME_FILE, PET_FILES, buildGamePlan, buildPlan, parseQuizzes, parseSkeleton, readResult, type WfHeading } from '../../core/workflow';
import { PET_VOICES, type BlockRevision, type ContentBlock, type Quiz, type TreeNodeRow } from '../../types/schema';

const skeletons = import.meta.glob<string>('/과목/생명과학/Work/*장/뼈대.md', { query: '?raw', import: 'default', eager: true });
const drafts = import.meta.glob<string>('/과목/생명과학/Work/*장/문제*.md', { query: '?raw', import: 'default', eager: true });
const newFiles = import.meta.glob<string>('/과목/생명과학 NEW/Work/*장/*.md', { query: '?raw', import: 'default', eager: true });

/** 옛 생명과학: 뼈대 · 문제 초안만 (펫쌤 설명 없음) */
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

/** 전용 데이터가 있던 다섯 장을 담은 옛 과목. id는 목 데이터 형식(UUID)이 아니어도 된다 */
export function bioSubject(subjectId: string) {
  const all = [7, 8, 9, 12, 13].map((c) => bioFixture(c, subjectId));
  return {
    nodes: all.flatMap((b) => b.nodes),
    blocks: all.flatMap((b) => b.blocks),
    revisions: all.flatMap((b) => Object.values(b.revisions)),
    quizzes: all.flatMap((b) => b.quizzes),
  };
}

export const BIO_NEW_CHAPTERS = [7, 8, 9, 12, 13, 14] as const;

/**
 * 생명과학 NEW: 사이트 반영과 같은 길(readResult → buildPlan)로 만든다 — 항목 키(▸)와 쌤마다 브릿지 · 설명이 실제와 같다.
 * 자료 쪽 출처는 목 데이터에 자료가 없어 뺀다
 */
export function bioNewSubject(subjectId: string) {
  let n = 0;
  const newId = () => `bnew-${++n}`;
  const out = { nodes: [] as TreeNodeRow[], blocks: [] as ContentBlock[], revisions: [] as BlockRevision[], quizzes: [] as Quiz[] };
  let after: string | null = null;
  for (const ch of BIO_NEW_CHAPTERS) {
    const dir = `/과목/생명과학 NEW/Work/${ch}장/`;
    const skeleton = newFiles[`${dir}뼈대.md`];
    if (!skeleton) continue;
    const pets = Object.fromEntries(PET_VOICES.map((v) => [v, newFiles[dir + PET_FILES[v]] ?? '']));
    const { parsed } = readResult({ skeleton, pets, quizzes: newFiles[`${dir}문제.md`] ?? '' }, { materials: {}, figures: [], lectureDates: [] });
    const plan = buildPlan(parsed, { subjectId, materialIds: {}, afterPosition: after, requestId: `bio-new-${ch}`, now: '2026-12-09T00:00:00.000Z', newId });
    out.nodes.push(...plan.nodes.map((node) => ({ ...node, sources: undefined })));
    out.blocks.push(...plan.blocks);
    out.revisions.push(...plan.revisions.map((rev) => ({ ...rev, sources: undefined })));
    out.quizzes.push(...plan.quizzes);
    const rootId = plan.nodes.find((x) => x.parentId === null)?.id;
    after = plan.nodes.find((x) => x.parentId === null)?.position ?? after;
    // 🎮 게임 글이 있으면 사이트 반영과 같은 함수로 얹는다 (자리를 못 찾으면 게임 글 없이)
    const game = newFiles[dir + GAME_FILE];
    if (game && rootId) {
      const revisions = Object.fromEntries(plan.revisions.map((r) => [r.blockId, r]));
      const g = buildGamePlan({ text: game, snap: { nodes: plan.nodes, blocks: plan.blocks, revisions }, rootId, ctx: { subjectId, requestId: `bio-new-game-${ch}`, now: '2026-12-09T00:00:00.000Z', newId } });
      if (g.plan) { out.blocks.push(...g.plan.blocks); out.revisions.push(...g.plan.revisions); }
    }
  }
  return out;
}
