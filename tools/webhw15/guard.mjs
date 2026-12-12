// 읽기만: 두 과목 살아 있는 문제 중 없는 단원·블록·quiz_nodes를 가리키는 것 수 (끊긴 문제 0 확인)
import { sb, SUBJECTS } from "./_sb.mjs";
for (const name of SUBJECTS) {
  const { data: s } = await sb.from("subjects").select("id").eq("name", name).single();
  const { data: nodes } = await sb.from("nodes").select("id").eq("subject_id", s.id);
  const nid = new Set(nodes.map((n) => n.id));
  const qs = []; for (let f = 0; ; f += 1000) { const { data } = await sb.from("quizzes").select("id,node_id,block_ids").eq("subject_id", s.id).eq("retired", false).range(f, f + 999); qs.push(...data); if (data.length < 1000) break; }
  const bids = [...new Set(qs.flatMap((q) => q.block_ids))]; const live = new Set();
  for (let i = 0; i < bids.length; i += 200) { const { data } = await sb.from("content_blocks").select("id").in("id", bids.slice(i, i + 200)); data.forEach((b) => live.add(b.id)); }
  const bad = qs.filter((q) => !nid.has(q.node_id) || q.block_ids.some((b) => !live.has(b)));
  const w15 = qs.filter((q) => true).length;
  console.log(name, "살아 있는 문제", w15, "끊긴 문제", bad.length);
}
