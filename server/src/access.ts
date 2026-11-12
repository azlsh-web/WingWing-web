/**
 * 누가 어떤 과목을 읽고 고칠 수 있는가 — secret 키는 RLS를 건너뛰므로 여기서 정한다.
 * - 읽기: 주인이거나, 공개(published)한 과목이고 승인된 사람
 * - 고치기: 관리자이고 그 과목 주인
 */
import { HttpError } from './errors.js';
import type { AuthContext, Repo, Row } from './types.js';

type SubjectRow = { id: string; owner_id: string; published: boolean };

export async function loadSubject(repo: Repo, subjectId: string): Promise<SubjectRow | null> {
  return ((await repo.find('subjects', { id: subjectId }, { select: 'id, owner_id, published' }))[0] as SubjectRow | undefined) ?? null;
}

export function canRead(auth: AuthContext, s: SubjectRow): boolean {
  return s.owner_id === auth.id || (s.published === true && auth.status === 'approved');
}

/** 못 읽으면 404 (남의 비공개 과목이 있는지조차 알리지 않는다) */
export async function requireRead(repo: Repo, auth: AuthContext, subjectId: string): Promise<SubjectRow> {
  const s = await loadSubject(repo, subjectId);
  if (!s || !canRead(auth, s)) throw new HttpError(404, 'not_found', '과목을 찾지 못했습니다.');
  return s;
}

export async function requireOwn(repo: Repo, auth: AuthContext, subjectId: string | null | undefined): Promise<SubjectRow> {
  const s = subjectId ? await loadSubject(repo, subjectId) : null;
  if (!s || auth.role !== 'admin' || s.owner_id !== auth.id) throw new HttpError(404, 'not_found', '내 과목에서 찾지 못했습니다.');
  return s;
}

/** 행 하나가 어느 과목 것인가. 표마다 과목에 닿는 길이 다르다 */
export async function subjectOf(repo: Repo, table: string, id: string): Promise<string | null> {
  const one = async (t: string, filters: Row, select: string) => ((await repo.find(t, filters as never, { select }))[0] as Row | undefined) ?? null;
  switch (table) {
    case 'subjects':
      return id;
    case 'content_blocks': {
      const b = await one('content_blocks', { id }, 'node_id');
      return b ? subjectOf(repo, 'nodes', String(b.node_id)) : null;
    }
    case 'block_revisions': {
      const r = await one('block_revisions', { id }, 'block_id');
      return r ? subjectOf(repo, 'content_blocks', String(r.block_id)) : null;
    }
    default: {
      // exams · class_events · nodes · materials · assets · quizzes · lecture_sessions · ai_apply_jobs
      const r = await one(table, { id }, 'subject_id');
      return r ? String(r.subject_id) : null;
    }
  }
}

/** 그 행이 내 과목 것이어야 한다 → 과목 id */
export async function requireOwnRow(repo: Repo, auth: AuthContext, table: string, id: string): Promise<string> {
  const sid = await subjectOf(repo, table, id);
  await requireOwn(repo, auth, sid);
  return sid!;
}
