/** 서버가 넘기는 스냅숏(get_snapshot RPC 결과 그대로, snake_case) → SubjectSnapshot */
import type { BlockRevision, HomeStats, QuizAttempt, Subject, SubjectCalendar, SubjectSnapshot } from '../../types/schema';
import { fromRow, fromRows } from './rows';

type Row = Record<string, unknown>;

/** 원본 파일 보관 상한 (Supabase 무료 플랜 업로드 한도 50MB보다 조금 작게). 넘으면 쪽 범위 조각으로 나눈다 */
export const MAX_ORIGINAL = 45 * 1024 * 1024;

export function snapshotFromRaw(raw: Record<string, Row[] | Row> | null): SubjectSnapshot {
  if (!raw) throw new Error('과목을(를) 찾지 못했습니다.');
  const list = (k: string) => (raw[k] as Row[] | undefined) ?? [];
  const revisions: SubjectSnapshot['revisions'] = {};
  for (const r of fromRows<BlockRevision>(list('revisions'))) revisions[r.blockId] = r;
  return {
    subject: fromRow<Subject>(raw.subject as Row),
    exams: fromRows(list('exams')),
    nodes: fromRows(list('nodes')),
    blocks: fromRows(list('blocks')),
    revisions,
    assets: fromRows(list('assets')),
    materials: fromRows(list('materials')),
    quizzes: fromRows(list('quizzes')),
    // DB 마이그레이션(20261115) 전 서버여도 한 줄 = 풀이 하나로 읽는다
    attempts: fromRows<QuizAttempt>(list('attempts')).map((a) => ({ ...a, solveId: a.solveId ?? a.id, peeked: a.peeked ?? false })),
    quizStates: fromRows(list('quiz_states')),
    quizMemos: fromRows(list('quiz_memos')),
    lectures: fromRows(list('lectures')),
    classEvents: fromRows(list('class_events')),
    authors: fromRows(list('authors')),
  };
}

/** GET /api/subjects/calendars 한 줄 → SubjectCalendar */
export function calendarFromRaw(raw: Record<string, Row[] | Row>): SubjectCalendar {
  const list = (k: string) => (raw[k] as Row[] | undefined) ?? [];
  return {
    subject: fromRow<Subject>(raw.subject as Row),
    exams: fromRows(list('exams')),
    lectures: fromRows(list('lectures')),
    classEvents: fromRows(list('class_events')),
  };
}

/** GET /api/subjects/home-stats → HomeStats. 풀이 줄은 계산에 드는 칸만 와서 나머지(누구 것 · 고른 번호)는 여기서 채운다 */
export function homeStatsFromRaw(raw: { subjects: { subject_id: string; quizzes: Row[]; attempts: Row[] }[]; units: Row[] }, userId: string): HomeStats {
  return {
    subjects: (raw.subjects ?? []).map((s) => ({
      subjectId: s.subject_id,
      quizzes: fromRows(s.quizzes),
      attempts: fromRows<QuizAttempt>(s.attempts).map((a) => ({ ...a, userId, selectedChoice: null, solveId: a.solveId ?? a.id, peeked: a.peeked ?? false })),
    })),
    units: fromRows(raw.units),
  };
}
