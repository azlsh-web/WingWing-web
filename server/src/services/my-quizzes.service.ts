/**
 * 내가 만드는 문제 — 열람자도 자기 문제를 만든다(지도 "★ 다음 설계" ②).
 * 만든 문제는 바로 모두에게(shared, "✍️ 닉네임"). 누구나 🚩 신고할 수 있고 과목 주인(관리자)이 내리거나 닫는다 (2026-11-13 결정).
 * 공식 문제(author_id 없음)는 여기서 건드리지 않는다. 보이는 범위는 get_snapshot이 사용자마다 거른다.
 */
import { getSupabase, throwDatabaseError } from "../config/supabase";
import type { AppUser } from "../types/auth.types";
import type { Row } from "../types/database.types";
import HttpError from "../utils/httpError";
import { intField, objectBody, oneOf, rawText, uuid, uuidList } from "../utils/input";
import { editableSubjectIds, requireEdit, requireRead } from "./access.service";

const CHOICES = { ox: 2, mc3: 3, mc5: 5 } as const;
const MAX_AT_ONCE = 300;

/** 문제 한 개 검사 → 넣을 행. 단원·항목은 이 과목 것이어야 한다 */
function quizRow(raw: unknown, subjectId: string, user: AppUser, units: Set<string>, items: Map<string, string>) {
  const q = objectBody(raw);
  const format = oneOf(q.format, "format", ["ox", "mc3", "mc5"] as const);
  const choicesRaw = q.choices;
  if (!Array.isArray(choicesRaw) || choicesRaw.length !== CHOICES[format]) throw new HttpError(400, `${format} 문제는 선지가 ${CHOICES[format]}개여야 합니다.`);
  const choices = choicesRaw.map((c, i) => {
    const o = objectBody(c);
    const review = o.reviewBlockId == null ? undefined : uuid(o.reviewBlockId, `${i + 1}번 선지 다시 볼 항목`);
    if (review && !items.has(review)) throw new HttpError(400, "다시 볼 항목이 이 과목에 없습니다.");
    return { text: rawText(o.text, "선지", 1000), explanation: rawText(o.explanation, "선지 해설", 2000), ...(review ? { reviewBlockId: review } : {}) };
  });
  const answer = intField(q.answer_index, "answer_index", 0, choices.length - 1);
  const blockIds = uuidList(q.block_ids, "block_ids");
  if (!blockIds.length) throw new HttpError(400, "묻는 항목이 하나 이상 있어야 합니다.");
  for (const b of blockIds) if (!items.has(b)) throw new HttpError(400, "묻는 항목이 이 과목에 없습니다.");
  const covered = [...new Set(blockIds.map((b) => items.get(b)!))];
  for (const u of covered) if (!units.has(u)) throw new HttpError(400, "단원이 이 과목에 없습니다.");
  return {
    row: {
      id: crypto.randomUUID(),
      subject_id: subjectId,
      node_id: covered[0],
      format,
      source: "ai",
      question: rawText(q.question, "지문", 4000),
      choices,
      answer_index: answer,
      explanation: q.explanation == null || q.explanation === "" ? null : rawText(q.explanation, "해설", 4000),
      content_hash: rawText(q.content_hash, "content_hash", 200),
      block_ids: blockIds,
      retired: false,
      author_id: user.id,
      share: "shared",
    },
    covered,
  };
}

/** 여러 문제를 한 번에 저장 (AI zip 왕복 결과 · 직접 쓴 한 문제) */
export async function addMyQuizzes(subjectId: string, body: unknown, user: AppUser) {
  const subject = await requireRead(user, uuid(subjectId, "과목 ID"));
  const list = objectBody(body).quizzes;
  if (!Array.isArray(list) || !list.length || list.length > MAX_AT_ONCE) throw new HttpError(400, `문제를 1~${MAX_AT_ONCE}개 보내 주세요.`);
  const db = getSupabase();
  const nodes = await db.from("nodes").select("id, kind").eq("subject_id", subject.id);
  if (nodes.error) throwDatabaseError(nodes.error);
  const units = new Set(((nodes.data ?? []) as { id: string; kind: string }[]).filter((n) => n.kind === "unit").map((n) => n.id));
  const blocks = await db.from("content_blocks").select("id, node_id, kind").in("node_id", [...units]);
  if (blocks.error) throwDatabaseError(blocks.error);
  const items = new Map(((blocks.data ?? []) as { id: string; node_id: string; kind: string }[]).filter((b) => b.kind === "concept").map((b) => [b.id, b.node_id]));
  const made = list.map((q) => quizRow(q, subject.id, user, units, items));
  const links = made.flatMap((m) => m.covered.map((node_id, ord) => ({ quiz_id: m.row.id, node_id, ord })));
  // 문제와 문제 · 단원 연결을 DB 함수 하나(= 트랜잭션 하나)로 넣는다 (20261211120000_atomic_saves.sql).
  // 따로 넣고 실패하면 손으로 지우던 때는, 그 지우기까지 실패하면 단원에 안 달린 문제가 남았다
  const saved = await db.rpc("add_my_quizzes", { p_quizzes: made.map((m) => m.row), p_links: links });
  if (saved.error) throwDatabaseError(saved.error);
  return { ids: made.map((m) => m.row.id) };
}

async function myQuiz(quizId: string, user: AppUser) {
  const { data, error } = await getSupabase().from("quizzes").select("id, author_id, share").eq("id", uuid(quizId, "문제 ID")).maybeSingle();
  if (error) throwDatabaseError(error);
  const row = data as { id: string; author_id: string | null; share: string } | null;
  if (!row || row.author_id !== user.id) throw new HttpError(404, "Quiz not found");
  return row;
}

/** 공유 신청 / 신청 취소 (만든 사람만). 이미 공유된 문제는 과목 주인 · 함께 만드는 사람이 내린다 */
export async function setShare(quizId: string, body: unknown, user: AppUser) {
  const q = await myQuiz(quizId, user);
  const share = oneOf(objectBody(body).share, "share", ["requested", "private"] as const);
  if (q.share === "shared") throw new HttpError(409, "이미 모두에게 공유된 문제예요.");
  const { error } = await getSupabase().from("quizzes").update({ share }).eq("id", q.id);
  if (error) throwDatabaseError(error);
}

/** 내 문제 빼기: 지우지 않고 은퇴(풀이 기록 보존). 공유된 문제는 과목 주인 · 함께 만드는 사람이 문제집에서 내린다(content retireQuiz) */
export async function retireMine(quizId: string, user: AppUser) {
  const q = await myQuiz(quizId, user);
  if (q.share === "shared") throw new HttpError(409, "모두에게 공유된 문제는 과목 주인이나 함께 만드는 사람이 내릴 수 있어요.");
  const { error } = await getSupabase().from("quizzes").update({ retired: true }).eq("id", q.id);
  if (error) throwDatabaseError(error);
}

type Person = { id: string; name: string; nickname: string | null; email: string };
/** 실명·이메일은 개발자에게만 — 과목을 만든 친구에게는 닉네임만 (2026-11-16 역할 정리) */
const shown = (p: Person, user: AppUser) =>
  user.userType === "admin" ? p : { id: p.id, name: p.nickname ?? "익명", nickname: p.nickname ?? "익명", email: "" };

// ── 내 과목 문제의 공유 신청 검토 (개발자·만든 사람)
export async function listRequests(user: AppUser) {
  const db = getSupabase();
  // 내 과목 + 함께 만드는 과목 (2026-12-12 역할 층)
  const ids = await editableSubjectIds(user);
  const subjects = ids.length ? await db.from("subjects").select("id, name").in("id", ids) : { data: [], error: null };
  if (subjects.error) throwDatabaseError(subjects.error);
  const names = new Map(((subjects.data ?? []) as { id: string; name: string }[]).map((s) => [s.id, s.name]));
  if (!names.size) return [];
  const { data, error } = await db.from("quizzes").select("id, subject_id, node_id, format, question, choices, answer_index, explanation, author_id, created_at")
    .eq("share", "requested").eq("retired", false).in("subject_id", [...names.keys()]).order("created_at");
  if (error) throwDatabaseError(error);
  const rows = (data ?? []) as Row[];
  const authors = [...new Set(rows.map((r) => String(r.author_id)))];
  const people = authors.length ? await db.from("profiles").select("id, name, nickname, email").in("id", authors) : { data: [], error: null };
  if (people.error) throwDatabaseError(people.error);
  const who = new Map(((people.data ?? []) as Person[]).map((p) => [p.id, shown(p, user)]));
  return rows.map((r) => ({ ...r, subject_name: names.get(String(r.subject_id)), author: who.get(String(r.author_id)) ?? null }));
}
export async function review(quizId: string, body: unknown, user: AppUser) {
  const id = uuid(quizId, "문제 ID");
  const { data, error } = await getSupabase().from("quizzes").select("subject_id, share").eq("id", id).maybeSingle();
  if (error) throwDatabaseError(error);
  if (!data) throw new HttpError(404, "Quiz not found");
  await requireEdit(user, String((data as Row).subject_id));
  const approve = objectBody(body).approve === true;
  const up = await getSupabase().from("quizzes").update({ share: approve ? "shared" : "rejected" }).eq("id", id);
  if (up.error) throwDatabaseError(up.error);
}

// ── 🚩 신고: 누구나 (그 과목을 볼 수 있는 사람)
export async function report(quizId: string, body: unknown, user: AppUser) {
  const id = uuid(quizId, "문제 ID");
  const { data, error } = await getSupabase().from("quizzes").select("subject_id").eq("id", id).maybeSingle();
  if (error) throwDatabaseError(error);
  if (!data) throw new HttpError(404, "Quiz not found");
  await requireRead(user, String((data as Row).subject_id));
  const message = rawText(objectBody(body ?? {}).message ?? "", "message", 1000).trim();
  if (!message) throw new HttpError(400, "무엇이 이상한지 적어 주세요.");
  const ins = await getSupabase().from("quiz_reports").insert({ quiz_id: id, user_id: user.id, message });
  if (ins.error) throwDatabaseError(ins.error);
}

/** 관리자: 아직 처리 안 한 신고 (내 과목) — 문제 내용·만든 사람·신고한 사람과 함께 */
export async function listReports(user: AppUser) {
  const db = getSupabase();
  // 내 과목 + 함께 만드는 과목 (2026-12-12 역할 층)
  const ids = await editableSubjectIds(user);
  const subjects = ids.length ? await db.from("subjects").select("id, name").in("id", ids) : { data: [], error: null };
  if (subjects.error) throwDatabaseError(subjects.error);
  const names = new Map(((subjects.data ?? []) as { id: string; name: string }[]).map((s) => [s.id, s.name]));
  if (!names.size) return [];
  const reps = await db.from("quiz_reports").select("id, quiz_id, user_id, message, created_at").is("resolved_at", null).order("created_at");
  if (reps.error) throwDatabaseError(reps.error);
  const list = (reps.data ?? []) as { id: string; quiz_id: string; user_id: string; message: string; created_at: string }[];
  if (!list.length) return [];
  const qs = await db.from("quizzes").select("id, subject_id, format, question, choices, answer_index, explanation, author_id, retired").in("id", [...new Set(list.map((r) => r.quiz_id))]);
  if (qs.error) throwDatabaseError(qs.error);
  const quizzes = new Map(((qs.data ?? []) as Row[]).filter((q) => names.has(String(q.subject_id))).map((q) => [String(q.id), q]));
  const people = [...new Set([...list.map((r) => r.user_id), ...[...quizzes.values()].map((q) => q.author_id as string | null).filter((x): x is string => !!x)])];
  const ps = people.length ? await db.from("profiles").select("id, name, nickname, email").in("id", people) : { data: [], error: null };
  if (ps.error) throwDatabaseError(ps.error);
  const who = new Map(((ps.data ?? []) as Person[]).map((p) => [p.id, shown(p, user)]));
  return list.filter((r) => quizzes.has(r.quiz_id)).map((r) => {
    const q = quizzes.get(r.quiz_id)!;
    return { ...r, quiz: { ...q, subject_name: names.get(String(q.subject_id)) }, reporter: who.get(r.user_id) ?? null, author: q.author_id ? who.get(String(q.author_id)) ?? null : null };
  });
}

/** 관리자: 신고 처리 — retire = 문제 내리기(지우지 않고 은퇴), dismiss = 문제 그대로 두고 닫기. 같은 문제의 열린 신고를 함께 닫는다 */
export async function resolveReport(reportId: string, body: unknown, user: AppUser) {
  const id = uuid(reportId, "신고 ID");
  const action = oneOf(objectBody(body).action, "action", ["retire", "dismiss"] as const);
  const db = getSupabase();
  const r = await db.from("quiz_reports").select("quiz_id").eq("id", id).maybeSingle();
  if (r.error) throwDatabaseError(r.error);
  if (!r.data) throw new HttpError(404, "Report not found");
  const quizId = String((r.data as Row).quiz_id);
  const q = await db.from("quizzes").select("subject_id").eq("id", quizId).maybeSingle();
  if (q.error) throwDatabaseError(q.error);
  if (!q.data) throw new HttpError(404, "Quiz not found");
  await requireEdit(user, String((q.data as Row).subject_id));
  if (action === "retire") {
    const up = await db.from("quizzes").update({ retired: true }).eq("id", quizId);
    if (up.error) throwDatabaseError(up.error);
  }
  const done = await db.from("quiz_reports").update({ resolved_at: new Date().toISOString(), resolution: action === "retire" ? "retired" : "dismissed" }).eq("quiz_id", quizId).is("resolved_at", null);
  if (done.error) throwDatabaseError(done.error);
}
