/**
 * 🎮 탐험 게임의 재료 — 어느 과목 글로 맵을 만들지, 장마다 단원 · 게시판 · OX 문제.
 * 맵은 글에서 저절로 만든다(battle/mapLayout.ts). 생명과학은 옛 과목에서 눌러도 생명과학 NEW 글로 논다 (사용자 2026-12-09).
 */
import { buildTree, quizBlockIds, unitsInScope } from '../../../core';
import { gameTexts, readGameChapter, readGameItem, readGameUnit, type GameChapterText } from '../../../core/workflow/game';
import type { Id, PetVoice, Quiz, SubjectSnapshot } from '../../../types/schema';
import { withBiologyExamContent } from '../biologyExam';
import { unitsWithContent } from '../notes/content';
import type { UnitInput } from './battle/mapLayout';
import { conceptNode } from './build';
import { chapterTextInExam, itemTextInExam, unitTextInExam } from './examGameText';

/** 게임 글을 가진 과목 */
export const GAME_SOURCE = '생명과학 NEW';
const GAME_SUBJECTS = new Set(['생명과학', GAME_SOURCE]);
/** 🎮가 있는 과목. 지금은 생명과학만 — 다른 과목은 만들기에서 게임을 함께 만들 때 붙인다 (BACKLOG) */
export const hasGame = (subjectName: string) => GAME_SUBJECTS.has(subjectName.trim());

export type GameChapter = {
  /** 장 노드 id */
  id: Id;
  number: number;
  /** "7장"을 뺀 장 이름 */
  title: string;
  game?: GameChapterText;
  units: UnitInput[];
  /** 게시판(개념 블록 id) → 그 개념을 묻는 OX. 전투는 O · X 판정이라 3지 · 5지는 아직 뺀다 */
  quizzes: Map<string, Quiz[]>;
};

/** 과목 글에서 시험 범위에 속하는 장의 게시판과 출제 문항을 만든다. */
export function gameChapters(
  snap: Pick<SubjectSnapshot, 'nodes' | 'blocks' | 'revisions' | 'quizzes'>,
  voice: PetVoice,
  scopeIds?: readonly Id[],
  reading?: Pick<SubjectSnapshot, 'nodes' | 'revisions'>,
): GameChapter[] {
  const { byNode, byConcept } = gameTexts(snap);
  const exam = withBiologyExamContent(snap, scopeIds);
  const allowedBlocks = new Set(exam.blocks.map((block) => block.id));
  const readingLabels = new Map(reading?.nodes.map((node) => [node.id, node.label]));
  const chapters: GameChapter[] = [];
  const boardOf = new Map<Id, GameChapter>();
  for (const top of buildTree(exam.nodes)) {
    const no = /^(\d+)장(\s|$)/.exec(top.label.trim())?.[1];
    if (!no) continue;
    const number = Number(no);
    const chapterText = readGameChapter(byNode.get(top.id) ?? '');
    const game = chapterText ? chapterTextInExam(number, chapterText) : undefined;
    const units = unitsWithContent(unitsInScope([top]), snap.blocks, reading?.revisions ?? exam.revisions, voice)
      .map((u): UnitInput => {
        const firstItemKey = u.blocks.items[0]?.block.itemKey;
        const unitText = readGameUnit(byNode.get(u.node.id) ?? '');
        const unitLabel = readingLabels.get(u.node.id) ?? u.node.label;
        return {
          unitId: u.node.id,
          unitLabel,
          firstItemKey,
          bridge: u.blocks.bridge?.rev.markdown,
          game: unitText ? unitTextInExam(number, firstItemKey, unitText) : undefined,
          nodes: u.blocks.items.filter((item) => allowedBlocks.has(item.block.id)).map((item) => {
            const itemText = readGameItem(byConcept.get(item.block.id) ?? '');
            return { ...conceptNode(item, unitLabel), game: itemText ? itemTextInExam(number, item.block.itemKey, itemText) : undefined };
          }),
        };
      })
      .filter((u) => u.nodes.length);
    if (!units.length) continue;
    const title = (readingLabels.get(top.id) ?? top.label).trim().replace(/^\d+장\s*/, '');
    const chapter: GameChapter = { id: top.id, number, title, game, units, quizzes: new Map() };
    for (const u of units) for (const n of u.nodes) boardOf.set(n.id, chapter);
    chapters.push(chapter);
  }
  // 게임 장에서는 문제가 묻는 항목마다, 옛 장에서는 첫 항목에 잇는다.
  const concepts = snap.blocks.filter((b) => b.kind === 'concept');
  for (const q of exam.quizzes) {
    if (q.retired || q.format !== 'ox' || (q.answerIndex !== 0 && q.answerIndex !== 1) || !q.question.trim()) continue;
    const ids = [...new Set(quizBlockIds(q, concepts).filter((id) => boardOf.has(id)))];
    ids.forEach((id, index) => {
      const chapter = boardOf.get(id)!;
      if (index > 0 && !chapter.game) return;
      const list = chapter.quizzes.get(id);
      if (list) list.push(q); else chapter.quizzes.set(id, [q]);
    });
  }
  return chapters.sort((a, b) => a.number - b.number);
}
