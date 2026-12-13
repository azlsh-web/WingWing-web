/** 문제 본문을 뺀 모양 ↔ 전체. 서버 get_study_snapshot · get_quiz_bodies와 같은 칸 나눔 (20261214020000) */
import type { Quiz, SubjectSnapshot } from '../types/schema';
import type { QuizBody, QuizSummary, StudySnapshot } from './port';

export function summaryOf(q: Quiz): QuizSummary {
  const { id, subjectId, nodeId, coveredNodeIds, blockIds, format, source, pastExamLabel, book, authorId, share, retired, contentHash, createdAt } = q;
  return { id, subjectId, nodeId, coveredNodeIds, blockIds, format, source, pastExamLabel, book, authorId, share, retired, contentHash, createdAt };
}

export function bodyOf(q: Quiz): QuizBody {
  const { id, contentHash, question, assetKey, choices, answerIndex, acceptedAnswers, explanation } = q;
  return { id, contentHash, question, assetKey, choices, answerIndex, acceptedAnswers, explanation };
}

/** mock · 테스트: 전체 스냅숏에서 과목 화면이 먼저 받는 모양 */
export const studyOf = (snap: SubjectSnapshot): StudySnapshot => ({ ...snap, quizzes: snap.quizzes.map(summaryOf), lectures: [] });

/** 본문을 붙인다. 그 사이에 지워져 본문이 없는 문제는 뺀다(다음에 다시 받을 때 맞춰진다) */
export function joinQuizBodies(summaries: QuizSummary[], bodies: QuizBody[]): Quiz[] {
  const byId = new Map(bodies.map((b) => [b.id, b]));
  return summaries.flatMap((s) => {
    const body = byId.get(s.id);
    return body ? [{ ...s, ...body }] : [];
  });
}

/** 본문이 붙은 문제인가 — 빈 글자로 채우지 않고 칸이 있는지로 가린다 */
export const hasBody = (q: QuizSummary): q is Quiz => 'question' in q;
