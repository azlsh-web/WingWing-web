// 웹과제 문제 → 묻는 개념 박스를 다시 잇는다 (2026-12-15). 인자 --apply 없으면 미리 보기만.
// 왜: 웹과제는 켤 때마다 문제 순서가 무작위인데 캡처 순서를 개념 순서처럼 이어 둔 것이 있어 📖(관련 개념 보기)가 엉뚱한 박스로 갔다.
// 규칙은 apply.mjs와 같다: block_ids[0] = 📖가 가는 박스, 그 박스의 단원 = node_id, quiz_nodes = 이은 박스들의 단원. retired · 문제 글은 건드리지 않는다.
// 쓰는 법: node --env-file=<server/.env> remap.mjs <dump.mjs가 뽑은 폴더> <연결.json: [{file:"new-07", mappings:[{label, blocks:["B001", "new-09:B007"]}]}]> [--apply]
import { readFileSync, writeFileSync } from "node:fs";
import { sb } from "./_sb.mjs";
const [dir, mapPath] = process.argv.slice(2);
const apply = process.argv.includes("--apply");
const plan = JSON.parse(readFileSync(mapPath, "utf8"));
const todo = [];
for (const { file, mappings } of plan) {
  const d = JSON.parse(readFileSync(`${dir}/${file}.json`, "utf8"));
  const byRef = new Map(d.blocks.map((b) => [b.ref, b]));
  // 다른 장의 박스는 "new-09:B007"처럼 파일 이름을 붙여 적는다 (예: 8장 웹과제의 RNA 세계 가설 → 9.1.2)
  const other = (r) => { const [f, ref] = r.split(":"); return JSON.parse(readFileSync(`${dir}/${f}.json`, "utf8")).blocks.find((x) => x.ref === ref); };
  const want = new Map(mappings.map((m) => [m.label, m]));
  if (want.size !== mappings.length) throw new Error(`${file}: 같은 문제가 두 번`);
  for (const q of d.quizzes) {
    const m = want.get(q.label);
    if (!m) throw new Error(`${file}: ${q.label} 연결이 없음`);
    const refs = [...new Set(m.blocks)];
    const blocks = refs.map((r) => { const b = r.includes(":") ? other(r) : byRef.get(r); if (!b) throw new Error(`${file} ${q.label}: 없는 박스 ${r}`); return b; });
    if (!blocks.length) throw new Error(`${file} ${q.label}: 박스 0개`);
    todo.push({ file, q, refs, blocks, same: JSON.stringify(q.nowBlocks) === JSON.stringify(refs) });
  }
  for (const label of want.keys()) if (!d.quizzes.some((q) => q.label === label)) throw new Error(`${file}: 모르는 문제 ${label}`);
}
// 뽑은 뒤 박스가 지워졌거나 단원이 옮겨졌으면 멈춘다
const ids = [...new Set(todo.flatMap((t) => t.blocks.map((b) => b.id)))];
const live = new Map();
for (let i = 0; i < ids.length; i += 100) { const { data, error } = await sb.from("content_blocks").select("id,node_id").in("id", ids.slice(i, i + 100)); if (error) throw error; data.forEach((b) => live.set(b.id, b.node_id)); }
for (const t of todo) for (const b of t.blocks) if (live.get(b.id) !== b.nodeId) throw new Error(`${t.file} ${t.q.label}: 박스 ${b.ref}가 바뀜 — dump부터 다시`);
const firstMoved = todo.filter((t) => t.q.nowBlocks[0] !== t.refs[0]);
console.log(`문제 ${todo.length} · 그대로 ${todo.filter((t) => t.same).length} · 📖 가는 박스가 바뀜 ${firstMoved.length} · 추가 박스만 바뀜 ${todo.filter((t) => !t.same && t.q.nowBlocks[0] === t.refs[0]).length}`);
for (const t of todo) if (!t.same) console.log(`${t.file} ${t.q.label} | ${t.q.nowBlocks.join("+") || "(없음)"} → ${t.refs.join("+")} | ${t.blocks[0].unit.split(" > ").pop()}`);
if (!apply) { console.log("\n미리 보기 (--apply 로 반영)"); process.exit(0); }
// 되돌릴 수 있게 지금 값을 먼저 적어 둔다
const qids = todo.map((t) => t.q.id);
const before = [];
for (let i = 0; i < qids.length; i += 100) {
  const { data, error } = await sb.from("quizzes").select("id,past_exam_label,node_id,block_ids,quiz_nodes(node_id,ord)").in("id", qids.slice(i, i + 100));
  if (error) throw error; before.push(...data);
}
writeFileSync(`${dir}/before-remap.json`, JSON.stringify(before, null, 1));
let done = 0;
for (const t of todo) {
  if (t.same) continue;
  const covered = [...new Set(t.blocks.map((b) => b.nodeId))];
  const u = await sb.from("quizzes").update({ block_ids: t.blocks.map((b) => b.id), node_id: t.blocks[0].nodeId }).eq("id", t.q.id);
  if (u.error) throw u.error;
  const del = await sb.from("quiz_nodes").delete().eq("quiz_id", t.q.id);
  if (del.error) throw del.error;
  const ins = await sb.from("quiz_nodes").insert(covered.map((n, ord) => ({ quiz_id: t.q.id, node_id: n, ord })));
  if (ins.error) throw ins.error;
  done++;
}
console.log(`\n반영함: ${done}문제 (전 값은 ${dir}/before-remap.json)`);
