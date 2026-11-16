/**
 * 누가 어떤 과목을 읽고 고칠 수 있는가 — secret 키는 RLS를 건너뛰므로 여기서 정한다.
 * - 읽기: 주인이거나, 공개(published)한 과목이고 열람 권한(canView)이 있는 사람
 * - 고치기: 그 과목 주인이고 열람 승인된 사람(관리자 포함). 친구도 자기 과목을 만들어 반영한다(🪄 v2, 2026-11-15)
 *   남의 과목은 관리자도 고치지 못한다 — 관리자는 공개 내리기만(subjects.service setPublished)
 * 못 읽거나 남의 과목이면 404 (있는지조차 알리지 않는다)
 */
import { getSupabase, throwDatabaseError } from "../config/supabase";
import type { AppUser } from "../types/auth.types";
import HttpError from "../utils/httpError";

export type SubjectAccess = { id: string; owner_id: string; published: boolean; publish_locked?: boolean };

export async function loadSubject(subjectId: string): Promise<SubjectAccess | null> {
  const { data, error } = await getSupabase()
    .from("subjects")
    .select("*")
    .eq("id", subjectId)
    .maybeSingle();
  if (error) throwDatabaseError(error);
  return (data as SubjectAccess | null) ?? null;
}

export function canRead(user: AppUser, subject: SubjectAccess): boolean {
  return subject.owner_id === user.id || (subject.published === true && user.canView);
}

export async function requireRead(user: AppUser, subjectId: string): Promise<SubjectAccess> {
  const subject = await loadSubject(subjectId);
  if (!subject || !canRead(user, subject)) throw new HttpError(404, "Subject not found");
  return subject;
}

export async function requireOwn(user: AppUser, subjectId: string | null | undefined): Promise<SubjectAccess> {
  const subject = subjectId ? await loadSubject(subjectId) : null;
  if (!subject || !user.canView || subject.owner_id !== user.id)
    throw new HttpError(404, "Subject not found");
  return subject;
}

/** 콘텐츠 행 하나가 어느 과목 것인가 — 표마다 과목에 닿는 길이 다르다 */
export async function subjectOf(table: string, id: string): Promise<string | null> {
  const db = getSupabase();
  const one = async (t: string, select: string, value: string) => {
    const { data, error } = await db.from(t).select(select).eq("id", value).maybeSingle();
    if (error) throwDatabaseError(error);
    return (data as Record<string, unknown> | null) ?? null;
  };
  if (table === "content_blocks") {
    const block = await one("content_blocks", "node_id", id);
    return block ? subjectOf("nodes", String(block.node_id)) : null;
  }
  const row = await one(table, "subject_id", id);
  return row ? String(row.subject_id) : null;
}

/** 그 행이 내 과목 것이어야 한다 → 과목 id */
export async function requireOwnRow(user: AppUser, table: string, id: string): Promise<string> {
  const subjectId = await subjectOf(table, id);
  await requireOwn(user, subjectId);
  return subjectId!;
}
