import "dotenv/config";
import { getSupabase, throwDatabaseError } from "../src/config/supabase";

/**
 * 🪄 마술봉 점검 (읽기만) — 사용자가 사이트에서 한 일을 서버에서 확인한다. 화면 캡처를 받지 않아도 되게.
 *   npx tsx scripts/magic-inspect.ts "생명과학 리허설"            자료·수업 기록·작업대(장·쪽 보정·그림·맡긴 기록)
 *   npx tsx scripts/magic-inspect.ts "생명과학 리허설" --tree     목차 나무 [항목 수] (다른 과목과 diff로 견준다)
 * 같은 이름 과목이 여럿이면 모두 보여 준다. server/.env의 secret 키가 필요하다.
 */
type Row = Record<string, unknown>;
const db = getSupabase();

async function rows(q: PromiseLike<{ data: unknown; error: unknown }>): Promise<Row[]> {
  const { data, error } = (await q) as { data: Row[] | null; error: { message: string; code?: string } | null };
  if (error) throwDatabaseError(error as never);
  return data ?? [];
}

async function summary(s: Row) {
  const id = String(s.id);
  const mats = await rows(db.from("materials").select("id, name, kind, page_count, page_chars, file_parts, page_offset, applied_at").eq("subject_id", id));
  const lec = await rows(db.from("lecture_sessions").select("date, transcript_text, applied_at").eq("subject_id", id));
  const wb = (await rows(db.from("magic_workbench").select("data, updated_at").eq("subject_id", id)))[0];
  const data = (wb?.data ?? {}) as { processed?: Row; runs?: Row[]; applied?: Row; pending?: unknown };
  const p = (data.processed ?? {}) as { chapters?: Record<string, Row>; figures?: Row[]; pageText?: Record<string, Row>; materials?: Record<string, Row> };
  return {
    subject: { name: s.name, id, published: s.published, created: s.created_at },
    materials: mats.map((m) => ({ name: m.name, kind: m.kind, pages: m.page_count, chars: ((m.page_chars as number[] | null) ?? []).reduce((a, b) => a + b, 0), parts: (m.file_parts as unknown[] | null)?.length ?? 0, pageOffset: m.page_offset, applied: !!m.applied_at })),
    lectures: lec.map((l) => ({ date: l.date, chars: String(l.transcript_text).length, applied: !!l.applied_at })),
    workbench: wb ? {
      updated: wb.updated_at,
      shorts: Object.values(p.materials ?? {}).map((m) => `${m.short}${m.pageOffset !== undefined ? ` (pageOffset ${m.pageOffset})` : ""}`),
      chapters: Object.fromEntries(Object.entries(p.chapters ?? {}).filter(([, c]) => c.make).map(([k, c]) => [k, { ranges: c.ranges, lectures: c.lectures, note: !!c.noteId }])),
      chaptersAll: Object.keys(p.chapters ?? {}).length,
      tocDone: !!(p as Row).tocDone,
      pageText: Object.fromEntries(Object.entries(p.pageText ?? {}).map(([k, v]) => [k, Object.keys(v).length])),
      figures: (p.figures ?? []).map((f) => `${f.key} p${f.pdfPage}${f.assetId ? "" : " (안 올림)"}`),
      pending: !!data.pending,
      applied: data.applied ?? {},
      runs: (data.runs ?? []).map((r) => `${r.n} ${r.at} ${r.kind} ${r.ai} · ${r.plan} → ${r.result ?? "-"}`),
    } : null,
  };
}

async function tree(s: Row) {
  const nodes = await rows(db.from("nodes").select("id, parent_id, label, position").eq("subject_id", String(s.id)));
  const ids = nodes.map((n) => String(n.id));
  const items = new Map<string, number>();
  for (let i = 0; i < ids.length; i += 100)
    for (const b of await rows(db.from("content_blocks").select("node_id").eq("kind", "concept").in("node_id", ids.slice(i, i + 100)))) items.set(String(b.node_id), (items.get(String(b.node_id)) ?? 0) + 1);
  const out: string[] = [];
  const walk = (parent: unknown, depth: number) => {
    for (const n of nodes.filter((x) => (x.parent_id ?? null) === parent).sort((a, b) => String(a.position).localeCompare(String(b.position)))) {
      out.push(`${"  ".repeat(depth)}${n.label}${items.get(String(n.id)) ? ` [${items.get(String(n.id))}]` : ""}`);
      walk(n.id, depth + 1);
    }
  };
  walk(null, 0);
  return out.join("\n");
}

async function main() {
  const name = process.argv[2];
  if (!name) throw new Error('과목 이름을 주세요: npx tsx scripts/magic-inspect.ts "생명과학 리허설"');
  const subjects = await rows(db.from("subjects").select("id, name, published, created_at").eq("name", name));
  if (!subjects.length) return console.log(`"${name}" 과목이 없어요`);
  for (const s of subjects) console.log(process.argv.includes("--tree") ? await tree(s) : JSON.stringify(await summary(s), null, 1));
}

main().catch((e: unknown) => { console.error(e instanceof Error ? e.message : e); process.exitCode = 1; });
