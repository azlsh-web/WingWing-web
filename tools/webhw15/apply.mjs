// 생명과학 15장 웹과제 14문제 되살리기 (두 과목). 인자 --apply 없으면 미리 보기만.
// 문제마다 묻는 15장 항목(item_key)을 정해 block_ids를 잇고, node_id·quiz_nodes를 그 블록 단원으로 맞추고 retired를 푼다.
// 끊긴 문제 0 지킴이(mend_quizzes)와 같은 규칙: 살아 있는 문제는 있는 단원·있는 블록만 가리킨다. 첫 블록의 단원 = node_id.
import { sb, SUBJECTS } from "./_sb.mjs";
const apply = process.argv.includes("--apply");
const MAP = {
  "01": ["c04", "c06"], "02": ["h02"], "03": ["c08", "c05"], "04": ["a02", "c01", "c02"], "05": ["c08"],
  "06": ["c04", "c03"], "07": ["c05", "c06"], "08": ["h01"], "09": ["c04"], "10": ["g02"],
  "11": ["f04"], "12": ["c07"], "13": ["c06", "c05"], "14": ["f02", "f04"],
};
const UNITS = ["15.1.1", "15.1.3", "15.2.2", "15.2.4", "15.3.1"];
for (const name of SUBJECTS) {
  const { data: s } = await sb.from("subjects").select("id").eq("name", name).single();
  const { data: nodes } = await sb.from("nodes").select("id,label").eq("subject_id", s.id);
  const unitIds = nodes.filter((n) => UNITS.some((u) => n.label.startsWith(u + " "))).map((n) => n.id);
  const label = new Map(nodes.map((n) => [n.id, n.label.split(" ")[0]]));
  const { data: bl } = await sb.from("content_blocks").select("id,node_id,item_key").in("node_id", unitIds).eq("kind", "concept");
  const byKey = new Map();
  for (const b of bl) { if (byKey.has(b.item_key)) throw new Error(`${name} 항목 키 겹침 ${b.item_key}`); byKey.set(b.item_key, b); }
  const { data: qs } = await sb.from("quizzes").select("id,past_exam_label,node_id,retired,block_ids").eq("subject_id", s.id).like("past_exam_label", "웹과제 15장%").order("past_exam_label");
  if (qs.length !== 14) throw new Error(`${name} 15장 웹과제가 14개가 아님: ${qs.length}`);
  console.log("\n#####", name);
  for (const q of qs) {
    const no = q.past_exam_label.match(/(\d+)번/)[1];
    const blocks = MAP[no].map((k) => { const b = byKey.get(k); if (!b) throw new Error(`${name} ${k} 없음`); return b; });
    const node = blocks[0].node_id;
    const covered = [...new Set(blocks.map((b) => b.node_id))];
    const { data: qn } = await sb.from("quiz_nodes").select("node_id,ord").eq("quiz_id", q.id).order("ord");
    console.log(no, q.id, "| node", label.get(q.node_id), "→", label.get(node), "| retired", q.retired, "→ false | blocks", MAP[no].join("+"),
      "| quiz_nodes", qn.map((x) => label.get(x.node_id) ?? "없음").join(","), "→", covered.map((n) => label.get(n)).join(","));
    if (!apply) continue;
    const u = await sb.from("quizzes").update({ block_ids: blocks.map((b) => b.id), node_id: node, retired: false }).eq("id", q.id);
    if (u.error) throw u.error;
    const d = await sb.from("quiz_nodes").delete().eq("quiz_id", q.id);
    if (d.error) throw d.error;
    const i = await sb.from("quiz_nodes").insert(covered.map((n, ord) => ({ quiz_id: q.id, node_id: n, ord })));
    if (i.error) throw i.error;
  }
}
console.log(apply ? "\n반영함" : "\n미리 보기 (--apply 로 반영)");
