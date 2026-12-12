// 생명과학 NEW 웹과제 13장 12문제 되살리기 (2026-12-12). 인자 --apply 없으면 미리 보기만.
// 13장 학습 그림 반영(workflow apply)이 문제.md에 없는 웹과제 문제를 "갈아 끼워 숨김"으로 retired 처리했다(merge.ts 고침).
// 그 반영 기록(ai_apply_jobs.created_ids.retiredQuizzes)에 든 문제 중 웹과제 13장만 retired를 푼다 — 블록·단원은 그대로라 다른 칸은 안 건드린다.
import { sb } from "./_sb.mjs";
const apply = process.argv.includes("--apply");
const { data: s } = await sb.from("subjects").select("id").eq("name", "생명과학 NEW").single();
const { data: jobs, error: je } = await sb.from("ai_apply_jobs").select("id,applied_at,created_ids").eq("subject_id", s.id).order("applied_at", { ascending: false }).limit(10);
if (je) throw je;
const job = jobs.find((j) => (j.created_ids?.retiredQuizzes ?? []).length);
if (!job) throw new Error("숨긴 문제가 든 반영 기록이 없어요");
const ids = job.created_ids.retiredQuizzes;
const { data: qs, error: qe } = await sb.from("quizzes").select("id,past_exam_label,retired,block_ids,node_id").in("id", ids);
if (qe) throw qe;
const target = qs.filter((q) => q.retired && /^웹과제 13장 /.test(q.past_exam_label ?? ""));
if (target.length !== 12 || target.length !== ids.length) throw new Error(`예상과 달라요: 기록 ${ids.length}개 · 웹과제 13장 숨김 ${target.length}개`);
// 가리키는 블록·단원이 살아 있는지 (끊긴 문제를 되살리지 않게)
const bids = [...new Set(target.flatMap((q) => q.block_ids))];
const { data: bl } = await sb.from("content_blocks").select("id").in("id", bids);
const { data: nd } = await sb.from("nodes").select("id").in("id", [...new Set(target.map((q) => q.node_id))]);
const live = new Set(bl.map((b) => b.id)), liveN = new Set(nd.map((n) => n.id));
const broken = target.filter((q) => !liveN.has(q.node_id) || q.block_ids.some((b) => !live.has(b)));
console.log(`반영 기록 ${job.applied_at} · 웹과제 13장 숨김 ${target.length}개 · 끊긴 것 ${broken.length}개`);
for (const q of target.sort((a, b) => a.past_exam_label.localeCompare(b.past_exam_label))) console.log(" ", q.past_exam_label, q.id);
if (broken.length) throw new Error("끊긴 문제가 있어 멈춰요");
if (!apply) { console.log("되살리려면 --apply"); process.exit(0); }
const { error } = await sb.from("quizzes").update({ retired: false }).in("id", target.map((q) => q.id)).eq("retired", true);
if (error) throw error;
const { count } = await sb.from("quizzes").select("id", { count: "exact", head: true }).in("id", target.map((q) => q.id)).eq("retired", false);
console.log(`되살림: ${count}/${target.length}`);
