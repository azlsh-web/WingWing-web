/**
 * 누가 어떤 과목을 읽고 고칠 수 있는가 — secret 키는 RLS를 건너뛰므로 여기서 정한다.
 * 역할 층(2026-12-12): 관리자 → 그룹 담당 → 과목 주인 → 함께 만드는 사람 → 학생
 * - 읽기(requireRead): 주인 · 함께 만드는 사람 · 과목이 든 그룹의 사람 · 공개(published)한 과목이면 열람 권한(canView)이 있는 사람
 * - 고치기(requireEdit): 주인이거나 함께 만드는 사람(🪄 · 목차 · 글 · 자료 · 시험 · 문제 정리)
 * - 주인 일(requireOwn): 주인만 — 과목 정보 · 공개 신청 · 지우기 · 함께 만드는 사람 넣고 빼기 · 그룹에 넣기
 *   남의 과목은 관리자도 고치지 못한다 — 관리자는 공개 내리기만(subjects.service setPublished)
 * 못 읽거나 남의 과목이면 404 (있는지조차 알리지 않는다)
 */
import { getSupabase, throwDatabaseError } from "../config/supabase";
import type { AppUser } from "../types/auth.types";
import HttpError from "../utils/httpError";

export type SubjectAccess = { id: string; owner_id: string; published: boolean; publish_locked?: boolean; publish_requested_at?: string | null; pen_enabled?: boolean; storage_limit_mb?: number; group_id?: string | null };
/** 이 사람이 이 과목에서 무엇인가: 주인 · 함께 만드는 사람 · 그룹 사람 · 공개 과목을 보는 사람 */
export type SubjectRole = "owner" | "editor" | "group" | "public";
export type ReadAccess = SubjectAccess & { role: SubjectRole };

export async function loadSubject(subjectId: string): Promise<SubjectAccess | null> {
  const { data, error } = await getSupabase()
    .from("subjects")
    .select("*")
    .eq("id", subjectId)
    .maybeSingle();
  if (error) throwDatabaseError(error);
  return (data as SubjectAccess | null) ?? null;
}

/** 주인 · 공개 과목만 보는 빠른 판단 (함께 만드는 사람 · 그룹은 roleIn이 표를 더 본다) */
export function canRead(user: AppUser, subject: SubjectAccess): boolean {
  return subject.owner_id === user.id || (subject.published === true && user.canView);
}

/** 함께 만드는 사람인가 · 과목이 든 그룹의 사람인가 — 표 둘을 본다 */
async function memberRoleFresh(userId: string, subject: SubjectAccess): Promise<"editor" | "group" | null> {
  const db = getSupabase();
  const editor = await db.from("subject_members").select("user_id").eq("subject_id", subject.id).eq("user_id", userId).maybeSingle();
  if (editor.error) throwDatabaseError(editor.error);
  if (editor.data) return "editor";
  if (!subject.group_id) return null;
  const member = await db.from("study_group_members").select("user_id").eq("group_id", subject.group_id).eq("user_id", userId).maybeSingle();
  if (member.error) throwDatabaseError(member.error);
  return member.data ? "group" : null;
}
/** 열람 요청마다 표 둘을 다시 읽지 않게 60초 기억한다 (과목 캐시와 같은 이유). 사람을 넣고 빼면 clearMemberRoles로 바로 잊는다 */
const roleCache = new Map<string, { at: number; role: Promise<"editor" | "group" | null> }>();
function memberRole(userId: string, subject: SubjectAccess) {
  const key = `${userId}:${subject.id}:${subject.group_id ?? ""}`;
  const hit = roleCache.get(key);
  if (hit && Date.now() - hit.at < ACCESS_MS) return hit.role;
  if (roleCache.size > 2000) roleCache.clear();
  const role = memberRoleFresh(userId, subject);
  roleCache.set(key, { at: Date.now(), role });
  role.catch(() => roleCache.delete(key));
  return role;
}
export function clearMemberRoles() {
  roleCache.clear();
}

/** 이 사람의 이 과목 역할. 볼 수 없으면 null. 관리자도 남의 비공개 과목은 못 본다(공개 과목은 canView라 본다) */
export async function roleIn(user: AppUser, subject: SubjectAccess, fresh = false): Promise<SubjectRole | null> {
  if (subject.owner_id === user.id) return "owner";
  if (!user.canView) return null;
  const member = await (fresh ? memberRoleFresh : memberRole)(user.id, subject);
  if (member) return member;
  return subject.published === true ? "public" : null;
}

/**
 * 읽기 권한 확인용 과목 정보(주인·공개 여부)를 잠깐 기억한다 (2026-11-23, 누를 때마다 느리던 문제).
 * 열람·기록 요청마다 subjects를 다시 읽던 왕복을 줄인다. 과목을 고치거나 지우면 clearSubjectAccess로 바로 잊고,
 * 서버 밖에서 바꾼 공개 여부는 ACCESS_MS 안에 따라온다. 고치기 권한(requireOwn)은 기억하지 않는다.
 */
const ACCESS_MS = 60_000;
const accessCache = new Map<string, { at: number; subject: Promise<SubjectAccess | null> }>();
async function loadSubjectAccess(subjectId: string): Promise<SubjectAccess | null> {
  const hit = accessCache.get(subjectId);
  if (hit && Date.now() - hit.at < ACCESS_MS) return hit.subject;
  if (accessCache.size > 500) accessCache.clear();
  const subject = Promise.resolve(getSupabase().from("subjects").select("id, owner_id, published, publish_locked, pen_enabled, group_id").eq("id", subjectId).maybeSingle())
    .then(({ data, error }) => { if (error) throwDatabaseError(error); return (data as SubjectAccess | null) ?? null; });
  accessCache.set(subjectId, { at: Date.now(), subject });
  subject.catch(() => accessCache.delete(subjectId));
  return subject;
}
export function clearSubjectAccess(subjectId?: string) {
  if (subjectId) accessCache.delete(subjectId); else accessCache.clear();
}

export async function requireRead(user: AppUser, subjectId: string): Promise<ReadAccess> {
  const subject = await loadSubjectAccess(subjectId);
  const role = subject ? await roleIn(user, subject) : null;
  if (!subject || !role) throw new HttpError(404, "Subject not found");
  return { ...subject, role };
}

/** 주인 일 — 주인만 (과목 정보 · 공개 신청 · 지우기 · 사람 관리 · 그룹에 넣기) */
export async function requireOwn(user: AppUser, subjectId: string | null | undefined): Promise<SubjectAccess> {
  const subject = subjectId ? await loadSubject(subjectId) : null;
  if (!subject || !user.canMake || subject.owner_id !== user.id)
    throw new HttpError(404, "Subject not found");
  return subject;
}

/** 고치기 — 주인이거나 함께 만드는 사람. 고치기 권한은 기억하지 않는다(빠진 사람이 60초 동안 고치지 않게) */
export async function requireEdit(user: AppUser, subjectId: string | null | undefined): Promise<SubjectAccess> {
  const subject = subjectId ? await loadSubject(subjectId) : null;
  if (!subject || !user.canMake) throw new HttpError(404, "Subject not found");
  if (subject.owner_id === user.id) return subject;
  if ((await memberRoleFresh(user.id, subject)) !== "editor") throw new HttpError(404, "Subject not found");
  return subject;
}

/** 내가 고칠 수 있는 과목 id 전부 (내 과목 + 함께 만드는 과목) — 🚩 신고 · 공유 신청 모아 보기 */
export async function editableSubjectIds(user: AppUser): Promise<string[]> {
  const db = getSupabase();
  const [own, shared] = await Promise.all([
    db.from("subjects").select("id").eq("owner_id", user.id),
    db.from("subject_members").select("subject_id").eq("user_id", user.id),
  ]);
  for (const r of [own, shared]) if (r.error) throwDatabaseError(r.error);
  return [...new Set([
    ...((own.data ?? []) as { id: string }[]).map((r) => r.id),
    ...((shared.data ?? []) as { subject_id: string }[]).map((r) => r.subject_id),
  ])];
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

/** 그 행이 내가 고칠 수 있는 과목 것이어야 한다(주인 · 함께 만드는 사람) → 과목 id */
export async function requireEditRow(user: AppUser, table: string, id: string): Promise<string> {
  const subjectId = await subjectOf(table, id);
  await requireEdit(user, subjectId);
  return subjectId!;
}
