import "dotenv/config";
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { PDFDocument } from "pdf-lib";
import { BUCKET, getSupabase, throwDatabaseError } from "../src/config/supabase";
import { runAs } from "../src/services/content.service";
import type { AppUser } from "../src/types/auth.types";
import { EMPHASIS_FILE, PET_FILES, allItems, buildPlan, noteOutline, readResult, type WfConfig, type WfHeading, type WfParsed, type WfReport } from "../../src/core/workflow";
import { positionBetween } from "../../src/core/position";
import { fromRow, fromRows, toRow } from "../../src/data/http/rows";
import { sessionsBetween, termRange } from "../../src/core/term";
import type { ClassEvent, ContentBlock, Subject } from "../../src/types/schema";
import { buildLecturePlan, lecturePrefix, parseLecture } from "../../src/features/subject/make/lectureblocks";

/**
 * 과목 만들기 워크플로 (docs/WORKFLOW.md) — 결과 검사와 반영.
 *   npm run workflow -- check <과목 폴더> <장>        결과 파일 셋 검사 (DB 안 씀)
 *   npm run workflow -- apply <과목 폴더> <장> [--note "고친 점"]   검사 통과 시 관리자 과목에 반영 (같은 장의 앞 반영은 되돌림)
 *   npm run workflow -- register <과목 폴더> <장>      내용은 그대로 두고 자료·수업 기록만 사이트와 같게 등록하고 반영됨으로 찍기
 *   npm run workflow -- pets <과목 폴더> <장> [--yes]       이미 반영한 장의 펫쌤 설명(브릿지·설명)만 세 쌤(펫쌤_<쌤>.md)으로 바꾸기 — 강조·필기·문제·풀이 기록은 그대로
 *   npm run workflow -- emphasis <과목 폴더> <장> [--yes]   이미 반영한 장의 수업 강조만 강조.md로 바꾸기 — 펫쌤 설명·필기·문제는 그대로
 *   npm run workflow -- lectures <과목 폴더> <장> [--yes]   🪄 수업 블록(Work/<장>/수업/<날짜>/수업_<쌤>.md, 쌤마다 · ⭐)을 사이트 🪄 반영과 같게 붙이기 — 장을 다시 apply하면 함께 지워지니 다시 실행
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
};

const ROOT = resolve(__dirname, "../..");
/** "생명과학"처럼 이름만 주면 과목/<이름>/, 경로를 주면 그 경로 */
function subjectPath(subjectDir: string) {
  const named = resolve(ROOT, "과목", subjectDir);
  return existsSync(named) ? named : resolve(ROOT, subjectDir);
}
const MAX_PART = 45 * 1024 * 1024; // 원본 조각 한 개 상한 (src/data/http/snapshot MAX_ORIGINAL과 같다)

function load(subjectDir: string, chapter: string) {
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
  const wf: WfConfig = { materials, figures: [...figureFiles.keys()], lectureDates: Object.keys(ch.lectures), outline };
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
  return data[0] as unknown as AppUser;
}

async function ensureSubject(user: AppUser, cfg: SubjectCfg) {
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

async function apply(subjectDir: string, chapter: string, note: string) {
  const t0 = Date.now();
  const { dir, cfg, ch, parsed, report, figureFiles, bytes } = load(subjectDir, chapter);
  print(report);
  if (report.errors.length) {
    log(cfg.subject.name, { step: "apply", chapter, ok: false, errors: report.errors.length, stats: report.stats, note });
    process.exitCode = 1;
    return;
  }
  const user = await admin();
  const subjectId = await ensureSubject(user, cfg);
  const materialIds: Record<string, string> = {};
  for (const short of Object.keys(ch.materials)) materialIds[short] = await ensureMaterial(subjectId, dir, short, cfg.materials[short]!);
  await ensureFigures(subjectId, parsed, figureFiles);
  const noteId = ch.notes ? await ensureNotes(subjectId, dir, ch.notes) : null;
  if (noteId && ch.notes?.short) materialIds[ch.notes.short] = noteId; // 노트를 출처로 단 항목 (사이트 🪄와 같게)
  const lectureIds = await ensureLectures(subjectId, dir, ch.lectures);

  // 같은 장의 앞 반영은 되돌린다 (요청 id = wf:<장>:<시각>)
  const prefix = `wf:${chapter}:`;
  const jobs = await getSupabase().from("ai_apply_jobs").select("id, request_id").eq("subject_id", subjectId).is("undone_at", null).like("request_id", `${prefix}%`);
  if (jobs.error) throwDatabaseError(jobs.error);
  for (const j of (jobs.data ?? []) as { id: string; request_id: string }[]) {
    await runAs(user, "undo_apply_job", { p_job_id: j.id });
    console.log(`앞 반영 ${j.request_id}를 되돌렸어요`);
  }

  const now = new Date().toISOString();
  const slot = await chapterSlot(subjectId, parsed.chapters[0]!.label);
  const plan = buildPlan(parsed, { subjectId, materialIds, ...slot, requestId: prefix + now, now, note: `${cfg.subject.name} ${chapter} 워크플로 반영${note ? ` — ${note}` : ""}` });
  const p = {
    job: toRow(plan.job),
    nodes: plan.nodes.map(toRow),
    summary_updates: [],
    blocks: plan.blocks.map(toRow),
    revisions: plan.revisions.map(toRow),
    block_pointers: [],
    quizzes: plan.quizzes.map(toRow),
    figure_keys: [],
    // 사이트 🪄 반영처럼: 쓴 자료·수업 기록에 반영 시각 (되돌리면 다시 대기)
    applied_material_ids: [...new Set([...Object.values(materialIds), ...(noteId ? [noteId] : [])])],
    applied_lecture_ids: lectureIds,
  };
  await runAs(user, "apply_plan", { p });
  const ms = Date.now() - t0;
  console.log(`반영했어요: 노드 ${plan.nodes.length} · 블록 ${plan.blocks.length} · 문제 ${plan.quizzes.length} (${(ms / 1000).toFixed(1)}초)`);
  log(cfg.subject.name, { step: "apply", chapter, ok: true, jobId: plan.job.id, ms, bytes, stats: report.stats, warnings: report.warnings.length, note });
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
 * 항목 키 → 지금 DB의 항목 블록은 단원 이름 + 단원 안 순서로 맞춘다(반영 명령이 뼈대 순서대로 넣었으므로).
 * 1) 같은 장의 앞 같은 반영(wf:<장>:<part>: · pets면 옛 wf:<장>:hype:도)은 되돌린다
 * 2) 그 단원들에 남은 같은 종류 블록은 지운다 — 처음 apply가 넣은 것. 그 위의 형광펜도 같이 사라진다. --yes 없으면 개수만 보여 준다
 * 3) 새로 넣는다. 요청 id wf:<장>:<part>:<시각>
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
  const db = getSupabase();
  const { unitIds, fetchRows, keyToBlock, keyToUnit } = await keyBlocks(subjectId, parsed);
  type Row = Awaited<ReturnType<typeof fetchRows>>[number];
  let rows = await fetchRows();

  const isEmphasis = (b: Row) => b.kind === "supplement" && b.note?.style === "emphasis";
  const isMine = (b: Row) => (part === "emphasis" ? isEmphasis(b) : b.kind === "bridge" || (b.kind === "supplement" && !isEmphasis(b)));
  if (!yes) {
    console.log(`지금 이 장 단원들의 ${label} 블록 ${rows.filter(isMine).length}개를 지우고 새로 ${supp.length}개를 넣어요. 그 글 위의 형광펜도 사라져요.`);
    console.log("진행하려면 --yes를 붙여 다시 실행하세요.");
    return;
  }

  // 1) 앞 같은 반영 되돌리기
  for (const prefix of part === "pets" ? [`wf:${chapter}:pets:`, `wf:${chapter}:hype:`] : [`wf:${chapter}:emphasis:`]) {
    const jobs = await db.from("ai_apply_jobs").select("id, request_id").eq("subject_id", subjectId).is("undone_at", null).like("request_id", `${prefix}%`);
    if (jobs.error) throwDatabaseError(jobs.error);
    for (const j of (jobs.data ?? []) as { id: string; request_id: string }[]) {
      await runAs(user, "undo_apply_job", { p_job_id: j.id });
      console.log(`앞 ${label} 반영 ${j.request_id}를 되돌렸어요`);
    }
  }
  // 2) 남은 옛 블록 지우기 (리비전은 함께 지워진다)
  rows = await fetchRows();
  const old = rows.filter(isMine).map((b) => b.id);
  if (old.length) {
    const del = await db.from("content_blocks").delete().in("id", old);
    if (del.error) throwDatabaseError(del.error);
    console.log(`옛 ${label} 블록 ${old.length}개를 지웠어요`);
  }
  rows = await fetchRows();

  // 3) 새로 넣기
  const now = new Date().toISOString();
  const jobId = crypto.randomUUID();
  const first = new Map<string, string | null>();
  const last = new Map<string, string | null>();
  for (const id of unitIds) {
    const mine = rows.filter((b) => b.node_id === id).map((b) => b.position).sort();
    first.set(id, mine[0] ?? null);
    last.set(id, mine[mine.length - 1] ?? null);
  }
  const newBlocks: Record<string, unknown>[] = [];
  const revisions: Record<string, unknown>[] = [];
  for (const x of supp) {
    const nodeId = keyToUnit.get(x.anchor)!;
    const blockId = crypto.randomUUID();
    const revId = crypto.randomUUID();
    const note = { style: x.style === "emphasis" ? "emphasis" : "explain", ...(x.voice ? { voice: x.voice } : {}), ...(x.lectureDate ? { lectureDate: x.lectureDate } : {}) };
    let position: string;
    if (x.style === "bridge") { position = positionBetween(null, first.get(nodeId) ?? null); first.set(nodeId, position); }
    else { position = positionBetween(last.get(nodeId) ?? null, null); last.set(nodeId, position); }
    newBlocks.push({ id: blockId, node_id: nodeId, kind: x.style === "bridge" ? "bridge" : "supplement", position, current_revision_id: revId, ...(x.style === "bridge" ? {} : { anchor_block_id: keyToBlock.get(x.anchor) }), note });
    revisions.push({ id: revId, block_id: blockId, markdown: x.markdown, media_keys: [], source: x.lectureDate ? "lecture" : "skeleton", apply_job_id: jobId, created_at: now });
  }
  const requestId = `wf:${chapter}:${part}:${now}`;
  const p = {
    job: { id: jobId, subject_id: subjectId, request_id: requestId, action: "APPLY_TEXT", payload: { protocol: "wingwing/1", requestId, action: "APPLY_TEXT", mode: "auto", text: `${cfg.subject.name} ${chapter} ${part === "pets" ? "펫쌤 세 쌤(딱쌤·다정쌤·야야쌤) 설명" : "수업 강조"}` }, created_ids: { nodes: [], blocks: newBlocks.map((b) => b.id), revisions: revisions.map((r) => r.id), quizzes: [], assets: [] }, applied_at: now },
    nodes: [], summary_updates: [], blocks: newBlocks, revisions, block_pointers: [], quizzes: [], figure_keys: [],
  };
  await runAs(user, "apply_plan", { p });
  console.log(`${label} ${newBlocks.length}개를 넣었어요 (필기·문제·풀이 기록은 그대로)`);
  log(cfg.subject.name, { step: part, chapter, ok: true, jobId, blocks: newBlocks.length, removed: old.length });
}

/** 항목 키 → 지금 DB의 항목 블록: 단원 이름 + 단원 안 순서로 맞춘다(반영 명령이 뼈대 순서대로 넣었으므로) */

async function keyBlocks(subjectId: string, parsed: WfParsed) {
  const db = getSupabase();
  const nodes = await db.from("nodes").select("id, label, kind").eq("subject_id", subjectId).eq("kind", "unit");
  if (nodes.error) throwDatabaseError(nodes.error);
  const unitByLabel = new Map(((nodes.data ?? []) as { id: string; label: string }[]).map((n) => [n.label, n.id]));
  const units: WfHeading[] = [];
  const walk = (h: WfHeading) => { if (h.items.length) units.push(h); h.children.forEach(walk); };
  parsed.chapters.forEach(walk);
  const unitIds = units.map((u) => { const id = unitByLabel.get(u.label); if (!id) throw new Error(`사이트에 단원 "${u.label}"이 없어요 — 먼저 apply`); return id; });
  type Row = { id: string; node_id: string; kind: string; position: string; note: { style?: string } | null };
  const fetchRows = async () => {
    const r = await db.from("content_blocks").select("id, node_id, kind, position, note").in("node_id", unitIds);
    if (r.error) throwDatabaseError(r.error);
    return (r.data ?? []) as Row[];
  };
  const rows = await fetchRows();
  const keyToBlock = new Map<string, string>();
  const keyToUnit = new Map<string, string>();
  units.forEach((u, i) => {
    const items = rows.filter((b) => b.node_id === unitIds[i] && b.kind === "concept").sort((a, b) => (a.position < b.position ? -1 : 1));
    if (items.length !== u.items.length) throw new Error(`"${u.label}" 항목 수가 달라요 (사이트 ${items.length} · 뼈대 ${u.items.length}) — 순서로 맞출 수 없어요`);
    u.items.forEach((it, j) => { keyToBlock.set(it.key, items[j]!.id); keyToUnit.set(it.key, unitIds[i]!); });
  });
  return { unitIds, fetchRows, keyToBlock, keyToUnit };
}
/**
 * 🪄 수업 블록 붙이기 — 사이트 반영(apply3 syncLectures)과 같은 함수·같은 요청 id(lec:<장>:<날짜>:)로.
 * 1) 결과 파일을 사이트 검사(parseLecture)로 읽고 오류면 멈춘다 2) 같은 장의 앞 수업 블록 반영을 되돌린다 3) 날짜마다 apply_plan 하나
 */
async function lectures(subjectDir: string, chapter: string, yes: boolean) {
  const { dir, cfg, parsed, report } = load(subjectDir, chapter);
  if (report.errors.length) { print(report); process.exitCode = 1; return; }
  const base = join(dir, "Work", chapter, "수업");
  const dates = existsSync(base) ? readdirSync(base).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort() : [];
  if (!dates.length) throw new Error(`${base}에 수업 날짜 폴더가 없어요`);
  const texts: Record<string, string> = {};
  for (const d of dates) for (const f of readdirSync(join(base, d))) texts[`수업/${d}/${f}`] = readFileSync(join(base, d, f), "utf8").replace(/^﻿/, "");
  const keysOf = { [chapter]: new Set(allItems(parsed.chapters).map((x) => x.item.key)) };
  const results = dates.map((d) => parseLecture(d, texts, keysOf));
  const errors = results.flatMap((r) => r.errors);
  for (const r of results) console.log(`${r.date}: 블록 ${r.blocks.length}개 (항목 ${new Set(r.blocks.map((b) => b.key)).size} · ⭐ ${r.blocks.filter((b) => b.star).length / 3})`);
  if (errors.length) { for (const e of errors) console.log(`  ✗ ${e}`); process.exitCode = 1; return; }
  const strays = results.flatMap((r) => r.blocks.filter((b) => b.chapter !== chapter));
  if (strays.length) throw new Error(`다른 장의 블록 ${strays.length}개가 섞였어요 — 장마다 따로 실행해요`);
  if (!yes) { console.log("진행하려면 --yes를 붙여 다시 실행하세요. (같은 장의 앞 수업 블록 반영은 되돌려요)"); return; }

  const user = await admin();
  const subjectId = await ensureSubject(user, cfg);
  const db = getSupabase();
  const { fetchRows, keyToBlock } = await keyBlocks(subjectId, parsed);
  const jobs = await db.from("ai_apply_jobs").select("id, request_id").eq("subject_id", subjectId).is("undone_at", null).like("request_id", `${lecturePrefix(chapter)}%`);
  if (jobs.error) throwDatabaseError(jobs.error);
  for (const j of (jobs.data ?? []) as { id: string; request_id: string }[]) {
    await runAs(user, "undo_apply_job", { p_job_id: j.id });
    console.log(`앞 수업 블록 반영 ${j.request_id}를 되돌렸어요`);
  }
  let total = 0;
  for (const r of results) {
    const rows = await fetchRows();
    const blocks = rows.map((b) => ({ id: b.id, nodeId: b.node_id, kind: b.kind, position: b.position })) as ContentBlock[];
    const found = await db.from("lecture_sessions").select("id").eq("subject_id", subjectId).eq("date", r.date);
    if (found.error) throwDatabaseError(found.error);
    const lectureIds = ((found.data ?? []) as { id: string }[]).map((x) => x.id);
    const { skippedKeys, ...plan } = buildLecturePlan({ subjectId, chapter, date: r.date, now: new Date().toISOString(), keys: Object.fromEntries(keyToBlock), blocks, notes: r.blocks, lectureIds });
    if (skippedKeys.length) console.log(`  ${r.date} 붙일 항목이 없어 건너뜀: ${skippedKeys.join(", ")}`);
    if (!plan.blocks.length) continue;
    const p = {
      job: toRow(plan.job), nodes: [], summary_updates: [], blocks: plan.blocks.map(toRow), revisions: plan.revisions.map(toRow),
      block_pointers: [], quizzes: [], figure_keys: [], applied_material_ids: [], applied_lecture_ids: plan.appliedLectureIds ?? [],
    };
    await runAs(user, "apply_plan", { p });
    total += plan.blocks.length;
    console.log(`  ${r.date} 수업 블록 ${plan.blocks.length}개를 붙였어요`);
  }
  log(cfg.subject.name, { step: "lectures", chapter, ok: true, dates, blocks: total });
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

/** 🪄 보관함 칸 = BaseData 폴더 (사이트 MagicPanel과 같은 5칸) */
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

async function main() {
  const [cmd, subjectDir, chapter, ...rest] = process.argv.slice(2);
  if (cmd === "pull" && subjectDir) return pull(subjectDir);
  if (cmd === "no-recording" && subjectDir && chapter) return noRecording(subjectDir, chapter);
  const note = rest[0] === "--note" ? rest.slice(1).join(" ") : "";
  if (!cmd || !subjectDir || !chapter || !["check", "apply", "register", "pets", "emphasis", "lectures"].includes(cmd))
    throw new Error("사용법: npm run workflow -- check|apply|register|pets|emphasis|lectures <과목 폴더> <장> [--note \"고친 점\"] [--yes] · pull <과목 이름>");
  if (cmd === "pets" || cmd === "emphasis") return replaceNotes(subjectDir, chapter, rest.includes("--yes"), cmd);
  if (cmd === "lectures") return lectures(subjectDir, chapter, rest.includes("--yes"));
  if (cmd === "apply") return apply(subjectDir, chapter, note);
  if (cmd === "register") return register(subjectDir, chapter);
  const t0 = Date.now();
  const { cfg, report, bytes } = load(subjectDir, chapter);
  print(report);
  log(cfg.subject.name, { step: "check", chapter, ok: !report.errors.length, ms: Date.now() - t0, bytes, errors: report.errors.length, warnings: report.warnings.length, stats: report.stats, note });
  if (report.errors.length) process.exitCode = 1;
}

main().catch((error: Error) => {
  console.error(error.message);
  process.exitCode = 1;
});

