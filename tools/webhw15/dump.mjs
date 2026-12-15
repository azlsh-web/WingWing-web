// 읽기만: 웹과제 문제 전부와 그 장의 개념 블록(현재 글)을 장별 json으로 뽑는다 — 문제가 묻는 개념 박스를 다시 잇기 전 재료
// 쓰는 법: node --env-file=<server/.env> dump.mjs <나갈 폴더>
import { writeFileSync, mkdirSync } from "node:fs";
import { sb, SUBJECTS } from "./_sb.mjs";
const out = process.argv[2];
if (!out) throw new Error("나갈 폴더를 주세요");
mkdirSync(out, { recursive: true });
const all = async (make) => { const rows = []; for (let f = 0; ; f += 1000) { const { data, error } = await make().range(f, f + 999); if (error) throw error; rows.push(...data); if (data.length < 1000) break; } return rows; };
const summary = [];
for (const name of SUBJECTS) {
  const { data: s } = await sb.from("subjects").select("id").eq("name", name).single();
  const nodes = await all(() => sb.from("nodes").select("id,label,parent_id,position").eq("subject_id", s.id).order("id"));
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const path = (id) => { const p = []; for (let n = byId.get(id); n; n = byId.get(n.parent_id)) p.unshift(n); return p; };
  const blocks = [];
  const nodeIds = nodes.map((n) => n.id);
  for (let i = 0; i < nodeIds.length; i += 100) {
    const { data, error } = await sb.from("content_blocks").select("id,node_id,kind,position,item_key,current_revision_id").in("node_id", nodeIds.slice(i, i + 100)).eq("kind", "concept");
    if (error) throw error; blocks.push(...data);
  }
  const md = new Map();
  const revIds = blocks.map((b) => b.current_revision_id).filter(Boolean);
  for (let i = 0; i < revIds.length; i += 100) {
    const { data, error } = await sb.from("block_revisions").select("id,markdown").in("id", revIds.slice(i, i + 100));
    if (error) throw error; data.forEach((r) => md.set(r.id, r.markdown));
  }
  const qs = await all(() => sb.from("quizzes").select("id,node_id,retired,block_ids,asset_key,past_exam_label,format,question,choices,answer_index,explanation").eq("subject_id", s.id).like("past_exam_label", "웹과제%").order("past_exam_label"));
  const chapters = [...new Set(qs.map((q) => q.past_exam_label.match(/(\d+)장/)?.[1]))];
  for (const ch of chapters) {
    // 그 장의 맨 위 단원: 이름이 "N장" 또는 "N." "N " 으로 시작하는 뿌리
    const tops = nodes.filter((n) => !n.parent_id && new RegExp(`^(제\\s*)?${ch}(장|\\.|\\s)`).test(n.label));
    const topIds = new Set(tops.map((t) => t.id));
    const inCh = (nid) => path(nid).some((n) => topIds.has(n.id));
    const posKey = (b) => path(b.node_id).map((n) => String(n.position).padStart(12, "0")).join("/") + "/" + String(b.position).padStart(24, " ");
    const chBlocks = blocks.filter((b) => inCh(b.node_id)).sort((a, b) => (posKey(a) < posKey(b) ? -1 : 1));
    const short = new Map(chBlocks.map((b, i) => [b.id, "B" + String(i + 1).padStart(3, "0")]));
    const quizzes = qs.filter((q) => q.past_exam_label.includes(` ${ch}장`)).map((q) => ({
      id: q.id, label: q.past_exam_label, retired: q.retired, format: q.format, hasFigure: !!q.asset_key,
      question: q.question, choices: (q.choices ?? []).map((c, i) => ({ n: i + 1, text: c.text, explanation: c.explanation, answer: i === q.answer_index, review: c.reviewBlockId ? short.get(c.reviewBlockId) ?? "(장 밖/없음)" : undefined })),
      explanation: q.explanation,
      nowUnit: path(q.node_id).map((n) => n.label).join(" > ") || "(없는 단원)",
      nowBlocks: q.block_ids.map((b) => short.get(b) ?? "(장 밖/없음)"),
    }));
    const file = { subject: name, chapter: ch, top: tops.map((t) => t.label), quizzes,
      blocks: chBlocks.map((b) => ({ ref: short.get(b.id), id: b.id, nodeId: b.node_id, unit: path(b.node_id).slice(1).map((n) => n.label).join(" > "), key: b.item_key, text: md.get(b.current_revision_id) ?? "" })) };
    writeFileSync(`${out}/${name === "생명과학 NEW" ? "new" : "old"}-${ch.padStart(2, "0")}.json`, JSON.stringify(file, null, 1));
    summary.push(`${name} ${ch}장: 문제 ${quizzes.length} (숨김 ${quizzes.filter((q) => q.retired).length}, 블록 0개 ${quizzes.filter((q) => !q.nowBlocks.length).length}, 장 밖 ${quizzes.filter((q) => q.nowBlocks.includes("(장 밖/없음)")).length}) · 장 뿌리 ${tops.map((t) => t.label).join("|") || "없음"} · 개념 블록 ${chBlocks.length} · 글자 ${chBlocks.reduce((n, b) => n + (md.get(b.current_revision_id) ?? "").length, 0)}`);
  }
}
console.log(summary.join("\n"));
