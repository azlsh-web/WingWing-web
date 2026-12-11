/**
 * 홈 요약 (GET /api/subjects/home-stats, 2026-12-11) — 홈에서 "얼마나 했는지"를 그릴 재료.
 * 과목 전체(get_snapshot, 과목마다 약 480kB)를 받지 않게, 풀이 계산에 드는 칸만 준다:
 *   과목마다 지금 쓰는 문제의 id · 해시 + 내 풀이 줄(문제 · 풀이 묶음 · 맞음 · 컨닝 · 시각 · 해시).
 * 셈은 서버가 하지 않는다 — 화면이 과목 화면과 같은 함수(src/core의 latestResults · activityByDay)로 센다.
 * 서버 시계는 UTC라 "오늘"을 서버가 정하면 한국 날짜와 어긋나기도 한다.
 */
import { getSupabase, throwDatabaseError } from "../config/supabase";
import type { AppUser } from "../types/auth.types";
import type { Row } from "../types/database.types";
import { allRows } from "../utils/allRows";
import HttpError from "../utils/httpError";
import { uuidList } from "../utils/input";
import { listSubjects } from "./subjects.service";

/** 이어서 공부하기에 이름을 붙일 단원 수 (과목마다 하나씩 기억하므로 과목 수만큼이면 된다) */
const MAX_UNITS = 40;

/** ?units=id,id,… → UUID 목록. 없으면 빈 목록 */
function unitIdsOf(query: unknown): string[] {
  const raw = (query as { units?: unknown } | null | undefined)?.units;
  if (raw === undefined || raw === "") return [];
  if (typeof raw !== "string" || raw.length > MAX_UNITS * 37) throw new HttpError(400, "'units'가 올바르지 않습니다.");
  return [...new Set(uuidList(raw.split(","), "units", MAX_UNITS))];
}

export async function homeStats(user: AppUser, query: unknown) {
  const unitIds = unitIdsOf(query);
  // 볼 수 있는 과목 = 홈 목록과 같다 (내 과목 + 내가 담은 공개 과목)
  const subjects = await listSubjects(user);
  const ids = subjects.map((r) => String(r.id));
  if (!ids.length) return { subjects: [], units: [] };
  const db = getSupabase();
  const none = Promise.resolve({ data: [] as Row[], error: null });
  const [quizzes, attempts, nodes] = await Promise.all([
    // 은퇴한 문제도 읽는다 — 풀이 줄이 어느 과목 것인지 알아야 해서(스냅숏도 은퇴한 문제의 풀이를 준다). 내보내는 건 지금 쓰는 것만
    allRows((from, to) => db.from("quizzes").select("id, subject_id, content_hash, retired, author_id, share").in("subject_id", ids).order("id").range(from, to)),
    // 내 풀이만. 순서는 스냅숏과 같게(시각 → id): 같은 시각의 풀이는 먼저 쌓인 줄이 먼저다
    allRows((from, to) => db.from("quiz_attempts").select("id, quiz_id, solve_id, is_correct, peeked, at, content_hash").eq("user_id", user.id).order("at").order("id").range(from, to)),
    // 단원 이름: 볼 수 있는 과목의 것만 (남의 비공개 과목 단원 id를 보내도 이름이 나가지 않는다)
    unitIds.length ? db.from("nodes").select("id, subject_id, label, parent_id").in("id", unitIds).in("subject_id", ids) : none,
  ]);
  if (nodes.error) throwDatabaseError(nodes.error);

  const subjectOf = new Map(quizzes.map((q) => [String(q.id), String(q.subject_id)]));
  // 보이는 문제 = 스냅숏과 같은 규칙: 공식(만든 사람 없음) + 모두에게 공유 + 내가 만든 것
  const shown = (q: Row) => !q.retired && (q.author_id == null || q.share === "shared" || q.author_id === user.id);

  const unitRows = (nodes.data ?? []) as Row[];
  const parentIds = [...new Set(unitRows.map((n) => n.parent_id).filter((x): x is string => typeof x === "string"))];
  const parents = parentIds.length ? await db.from("nodes").select("id, label").in("id", parentIds) : await none;
  if (parents.error) throwDatabaseError(parents.error);
  const parentLabel = new Map(((parents.data ?? []) as Row[]).map((p) => [String(p.id), String(p.label)]));

  return {
    subjects: ids.map((subjectId) => ({
      subject_id: subjectId,
      quizzes: quizzes.filter((q) => q.subject_id === subjectId && shown(q)).map((q) => ({ id: q.id, content_hash: q.content_hash })),
      attempts: attempts.filter((a) => subjectOf.get(String(a.quiz_id)) === subjectId),
    })),
    units: unitRows.map((n) => ({
      id: n.id,
      subject_id: n.subject_id,
      label: n.label,
      parent_label: typeof n.parent_id === "string" ? (parentLabel.get(n.parent_id) ?? null) : null,
    })),
  };
}
