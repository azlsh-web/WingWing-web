/**
 * 접속 상태와 "이 사람으로 보기"(관리자).
 * - 접속: 화면이 1분마다·보는 곳이 바뀔 때 알린다 → profiles.last_seen_at·last_where. 관리 화면이 "지금 접속 중 / N분 전"으로 보여 준다.
 * - 접속 현황(2026-12-13): 아주대 계정 누구에게나 지금 접속 중인 사람의 닉네임 · 과목 · 단원 (online).
 * - 이 사람으로 보기: 관리자가 자기 과목에서 그 사람의 스냅숏(풀이·별표·그 사람이 만든 문제)과 펜·포스트잇을 읽기만 한다.
 *   친구 화면에는 "나와 관리자만 보여요"라고 알린다.
 */
import { getSupabase, throwDatabaseError } from "../config/supabase";
import type { AppUser } from "../types/auth.types";
import type { Row } from "../types/database.types";
import { allRows } from "../utils/allRows";
import HttpError from "../utils/httpError";
import { objectBody, uuid } from "../utils/input";
import { requireOwn, requireRead } from "./access.service";
import { withAuthors } from "./subjects.service";

const clip = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : undefined);

export async function touch(body: unknown, user: AppUser) {
  const w = objectBody(body ?? {}).where;
  const where = w && typeof w === "object" ? (() => {
    const o = w as Record<string, unknown>;
    const out = { subjectId: clip(o.subjectId, 40), subjectName: clip(o.subjectName, 80), nodeId: clip(o.nodeId, 40), nodeLabel: clip(o.nodeLabel, 120), view: clip(o.view, 20) };
    return Object.values(out).some(Boolean) ? out : null;
  })() : null;
  const { error } = await getSupabase().from("profiles").update({ last_seen_at: new Date().toISOString(), last_where: where }).eq("id", user.id);
  if (error) throwDatabaseError(error);
}

/** 1분마다 알리니, 두 번 거르면(2분 30초) 목록에서 빠진다 (사용자 2026-12-13 — 예전 ajou-bio-study와 같게) */
export const ONLINE_MS = 150_000;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const idOf = (v: unknown) => (typeof v === "string" && UUID.test(v) ? v.toLowerCase() : null);

/**
 * 접속 현황: 지금 접속 중인 사람의 닉네임 · 보는 과목 · 단원 (닉네임만 — 실명 · 이메일 · id는 보내지 않는다).
 * 과목 이름 · 단원 이름은 화면이 보낸 글을 믿지 않고 DB에서 다시 읽는다. 묻는 사람이 못 보는 과목(남의 비공개 과목)은
 * 이름을 숨겨 과목 밖에 있는 사람처럼 보인다 — 숨긴 과목이 있다는 티가 나지 않게.
 */
export async function online(user: AppUser) {
  const db = getSupabase();
  const since = new Date(Date.now() - ONLINE_MS).toISOString();
  const { data, error } = await db.from("profiles").select("id, nickname, last_where, last_seen_at")
    .gte("last_seen_at", since).order("last_seen_at", { ascending: false }).limit(100);
  if (error) throwDatabaseError(error);
  // 닉네임이 없는 계정(첫 로그인을 마치지 않은 사람)은 뺀다
  const people = ((data ?? []) as { id: string; nickname: string | null; last_where: Record<string, unknown> | null }[])
    .filter((p) => p.nickname?.trim());
  const where = (p: (typeof people)[number]) => (p.last_where && typeof p.last_where === "object" ? p.last_where : {});
  const readable = new Set<string>();
  await Promise.all([...new Set(people.map((p) => idOf(where(p).subjectId)).filter((x): x is string => !!x))].map(async (id) => {
    try {
      await requireRead(user, id);
      readable.add(id);
    } catch (e) {
      if (!(e instanceof HttpError)) throw e; // 못 보는 과목(404)만 숨기고, DB 오류는 그대로
    }
  }));
  const nodeIds = [...new Set(people.filter((p) => readable.has(idOf(where(p).subjectId) ?? "")).map((p) => idOf(where(p).nodeId)).filter((x): x is string => !!x))];
  const none = Promise.resolve({ data: [] as Row[], error: null });
  const [subjects, nodes] = await Promise.all([
    readable.size ? db.from("subjects").select("id, name").in("id", [...readable]) : none,
    nodeIds.length ? db.from("nodes").select("id, subject_id, label").in("id", nodeIds) : none,
  ]);
  for (const r of [subjects, nodes]) if (r.error) throwDatabaseError(r.error);
  const subjectName = new Map(((subjects.data ?? []) as { id: string; name: string }[]).map((s) => [s.id, s.name]));
  const nodeOf = new Map(((nodes.data ?? []) as { id: string; subject_id: string; label: string }[]).map((n) => [n.id, n]));
  return people.map((p) => {
    const sid = idOf(where(p).subjectId);
    const shown = sid && readable.has(sid) ? sid : null;
    const node = shown ? nodeOf.get(idOf(where(p).nodeId) ?? "") : undefined;
    return {
      nickname: p.nickname!.trim(),
      subject: shown ? subjectName.get(shown) ?? null : null,
      // 단원은 그 과목 것일 때만 (다른 과목 단원 id를 보내도 섞이지 않게)
      unit: node && node.subject_id === shown ? node.label : null,
      me: p.id === user.id,
    };
  });
}

async function target(userId: string) {
  const { data, error } = await getSupabase().from("profiles").select("id").eq("id", uuid(userId, "사용자 ID")).maybeSingle();
  if (error) throwDatabaseError(error);
  if (!data) throw new HttpError(404, "User not found");
  return String((data as Row).id);
}

/** 관리자: 그 사람이 내 과목을 볼 때의 스냅숏 (그 사람의 풀이·별표·만든 문제, 주인 전용 칸은 비움) */
export async function snapshotAs(userId: string, subjectId: string, admin: AppUser) {
  const subject = await requireOwn(admin, uuid(subjectId, "과목 ID"));
  const who = await target(userId);
  const { data, error } = await getSupabase().rpc("run_as_user", { p_user_id: who, p_fn: "get_snapshot", p_args: { p_subject_id: subject.id } });
  if (error) throwDatabaseError(error);
  const snap = data as Row | null;
  if (!snap) throw new HttpError(404, "Subject not found");
  if (who !== admin.id) snap.lectures = [];
  return withAuthors(snap);
}

/** 관리자: 그 사람의 펜 표시·포스트잇·내 화면 글 (내 과목만) */
export async function recordsAs(kind: "marks" | "notes" | "edits", userId: string, subjectId: string, admin: AppUser) {
  const subject = await requireOwn(admin, uuid(subjectId, "과목 ID"));
  const who = await target(userId);
  const table = kind === "marks" ? "text_marks" : kind === "edits" ? "user_text_edits" : "user_notes";
  return allRows((from, to) => getSupabase().from(table).select("*").eq("user_id", who).eq("subject_id", subject.id).order("id").range(from, to));
}
