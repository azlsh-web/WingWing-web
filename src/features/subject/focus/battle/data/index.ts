/** 챕터별 보스전 데이터 레지스트리 — 생명과학 7·8·9·12·13장 전체 등록 */
import type { ChapterBattlePack } from '../types';
import { ch7BattlePack } from './ch7.battle';
import { ch8BattlePack } from './ch8.battle';
import { ch9BattlePack } from './ch9.battle';
import { ch12BattlePack } from './ch12.battle';
import { ch13BattlePack } from './ch13.battle';

export const CHAPTER_BATTLE_PACKS: Record<string, ChapterBattlePack> = {
  '7': ch7BattlePack,
  '8': ch8BattlePack,
  '9': ch9BattlePack,
  '12': ch12BattlePack,
  '13': ch13BattlePack,
};
