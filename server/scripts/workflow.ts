import "dotenv/config";
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { PDFDocument } from "pdf-lib";
import { BUCKET, getSupabase, throwDatabaseError } from "../src/config/supabase";
import { requireOwn } from "../src/services/access.service";
import { runAs } from "../src/services/content.service";
import { createAsset } from "../src/services/files.service";
import { profileResponse, type AppUser } from "../src/types/auth.types";
import type { ProfileRow } from "../src/types/database.types";
import HttpError from "../src/utils/httpError";
import { textField } from "../src/utils/input";
import { requireRoom } from "../src/utils/storageQuota";
import { sniffMatches, UPLOAD_RULES, verifyUploaded } from "../src/utils/uploadPolicy";
import { EMPHASIS_FILE, GAME_FILE, PET_FILES, allItems, buildGamePlan, buildLectureMerge, buildMergePlan, buildPlan, chapterNodes, noteOutline, readResult, type WfConfig, type WfHeading, type WfParsed, type WfReport } from "../../src/core/workflow";
import { fromRow, fromRows, toRow } from "../../src/data/http/rows";
import { snapshotFromRaw } from "../../src/data/http/snapshot";
import { sessionsBetween, termRange } from "../../src/core/term";
import type { ApplyPlan, ClassEvent, ContentBlock, Subject, SubjectSnapshot } from "../../src/types/schema";
import { lecturePrefix, parseLecture } from "../../src/features/subject/make/lectureblocks";

/**
 * 과목 만들기 워크플로 (docs/WORKFLOW.md) — 결과 검사와 반영.
 *   npm run workflow -- check <과목 폴더> <장>        결과 파일 셋 검사 (DB 안 씀)
 *   npm run workflow -- apply <과목 폴더> <장> [--note "고친 점"] [--yes]   검사 통과 시 관리자 과목에 반영. 이미 있는 장은 그 위에 겹친다(같은 키 = 같은 블록 — 펜·포스트잇·문제가 그대로). 빠지는 항목이 있으면 --yes
 *     과목.json에 "followFrom": "<이 과목>"을 적은 과목은, 그 과목에 없는 장이면 같은 결과를 같이 반영한다(따라 받기)
 *   npm run workflow -- register <과목 폴더> <장>      내용은 그대로 두고 자료·수업 기록만 사이트와 같게 등록하고 반영됨으로 찍기
 *   npm run workflow -- pets <과목 폴더> <장> [--yes]       이미 반영한 장의 펫쌤 설명(브릿지·설명)만 세 쌤(펫쌤_<쌤>.md)으로 바꾸기 — 강조·필기·문제·풀이 기록은 그대로
 *   npm run workflow -- emphasis <과목 폴더> <장> [--yes]   이미 반영한 장의 수업 강조만 강조.md로 바꾸기 — 펫쌤 설명·필기·문제는 그대로
 *   npm run workflow -- game <과목 폴더> <장> [--yes]      🎮 게임 글(Work/<장>/게임.md, tools/workflow/게임점검.py 통과)을 이미 반영한 장에 맞추기 — 같은 자리 게임 블록은 id 유지, 필기·문제·기록은 그대로
 *   npm run workflow -- game-figures <과목 이름> <잘린그림 폴더> [--yes]   🎮 WebP 검사 · 이미 있는 키를 빼고 과목 그림 등록
 *   npm run workflow -- learning-figures <과목 이름> <WebP 폴더> [--yes]   🖼️ 학습 그림(i17-a01-1, tools/workflow/학습그림넣기.py)을 같은 길로 등록 → 그다음 apply
 *   npm run workflow -- replace-figures <과목 이름> <WebP 폴더> [--yes]   🖼️ 이미 올라간 그림을 같은 키로 바꿔 끼우기 (새 경로 + storage_path 옮김, 글은 그대로)
 *   apply … --no-follow   따라 받는 과목에는 반영하지 않기
 *   check · apply는 server/.env가 있으면 과목에 이미 올라간 그림 키를 읽어, 장 폴더 그림/에 파일이 없어도 통과시킨다
 *   npm run workflow -- lectures <과목 폴더> <장> [--yes]   🪄 수업 블록(Work/<장>/수업/<날짜>/수업_<쌤>.md, 쌤마다 · ⭐)을 사이트 🪄 반영과 같게 맞추기 (같은 블록은 id 유지)
 *   npm run workflow -- pull <과목 이름>                  Supabase에 올라간 원본(교재·강의노트·기출·기타 파일, 날짜별 전사본)을 과목/<이름>/BaseData 5칸으로 내려받기 — 이미 있는 파일은 두고
 *   npm run workflow -- no-recording <과목 폴더> <YYYY-MM-DD>  그 날짜 전 수업 중 전사본 없는 날을 달력 "녹음 없음"과 같게 표시
 * 원칙: 사이트(🪄·🎙·달력)에서 같은 일을 한 것과 똑같은 행을 남긴다 — 교재·강의노트는 materials, 녹음은 날짜별 lecture_sessions,
 * 반영 시각은 apply_plan의 applied_material_ids·applied_lecture_ids로 같은 트랜잭션에서.
 * 과목 폴더 = 저장소의 과목/<과목>/ (BaseData = 🪄 보관함 5칸: 교재·강의노트·기출·수업전사본·기타, git 제외 / Work = 만든 결과, git에 올림). 실행 기록은 tools/workflow/기록/<과목>.jsonl
 */

type ChapterCfg = {
  materials: Record<string, { from: number; through: number }>;
  /** 이 장의 강의노트 파일 (사이트 🪄 "강의노트" 칸에 올린 것과 같게 등록) */
  /** skip = 일부러 뼈대에 옮기지 않는 노트 묶음(예: "교재 연습문제"). 나머지 묶음은 검사기가 빠짐없이 확인한다 */
  /** short = 출처에 쓰는 이름(사이트 🪄의 "노트1" — 노트는 1쪽짜리 자료). 있으면 뼈대가 {노트1 1}로 노트를 출처로 단다 */
  notes?: { file: string; week?: number; skip?: string[]; short?: string };
  figures?: { dir: string; prefix: string };
  lectures: Record<string, string>;
};
type SubjectCfg = {
  subject: { name: string; termYear?: number; termSeason?: string; schedule?: { dayOfWeek: number; startTime: string; endTime: string }[] };
  materials: Record<string, { file: string; name: string; kind: string; pageOffset?: number }>;
  chapters: Record<string, ChapterCfg>;
  /** 따라 받기: 이 과목 이름의 과목에 장을 반영할 때, 이 과목에 없는 장(chapters·Work/<장>에 없음)이면 같이 반영 */
  followFrom?: string;
};

const ROOT = resolve(__dirname, "../..");
/** "생명과학"처럼 이름만 주면 과목/<이름>/, 경로를 주면 그 경로 */
function subjectPath(subjectDir: string) {
  const named = resolve(ROOT, "과목", subjectDir);
  return existsSync(named) ? named : resolve(ROOT, subjectDir);
}
const MAX_PART = 45 * 1024 * 1024; // 원본 조각 한 개 상한 (src/data/http/snapshot MAX_ORIGINAL과 같다)

/**
 * 이 과목에 이미 올라가 있는 그림 키 — 장 폴더(그림/, git 제외)에 파일이 없어도 검사를 통과시킨다.
 * 다른 worktree나 사이트에서 올린 그림(c17-01 등)과 learning-figures로 먼저 올린 학습 그림. 읽기만 한다. server/.env가 없으면 빈 목록.
 */
async function registeredFigures(subjectDir: string): Promise<string[]> {
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SECRET_KEY) return [];
  const cfg = JSON.parse(readFileSync(join(subjectPath(subjectDir), "Work", "과목.json"), "utf8")) as SubjectCfg;
  const db = getSupabase();
  const owner = await admin();
  const found = await db.from("subjects").select("id").eq("owner_id", owner.id).eq("name", cfg.subject.name).limit(2);
  if (found.error) throwDatabaseError(found.error);
  if (found.data?.length !== 1) return [];
  const keys: string[] = [];
  // 한 번에 1000줄까지만 오니 끝까지 나눠 읽는다 (tools/shrink-figures.mjs와 같은 이유)
  for (let from = 0; ; from += 1000) {
    const page = await db.from("assets").select("key").eq("subject_id", String(found.data[0]!.id)).order("id").range(from, from + 999);
    if (page.error) throwDatabaseError(page.error);
    keys.push(...(page.data ?? []).map((a) => String((a as { key: string }).key)));
    if ((page.data?.length ?? 0) < 1000) break;
  }
  return keys;
}

function load(subjectDir: string, chapter: string, registered: string[] = []) {
  const dir = subjectPath(subjectDir);
  const cfg = JSON.parse(readFileSync(join(dir, "Work", "과목.json"), "utf8")) as SubjectCfg;
  const ch = cfg.chapters[chapter];
  if (!ch) throw new Error(`과목.json에 ${chapter}가 없어요`);
  const work = join(dir, "Work", chapter);
  const read = (f: string) => (existsSync(join(work, f)) ? readFileSync(join(work, f), "utf8") : "");
  const pets = { ttak: read(PET_FILES.ttak), dajeong: read(PET_FILES.dajeong), yaya: read(PET_FILES.yaya) };
  // 옛 펫쌤.md(목소리 없음, 강조 포함)는 세 쌤 파일도 강조.md도 없을 때만 읽는다
  const anyPet = Object.values(pets).some(Boolean) || Boolean(read(EMPHASIS_FILE));
  const files = { skeleton: read("뼈대.md"), supplements: anyPet ? "" : read("펫쌤.md"), pets, emphasis: read(EMPHASIS_FILE), quizzes: read("문제.md") };
  const figDir = ch.figures ? join(dir, ch.figures.dir) : "";
  const figureFiles = new Map<string, string>(); // fig 키 → png 경로
  if (figDir && existsSync(figDir))
    for (const f of readdirSync(figDir).filter((x) => /\.(png|jpe?g)$/i.test(x)))
      figureFiles.set(ch.figures!.prefix + f.replace(/^\d+\./, "").replace(/\.\w+$/, ""), join(figDir, f));
  const outline = ch.notes ? noteOutline(readFileSync(join(dir, ch.notes.file), "utf8"), ch.notes.skip) : undefined;
  const materials = ch.notes?.short ? { ...ch.materials, [ch.notes.short]: { from: 1, through: 1 } } : ch.materials;
  const wf: WfConfig = { materials, figures: [...new Set([...figureFiles.keys(), ...registered])], lectureDates: Object.keys(ch.lectures), outline };
  const { parsed, report } = readResult(files, wf);
  const bytes = [files.skeleton, files.supplements, files.emphasis, files.quizzes, ...Object.values(pets)].reduce((n, t) => n + Buffer.byteLength(t), 0);
  return { dir, cfg, ch, parsed, report, figureFiles, bytes };
}

function print(report: WfReport) {
  const s = report.stats;
  console.log(`단원 ${s.units} · 항목 ${s.items} · 펫쌤 설명 ${s.supplements} · 문제 ${s.quizzes} (${Object.entries(s.byFormat).map(([k, v]) => `${k} ${v}`).join(", ")}) · 문제 있는 항목 ${s.covered}/${s.items} (유형별 ${Object.entries(s.coveredByFormat).map(([k, v]) => `${k} ${v}`).join(", ")})`);
  for (const e of report.errors) console.log(`  ✗ ${e.file}:${e.line} ${e.message}`);
  for (const w of report.warnings) console.log(`  △ ${w.file}:${w.line} ${w.message}`);
  console.log(report.errors.length ? `검사 실패: 오류 ${report.errors.length}개` : `검사 통과 (확인할 것 ${report.warnings.length}개)`);
}

function log(subject: string, entry: Record<string, unknown>) {
  const dir = join(ROOT, "tools", "workflow", "기록");
  mkdirSync(dir, { recursive: true });
  appendFileSync(join(dir, `${subject}.jsonl`), JSON.stringify({ at: new Date().toISOString(), ...entry }) + "\n");
}

async function admin(): Promise<AppUser> {
  const { data, error } = await getSupabase().from("profiles").select("*").eq("user_type", "admin").eq("is_active", true);
  if (error) throwDatabaseError(error);
  if (!data || data.length !== 1) throw new Error("관리자 계정이 정확히 하나여야 해요");
  return profileResponse(data[0] as ProfileRow);
}

/** mustExist = 따라 받는 과목: 없으면 만들지 않고 알리고 건너뛴다(빈 문자열) */
async function ensureSubject(user: AppUser, cfg: SubjectCfg, mustExist = false) {
  const db = getSupabase();
  const found = await db.from("subjects").select("id").eq("owner_id", user.id).eq("name", cfg.subject.name);
  if (found.error) throwDatabaseError(found.error);
  // 같은 이름 과목이 둘이면 어느 쪽에 넣을지 모른다 — 엉뚱한 과목에 반영하지 않게 멈춘다
  if ((found.data?.length ?? 0) > 1) throw new Error(`"${cfg.subject.name}" 과목이 ${found.data!.length}개예요. 관리 화면에서 하나만 남기고 다시 해 주세요`);
  const info = { term_year: cfg.subject.termYear, term_season: cfg.subject.termSeason, ...(cfg.subject.schedule ? { schedule: cfg.subject.schedule } : {}) };
  if (found.data?.length) {
    const id = String((found.data[0] as { id: string }).id);
    const up = await db.from("subjects").update(info).eq("id", id); // 사이트의 과목 정보 고치기와 같게
    if (up.error) throwDatabaseError(up.error);
    return id;
  }
  if (mustExist) {
    console.log(`따라 받는 과목 "${cfg.subject.name}"이 서버에 없어서 건너뛰어요`);
    return "";
  }
  const made = await db.from("subjects").insert({ owner_id: user.id, name: cfg.subject.name, ...info }).select("id");
  if (made.error) throwDatabaseError(made.error);
  console.log(`과목 "${cfg.subject.name}"을 만들었어요 (비공개)`);
  return String((made.data![0] as { id: string }).id);
}

/** 원본 PDF를 45MB 아래 쪽 범위 조각으로 올리고 자료 행을 만든다 (사이트 🪄와 같은 경로 규칙) */
async function ensureMaterial(subjectId: string, dir: string, short: string, m: SubjectCfg["materials"][string]) {
  const db = getSupabase();
  const found = await db.from("materials").select("id, page_count, page_chars").eq("subject_id", subjectId).eq("name", m.name);
  if (found.error) throwDatabaseError(found.error);
  if (found.data?.length) {
    const row = found.data[0] as { id: string; page_count: number; page_chars: number[] | null };
    if (!row.page_chars) {
      // 예전에 올린 행: 사이트 업로드처럼 쪽마다 글자 칸을 채운다(스캔본이라 빈 글자)
      const pages = Array.from({ length: row.page_count }, (_, i) => ({ page: i + 1, text: "" }));
      const u = await db.from("materials").update({ pages, page_chars: pages.map(() => 0) }).eq("id", row.id);
      if (u.error) throwDatabaseError(u.error);
    }
    return row.id;
  }
  console.log(`자료 "${short}" 올리는 중…`);
  const src = await PDFDocument.load(readFileSync(join(dir, m.file)), { ignoreEncryption: true });
  const total = src.getPageCount();
  const id = crypto.randomUUID();
  const base = `${subjectId}/materials/${id}`;
  const parts: { from: number; through: number }[] = [];
  const size = statSync(join(dir, m.file)).size;
  let per = Math.max(1, Math.floor(total / Math.ceil(size / (MAX_PART * 0.8))));
  for (let from = 1; from <= total; ) {
    const through = Math.min(total, from + per - 1);
    const doc = await PDFDocument.create();
    (await doc.copyPages(src, Array.from({ length: through - from + 1 }, (_, i) => from - 1 + i))).forEach((p) => doc.addPage(p));
    const bytes = await doc.save();
    if (bytes.length > MAX_PART && per > 1) {
      per = Math.max(1, Math.floor(per / 2));
      continue;
    }
    const up = await db.storage.from(BUCKET).upload(`${base}.${parts.length + 1}`, bytes, { contentType: "application/pdf", upsert: true });
    if (up.error) throw new Error(`조각 올리기 실패: ${up.error.message}`);
    parts.push({ from, through });
    console.log(`  ${from}-${through}쪽 (${(bytes.length / 1048576).toFixed(1)}MB)`);
    from = through + 1;
  }
  // 사이트 업로드와 같은 칸: 쪽마다 글자(스캔본이면 빈 글자) · 쪽마다 글자 수
  const pages = Array.from({ length: total }, (_, i) => ({ page: i + 1, text: "" }));
  const row = { id, subject_id: subjectId, name: m.name, kind: m.kind, page_count: total, pages, page_chars: pages.map(() => 0), storage_path: base, file_parts: parts, page_offset: m.pageOffset ?? null };
  const ins = await db.from("materials").insert(row);
  if (ins.error) throwDatabaseError(ins.error);
  return id;
}

/** 강의노트 md: 사이트 🪄 "강의노트" 칸에 올린 것과 같게 — 원본 파일 + 글자 한 쪽 */
async function ensureNotes(subjectId: string, dir: string, notes: NonNullable<ChapterCfg["notes"]>) {
  const db = getSupabase();
  const name = basename(notes.file);
  const found = await db.from("materials").select("id").eq("subject_id", subjectId).eq("name", name).eq("kind", "slides");
  if (found.error) throwDatabaseError(found.error);
  if (found.data?.length) return String((found.data[0] as { id: string }).id);
  const raw = readFileSync(join(dir, notes.file));
  const text = raw.toString("utf8").trim();
  const id = crypto.randomUUID();
  const path = `${subjectId}/materials/${id}`;
  const up = await db.storage.from(BUCKET).upload(path, raw, { contentType: "text/markdown", upsert: true });
  if (up.error) throw new Error(`강의노트 올리기 실패: ${up.error.message}`);
  const row = { id, subject_id: subjectId, name, kind: "slides", page_count: 1, pages: [{ page: 1, text }], page_chars: [text.length], storage_path: path, ...(notes.week ? { week: notes.week } : {}) };
  const ins = await db.from("materials").insert(row);
  if (ins.error) throwDatabaseError(ins.error);
  console.log(`강의노트 "${name}" 등록`);
  return id;
}

/** 녹음 전사본: 사이트 달력 → 그날 "전사본 넣기"와 같게 날짜별 수업 기록 (있으면 그대로, 전사본이 비었으면 채움) */
async function ensureLectures(subjectId: string, dir: string, lectures: Record<string, string>) {
  const db = getSupabase();
  const ids: string[] = [];
  for (const [date, file] of Object.entries(lectures)) {
    const text = readFileSync(join(dir, file), "utf8").trim();
    const found = await db.from("lecture_sessions").select("id, transcript_text").eq("subject_id", subjectId).eq("date", date).order("created_at").limit(1);
    if (found.error) throwDatabaseError(found.error);
    const row = (found.data ?? [])[0] as { id: string; transcript_text: string } | undefined;
    if (row) {
      if (!row.transcript_text.trim()) {
        const u = await db.from("lecture_sessions").update({ transcript_text: text }).eq("id", row.id);
        if (u.error) throwDatabaseError(u.error);
      }
      ids.push(row.id);
      continue;
    }
    const ins = await db.from("lecture_sessions").insert({ subject_id: subjectId, date, live_scratchpad: "", transcript_text: text }).select("id");
    if (ins.error) throwDatabaseError(ins.error);
    ids.push(String((ins.data![0] as { id: string }).id));
    console.log(`수업 기록 ${date} 전사본 넣음`);
  }
  return ids;
}

/** 쓰인 그림만 올린다. 이미 있는 키는 그대로 (그림은 장 반영과 따로 남는다 — 다시 반영해도 안 지운다) */
async function ensureFigures(subjectId: string, parsed: WfParsed, files: Map<string, string>) {
  const db = getSupabase();
  const used = new Map<string, string>(); // 키 → 설명
  const texts = [...allItems(parsed.chapters).map((x) => x.item.markdown), ...parsed.supplements.map((s) => s.markdown), ...parsed.quizzes.map((q) => q.question)];
  for (const t of texts) for (const m of t.matchAll(/!\[([^\]]*)\]\(fig:([^)\s]+)\)/g)) used.set(m[2]!, m[1]!);
  if (!used.size) return;
  const have = await db.from("assets").select("key").eq("subject_id", subjectId).in("key", [...used.keys()]);
  if (have.error) throwDatabaseError(have.error);
  const exists = new Set(((have.data ?? []) as { key: string }[]).map((a) => a.key));
  for (const [key, caption] of used) {
    if (exists.has(key)) continue;
    const id = crypto.randomUUID();
    const path = `${subjectId}/${id}`;
    const file = files.get(key)!;
    const up = await db.storage.from(BUCKET).upload(path, readFileSync(file), { contentType: file.toLowerCase().endsWith(".png") ? "image/png" : "image/jpeg" });
    if (up.error) throw new Error(`그림 올리기 실패 ${key}: ${up.error.message}`);
    const ins = await db.from("assets").insert({ id, subject_id: subjectId, key, storage_path: path, caption });
    if (ins.error) throwDatabaseError(ins.error);
    console.log(`  그림 ${key} (${basename(file)})`);
  }
  // 원본 PNG 그대로 올라간다 — 화면이 느려지지 않게 줄인다 (사이트에서 올린 그림은 브라우저가 줄인다)
  if ([...used.keys()].some((k) => !exists.has(k))) console.log("  → 그림을 새로 올렸다: node --env-file=server/.env tools/shrink-figures.mjs --apply 로 줄이기");
}

/** 장 번호 순서로 최상위 자리 찾기 */
async function chapterSlot(subjectId: string, label: string) {
  const { data, error } = await getSupabase().from("nodes").select("label, position").eq("subject_id", subjectId).is("parent_id", null).order("position");
  if (error) throwDatabaseError(error);
  const num = (s: string) => Number(/^(\d+)/.exec(s)?.[1] ?? Number.NaN);
  const rows = (data ?? []) as { label: string; position: string }[];
  const me = num(label);
  const before = rows.filter((r) => num(r.label) < me).pop();
  const after = rows.find((r) => num(r.label) > me);
  return { afterPosition: before?.position ?? null, beforePosition: after?.position ?? null };
}

/** 그 사람으로 본 과목 스냅숏 (사이트가 받는 것과 같다) */
async function snapshot(user: AppUser, subjectId: string): Promise<SubjectSnapshot> {
  return snapshotFromRaw((await runAs(user, "get_snapshot", { p_subject_id: subjectId })) as Parameters<typeof snapshotFromRaw>[0]);
}

/** 이미 반영한 장의 최상위 노드: 이 장의 앞 반영(wf:<장>:<시각>, 되돌리지 않은 것)이 만든 최상위 노드 */
async function chapterRootId(subjectId: string, chapter: string, snap: SubjectSnapshot): Promise<string | undefined> {
  const jobs = await getSupabase().from("ai_apply_jobs").select("created_ids, request_id").eq("subject_id", subjectId).is("undone_at", null).like("request_id", `wf:${chapter}:%`).order("applied_at", { ascending: false });
  if (jobs.error) throwDatabaseError(jobs.error);
  const tops = new Set(snap.nodes.filter((n) => !n.parentId).map((n) => n.id));
  for (const j of (jobs.data ?? []) as { created_ids: { nodes?: string[] } }[]) {
    const top = (j.created_ids.nodes ?? []).find((id) => tops.has(id));
    if (top) return top;
  }
  return undefined;
}

/** ApplyPlan → apply_plan 인자 (httpPort.applyPlan과 같은 모양) */
function planRow(plan: ApplyPlan, more: Record<string, unknown> = {}) {
  return {
    job: toRow(plan.job), nodes: plan.nodes.map(toRow), summary_updates: [], blocks: plan.blocks.map(toRow), revisions: plan.revisions.map(toRow),
    block_pointers: plan.blockPointers.map(toRow), quizzes: plan.quizzes.map(toRow), figure_keys: [], retire_quiz_ids: plan.retireQuizIds ?? [],
    node_updates: (plan.nodeUpdates ?? []).map(toRow),
    block_updates: (plan.blockUpdates ?? []).map((u) => ({ ...toRow(u), item_key: u.itemKey ?? null, note: u.note ?? null })),
    remove_block_ids: plan.removeBlockIds ?? [], remove_node_ids: plan.removeNodeIds ?? [],
    applied_material_ids: [], applied_lecture_ids: plan.appliedLectureIds ?? [], ...more,
  };
}

/** 겹치기 전에 무엇이 빠지는지 보여 준다. 빠지는 게 있으면 --yes 없이는 멈춘다 → 진행하면 true */
async function confirmMerge(subjectId: string, snap: SubjectSnapshot, plan: ReturnType<typeof buildMergePlan>, yes: boolean): Promise<boolean> {
  const { removedItems, removedNodes, replacedQuizzes } = plan.impact;
  const removedOther = (plan.removeBlockIds ?? []).length - removedItems.length;
  console.log(`겹치기: 단원 새로 ${plan.nodes.length} · 고침 ${plan.nodeUpdates?.length ?? 0} / 블록 새로 ${plan.blocks.length} · 글 바뀜 ${plan.blockPointers.length} · 옮김 ${plan.blockUpdates?.length ?? 0} / 문제 새로 ${plan.quizzes.length} · 갈아 끼워 숨김 ${replacedQuizzes.length}`);
  // 숨길 문제가 있으면 먼저 멈춘다 — 글만 고친 반영에서 문제가 조용히 숨겨지지 않게 (2026-12-12, 웹과제 13장 12문제)
  if (replacedQuizzes.length && !yes) {
    const label = new Map(snap.quizzes.map((q) => [q.id, q.pastExamLabel ?? q.question.slice(0, 30)]));
    console.log(`숨길 문제 ${replacedQuizzes.length}개: ${replacedQuizzes.slice(0, 5).map((id) => label.get(id)).join(" · ")}${replacedQuizzes.length > 5 ? " …" : ""}`);
    console.log("진행하려면 --yes를 붙여 다시 실행하세요.");
    return false;
  }
  if (!removedItems.length && !removedNodes.length && removedOther <= 0) return true;
  const { data, error } = await getSupabase().rpc("kept_on_reapply", { p_subject_id: subjectId, p_block_ids: plan.removeBlockIds ?? [], p_node_ids: removedNodes });
  if (error) throwDatabaseError(error);
  const kept = data as { blocks: string[]; nodes: string[] };
  const keptItems = removedItems.filter((id) => kept.blocks.includes(id)).length;
  const cut = snap.quizzes.filter((q) => !q.retired && q.blockIds?.some((id) => (plan.removeBlockIds ?? []).includes(id) && !kept.blocks.includes(id))).length;
  console.log(`빠짐: 항목 ${removedItems.length}개(기록 달린 ${keptItems}개는 남김) · 설명·수업 블록 ${removedOther}개 · 단원 ${removedNodes.length}개(기록 달린 ${kept.nodes.length}개는 남김) · 그 때문에 숨길 문제 ${cut}개`);
  if (!yes) { console.log("진행하려면 --yes를 붙여 다시 실행하세요."); return false; }
  return true;
}

async function apply(subjectDir: string, chapter: string, note: string, yes = false, follow = true) {
  const loaded = load(subjectDir, chapter, await registeredFigures(subjectDir));
  const { cfg, report } = loaded;
  print(report);
  if (report.errors.length) {
    log(cfg.subject.name, { step: "apply", chapter, ok: false, errors: report.errors.length, stats: report.stats, note });
    process.exitCode = 1;
    return;
  }
  const user = await admin();
  await applyInto(user, loaded, cfg.subject, chapter, note, yes);
  // 따라 받는 과목(과목.json followFrom = 이 과목)에 이 장이 없으면 같은 결과를 같이 반영한다 (DECISIONS 2026-12-09)
  for (const f of follow ? followers(cfg.subject.name, chapter) : []) {
    console.log(`\n"${f.name}"에는 ${chapter}가 없어서 같이 반영해요`);
    await applyInto(user, loaded, f, chapter, `${cfg.subject.name}에서 따라 반영${note ? ` — ${note}` : ""}`, yes, true);
  }
}

/** 이 과목을 따라 받는 과목: 과목/<이름>/Work/과목.json에 "followFrom": "<이 과목 이름>"이 있고, 그 장을 스스로 만들지 않은(과목.json chapters에도 Work/<장> 폴더에도 없는) 과목 */
function followers(name: string, chapter: string): SubjectCfg["subject"][] {
  const base = join(ROOT, "과목");
  const out: SubjectCfg["subject"][] = [];
  for (const d of readdirSync(base)) {
    const p = join(base, d, "Work", "과목.json");
    if (!existsSync(p)) continue;
    const c = JSON.parse(readFileSync(p, "utf8")) as SubjectCfg;
    if (c.followFrom !== name || c.subject.name === name) continue;
    if (c.chapters[chapter] || existsSync(join(base, d, "Work", chapter))) continue;
    out.push(c.subject);
  }
  return out;
}

/** 읽은 결과를 과목 하나에 반영 — 자료·그림·수업 기록 등록 + 새로 또는 겹치기 (사이트 🪄와 같은 행) */
async function applyInto(user: AppUser, loaded: ReturnType<typeof load>, subject: SubjectCfg["subject"], chapter: string, note: string, yes: boolean, follower = false) {
  const t0 = Date.now();
  const { dir, cfg, ch, parsed, report, figureFiles, bytes } = loaded;
  const subjectId = await ensureSubject(user, { ...cfg, subject }, follower);
  if (!subjectId) return;

  // 이미 있는 장이면 앞 반영을 되돌리지 않고 그 위에 겹친다 (되돌리면 블록에 달린 펜·포스트잇·내 화면 글이 지워지고 문제가 끊긴다)
  const prefix = `wf:${chapter}:`;
  const now = new Date().toISOString();
  const snap = await snapshot(user, subjectId);
  const rootId = await chapterRootId(subjectId, chapter, snap);
  if (follower && !rootId) {
    // 따라 받는 과목에 같은 번호 장이 이 도구 밖(사이트 🪄 등)에서 이미 생겼으면 덮지 않는다
    const num = (s: string) => /^(\d+)/.exec(s)?.[1];
    const own = snap.nodes.find((n) => !n.parentId && num(n.label) === num(chapter));
    if (own) {
      console.log(`"${subject.name}"에 이미 "${own.label}"이 있어서 건너뛰어요`);
      log(subject.name, { step: "apply", chapter, ok: false, note: `${note} — 이미 있는 장이라 건너뜀` });
      return;
    }
  }
  const materialIds: Record<string, string> = {};
  for (const short of Object.keys(ch.materials)) materialIds[short] = await ensureMaterial(subjectId, dir, short, cfg.materials[short]!);
  await ensureFigures(subjectId, parsed, figureFiles);
  const noteId = ch.notes ? await ensureNotes(subjectId, dir, ch.notes) : null;
  if (noteId && ch.notes?.short) materialIds[ch.notes.short] = noteId; // 노트를 출처로 단 항목 (사이트 🪄와 같게)
  const lectureIds = await ensureLectures(subjectId, dir, ch.lectures);

  const ctx = { subjectId, materialIds, requestId: prefix + now, now, note: `${subject.name} ${chapter} 워크플로 ${rootId ? "다시 " : ""}반영${note ? ` — ${note}` : ""}` };
  let plan: ApplyPlan;
  if (rootId) {
    const merged = buildMergePlan({ parsed, snap, rootId, parts: ["개념", "설명", "문제"], ctx });
    if (!(await confirmMerge(subjectId, snap, merged, yes))) return;
    plan = merged;
  } else plan = buildPlan(parsed, { ...ctx, ...(await chapterSlot(subjectId, parsed.chapters[0]!.label)) });
  // 사이트 🪄 반영처럼: 쓴 자료·수업 기록에 반영 시각 (되돌리면 다시 대기)
  const p = planRow(plan, { applied_material_ids: [...new Set([...Object.values(materialIds), ...(noteId ? [noteId] : [])])], applied_lecture_ids: lectureIds });
  await runAs(user, "apply_plan", { p });
  const ms = Date.now() - t0;
  console.log(`반영했어요: 노드 ${plan.nodes.length} · 블록 ${plan.blocks.length} · 문제 ${plan.quizzes.length} (${(ms / 1000).toFixed(1)}초)`);
  log(subject.name, { step: "apply", chapter, ok: true, jobId: plan.job.id, ms, bytes, stats: report.stats, warnings: report.warnings.length, note });
}

/** 이미 반영한 장: 내용(블록·문제·친구 기록)은 그대로 두고 자료·수업 기록만 사이트와 같게 등록 + 반영됨 */
async function register(subjectDir: string, chapter: string) {
  const { dir, cfg, ch } = load(subjectDir, chapter);
  const user = await admin();
  const subjectId = await ensureSubject(user, cfg);
  const ids: string[] = [];
  for (const short of Object.keys(ch.materials)) ids.push(await ensureMaterial(subjectId, dir, short, cfg.materials[short]!));
  if (ch.notes) ids.push(await ensureNotes(subjectId, dir, ch.notes));
  const lectureIds = await ensureLectures(subjectId, dir, ch.lectures);
  const db = getSupabase();
  const jobs = await db.from("ai_apply_jobs").select("applied_at").eq("subject_id", subjectId).is("undone_at", null).like("request_id", `wf:${chapter}:%`).order("applied_at", { ascending: false }).limit(1);
  if (jobs.error) throwDatabaseError(jobs.error);
  const at = String((jobs.data?.[0] as { applied_at?: string } | undefined)?.applied_at ?? new Date().toISOString());
  const m = await db.from("materials").update({ applied_at: at }).in("id", ids).is("applied_at", null);
  if (m.error) throwDatabaseError(m.error);
  const l = await db.from("lecture_sessions").update({ applied_at: at }).in("id", lectureIds).is("applied_at", null);
  if (l.error) throwDatabaseError(l.error);
  console.log(`${chapter}: 자료 ${ids.length}개 · 수업 기록 ${lectureIds.length}개를 반영됨(${at})으로 등록했어요`);
  log(cfg.subject.name, { step: "register", chapter, ok: true, materials: ids.length, lectures: lectureIds.length });
}

/**
 * 이미 반영한 장의 펫쌤 설명 또는 수업 강조만 바꾼다 (2026-11-14: 세 쌤, 강조는 따로). 필기 항목·문제·풀이 기록은 그대로.
 *   part = pets     → 브릿지·풀어 설명 (펫쌤_딱쌤·다정쌤·야야쌤.md, 목소리 달림). 강조는 건드리지 않는다
 *   part = emphasis → 수업 강조 (강조.md, 목소리 없음). 펫쌤 설명은 건드리지 않는다
 * 2026-12-08: 지우고 새로 넣지 않고 장 위에 겹친다(buildMergePlan, 설명만) — 같은 항목·종류·쌤은 같은 블록이라 그 위 펜이 남는다.
 * --yes 없으면 개수만 보여 준다. 요청 id wf:<장>:<part>:<시각>
 */
async function replaceNotes(subjectDir: string, chapter: string, yes: boolean, part: "pets" | "emphasis") {
  const { cfg, parsed, report } = load(subjectDir, chapter);
  print(report);
  // 이 종류만 바꾸므로 그 파일의 오류만 막는다 (뼈대·문제는 이미 반영돼 있고 여기서 건드리지 않는다)
  const myFiles = new Set<string>(part === "pets" ? Object.values(PET_FILES) : [EMPHASIS_FILE]);
  const label = part === "pets" ? "펫쌤 설명" : "수업 강조";
  const myErrors = report.errors.filter((e) => myFiles.has(e.file));
  if (myErrors.length) { console.log(`${[...myFiles].join("·")} 오류 ${myErrors.length}개 — 반영하지 않아요`); process.exitCode = 1; return; }
  if (report.errors.length) console.log(`(다른 파일 오류 ${report.errors.length}개는 ${label}과 상관없어 넘어가요)`);
  const supp = parsed.supplements.filter((x) => myFiles.has(x.file));
  if (!supp.length) throw new Error(`${[...myFiles].join("·")}가 비었어요`);
  const user = await admin();
  const subjectId = await ensureSubject(user, cfg);
  const snap = await snapshot(user, subjectId);
  const rootId = await chapterRootId(subjectId, chapter, snap);
  if (!rootId) throw new Error(`사이트에 ${chapter}가 없어요 — 먼저 apply`);
  const isEmphasis = (b: ContentBlock) => b.kind === "supplement" && b.note?.style === "emphasis";
  const scope = (b: ContentBlock) => b.note?.style !== "lecture" && (part === "emphasis" ? isEmphasis(b) : !isEmphasis(b));
  const now = new Date().toISOString();
  const plan = buildMergePlan({
    parsed: { ...parsed, supplements: supp }, snap, rootId, parts: ["설명"], supplementScope: scope,
    ctx: { subjectId, materialIds: {}, requestId: `wf:${chapter}:${part}:${now}`, now, note: `${cfg.subject.name} ${chapter} ${part === "pets" ? "펫쌤 세 쌤(딱쌤·다정쌤·야야쌤) 설명" : "수업 강조"}` },
  });
  console.log(`${label}: 새로 ${plan.blocks.length} · 글 바뀜 ${plan.blockPointers.length} · 뺌 ${(plan.removeBlockIds ?? []).length} (같은 블록은 그대로 — 그 위 펜이 남아요)`);
  if (!yes) { console.log("진행하려면 --yes를 붙여 다시 실행하세요."); return; }
  await runAs(user, "apply_plan", { p: planRow(plan) });
  console.log(`${label}을 맞췄어요 (필기·문제·풀이 기록은 그대로)`);
  log(cfg.subject.name, { step: part, chapter, ok: true, jobId: plan.job.id, blocks: plan.blocks.length, changed: plan.blockPointers.length, removed: (plan.removeBlockIds ?? []).length });
}

/**
 * 🪄 수업 블록 맞추기 — 사이트 반영(apply3 syncLectures)과 같은 함수(buildLectureMerge)·같은 요청 id 머리(lec:<장>:)로.
 * 1) 결과 파일을 사이트 검사(parseLecture)로 읽고 오류면 멈춘다 2) 그 장의 수업 블록을 모든 날짜의 글에 맞춘다(같은 항목·날짜·쌤 = 같은 블록) — apply_plan 하나
 * 항목 키 → 블록은 블록에 적힌 항목 키(item_key)로 찾는다. 없으면(키를 적기 전 반영) 단원 이름 + 단원 안 순서로.
 */
async function lectures(subjectDir: string, chapter: string, yes: boolean) {
  const { dir, cfg, parsed, report } = load(subjectDir, chapter);
  if (report.errors.length) { print(report); process.exitCode = 1; return; }
  const base = join(dir, "Work", chapter, "수업");
  const dates = existsSync(base) ? readdirSync(base).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort() : [];
  if (!dates.length) throw new Error(`${base}에 수업 날짜 폴더가 없어요`);
  const texts: Record<string, string> = {};
  for (const d of dates) for (const f of readdirSync(join(base, d))) texts[`수업/${d}/${f}`] = readFileSync(join(base, d, f), "utf8").replace(/^\uFEFF/, "");
  const keysOf = { [chapter]: new Set(allItems(parsed.chapters).map((x) => x.item.key)) };
  const results = dates.map((d) => parseLecture(d, texts, keysOf));
  const errors = results.flatMap((r) => r.errors);
  for (const r of results) console.log(`${r.date}: 블록 ${r.blocks.length}개 (항목 ${new Set(r.blocks.map((b) => b.key)).size} · ⭐ ${r.blocks.filter((b) => b.star).length / 3})`);
  if (errors.length) { for (const e of errors) console.log(`  ✗ ${e}`); process.exitCode = 1; return; }
  const strays = results.flatMap((r) => r.blocks.filter((b) => b.chapter !== chapter));
  if (strays.length) throw new Error(`다른 장의 블록 ${strays.length}개가 섞였어요 — 장마다 따로 실행해요`);

  const user = await admin();
  const subjectId = await ensureSubject(user, cfg);
  const snap = await snapshot(user, subjectId);
  const rootId = await chapterRootId(subjectId, chapter, snap);
  if (!rootId) throw new Error(`사이트에 ${chapter}가 없어요 — 먼저 apply`);
  const keys = chapterKeysByOrder(snap, rootId, parsed);
  const found = await getSupabase().from("lecture_sessions").select("id").eq("subject_id", subjectId).in("date", dates);
  if (found.error) throwDatabaseError(found.error);
  const { skippedKeys, ...plan } = buildLectureMerge({
    subjectId, chapter, now: new Date().toISOString(), keys, blocks: snap.blocks, revisions: snap.revisions,
    lines: results.flatMap((r) => r.blocks.map((b) => ({ ...b, date: r.date }))),
    lectureIds: ((found.data ?? []) as { id: string }[]).map((x) => x.id), requestPrefix: lecturePrefix(chapter),
  });
  if (skippedKeys.length) console.log(`  붙일 항목이 없어 건너뜀: ${skippedKeys.join(", ")}`);
  console.log(`수업 블록: 새로 ${plan.blocks.length} · 글 바뀜 ${plan.blockPointers.length} · 뺌 ${(plan.removeBlockIds ?? []).length} (같은 블록은 그대로)`);
  if (!yes) { console.log("진행하려면 --yes를 붙여 다시 실행하세요."); return; }
  await runAs(user, "apply_plan", { p: planRow(plan) });
  log(cfg.subject.name, { step: "lectures", chapter, ok: true, dates, blocks: plan.blocks.length, changed: plan.blockPointers.length, removed: (plan.removeBlockIds ?? []).length });
}

/** 항목 키 → 지금 장의 항목 블록: 블록에 적힌 키(item_key), 없으면 단원 이름 + 단원 안 순서(반영 명령이 뼈대 순서대로 넣었으므로) */
function chapterKeysByOrder(snap: SubjectSnapshot, rootId: string, parsed: WfParsed): Record<string, string> {
  const nodes = chapterNodes(snap.nodes, rootId);
  const inChapter = new Set(nodes.map((n) => n.id));
  const concepts = snap.blocks.filter((b) => inChapter.has(b.nodeId) && b.kind === "concept").sort((a, b) => (a.position < b.position ? -1 : 1));
  const keys: Record<string, string> = {};
  for (const b of concepts) if (b.itemKey) keys[b.itemKey] = b.id;
  const units: WfHeading[] = [];
  const walk = (h: WfHeading) => { if (h.items.length) units.push(h); h.children.forEach(walk); };
  parsed.chapters.forEach(walk);
  for (const u of units) {
    if (u.items.every((it) => keys[it.key])) continue;
    const unit = nodes.find((n) => n.kind === "unit" && n.label === u.label);
    const items = unit ? concepts.filter((b) => b.nodeId === unit.id) : [];
    if (items.length !== u.items.length) throw new Error(`"${u.label}" 항목을 찾지 못했어요 (사이트 ${items.length} · 뼈대 ${u.items.length}) — 먼저 apply로 키를 적어 주세요`);
    u.items.forEach((it, j) => { keys[it.key] ??= items[j]!.id; });
  }
  return keys;
}

/** 달력 → 그날 "녹음 없음"과 같게: 학기 첫날부터 before 전날까지 휴강 아닌 수업일 중 전사본 없는 날에 recording = none */
async function noRecording(subjectDir: string, before: string) {
  const dir = subjectPath(subjectDir);
  const cfg = JSON.parse(readFileSync(join(dir, "Work", "과목.json"), "utf8")) as SubjectCfg;
  const user = await admin();
  const subjectId = await ensureSubject(user, cfg);
  const db = getSupabase();
  const sub = await db.from("subjects").select("*").eq("id", subjectId).single();
  if (sub.error) throwDatabaseError(sub.error);
  const ev = await db.from("class_events").select("*").eq("subject_id", subjectId);
  if (ev.error) throwDatabaseError(ev.error);
  const subject = fromRow<Subject>(sub.data);
  const last = new Date(`${before}T00:00:00`);
  last.setDate(last.getDate() - 1);
  const to = `${last.getFullYear()}-${String(last.getMonth() + 1).padStart(2, "0")}-${String(last.getDate()).padStart(2, "0")}`;
  const days = sessionsBetween(subject, fromRows<ClassEvent>(ev.data), termRange(subject).start, to).filter((x) => !x.cancelled).map((x) => x.date);
  let marked = 0;
  for (const date of [...new Set(days)]) {
    const found = await db.from("lecture_sessions").select("id, transcript_text, recording").eq("subject_id", subjectId).eq("date", date).order("created_at").limit(1);
    if (found.error) throwDatabaseError(found.error);
    const row = (found.data ?? [])[0] as { id: string; transcript_text: string; recording: string | null } | undefined;
    if (row?.transcript_text.trim() || row?.recording === "none") continue;
    const r = row
      ? await db.from("lecture_sessions").update({ recording: "none" }).eq("id", row.id)
      : await db.from("lecture_sessions").insert({ subject_id: subjectId, date, live_scratchpad: "", transcript_text: "", recording: "none" });
    if (r.error) throwDatabaseError(r.error);
    marked++;
    console.log(`  ${date} 녹음 없음`);
  }
  console.log(`${before} 전 수업 ${days.length}번 중 ${marked}번을 녹음 없음으로 표시했어요`);
  log(cfg.subject.name, { step: "no-recording", before, ok: true, marked });
}

/** 🪄 보관함 칸 = BaseData 폴더 (사이트 🪄 ① 자료 칸과 같은 5칸) */
const KIND_DIR: Record<string, string> = { textbook: "교재", slides: "강의노트", "past-exam": "기출", other: "기타" };
const BASE_DIRS = ["교재", "강의노트", "기출", "수업전사본", "기타"];

/** 원본은 Supabase가 보관하고 로컬 BaseData는 작업대 — 다른 컴퓨터나 친구가 사이트로 만든 과목도 같은 5칸으로 받는다.
 *  녹음(m4a)은 사이트에 안 올라가서 받을 수 없다(전사본 글만). 이미 있는 파일은 덮어쓰지 않는다 */
async function pull(name: string) {
  const user = await admin();
  const db = getSupabase();
  const found = await db.from("subjects").select("id, name").eq("owner_id", user.id).eq("name", name);
  if (found.error) throwDatabaseError(found.error);
  const subject = found.data?.[0] as { id: string; name: string } | undefined;
  if (!subject) throw new Error(`관리자 과목 중에 "${name}"이 없어요`);
  const base = join(ROOT, "과목", name, "BaseData");
  for (const d of BASE_DIRS) mkdirSync(join(base, d), { recursive: true });
  const download = async (path: string) => {
    const got = await db.storage.from(BUCKET).download(path);
    if (got.error) throw new Error(`${path}: ${got.error.message}`);
    return new Uint8Array(await got.data.arrayBuffer());
  };
  const mats = await db.from("materials").select("name, kind, storage_path, file_parts").eq("subject_id", subject.id);
  if (mats.error) throwDatabaseError(mats.error);
  let saved = 0, kept = 0, textOnly = 0;
  for (const m of (mats.data ?? []) as { name: string; kind: string; storage_path: string | null; file_parts: { from: number; through: number }[] | null }[]) {
    const out = join(base, KIND_DIR[m.kind] ?? "기타", basename(m.name));
    if (existsSync(out)) { kept++; continue; }
    if (!m.storage_path) { textOnly++; continue; }
    let bytes: Uint8Array;
    if (m.file_parts?.length) {
      // 큰 원본은 쪽 범위 조각으로 올라가 있다 → 한 PDF로 다시 붙인다
      const whole = await PDFDocument.create();
      for (let i = 1; i <= m.file_parts.length; i++) {
        const part = await PDFDocument.load(await download(`${m.storage_path}.${i}`), { ignoreEncryption: true });
        for (const pg of await whole.copyPages(part, part.getPageIndices())) whole.addPage(pg);
      }
      bytes = await whole.save();
    } else bytes = await download(m.storage_path);
    writeFileSync(out, bytes);
    saved++;
    console.log(`  받음 ${KIND_DIR[m.kind] ?? "기타"}/${basename(m.name)}`);
  }
  const lectures = await db.from("lecture_sessions").select("date, transcript_text").eq("subject_id", subject.id);
  if (lectures.error) throwDatabaseError(lectures.error);
  // 과목.json에 이미 전사본 파일이 적힌 날짜는 그 파일이 있으면 받지 않는다(같은 글이 이름만 달리 둘이 되지 않게)
  const cfgPath = join(ROOT, "과목", name, "Work", "과목.json");
  const known = new Set<string>();
  if (existsSync(cfgPath))
    for (const ch of Object.values((JSON.parse(readFileSync(cfgPath, "utf8")) as SubjectCfg).chapters))
      for (const [date, file] of Object.entries(ch.lectures)) if (existsSync(join(ROOT, "과목", name, file))) known.add(date);
  for (const l of (lectures.data ?? []) as { date: string; transcript_text: string | null }[]) {
    if (!l.transcript_text?.trim()) continue;
    if (known.has(l.date)) { kept++; continue; }
    const out = join(base, "수업전사본", `${l.date}.txt`);
    if (existsSync(out)) { kept++; continue; }
    writeFileSync(out, l.transcript_text, "utf8");
    saved++;
  }
  console.log(`${name}: ${saved}개 받음 · 이미 있어서 둔 것 ${kept}개${textOnly ? ` · 원본 파일 없이 글자만 있는 자료 ${textOnly}개` : ""} → ${base}`);
}

/** 🎮 게임 글 맞추기 — 장 머리 · 단원 · 항목마다 game 블록 하나 (core/workflow/game.ts). 사이트 🪄로 게임을 만들 때도 같은 함수를 쓴다 */
async function game(subjectDir: string, chapter: string, yes: boolean) {
  const dir = subjectPath(subjectDir);
  const cfg = JSON.parse(readFileSync(join(dir, "Work", "과목.json"), "utf8")) as SubjectCfg;
  const file = join(dir, "Work", chapter, GAME_FILE);
  if (!existsSync(file)) throw new Error(`${file}이 없어요`);
  const text = readFileSync(file, "utf8");
  const user = await admin();
  const subjectId = await ensureSubject(user, cfg, true);
  if (!subjectId) return;
  const snap = await snapshot(user, subjectId);
  const rootId = await chapterRootId(subjectId, chapter, snap);
  if (!rootId) throw new Error(`사이트에 ${chapter}가 없어요 — 먼저 apply`);
  const now = new Date().toISOString();
  const { plan, problems } = buildGamePlan({ text, snap, rootId, ctx: { subjectId, requestId: `game:${chapter}:${now}`, now, note: `${cfg.subject.name} ${chapter} 🎮 게임 글` } });
  for (const p of problems) console.log(`  ✗ ${GAME_FILE}:${p.line} ${p.message}`);
  if (!plan) { console.log(`반영하지 않아요 (오류 ${problems.length}개)`); process.exitCode = 1; return; }
  const s = plan.stats;
  console.log(`🎮 ${chapter}: 단원 ${s.units} · 몹 ${s.items} · 게임 OX ${s.ox} / 블록 새로 ${s.created} · 글 바뀜 ${s.changed} · 그대로 ${s.same} · 뺌 ${s.removed}`);
  if (!yes) { console.log("진행하려면 --yes를 붙여 다시 실행하세요."); return; }
  if (plan.blocks.length || plan.blockPointers.length || plan.removeBlockIds?.length) await runAs(user, "apply_plan", { p: planRow(plan) });
  console.log("게임 글을 맞췄어요 (필기·문제·풀이 기록은 그대로)");
  log(cfg.subject.name, { step: "game", chapter, ok: true, jobId: plan.job.id, ...s });
}

/** WebP 그림 키 — 🎮 게임 그림(game7-…)과 🖼️ 학습 그림(i17-a01-1, tools/workflow/학습그림넣기.py) */
const FIGURE_KEYS = {
  game: { label: "게임 그림", pattern: /^game\d+-[a-z0-9]+(?:-[a-z0-9]+)*\.webp$/ },
  learning: { label: "학습 그림", pattern: /^i\d+-[a-z0-9]+(?:-[a-z0-9]+)*\.webp$/ },
} as const;

async function gameFigures(subjectName: string, folder: string, yes: boolean, kind: keyof typeof FIGURE_KEYS = "game") {
  const { label, pattern } = FIGURE_KEYS[kind];
  const name = textField(subjectName, "과목 이름", true, 200);
  const dir = resolve(ROOT, folder);
  const contentType = "image/webp";
  const rule = UPLOAD_RULES.image;
  if (!rule.types[contentType]?.includes(".webp")) throw new Error("업로드 규칙에 WebP가 없어요");
  const figures = readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.webp$/i.test(entry.name))
    .map(({ name: fileName }) => {
      if (!pattern.test(fileName)) throw new Error(`${label} 키를 확인해 주세요: ${fileName}`);
      const file = join(dir, fileName);
      const size = statSync(file).size;
      if (size > rule.maxBytes) throw new Error(`그림 용량이 한도를 넘어요: ${fileName}`);
      if (!sniffMatches(contentType, readFileSync(file).subarray(0, 16))) throw new Error(`WebP 파일이 아니에요: ${fileName}`);
      return { key: textField(basename(fileName, ".webp"), "그림 키", true, 200), file, size };
    });
  if (!figures.length) throw new Error(`폴더에 ${label} WebP가 없어요`);
  const bytes = figures.reduce((sum, figure) => sum + figure.size, 0);
  console.log(`${name} ${label} ${figures.length}장 검사 통과 (${(bytes / 1048576).toFixed(1)}MiB)`);
  if (!yes) { console.log("실제로 등록하려면 --yes를 붙여 다시 실행하세요."); return; }

  const owner = await admin();
  const db = getSupabase();
  const found = await db.from("subjects").select("id").eq("owner_id", owner.id).eq("name", name).limit(2);
  if (found.error) throwDatabaseError(found.error);
  if (found.data?.length !== 1) throw new Error(`관리자 소유의 "${name}" 과목이 정확히 하나여야 해요`);
  const subject = await requireOwn(owner, String(found.data[0]!.id));

  const existing = new Set<string>();
  for (let index = 0; index < figures.length; index += 100) {
    const keys = figures.slice(index, index + 100).map((figure) => figure.key);
    const have = await db.from("assets").select("key").eq("subject_id", subject.id).in("key", keys);
    if (have.error) throwDatabaseError(have.error);
    for (const asset of have.data ?? []) existing.add(String(asset.key));
  }
  const pending = figures.filter((figure) => !existing.has(figure.key));
  if (pending.length) await requireRoom(subject, pending.reduce((sum, figure) => sum + figure.size, 0));

  const storage = db.storage.from(BUCKET);
  let uploaded = 0;
  for (const { key, file } of pending) {
    const id = crypto.randomUUID();
    const path = `${subject.id}/${id}`;
    const bytes = readFileSync(file);
    try {
      const result = await storage.upload(path, bytes, { contentType, upsert: false });
      if (result.error) throw new Error("Storage에 파일을 올리지 못했어요");
      // 사이트의 그림 등록과 같이 verifyUploaded로 검사한 뒤 행을 넣는다.
      await createAsset(subject.id, { id, key }, owner);
    } catch (error) {
      if (error instanceof HttpError && error.statusCode === 409) continue;
      // 등록 응답이 끊겼을 수 있으므로 행의 부재를 확인한 뒤에만 파일을 치운다.
      const row = await db.from("assets").select("id").eq("id", id).maybeSingle();
      if (!row.error && !row.data) {
        const removed = await storage.remove([path]);
        if (removed.error) console.error(`${key}: 실패한 업로드의 파일을 치우지 못했어요`);
      }
      throw new Error(`${key}: ${error instanceof Error ? error.message : "그림 등록 실패"}`, { cause: error });
    }
    uploaded++;
    console.log(`  그림 ${key} 등록`);
  }
  console.log(`${name}: 그림 ${uploaded}장 등록 · 기존 키 ${figures.length - uploaded}장 건너뜀`);
}

/**
 * 이미 올라간 학습·게임 그림을 같은 키로 바꿔 끼운다 (2026-12-14, 잘못 그려진 그림 고치기).
 * 새 경로에 올리고 행의 storage_path만 옮긴다 — 같은 경로에 덮으면 서버가 12시간 들고 있는 서명 URL과
 * 브라우저 캐시가 옛 그림을 계속 보여 준다. 키 · 글(fig: 줄)은 그대로라 apply는 필요 없다.
 */
async function replaceFigures(subjectName: string, folder: string, yes: boolean) {
  const name = textField(subjectName, "과목 이름", true, 200);
  const dir = resolve(ROOT, folder);
  const contentType = "image/webp";
  const rule = UPLOAD_RULES.image;
  const figures = readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.webp$/i.test(entry.name))
    .map(({ name: fileName }) => {
      if (!FIGURE_KEYS.learning.pattern.test(fileName) && !FIGURE_KEYS.game.pattern.test(fileName)) throw new Error(`그림 키를 확인해 주세요: ${fileName}`);
      const file = join(dir, fileName);
      const size = statSync(file).size;
      if (size > rule.maxBytes) throw new Error(`그림 용량이 한도를 넘어요: ${fileName}`);
      if (!sniffMatches(contentType, readFileSync(file).subarray(0, 16))) throw new Error(`WebP 파일이 아니에요: ${fileName}`);
      return { key: textField(basename(fileName, ".webp"), "그림 키", true, 200), file, size };
    });
  if (!figures.length) throw new Error("폴더에 WebP가 없어요");

  const owner = await admin();
  const db = getSupabase();
  const found = await db.from("subjects").select("id").eq("owner_id", owner.id).eq("name", name).limit(2);
  if (found.error) throwDatabaseError(found.error);
  if (found.data?.length !== 1) throw new Error(`관리자 소유의 "${name}" 과목이 정확히 하나여야 해요`);
  const subject = await requireOwn(owner, String(found.data[0]!.id));
  const have = await db.from("assets").select("id, key, storage_path").eq("subject_id", subject.id).in("key", figures.map((f) => f.key));
  if (have.error) throwDatabaseError(have.error);
  const rows = new Map((have.data ?? []).map((row) => [String(row.key), row as { id: string; storage_path: string | null }]));
  const missing = figures.filter((f) => !rows.has(f.key)).map((f) => f.key);
  if (missing.length) throw new Error(`아직 없는 키라 바꿀 수 없어요(learning-figures로 먼저): ${missing.join(", ")}`);
  console.log(`${name} 그림 ${figures.length}장 바꾸기 검사 통과: ${figures.map((f) => f.key).join(", ")}`);
  if (!yes) { console.log("실제로 바꾸려면 --yes를 붙여 다시 실행하세요."); return; }

  await requireRoom(subject, figures.reduce((sum, f) => sum + f.size, 0));
  const storage = db.storage.from(BUCKET);
  for (const { key, file } of figures) {
    const row = rows.get(key)!;
    const path = `${subject.id}/${crypto.randomUUID()}`;
    const up = await storage.upload(path, readFileSync(file), { contentType, upsert: false });
    if (up.error) throw new Error(`${key}: Storage에 파일을 올리지 못했어요`);
    await verifyUploaded([path], "image"); // 틀리면 지우고 멈춘다
    const moved = await db.from("assets").update({ storage_path: path }).eq("id", row.id).select("id");
    if (moved.error || moved.data?.length !== 1) {
      await storage.remove([path]);
      throw new Error(`${key}: 그림 행을 옮기지 못했어요`);
    }
    if (row.storage_path) {
      const removed = await storage.remove([row.storage_path]);
      if (removed.error) console.error(`${key}: 옛 파일을 치우지 못했어요(${row.storage_path})`);
    }
    console.log(`  그림 ${key} 바꿈 → ${path}`);
  }
}

async function main() {
  const [cmd, subjectDir, chapter, ...rest] = process.argv.slice(2);
  if (cmd === "replace-figures" && subjectDir && chapter) return replaceFigures(subjectDir, chapter, rest.includes("--yes"));
  if (cmd === "pull" && subjectDir) return pull(subjectDir);
  if (cmd === "no-recording" && subjectDir && chapter) return noRecording(subjectDir, chapter);
  const yes = rest.includes("--yes");
  const words = rest.filter((w) => w !== "--yes");
  if (cmd === "game-figures" || cmd === "learning-figures") {
    if (!subjectDir || !chapter || words.length) throw new Error(`사용법: npm run workflow -- ${cmd} <과목 이름> <WebP 폴더> [--yes]`);
    return gameFigures(subjectDir, chapter, yes, cmd === "game-figures" ? "game" : "learning");
  }
  // --no-follow: 따라 받는 과목(followFrom)에는 반영하지 않는다 — 학습 그림은 생명과학 NEW에만 (2026-12-12, 저장소 1GB)
  const follow = !words.includes("--no-follow");
  const noteWords = words.filter((w) => w !== "--no-follow");
  const note = noteWords[0] === "--note" ? noteWords.slice(1).join(" ") : "";
  if (!cmd || !subjectDir || !chapter || !["check", "apply", "register", "pets", "emphasis", "lectures", "game"].includes(cmd))
    throw new Error("사용법: npm run workflow -- check|apply|register|pets|emphasis|lectures|game <과목 폴더> <장> [--note \"고친 점\"] [--yes] [--no-follow] · game-figures|learning-figures <과목 이름> <WebP 폴더> [--yes] · pull <과목 이름>");
  if (cmd === "pets" || cmd === "emphasis") return replaceNotes(subjectDir, chapter, yes, cmd);
  if (cmd === "lectures") return lectures(subjectDir, chapter, yes);
  if (cmd === "game") return game(subjectDir, chapter, yes);
  if (cmd === "apply") return apply(subjectDir, chapter, note, yes, follow);
  if (cmd === "register") return register(subjectDir, chapter);
  const t0 = Date.now();
  const { cfg, report, bytes } = load(subjectDir, chapter, await registeredFigures(subjectDir));
  print(report);
  log(cfg.subject.name, { step: "check", chapter, ok: !report.errors.length, ms: Date.now() - t0, bytes, errors: report.errors.length, warnings: report.warnings.length, stats: report.stats, note });
  if (report.errors.length) process.exitCode = 1;
}

main().catch((error: Error) => {
  console.error(error.message);
  process.exitCode = 1;
});

