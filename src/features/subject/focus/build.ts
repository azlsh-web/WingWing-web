/** 개념 글 → 탐험 맵 게시판. 글 모양은 그대로 두고 이름 · 한 줄 정의만 뽑는다 (본문은 게시판에서 개념 화면 부품으로 읽는다) */
import { isWholeItemExcluded, learningFlags, type Item } from '../../../core';
import type { FocusNode } from './types';

const norm = (s: string) => s.replace(/[*=`]/g, '').replace(/\s+/g, ' ').trim();
/** 게시판 · 몹 이름은 짧게: "아리스토텔레스(Aristoteles, 384~322 B.C.)" → "아리스토텔레스" */
const shortName = (title: string) => title.replace(/\s*\([^)]*[A-Za-z][^)]*\)/g, '').trim() || title;

export function conceptNode(item: Item, fallbackTitle: string): FocusNode {
  const { text } = learningFlags(item.rev.markdown);
  const first = text.split('\n').map((line) => line.trim()).find(Boolean) ?? '';
  const bold = /^(?:▸\s*)?\*\*(.+?)\*\*\s*(?:[—–:-]\s*)?(.*)$/.exec(first);
  return {
    id: item.block.id,
    blockIds: [item.block.id],
    title: bold ? shortName(norm(bold[1]!).replace(/:$/, '')) : fallbackTitle,
    summary: bold?.[2]?.trim() || undefined,
    readings: [item],
    out: isWholeItemExcluded(item.rev.markdown) ? '시험 제외' : undefined,
  };
}
