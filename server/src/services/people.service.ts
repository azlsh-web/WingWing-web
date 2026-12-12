/**
 * 함께 만드는 사람 · 자유 그룹 (2026-12-12 역할 층: 관리자 → 그룹 담당 → 과목 주인 → 함께 만드는 사람 → 학생)
 *
 * - 함께 만드는 사람(subject_members): 주인이 이메일로 넣고 뺀다. 고치기는 주인과 같고 주인 일(지우기 · 공개 신청 · 정보 · 사람 관리)은 못 한다.
 *   본인은 스스로 빠질 수 있다.
 * - 자유 그룹(study_groups): 누구나 만들고 만든 사람이 담당. 담당이 이메일로 사람을 넣고 뺀다.
 *   과목 주인이 내 과목을 내가 든 그룹에 넣으면 그 그룹 사람들이 공개 승인 없이 본다(읽기만). 담당은 그룹에서 과목을 뺄 수 있다.
 * 사람은 이메일로만 찾는다(닉네임은 겹칠 수 있다). 돌려주는 것은 닉네임뿐 — 실명 · 이메일은 남에게 보내지 않는다.
 */
import { getSupabase, throwDatabaseError } from "../config/supabase";
import type { AppUser } from "../types/auth.types";
import HttpError from "../utils/httpError";
import { objectBody, textField, uuid } from "../utils/input";
import { clearMemberRoles, clearSubjectAccess, requireEdit, requireOwn } from "./access.service";

/** 한 과목에 함께 만드는 사람 · 한 사람이 맡는 그룹 · 한 그룹의 사람 수 — 무료 저장 공간을 나눠 쓰므로 넉넉하지만 끝은 있게 */
export const MAX_EDITORS = 10;
export const MAX_GROUPS_LED = 3;
export const MAX_GROUP_MEMBERS = 100;

type Person = { id: string; nickname: string | null; email: string | null; user_type: string | null; is_active: boolean | null };
const isAjou = (email: string | null) => !!email && /@ajou\.ac\.kr$/i.test(email.trim());

/** 이메일로 사람 찾기 — 한 번이라도 로그인해 볼 수 있는 사람(아주대 계정 · 관리자)만 */
async function personByEmail(body: unknown): Promise<Person> {
  const email = textField(objectBody(body).email, "email", true, 200).trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+$/.test(email)) throw new HttpError(400, "이메일을 확인해 주세요.");
  const { data, error } = await getSupabase().from("profiles").select("id, nickname, email, user_type, is_active").eq("email", email).limit(1);
  if (error) throwDatabaseError(error);
  const p = ((data ?? []) as Person[])[0];
  if (!p || !p.is_active || !(p.user_type === "admin" || isAjou(p.email)))
    throw new HttpError(404, "그 이메일로 로그인한 아주대 계정이 없어요. 친구가 WingWing에 한 번 로그인한 뒤 다시 넣어 주세요.");
  return p;
}

async function nicknames(ids: string[]): Promise<Map<string, string>> {
  if (!ids.length) return new Map();
  const { data, error } = await getSupabase().from("profiles").select("id, nickname").in("id", ids);
  if (error) throwDatabaseError(error);
  return new Map(((data ?? []) as { id: string; nickname: string | null }[]).map((p) => [p.id, p.nickname ?? "익명"]));
}

// ── 과목 안: 함께 만드는 사람

/** 주인 + 함께 만드는 사람 (주인 · 함께 만드는 사람만 본다) */
export async function listSubjectMembers(subjectId: string, user: AppUser) {
  const subject = await requireEdit(user, uuid(subjectId, "과목 ID"));
  const { data, error } = await getSupabase().from("subject_members").select("user_id, role, created_at").eq("subject_id", subject.id).order("created_at");
  if (error) throwDatabaseError(error);
  const rows = (data ?? []) as { user_id: string; role: string; created_at: string }[];
  const nick = await nicknames([subject.owner_id, ...rows.map((r) => r.user_id)]);
  return [
    { user_id: subject.owner_id, nickname: nick.get(subject.owner_id) ?? "익명", role: "owner" },
    ...rows.map((r) => ({ user_id: r.user_id, nickname: nick.get(r.user_id) ?? "익명", role: r.role })),
  ];
}

/** 넣기 — 주인만 */
export async function addSubjectMember(subjectId: string, body: unknown, user: AppUser) {
  const subject = await requireOwn(user, uuid(subjectId, "과목 ID"));
  const person = await personByEmail(body);
  if (person.id === subject.owner_id) throw new HttpError(400, "주인은 이미 고칠 수 있어요.");
  const db = getSupabase();
  const { count, error: countError } = await db.from("subject_members").select("user_id", { count: "exact", head: true }).eq("subject_id", subject.id);
  if (countError) throwDatabaseError(countError);
  if ((count ?? 0) >= MAX_EDITORS) throw new HttpError(409, `함께 만드는 사람은 ${MAX_EDITORS}명까지예요.`);
  const { error } = await db.from("subject_members").upsert(
    { subject_id: subject.id, user_id: person.id, role: "editor", added_by: user.id },
    { onConflict: "subject_id,user_id", ignoreDuplicates: true },
  );
  if (error) throwDatabaseError(error);
  clearMemberRoles();
  return { user_id: person.id, nickname: person.nickname ?? "익명", role: "editor" };
}

/** 빼기 — 주인은 누구든, 함께 만드는 사람은 자기 자신만(나가기) */
export async function removeSubjectMember(subjectId: string, memberId: string, user: AppUser) {
  const sid = uuid(subjectId, "과목 ID");
  const target = uuid(memberId, "사람 ID");
  if (target === user.id) await requireEdit(user, sid);
  else await requireOwn(user, sid);
  const { error } = await getSupabase().from("subject_members").delete().eq("subject_id", sid).eq("user_id", target);
  if (error) throwDatabaseError(error);
  clearMemberRoles();
}

/** 내 과목을 그룹에 넣기 · 빼기(groupId = null) — 주인만, 넣을 때는 내가 든 그룹에만 */
export async function setSubjectGroup(subjectId: string, body: unknown, user: AppUser) {
  const subject = await requireOwn(user, uuid(subjectId, "과목 ID"));
  const raw = objectBody(body).group_id;
  const groupId = raw === null ? null : uuid(raw, "그룹 ID");
  if (groupId) await requireGroupMember(groupId, user);
  const { error } = await getSupabase().from("subjects").update({ group_id: groupId }).eq("id", subject.id);
  if (error) throwDatabaseError(error);
  clearSubjectAccess(subject.id);
  clearMemberRoles();
  return { id: subject.id, group_id: groupId };
}

// ── 과목 위: 자유 그룹

type GroupRow = { id: string; name: string; leader_id: string; created_at: string };

async function loadGroup(groupId: string): Promise<GroupRow> {
  const { data, error } = await getSupabase().from("study_groups").select("id, name, leader_id, created_at").eq("id", groupId).maybeSingle();
  if (error) throwDatabaseError(error);
  if (!data) throw new HttpError(404, "Group not found");
  return data as GroupRow;
}
/** 그 그룹 사람이어야 한다 (아니면 있는지조차 알리지 않는다) */
async function requireGroupMember(groupId: string, user: AppUser): Promise<GroupRow> {
  const group = await loadGroup(groupId);
  const { data, error } = await getSupabase().from("study_group_members").select("user_id").eq("group_id", groupId).eq("user_id", user.id).maybeSingle();
  if (error) throwDatabaseError(error);
  if (!data) throw new HttpError(404, "Group not found");
  return group;
}
/** 담당만 (관리자는 지우기만 — deleteGroup) */
async function requireLeader(groupId: string, user: AppUser): Promise<GroupRow> {
  const group = await loadGroup(groupId);
  if (group.leader_id !== user.id) throw new HttpError(404, "Group not found");
  return group;
}

/** 내가 든 그룹 전부 — 그룹마다 사람(닉네임)과 든 과목. 담당이면 is_leader */
export async function listGroups(user: AppUser) {
  const db = getSupabase();
  const mine = await db.from("study_group_members").select("group_id").eq("user_id", user.id);
  if (mine.error) throwDatabaseError(mine.error);
  const ids = ((mine.data ?? []) as { group_id: string }[]).map((r) => r.group_id);
  if (!ids.length) return [];
  const [groups, members, subjects] = await Promise.all([
    db.from("study_groups").select("id, name, leader_id, created_at").in("id", ids).order("created_at"),
    db.from("study_group_members").select("group_id, user_id, created_at").in("group_id", ids).order("created_at"),
    db.from("subjects").select("id, name, owner_id, group_id").in("group_id", ids).order("created_at"),
  ]);
  for (const r of [groups, members, subjects]) if (r.error) throwDatabaseError(r.error);
  const memberRows = (members.data ?? []) as { group_id: string; user_id: string }[];
  const subjectRows = (subjects.data ?? []) as { id: string; name: string; owner_id: string; group_id: string }[];
  const nick = await nicknames([...new Set([...memberRows.map((m) => m.user_id), ...subjectRows.map((s) => s.owner_id)])]);
  return ((groups.data ?? []) as GroupRow[]).map((g) => ({
    id: g.id,
    name: g.name,
    leader_id: g.leader_id,
    is_leader: g.leader_id === user.id,
    members: memberRows.filter((m) => m.group_id === g.id).map((m) => ({ user_id: m.user_id, nickname: nick.get(m.user_id) ?? "익명", leader: m.user_id === g.leader_id })),
    subjects: subjectRows.filter((s) => s.group_id === g.id).map((s) => ({ id: s.id, name: s.name, owner_id: s.owner_id, owner_name: nick.get(s.owner_id) ?? "익명" })),
  }));
}

/** 그룹 만들기 — 만든 사람이 담당이 되고 첫 사람으로 든다. 한 사람이 담당하는 그룹은 MAX_GROUPS_LED개까지(관리자는 없음) */
export async function createGroup(body: unknown, user: AppUser) {
  const name = textField(objectBody(body).name, "name", true, 40).trim();
  if (!name) throw new HttpError(400, "그룹 이름을 적어 주세요.");
  const db = getSupabase();
  if (user.userType !== "admin") {
    const { count, error } = await db.from("study_groups").select("id", { count: "exact", head: true }).eq("leader_id", user.id);
    if (error) throwDatabaseError(error);
    if ((count ?? 0) >= MAX_GROUPS_LED) throw new HttpError(409, `그룹은 한 사람이 ${MAX_GROUPS_LED}개까지 만들 수 있어요.`);
  }
  const made = await db.from("study_groups").insert({ name, leader_id: user.id }).select("id, name, leader_id, created_at").single();
  if (made.error) throwDatabaseError(made.error);
  const group = made.data as GroupRow;
  const joined = await db.from("study_group_members").insert({ group_id: group.id, user_id: user.id });
  if (joined.error) {
    // 담당이 들지 못한 그룹은 아무도 못 연다 — 만든 것을 되돌린다
    await db.from("study_groups").delete().eq("id", group.id);
    throwDatabaseError(joined.error);
  }
  return group;
}

/** 그룹 지우기 — 담당, 또는 관리자(문제가 된 그룹 정리). 든 과목은 남고 그룹 칸만 빈다(FK on delete set null) */
export async function deleteGroup(groupId: string, user: AppUser) {
  const id = uuid(groupId, "그룹 ID");
  if (user.userType === "admin") await loadGroup(id);
  else await requireLeader(id, user);
  const { error } = await getSupabase().from("study_groups").delete().eq("id", id);
  if (error) throwDatabaseError(error);
  clearSubjectAccess();
  clearMemberRoles();
}

/** 사람 넣기 — 담당만 */
export async function addGroupMember(groupId: string, body: unknown, user: AppUser) {
  const group = await requireLeader(uuid(groupId, "그룹 ID"), user);
  const person = await personByEmail(body);
  const db = getSupabase();
  const { count, error: countError } = await db.from("study_group_members").select("user_id", { count: "exact", head: true }).eq("group_id", group.id);
  if (countError) throwDatabaseError(countError);
  if ((count ?? 0) >= MAX_GROUP_MEMBERS) throw new HttpError(409, `그룹 사람은 ${MAX_GROUP_MEMBERS}명까지예요.`);
  const { error } = await db.from("study_group_members").upsert({ group_id: group.id, user_id: person.id }, { onConflict: "group_id,user_id", ignoreDuplicates: true });
  if (error) throwDatabaseError(error);
  clearMemberRoles();
  return { user_id: person.id, nickname: person.nickname ?? "익명", leader: false };
}

/** 사람 빼기 — 담당은 누구든(자기 자신은 빼지 못한다: 그룹 지우기로), 그룹 사람은 자기 자신만(나가기).
 *  빠진 사람이 그룹에 넣어 둔 과목은 그룹에서 같이 빠진다 — 남은 사람들이 그 과목을 계속 보지 않게 */
export async function removeGroupMember(groupId: string, memberId: string, user: AppUser) {
  const id = uuid(groupId, "그룹 ID");
  const target = uuid(memberId, "사람 ID");
  const group = target === user.id ? await requireGroupMember(id, user) : await requireLeader(id, user);
  if (target === group.leader_id) throw new HttpError(400, "담당은 나갈 수 없어요. 그룹을 지워 주세요.");
  const db = getSupabase();
  const { error } = await db.from("study_group_members").delete().eq("group_id", id).eq("user_id", target);
  if (error) throwDatabaseError(error);
  const out = await db.from("subjects").update({ group_id: null }).eq("group_id", id).eq("owner_id", target);
  if (out.error) throwDatabaseError(out.error);
  clearSubjectAccess();
  clearMemberRoles();
}

/** 그룹에서 과목 빼기 — 담당 (주인은 setSubjectGroup으로 뺀다) */
export async function removeGroupSubject(groupId: string, subjectId: string, user: AppUser) {
  const group = await requireLeader(uuid(groupId, "그룹 ID"), user);
  const sid = uuid(subjectId, "과목 ID");
  const { error } = await getSupabase().from("subjects").update({ group_id: null }).eq("id", sid).eq("group_id", group.id);
  if (error) throwDatabaseError(error);
  clearSubjectAccess(sid);
  clearMemberRoles();
}
