// 읽기만: 웹과제 문제를 장별로, 15장은 자세히
import { sb, SUBJECTS } from "./_sb.mjs";
const { data: subs } = await sb.from("subjects").select("id,name").in("name", SUBJECTS);
for (const s of subs) {
  const { data: nodes } = await sb.from("nodes").select("id,label,parent_id").eq("subject_id", s.id);
  const nl = new Map(nodes.map((n) => [n.id, n.label]));
  const { data: qs } = await sb.from("quizzes").select("id,node_id,retired,block_ids,asset_key,past_exam_label,question,choices,author_id,share,book").eq("subject_id", s.id).like("past_exam_label", "웹과제%").order("past_exam_label");
  console.log("\n#####", s.name, s.id, "웹과제 문제", qs.length);
  const ids = [...new Set(qs.flatMap((q) => q.block_ids))];
  const { data: bl } = ids.length ? await sb.from("content_blocks").select("id,node_id").in("id", ids) : { data: [] };
  const live = new Set(bl.map((b) => b.id));
  for (const q of qs) {
    const ch = q.past_exam_label.match(/(\d+)장/)?.[1];
    const dead = q.block_ids.filter((b) => !live.has(b)).length;
    const rv = (q.choices ?? []).map((c) => c.reviewBlockId).filter(Boolean);
    if (ch !== "15" && process.argv[2] !== "all") { if (q.past_exam_label.endsWith("01번")) console.log(ch, q.past_exam_label, "asset", q.asset_key, "blocks", q.block_ids.length, "dead", dead, "ret", q.retired, "author", q.author_id, q.share, q.book); continue; }
    console.log([q.id, q.past_exam_label, nl.get(q.node_id) ?? "(없는 단원)", "ret=" + q.retired, "blocks=" + q.block_ids.length + "/dead=" + dead, "asset=" + q.asset_key, "review=" + rv.length + "/dead=" + rv.filter((b) => !live.has(b)).length, q.author_id, q.share, q.book].join(" | "));
    console.log("    Q:", q.question.replace(/\s+/g, " ").slice(0, 110));
  }
}
