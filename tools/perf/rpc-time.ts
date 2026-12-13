/**
 * get_snapshot 한 번의 시간을 "첫 바이트까지(DB + PostgREST)"와 "내려받기"로 가른다. 읽기만 한다.
 * node --env-file=C:/Dev/Web/WingWing-web/server/.env C:/Dev/Web/WingWing-web/server/node_modules/tsx/dist/cli.mjs tools/perf/rpc-time.ts [횟수]
 */
const url = process.env.SUPABASE_URL!.trim();
const key = process.env.SUPABASE_SECRET_KEY!.trim();
const headers = { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' };

async function get(path: string): Promise<unknown> {
  const r = await fetch(`${url}/rest/v1/${path}`, { headers });
  if (!r.ok) throw new Error(`${r.status} ${path.split('?')[0]}`);
  return r.json();
}

async function main() {
  const times = Number(process.argv[2] ?? 3);
  const names = ['생명과학 NEW', '생명과학', '오픈소스SW입문'];
  const subjects = (await get('subjects?select=id,name,owner_id')) as { id: string; name: string; owner_id: string }[];
  for (const name of names) {
    const s = subjects.find((x) => x.name === name);
    if (!s) continue;
    for (let i = 0; i < times; i++) {
      const t0 = performance.now();
      const r = await fetch(`${url}/rest/v1/rpc/run_as_user`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ p_user_id: s.owner_id, p_fn: 'get_snapshot', p_args: { p_subject_id: s.id } }),
      });
      const first = performance.now() - t0;
      const body = await r.text();
      const done = performance.now() - t0;
      console.log(JSON.stringify({
        과목: name, 상태: r.status, 첫바이트_ms: Math.round(first), 내려받기_ms: Math.round(done - first),
        MB: +(Buffer.byteLength(body) / 1e6).toFixed(2), 압축: r.headers.get('content-encoding'),
      }));
    }
  }
}
void main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
