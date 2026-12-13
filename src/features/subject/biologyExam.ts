import { buildTree, examScopeTree, isDroppedUnit, isWholeItemExcluded } from '../../core';
import type { Id, Quiz, SubjectSnapshot, TreeNode } from '../../types/schema';

// question이 없으면 본문을 아직 안 받은 것 — 지문으로 거르는 한 줄은 본문이 온 뒤에 걸린다
type ExamQuiz = Pick<Quiz, 'nodeId' | 'coveredNodeIds' | 'blockIds'> & { question?: string };
type ExamContent = Pick<SubjectSnapshot, 'nodes' | 'blocks' | 'revisions'> & { quizzes: ExamQuiz[] };

const excludedHeading = (label: string) => isDroppedUnit({ label }) || /[([](?:시험 (?:범위 )?제외|시험 범위 아님)[)\]]\s*$/.test(label);

/** 생명과학 교재의 제외 표시를 목차·개념·문제에 함께 적용한다. */
export function withBiologyExamContent<T extends ExamContent>(snap: T, scopeIds?: readonly Id[]): T {
  const wholeItems = new Set<Id>();
  const conceptUnits = new Set<Id>();
  const visibleConceptUnits = new Set<Id>();
  for (const block of snap.blocks) {
    if (block.kind !== 'concept') continue;
    conceptUnits.add(block.nodeId);
    const markdown = snap.revisions[block.id]?.markdown ?? '';
    if (isWholeItemExcluded(markdown) || (block.note?.group && excludedHeading(block.note.group))) wholeItems.add(block.id);
    else visibleConceptUnits.add(block.nodeId);
  }

  const visible = new Set<Id>();
  const visit = (node: TreeNode): boolean => {
    if (excludedHeading(node.label) || (node.kind === 'chapter' && /^\s*1[01]장(?:\s|$)/.test(node.label))) return false;
    let hasContent = node.kind === 'unit' && (!conceptUnits.has(node.id) || visibleConceptUnits.has(node.id));
    for (const child of node.children) if (visit(child)) hasContent = true;
    if (hasContent) visible.add(node.id);
    return hasContent;
  };
  const tree = buildTree(snap.nodes);
  (scopeIds?.length ? examScopeTree(tree, scopeIds) : tree).forEach(visit);

  const nodes = snap.nodes.filter((node) => visible.has(node.id)).map((node) => (
    node.kind === 'chapter' && node.label.trim() === '12장 신경계, 감각계, 근육계'
      ? { ...node, label: '12장 신경계와 감각계' }
      : node
  ));
  const blocks = snap.blocks.filter((block) => visible.has(block.nodeId) && !wholeItems.has(block.id)
    && !(block.anchorBlockId && wholeItems.has(block.anchorBlockId)));
  const hiddenBlocks = new Set(snap.blocks.filter((block) => !visible.has(block.nodeId) || wholeItems.has(block.id)).map((block) => block.id));
  // 9장의 체강 OX 중 편형동물 자체의 몸 구조를 묻는 문항도 강의노트의 제외 범위에 걸린다.
  const quizzes = snap.quizzes.filter((quiz) => [quiz.nodeId, ...quiz.coveredNodeIds].every((id) => visible.has(id))
    && !quiz.blockIds?.some((id) => hiddenBlocks.has(id))
    && !(quiz.question && /편형동물\s*\([^)]*플라나리아[^)]*\)은 잘 발달한 체강을 가진다/.test(quiz.question)));

  const coelom = blocks.find((block) => block.kind === 'concept' && block.itemKey === 'f04'
    && snap.revisions[block.id]?.markdown.includes('편형동물(플라나리아 등) 같은 무체강동물'));
  const coelomRevision = coelom && snap.revisions[coelom.id];
  const revisions = coelomRevision ? {
    ...snap.revisions,
    [coelomRevision.blockId]: {
      ...coelomRevision,
      // 개념 끝 학습 그림 중 편형동물 그림도 같은 제외 범위라 줄째 뺀다.
      markdown: coelomRevision.markdown.replace('편형동물(플라나리아 등) 같은 무체강동물', '무체강동물')
        .replace(/^!\[[^\]]*(?:편형동물|플라나리아)[^\]]*\]\(fig:[^)]+\)[ \t]*\n?/gm, ''),
    },
  } : snap.revisions;
  return { ...snap, nodes, blocks, quizzes, revisions };
}
