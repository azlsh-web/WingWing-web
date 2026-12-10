import { gameFigureKey, type GameLoot } from '../../../../core/workflow/game';
import type { GameChapter } from '../game';
import type { FocusNode } from '../types';

export type LootEntry = { key: string; title: string; opponent: string; figureKey?: string; loot: GameLoot };
export type ChapterLoot = { number: number; title: string; items: LootEntry[] };

export function conceptLoot(node: FocusNode): GameLoot | undefined {
  const game = node.game;
  if (!game) return undefined;
  return game.loot ?? { emoji: game.emoji, name: `${game.name}의 표식`, rarity: '보통', summary: node.summary || game.why };
}

/** 승리 판정과 같은 키로 미획득·획득을 표시한다. */
export function chapterLoot(chapter: GameChapter): ChapterLoot {
  const { number, title, game } = chapter;
  const items: LootEntry[] = [];
  const hasBattle = (node: FocusNode) => Boolean(node.game?.ox.length || chapter.quizzes.get(node.id)?.length);
  for (const unit of chapter.units) {
    if (!unit.nodes.some(hasBattle)) continue;
    for (const node of unit.nodes) {
      if (!hasBattle(node)) continue;
      const loot = conceptLoot(node);
      const firstKey = node.readings[0]?.block.itemKey;
      if (loot && node.game) items.push({ key: `node:${node.id}`, title: node.title, opponent: node.game.name, figureKey: firstKey ? gameFigureKey(number, { item: firstKey }) : undefined, loot });
    }
    if (unit.game?.loot) items.push({
      key: `unit:${unit.unitId}`, title: unit.unitLabel, opponent: unit.game.name,
      figureKey: unit.firstItemKey && unit.game.picture ? gameFigureKey(number, { unit: unit.firstItemKey }) : undefined,
      loot: unit.game.loot,
    });
  }
  if (game?.loot && chapter.units.some((unit) => unit.nodes.some(hasBattle))) {
    items.push({ key: `chapter:${number}`, title, opponent: game.name, figureKey: gameFigureKey(number, 'boss'), loot: game.loot });
  }
  return { number, title, items };
}
