import "dotenv/config";
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { PDFDocument } from "pdf-lib";
import { BUCKET, getSupabase, throwDatabaseError } from "../src/config/supabase";
import { runAs } from "../src/services/content.service";
import type { AppUser } from "../src/types/auth.types";
import { allItems, buildPlan, readResult, type WfConfig, type WfParsed, type WfReport } from "../../src/core/workflow";
import { toRow } from "../../src/data/http/rows";

/**
 * 과목 만들기 워크플로 (docs/WORKFLOW.md) — 결과 검사와 반영.
 *   npm run workflow -- check <과목 폴더> <장>        결과 파일 셋 검사 (DB 안 씀)
 *   npm run workflow -- apply <과목 폴더> <장> [--note "고친 점"]   검사 통과 시 관리자 과목에 반영 (같은 장의 앞 반영은 되돌림)
 * 과목 폴더 = 저장소 루트의 <과목>/ (BaseData·Work가 있는 곳, git 제외). 실행 기록은 tools/workflow/기록/<과목>.jsonl
 */

type ChapterCfg = {
  materials: Record<string, { from: number; through: number }>;
  figures?: { dir: string; prefix: string };
  lectures: Record<string, string>;
};
type SubjectCfg = {
  subject: { name: string; termYear?: number; termSeason?: string };
  materials: Record<string, { file: string; name: string; kind: string; pageOffset?: number }>;
  chapters: Record<string, ChapterCfg>;
};

const ROOT = resolve(__dirname, "../..");
const MAX_PART = 45 * 1024 * 1024; // 원본 조각 한 개 상한 (src/data/http/snapshot MAX_ORIGINAL과 같다)

function load(subjectDir: string, chapter: string) {
  const dir = resolve(ROOT, subjectDir);
  const cfg = JSON.parse(readFileSync(join(dir, "Work", "과목.json"), "utf8")) as SubjectCfg;
  const ch = cfg.chapters[chapter];
  if (!ch) throw new Error(`과목.json에 ${chapter}가 없어요`);
  const work = join(dir, "Work", chapter);
  const read = (f: string) => (existsSync(join(work, f)) ? readFileSync(join(work, f), "utf8") : "");
  const files = { skeleton: read("뼈대.md"), supplements: read("펫쌤.md"), supplementsHype: read("펫쌤_도파민.md"), quizzes: read("문제.md") };
  const figDir = ch.figures ? join(dir, ch.figures.dir) : "";
  const figureFiles = new Map<string, string>(); // fig 키 → png 경로
  if (figDir && existsSync(figDir))
    for (const f of readdirSync(figDir).filter((x) => /\.(png|jpe?g)$/i.test(x)))
      figureFiles.set(ch.figures!.prefix + f.replace(/^\d+\./, "").replace(/\.\w+$/, ""), join(figDir, f));
  const wf: WfConfig = { materials: ch.materials, figures: [...figureFiles.keys()], lectureDates: Object.keys(ch.lectures) };
  const { parsed, report } = readResult(files, wf);
  const bytes = Object.values(files).reduce((n, t) => n + Buffer.byteLength(t), 0);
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
  if (found.data?.length) return String((found.data[0] as { id: string }).id);
  const made = await db.from("subjects").insert({ owner_id: user.id, name: cfg.subject.name, term_year: cfg.subject.termYear, term_season: cfg.subject.termSeason }).select("id");
  if (made.error) throwDatabaseError(made.error);
  console.log(`과목 "${cfg.subject.name}"을 만들었어요 (비공개)`);
  return String((made.data![0] as { id: string }).id);
}

/** 원본 PDF를 45MB 아래 쪽 범위 조각으로 올리고 자료 행을 만든다 (사이트 🪄와 같은 경로 규칙) */
async function ensureMaterial(subjectId: string, dir: string, short: string, m: SubjectCfg["materials"][string]) {
  const db = getSupabase();
  const found = await db.from("materials").select("id").eq("subject_id", subjectId).eq("name", m.name);
  if (found.error) throwDatabaseError(found.error);
  if (found.data?.length) return String((found.data[0] as { id: string }).id);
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
  const row = { id, subject_id: subjectId, name: m.name, kind: m.kind, page_count: total, storage_path: base, file_parts: parts, page_offset: m.pageOffset ?? null };
  const ins = await db.from("materials").insert(row);
  if (ins.error) throwDatabaseError(ins.error);
  return id;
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
  };
  await runAs(user, "apply_plan", { p });
  const ms = Date.now() - t0;
  console.log(`반영했어요: 노드 ${plan.nodes.length} · 블록 ${plan.blocks.length} · 문제 ${plan.quizzes.length} (${(ms / 1000).toFixed(1)}초)`);
  log(cfg.subject.name, { step: "apply", chapter, ok: true, jobId: plan.job.id, ms, bytes, stats: report.stats, warnings: report.warnings.length, note });
}

async function main() {
  const [cmd, subjectDir, chapter, ...rest] = process.argv.slice(2);
  const note = rest[0] === "--note" ? rest.slice(1).join(" ") : "";
  if (!cmd || !subjectDir || !chapter || !["check", "apply"].includes(cmd))
    throw new Error("사용법: npm run workflow -- check|apply <과목 폴더> <장> [--note \"고친 점\"]");
  if (cmd === "apply") return apply(subjectDir, chapter, note);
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

