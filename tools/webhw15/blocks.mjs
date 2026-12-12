// 읽기만: 15장 대상 단원의 개념 블록(현재 글 앞부분) + web-assignment-15 그림 키
import { sb, SUBJECTS } from "./_sb.mjs";
const UNITS = ["15.1.1", "15.1.3", "15.2.2", "15.2.4", "15.3.1"];
const { data: subs } = await sb.from("subjects").select("id,name").in("name", SUBJECTS);
for (const s of subs) {
  console.log("\n#####", s.name);
  const { data: nodes } = await sb.from("nodes").select("id,label,parent_id,position").eq("subject_id", s.id);
  const kids = new Map();
  for (const n of nodes) if (n.parent_id) kids.set(n.parent_id, [...(kids.get(n.parent_id) ?? []), n]);
  const under = (n) => [n, ...(kids.get(n.id) ?? []).flatMap(under)];
  for (const u of UNITS) {
    const top = nodes.find((n) => n.label.startsWith(u + " "));
    if (!top) { console.log("단원 없음", u); continue; }
    for (const n of under(top)) {
      const { data: bl } = await sb.from("content_blocks").select("id,kind,position,item_key,current_revision_id").eq("node_id", n.id).eq("kind", "concept").order("position");
      console.log("==", n.label, n.id, "블록", bl.length);
      if (process.argv[2] !== "full") continue;
      const { data: revs } = bl.length ? await sb.from("block_revisions").select("id,markdown").in("id", bl.map((b) => b.current_revision_id)) : { data: [] };
      const rm = new Map(revs.map((r) => [r.id, r.markdown]));
      for (const b of bl) console.log("  ", b.id, b.item_key ?? "", "|", (rm.get(b.current_revision_id) ?? "").replace(/\s+/g, " ").slice(0, 150));
    }
  }
  const { data: as } = await sb.from("assets").select("key,storage_path").eq("subject_id", s.id).like("key", "web-assignment-1%");
  console.log("assets:", as.map((a) => a.key).sort().join(", "));
}
