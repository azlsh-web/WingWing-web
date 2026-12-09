/** 탐험 맵 게시판 하나 = 개념(▸ 항목) 하나. 맵 · 몹 · 진행 기록이 모두 이 id(개념 블록 id)를 쓴다 */
import type { Item } from '../../../core';
import type { GameItemText } from '../../../core/workflow/game';
import type { Id } from '../../../types/schema';

export type FocusNode = {
  /** 개념 블록 id */
  id: string;
  /** 이 게시판이 나타내는 개념 블록 (문제를 묶을 때 쓴다) */
  blockIds: Id[];
  /** 게시판 이름: 항목 첫 줄의 굵은 글 (영문 괄호는 뺀다) */
  title: string;
  /** 굵은 글 뒤 한 줄 정의 */
  summary?: string;
  /** 고른 쌤의 풀어 설명이 붙은 항목 — 게시판에서 읽는 글 */
  readings: Item[];
  game?: GameItemText;
  /** 시험 제외 항목 */
  out?: string;
};
