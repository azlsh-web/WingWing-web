/** 📒 오답노트 목록 순서 — 목록(Workbook)과 범위 판의 문제 수(NotesPick)가 같이 쓴다 */
import type { Quiz, QuizFormat, SubjectSnapshot, TreeNode } from '../../../types/schema';

const FORMAT_RANK: QuizFormat[] = ['ox', 'mc3', 'mc5', 'short'];
const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** 범위의 문제를 목차 순서로: 단원 순서 → 묻는 항목의 본문 순서 → 올린 순서 → 유형 (한 번에 올린 문제는 생성 시각이 같아 서버 순서가 섞인다) */
export function workbookOrder(snap: SubjectSnapshot, units: TreeNode[], formats?: readonly QuizFormat[]): Quiz[] {
  const unitRank = new Map(units.map((u, i) => [u.id, i]));
  const blockPos = new Map(snap.blocks.map((b) => [b.id, b.position]));
  const posOf = (q: Quiz) => blockPos.get(q.blockIds?.[0] ?? '') ?? '￿';
  return snap.quizzes.filter((q) => !q.retired && unitRank.has(q.nodeId) && (!formats || formats.includes(q.format)))
    .sort((a, b) => unitRank.get(a.nodeId)! - unitRank.get(b.nodeId)! || cmp(posOf(a), posOf(b)) || cmp(a.createdAt, b.createdAt) || FORMAT_RANK.indexOf(a.format) - FORMAT_RANK.indexOf(b.format));
}
