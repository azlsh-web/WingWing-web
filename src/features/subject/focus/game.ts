/**
 * 🎮 탐험 게임의 재료 — 어느 과목 글로 맵을 만들지, 장마다 단원 · 게시판 · OX 문제.
 * 맵은 글에서 저절로 만든다(battle/mapLayout.ts). 생명과학은 옛 과목에서 눌러도 생명과학 NEW 글로 논다 (사용자 2026-12-09).
 */
import { buildTree, quizBlockIds, unitsInScope } from '../../../core';
import { gameTexts, readGameChapter, readGameItem, readGameUnit, type GameChapterText } from '../../../core/workflow/game';
import type { Id, PetVoice, Quiz, SubjectSnapshot } from '../../../types/schema';
import { unitsWithContent } from '../notes/content';
import type { UnitInput } from './battle/mapLayout';
import { conceptNode } from './build';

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

const dropped = (label: string) => /\(수업에서 뺌\)\s*$/.test(label);

/** 과목 글 → 장 목록. "7장 …"처럼 번호로 시작하는 맨 위 줄만 장으로 본다. 수업에서 뺀 단원 · 개념 없는 단원은 뺀다 */
export function gameChapters(snap: Pick<SubjectSnapshot, 'nodes' | 'blocks' | 'revisions' | 'quizzes'>, voice: PetVoice): GameChapter[] {
  const { byNode, byConcept } = gameTexts(snap);
  const chapters: GameChapter[] = [];
  const boardOf = new Map<Id, GameChapter>();
  for (const top of buildTree(snap.nodes)) {
    const no = /^(\d+)장(\s|$)/.exec(top.label.trim())?.[1];
    if (!no) continue;
    const game = readGameChapter(byNode.get(top.id) ?? '') ?? undefined;
    const units = unitsWithContent(unitsInScope([top]).filter((u) => !dropped(u.label) || byNode.has(u.id)), snap.blocks, snap.revisions, voice)
      .map((u): UnitInput => ({
        unitId: u.node.id,
        unitLabel: u.node.label,
        bridge: u.blocks.bridge?.rev.markdown,
        game: readGameUnit(byNode.get(u.node.id) ?? '') ?? undefined,
        nodes: u.blocks.items.map((item) => ({
          ...conceptNode(item, u.node.label),
          game: readGameItem(byConcept.get(item.block.id) ?? '') ?? undefined,
        })),
      }))
      .filter((u) => u.nodes.length);
    if (!units.length) continue;
    const chapter: GameChapter = { id: top.id, number: Number(no), title: top.label.trim().replace(/^\d+장\s*/, ''), game, units, quizzes: new Map() };
    for (const u of units) for (const n of u.nodes) boardOf.set(n.id, chapter);
    chapters.push(chapter);
  }
  // 게임 장에서는 문제가 묻는 항목마다, 옛 장에서는 첫 항목에 잇는다.
  const concepts = snap.blocks.filter((b) => b.kind === 'concept');
  for (const q of snap.quizzes) {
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
